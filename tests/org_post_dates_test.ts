import { test } from "vite-plus/test";
import { assertEquals } from "./_asserts.ts";
import { isValid, parse } from "date-fns";
import { readFile } from "node:fs/promises";
import { loadPosts } from "../ssg/posts.ts";

/**
 * 公開記事の日付検査 (`#+DATE: [YYYY-MM-DD DOW]`)。
 *
 * URL はファイル名から、表示・並び順・feed の日付は `#+DATE:` から決まる。
 * 両者がズレると「12-01 のURLの記事が 12-30 の記事として並ぶ」状態になるので、
 * 実際に公開される Post (`loadPosts()`) の URL と pubDate を突き合わせる。
 *
 * 併せて `#+DATE:` の書き方も検査する:
 *
 * - 恰好1つあること。org のキーワードは最初の出現が採用されるため、過去稿の
 *   貼り残しがあると公開日が静かにズレる
 * - `[YYYY-MM-DD DOW]` の形式で、実在する日付であること
 * - 曜日が日付と一致すること。org が自動で入れる値だが、日付だけ書き換えると
 *   org 上の曜日と公開日が別の日を指す
 */

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DATE_KEYWORD_RE = /^#\+DATE:[ \t]*(.*)$/gm;
const TIMESTAMP_RE = /^\[(\d{4})-(\d{2})-(\d{2}) ([A-Za-z]+)\]$/;
const ref = new Date();

/** `MMM d yyyy` / `YYYY-MM-DD` のどちらを渡しても日付の比較に使うミリ秒にする。 */
function ms(source: string, format: string, label: string): number {
  const parsed = parse(source, format, ref);
  assertEquals(isValid(parsed), true, `${label} を日付として解析できない: "${source}"`);
  return parsed.getTime();
}

test("公開記事のURLの日付と #+DATE が一致している", async () => {
  const posts = await loadPosts(true); // 下書きも公開前に検査する
  assertEquals(posts.length > 0, true, "記事が1件も無い (検査対象が空)");

  for (const post of posts) {
    const urlDate = ms(post.stem.slice(0, 10), "yyyy-MM-dd", `${post.relFile} のファイル名`);
    const declared = ms(post.pubDateRaw, "MMM d yyyy", `${post.relFile} の #+DATE`);
    assertEquals(
      declared,
      urlDate,
      `slug date and #+DATE does not match. Please check keyword and slug at ${post.relFile} (#+DATE=${post.pubDateRaw})`,
    );
    assertEquals(
      Number.isFinite(post.pubDateMs),
      true,
      `並び順に使う pubDateMs が NaN: ${post.relFile} (#+DATE=${post.pubDateRaw})`,
    );
  }
});

test("#+DATE は1つだけ書かれ、[YYYY-MM-DD DOW] の曜日が日付と一致している", async () => {
  const posts = await loadPosts(true);

  for (const post of posts) {
    const source = await readFile(post.file, "utf8");
    const keywords = [...source.matchAll(DATE_KEYWORD_RE)];
    assertEquals(
      keywords.length,
      1,
      `#+DATE: は恰好1つ書くこと (最初の出現だけが効く): ${post.relFile}`,
    );

    const written = keywords[0][1].trim();
    const parts = TIMESTAMP_RE.exec(written);
    assertEquals(
      parts !== null,
      true,
      `#+DATE: は [YYYY-MM-DD DOW] の形式 (今日なら [2026-12-30 Wed]) で書くこと。実際: "${written}" at ${post.relFile}`,
    );
    if (!parts) continue;

    const [year, month, day] = [parts[1], parts[2], parts[3]].map(Number);
    // Date.UTC はあふれた日を翌月へ繰り上げるので、往復して実在を確認する。
    const date = new Date(Date.UTC(year, month - 1, day));
    assertEquals(
      [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()],
      [year, month, day],
      `#+DATE: が実在しない日付 ${written} at ${post.relFile}`,
    );
    assertEquals(
      parts[4],
      WEEKDAY_NAMES[date.getUTCDay()],
      `#+DATE: の曜日が日付と一致しない ${written} at ${post.relFile}`,
    );
  }
});
