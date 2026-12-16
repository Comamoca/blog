/**
 * ox-content (Rust核) のBM25検索の索引生成とクライアントランタイム生成。
 *
 * ox-content本体の検索プラグイン (`oxContent()` 内の `ox-content:search`) は
 * `buildSearchIndexFromDirectory()` でソースディレクトリを走査するが、これは
 * **Markdown専用** (`isMarkdownFilePath` / `DEFAULT_MARKDOWN_EXTENSIONS`) で、
 * org記事しか無いこのブログでは索引が空になる。`extensions` に `.org` を
 * 足すとルーティングやcollectionsまで巻き込むため、プラグインの検索機能
 * (`vite.config.ts` の `search: false`) は切ったままにし、索引だけ
 * `@ox-content/napi` の低レベルAPI (`buildSearchIndex(documents)`) に
 * 自前のドキュメントを渡して作る。スコアリング・スニペット生成・
 * クライアントランタイムはすべてox-content本体のものをそのまま使う。
 *
 * 文書の本文はorgソースから直接起こす (HTMLへレンダリングし直さない)。
 * 全記事をshikiまで通して再レンダリングするとビルド後段が重くなるうえ、
 * BM25の本文には整形済みHTMLが要らないため。
 */
import { createRequire } from "node:module";
import * as fs from "node:fs/promises";
import { loadPosts } from "./posts.ts";

/** 索引JSONの公開パス。生成されたランタイムがこのURLをfetchする。 */
export const SEARCH_INDEX_URL = "/search-index.json";

/** 検索ランタイム (BM25本体) の公開パス。UIスクリプトが動的importする。 */
export const SEARCH_RUNTIME_URL = "/search/ox-search.js";

/**
 * 検索ランタイムに埋め込むオプション (`JsSearchRuntimeOptions`)。
 *
 * - `limit`: モーダルに出す件数
 * - `prefix`: 最終トークンの前方一致 (英数のtypeahead用)。CJKは1文字ずつ
 *   トークン化されるため日本語のクエリにはほぼ効かない
 * - `fuzzy`: 編集距離マッチ。語彙全体を走査するので切る
 * - `hotkey`: ランタイム側は登録せず、UI側も使わないため空文字で明示的にopt out
 */
export const SEARCH_RUNTIME_OPTIONS = {
  enabled: true,
  limit: 20,
  prefix: true,
  fuzzy: false,
  placeholder: "記事を検索",
  hotkey: "",
} as const;

/** `JsSearchDocument` に渡す1記事ぶんの検索文書。 */
type SearchDocument = {
  id: string;
  title: string;
  url: string;
  body: string;
  headings: string[];
  code: string[];
};

type OxContentNapi = {
  buildSearchIndex(documents: SearchDocument[]): string;
  generateSearchModule(optionsJson: string, indexPath: string): string;
};

/**
 * @ox-content/napi はネイティブアドオン (CJS) のため `createRequire` で読む。
 * ox-content本体も同じ経路で読み込んでいる (`dist/napi.mjs`)。
 */
function napi(): OxContentNapi {
  return createRequire(import.meta.url)("@ox-content/napi") as OxContentNapi;
}

const KEYWORD_LINE_RE = /^#\+\w+:.*$/gm;
const DRAWER_RE = /^[ \t]*:(?:PROPERTIES|LOGBOOK)::?[\s\S]*?^[ \t]*:END:[ \t]*$/gim;
const BLOCK_RE = /^[ \t]*#\+begin_(\w+)[^\n]*\n([\s\S]*?)^[ \t]*#\+end_\1[ \t]*$/gim;
const HEADLINE_RE = /^\*+\s+(.*)$/gm;
const LINK_RE = /\[\[([^\]]*?)\](?:\[([\s\S]*?)\])?\]/g;
const FOOTNOTE_REF_RE = /\[fn:[^\]]*\]/g;
// org の強調マーカーは前後が空白か約物でなければ markup として成立しない。
// Emacs の org 自身が隣接時にゼロ幅スペース (U+200B) を挿んで成立させるため、
// 前後の文字クラスに U+200B を含める (`と​~;~​と` のような記述を取りこぼさない)。
const EMPHASIS_RE =
  /(^|[\s(（「『\u200b])[*/_=~+]([^\s*/_=~+][^*/_=~+]*?)[*/_=~+](?=[\s).,、。）」』!?:;\u200b]|$)/gm;

/** 見出し行からTODOキーワードと行末タグ (`:tag:`) を落として本文だけにする。 */
function headlineText(raw: string): string {
  return raw
    .replace(/^(?:TODO|DONE|WAIT|CANCELLED)\s+/, "")
    .replace(/\s+:[\w@#%:]+:\s*$/, "")
    .trim();
}

/**
 * org記法をBM25向けの素のテキストへ均す。
 *
 * 完全なorgパーサではない。リンクは説明文だけを残し、強調マーカー・脚注参照・
 * ドロワー・ブロック境界を落とす。スニペットにorg記法が漏れるのを防ぐのが
 * 主目的で、トークン化の結果はマーカーの有無にほぼ左右されない。
 */
function plainText(source: string): string {
  return source
    .replace(LINK_RE, (_m, target: string, desc?: string) => desc ?? target)
    .replace(FOOTNOTE_REF_RE, " ")
    .replace(EMPHASIS_RE, "$1$2")
    .replace(/\u200b/g, "")
    .replace(/^[ \t]*[-+*]\s+/gm, "")
    .replace(/^[ \t]*\d+[.)]\s+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** org記事1本を検索文書へ。 */
function toSearchDocument(
  stem: string,
  url: string,
  title: string,
  source: string,
): SearchDocument {
  const headings: string[] = [];
  for (const m of source.matchAll(HEADLINE_RE)) {
    const text = headlineText(m[1]);
    if (text.length > 0) headings.push(plainText(text));
  }

  const code: string[] = [];
  // src/example ブロックの中身はBody(×1.0)ではなくCode(×0.5)として扱う。
  // 併せて本文からは取り除き、コード片がスニペットに出ないようにする。
  const withoutBlocks = source.replace(BLOCK_RE, (_m, kind: string, content: string) => {
    if (/^(?:src|example|export)$/i.test(kind)) {
      code.push(content.trim());
      return "\n";
    }
    return `\n${content}\n`;
  });

  const body = plainText(
    withoutBlocks.replace(KEYWORD_LINE_RE, "").replace(DRAWER_RE, "").replace(HEADLINE_RE, "$1"),
  );

  return { id: `blog/${stem}`, title, url, body, headings, code };
}

/**
 * 全記事ぶんの検索文書を作り、ox-contentのBM25索引JSONへ直列化する。
 *
 * `includeDrafts` は `loadPosts()` と同じ意味。devサーバー (`vp dev`) では
 * 下書きも検索に出し、本番ビルドでは一切含めない。
 */
export async function buildBlogSearchIndex(includeDrafts: boolean): Promise<string> {
  const posts = await loadPosts(includeDrafts);
  const documents: SearchDocument[] = [];

  for (const post of posts) {
    const source = await fs.readFile(post.file, "utf8");
    documents.push(toSearchDocument(post.stem, post.url, post.title, source));
  }

  return napi().buildSearchIndex(documents);
}

/**
 * クライアント側の検索ランタイム (ES module) を生成する。
 *
 * 中身はox-contentが吐くBM25実装そのままで、`search(query, options)` /
 * `loadIndex()` をエクスポートし、初回呼び出しで `SEARCH_INDEX_URL` を
 * fetchする。素のESMなのでバンドルせず静的ファイルとして配信できる。
 */
export function buildSearchRuntime(): string {
  return napi().generateSearchModule(JSON.stringify(SEARCH_RUNTIME_OPTIONS), SEARCH_INDEX_URL);
}
