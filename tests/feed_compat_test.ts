import { test } from "vite-plus/test";
import { assert, assertEquals } from "./_asserts.ts";
import { join } from "node:path";
import { readFile, stat } from "node:fs/promises";

/**
 * フィード互換性回帰テスト。
 *
 * tests/fixtures/feed.{xml,json} はフィード生成 (ssg/feed.ts) の
 * 参照出力。比較対象は title / link / pubDate (RSS) と id / title /
 * date_published (JSON Feed) に限定する。content:encoded / content_html の
 * 本文形式は design.md の設計決定ログのとおり別途方針のため対象外。
 *
 * 出力先は BUILD_OUTPUT_DIR 環境変数で切り替える (デフォルト: dist)。
 *
 * fixture取得後に追加された記事があると、現在のフィードの先頭はfixtureより
 * 進む (10件上限なので古い順に押し出される)。そのため件数の完全一致では
 * なく、共通する最古の記事で位置を合わせ、両者に残っている範囲だけを
 * 比較する。
 *
 * 記事が増え続けるとfixtureの10件が完全に押し出され、比較区間が消滅する。
 * その場合はこのテストが「fixtureを更新して」というメッセージで落ちるので、
 * `dist/api/feed.{xml,json}` を `tests/fixtures/` へコピーして更新する。
 * 押し出しで比較区間が短くなるほど検証力は下がるが、完全消滅を黙って
 * passさせないため、この運用にしている。
 */

const OUTPUT_DIR = process.env.BUILD_OUTPUT_DIR ?? "dist";

async function fileExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

type RssItem = { title: string; link: string; pubDate: string };

function parseRssItems(xml: string): RssItem[] {
  const items: RssItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = m[1];
    const title = body.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() ?? "";
    const link = body.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() ?? "";
    const pubDate = body.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]?.trim() ?? "";
    items.push({ title, link, pubDate });
  }
  return items;
}

/**
 * fixture と actual の位置合わせに使う共通itemを探す。
 *
 * fixture先頭がactualに残っている間はそれを使う (比較区間が最長になる)。
 * 押し出された後は、fixture側でactualに現れる最古 (index最小) のitemに
 * 衰っていく。つまり、押し出しが進むほど比較区間は短くなる。
 * 完全に押し出されたら比較できる区間が無くなるので、fixture更新を促す
 * エラーで落とす。黙ってpassさせない。
 */
function pickAnchor<T, U>(
  actual: U[],
  expected: T[],
  idOf: (item: T | U) => string,
): { expected: number; actual: number } {
  const actualIds = new Set(actual.map(idOf));

  if (actualIds.has(idOf(expected[0]))) {
    const a = actual.findIndex((x) => idOf(x) === idOf(expected[0]));
    return { expected: 0, actual: a };
  }

  const e = expected.findIndex((item) => actualIds.has(idOf(item)));
  assert(
    e >= 0,
    `スナップショットの全itemが現在のフィードから押し出された。` +
      `fixture (tests/fixtures/feed.{xml,json}) を更新して比較区間を回復すること ` +
      `(先頭は ${idOf(expected[0])})`,
  );
  const a = actual.findIndex((x) => idOf(x) === idOf(expected[e]));
  return { expected: e, actual: a };
}

test.skipIf(!(await fileExists(join(OUTPUT_DIR, "api", "feed.xml"))))(
  "フィード互換性: RSS item の title/link/pubDate が移行前と一致する",
  async () => {
    const expected = parseRssItems(await readFile(join("tests", "fixtures", "feed.xml"), "utf-8"));
    const actual = parseRssItems(await readFile(join(OUTPUT_DIR, "api", "feed.xml"), "utf-8"));

    assertEquals(actual.length, expected.length, "item件数が一致しない");

    // スナップショット先頭がまだ現在のフィードに残っているなら、それを比較
    // 起点にする (従来どおり最も厳しい比較)。押し出されていたら、スナップ
    // ショット側で現在のフィードに残る最古の記事を起点にする。それも無けれ
    // ば比較できる区間が消滅しているので、fixture更新を促して失敗させる。
    const anchor = pickAnchor(actual, expected, (x) => x.link);

    // anchor.actual は「現在のフィード側で起点itemが何番目か」、
    // anchor.expected は「スナップショット側で起点itemが何番目か」。
    // 両者が同じ並びなら expected[i] は actual[i - anchor.expected + anchor.actual]
    // に対応する。
    for (
      let i = anchor.expected;
      i - anchor.expected + anchor.actual < actual.length && i < expected.length;
      i++
    ) {
      assertEquals(
        actual[i - anchor.expected + anchor.actual],
        expected[i],
        `item[${i}] (${expected[i].title}) が一致しない`,
      );
    }
  },
);

test.skipIf(!(await fileExists(join(OUTPUT_DIR, "api", "feed.json"))))(
  "フィード互換性: JSON Feed の id/title/date_published が移行前と一致する",
  async () => {
    const expected = JSON.parse(await readFile(join("tests", "fixtures", "feed.json"), "utf-8"));
    const actual = JSON.parse(await readFile(join(OUTPUT_DIR, "api", "feed.json"), "utf-8"));

    assertEquals(actual.items.length, expected.items.length, "item件数が一致しない");

    // RSS側と同じ位置合わせ。スナップショット先頭が押し出されたら、
    // expected側でactualに残る最古itemを起点にする。
    const anchor = pickAnchor(actual.items, expected.items, (x: { id: string }) => x.id);

    for (
      let i = anchor.expected;
      i - anchor.expected + anchor.actual < actual.items.length && i < expected.items.length;
      i++
    ) {
      const e = expected.items[i];
      const a = actual.items[i - anchor.expected + anchor.actual];
      assertEquals(
        { id: a.id, title: a.title, date_published: a.date_published },
        { id: e.id, title: e.title, date_published: e.date_published },
        `items[${i}] (${e.title}) が一致しない`,
      );
    }
  },
);
