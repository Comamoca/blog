import { test } from "vite-plus/test";
import { renderToString } from "@ox-content/vite-plugin";
import { assert, assertEquals, assertStringIncludes } from "./_asserts.ts";
import { adjacentDiaries } from "../ssg/diary-nav.ts";
import { loadPosts, type Post } from "../ssg/posts.ts";
import DiaryNav from "../src/_components/DiaryNav.tsx";
import PostLayout from "../src/_includes/layouts/post.tsx";

function post(stem: string): Post {
  return { stem, url: `/blog/${stem}/`, isDiary: stem.includes("-diary") } as Post;
}

const d1 = post("2025-09-26-diary");
const d2 = post("2025-09-27-diary");
const d3 = post("2025-10-09-diary");
// 日付が d2 と d3 の間にある通常記事
const article = post("2025-10-01-hello");

function stems(posts: Post[], stem: string): [string | null, string | null] {
  const { previous, next } = adjacentDiaries(posts, stem);
  return [previous?.stem ?? null, next?.stem ?? null];
}

test("adjacentDiaries: 日付が飛んでいても実在する前後の日報を選ぶ", () => {
  assertEquals(stems([d1, d2, d3], d2.stem), [d1.stem, d3.stem]);
});

test("adjacentDiaries: 先頭は previous、末尾は next が null", () => {
  assertEquals(stems([d1, d2, d3], d1.stem), [null, d2.stem]);
  assertEquals(stems([d1, d2, d3], d3.stem), [d2.stem, null]);
  assertEquals(stems([d1], d1.stem), [null, null]);
});

test("adjacentDiaries: 日報以外は対象にしない", () => {
  assertEquals(stems([d2, article, d3], d2.stem), [null, d3.stem]);
  assertEquals(stems([d2, article, d3], article.stem), [null, null]);
});

test("adjacentDiaries: 存在しない stem は null", () => {
  assertEquals(stems([d1, d2], "2030-01-01-diary"), [null, null]);
});

test("adjacentDiaries: 入力順に依存せず、入力を変更しない", () => {
  const input = [d3, d1, d2];
  assertEquals(stems(input, d2.stem), [d1.stem, d3.stem]);
  assertEquals(input, [d3, d1, d2]);
});

test("adjacentDiaries: 実データの全日報で前後関係が正しい", async () => {
  const posts = await loadPosts(false);
  const diaries = posts.filter((p) => p.isDiary);
  assert(diaries.length > 1);
  const urls = new Set(posts.map((p) => p.url));
  let heads = 0;
  for (const diary of diaries) {
    const { previous, next } = adjacentDiaries(posts, diary.stem);
    if (!previous) heads++;
    for (const other of [previous, next]) {
      if (!other) continue;
      assert(urls.has(other.url), other.url);
      assert(other.stem !== "2024-10-18-diary", "下書きを指さない");
    }
    if (next) {
      assert(next.stem > diary.stem);
      assertEquals(adjacentDiaries(posts, next.stem).previous?.stem, diary.stem);
    }
  }
  assertEquals(heads, 1);
});

function render(previous: Post | null, next: Post | null): string {
  return renderToString(DiaryNav({ previous, next }) as any);
}

test("DiaryNav: 前後を日付ラベル付きでこの順に出す", () => {
  const html = render(d2, d3);
  assertStringIncludes(html, 'aria-label="前後の日報"');
  assert(/href="\/blog\/2025-09-27-diary\/"[^>]*>← 2025年9月27日</.test(html), html);
  assert(/href="\/blog\/2025-10-09-diary\/"[^>]*>2025年10月9日 →</.test(html), html);
  assert(html.indexOf("←") < html.indexOf("→"), html);
});

test("DiaryNav: 片方だけならある方だけを出し、両方なければ何も出さない", () => {
  const onlyPrevious = render(d2, null);
  assertStringIncludes(onlyPrevious, "←");
  assert(!onlyPrevious.includes("→"), onlyPrevious);
  const onlyNext = render(null, d3);
  assertStringIncludes(onlyNext, "→");
  assert(!onlyNext.includes("←"), onlyNext);
  // 片方だけでも次は右側に寄せる
  assertStringIncludes(onlyNext, "ml-auto");
  assertEquals(render(null, null), "");
});

test("PostLayout: diaryNav を </article> の直後に描画し、未指定なら出さない", () => {
  const base = { title: "t", pubDate: "", emoji: "📝", children: "body" };
  const html = renderToString(PostLayout({ ...base, diaryNav: { previous: d2, next: d3 } }) as any);
  assert(/<\/article>\s*<nav aria-label="前後の日報"/.test(html), "article の直後に nav");
  assert(!renderToString(PostLayout(base) as any).includes("前後の日報"));
});
