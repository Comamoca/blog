import { test } from "vite-plus/test";
import { assert, assertEquals, assertStringIncludes } from "./_asserts.ts";
import { createRequire } from "node:module";
import { loadPosts } from "../ssg/posts.ts";
import {
  buildBlogSearchIndex,
  buildSearchRuntime,
  SEARCH_INDEX_URL,
  SEARCH_RUNTIME_OPTIONS,
} from "../ssg/search.ts";

/**
 * ox-content のBM25検索インデックスの検証 (ビルド出力に依存しない)。
 *
 * 索引は `ssg/search.ts` が org ソースから直接組み立てるため、dist/ が無くても
 * 検証できる。ここで見るのは次の3点:
 *
 * - 公開記事の集合と索引の文書集合が一致する (下書きの混入・記事の欠落)
 * - 本文に org 記法が残っていない (スニペットへ `#+TITLE:` 等が漏れない)
 * - 生成したランタイムが索引URLを指す素のESMである
 */

const require = createRequire(import.meta.url);
const napi = require("@ox-content/napi") as {
  searchIndex(
    indexJson: string,
    query: string,
    options?: { limit?: number; prefix?: boolean; fuzzy?: boolean },
  ): Array<{ id: string; title: string; url: string; snippet: string }>;
};

type IndexedDocument = { id: string; title: string; url: string; body: string };

/**
 * 索引生成は429記事を読むため1回あたり数秒かかる。テストごとに作り直すと
 * デフォルトのタイムアウト (5s) を超えるので、includeDrafts ごとに使い回す。
 */
const INDEX_BUILD_TIMEOUT_MS = 30_000;

const indexCache = new Map<boolean, Promise<string>>();

function searchIndexJson(includeDrafts: boolean): Promise<string> {
  const cached = indexCache.get(includeDrafts);
  if (cached) return cached;
  const built = buildBlogSearchIndex(includeDrafts);
  indexCache.set(includeDrafts, built);
  return built;
}

async function indexDocuments(includeDrafts: boolean): Promise<IndexedDocument[]> {
  const parsed = JSON.parse(await searchIndexJson(includeDrafts)) as {
    documents: IndexedDocument[];
  };
  return parsed.documents;
}

test(
  "検索インデックスの文書集合が公開記事と一致する",
  async () => {
    const posts = await loadPosts(false);
    const documents = await indexDocuments(false);

    assertEquals(
      documents.map((d) => d.url).sort(),
      posts.map((p) => p.url).sort(),
      "索引の文書URLは公開記事のURL集合と一致すべき",
    );

    for (const doc of documents) {
      assertEquals(doc.id, `blog/${doc.url.replace(/^\/blog\//, "").replace(/\/$/, "")}`);
    }
  },
  INDEX_BUILD_TIMEOUT_MS,
);

test(
  "下書きは本番の索引に含まれず、devの索引には含まれる",
  async () => {
    const published = await loadPosts(false);
    const withDrafts = await loadPosts(true);
    const drafts = withDrafts.filter((p) => !published.some((q) => q.url === p.url));
    assert(drafts.length > 0, "検証には下書き記事が1本以上必要");

    const prodUrls = new Set((await indexDocuments(false)).map((d) => d.url));
    const devUrls = new Set((await indexDocuments(true)).map((d) => d.url));

    for (const draft of drafts) {
      assert(!prodUrls.has(draft.url), `下書きが本番の索引に混ざっている: ${draft.url}`);
      assert(devUrls.has(draft.url), `下書きがdevの索引から漏れている: ${draft.url}`);
    }
  },
  INDEX_BUILD_TIMEOUT_MS,
);

test(
  "索引の本文から org 記法が取り除かれている",
  async () => {
    const documents = await indexDocuments(false);

    for (const doc of documents) {
      assert(!/^#\+\w+:/m.test(doc.body), `#+KEYWORD: が本文に残っている: ${doc.url}`);
      assert(!/#\+begin_src/i.test(doc.body), `src ブロックが本文に残っている: ${doc.url}`);
      assert(!/\[\[[^\]]*\]\[/.test(doc.body), `org リンク記法が本文に残っている: ${doc.url}`);
      assert(!doc.body.includes("\u200b"), `ゼロ幅スペースが本文に残っている: ${doc.url}`);
    }
  },
  INDEX_BUILD_TIMEOUT_MS,
);

test(
  "タイトルの語で該当記事が最上位に来る",
  async () => {
    const indexJson = await searchIndexJson(false);
    const results = napi.searchIndex(indexJson, "ast-grep", {
      limit: SEARCH_RUNTIME_OPTIONS.limit,
      prefix: SEARCH_RUNTIME_OPTIONS.prefix,
      fuzzy: SEARCH_RUNTIME_OPTIONS.fuzzy,
    });

    assert(results.length > 0, "ast-grep で1件以上ヒットすべき");
    assertEquals(results[0].url, "/blog/2026-04-02-search-gleam-source-code-with-ast-grep/");
  },
  INDEX_BUILD_TIMEOUT_MS,
);

test("検索ランタイムは索引URLを参照する素のESMである", () => {
  const runtime = buildSearchRuntime();

  assertStringIncludes(runtime, `fetch("${SEARCH_INDEX_URL}")`);
  assertStringIncludes(runtime, "export async function search(");
  assertStringIncludes(runtime, `"limit":${SEARCH_RUNTIME_OPTIONS.limit}`);
});
