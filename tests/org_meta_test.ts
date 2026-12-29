import { test } from "vite-plus/test";
import { assertEquals } from "./_asserts.ts";
import { extractOrgMeta } from "../ssg/org-meta.ts";

/**
 * org キーワード抽出の単体テスト (純粋関数)。
 */

const ORG = `#+TITLE: Test Title
#+DESCRIPTION: Test description
#+DATE: [2025-10-09 Thu]
#+FILETAGS: :foo:bar:
#+EMOJI: 🦊
#+DRAFT: false

* Section

本文。
`;

test("extractOrgMeta: キーワードを Post 互換の形で抽出する", () => {
  const meta = extractOrgMeta(ORG, "2025-10-09-test");
  assertEquals(meta.title, "Test Title");
  assertEquals(meta.description, "Test description");
  assertEquals(meta.pubDate, "Oct 9 2025");
  assertEquals(meta.tags, ["foo", "bar"]);
  assertEquals(meta.emoji, "🦊");
  assertEquals(meta.draft, false);
});

test("extractOrgMeta: #+DATE 欠落時はファイル名先頭10文字にフォールバック", () => {
  const meta = extractOrgMeta("#+TITLE: x\n", "2024-03-15-foo");
  assertEquals(meta.pubDate, "Mar 15 2024");
  assertEquals(meta.title, "x");
  assertEquals(meta.emoji, "🦊");
  assertEquals(meta.tags, []);
  assertEquals(meta.description, "");
});

test("extractOrgMeta: #+DATE は曜日を捨てて MMM d yyyy に正規化する", () => {
  // `[2026-12-30 Wed]` と `<2026-12-30 Wed>` のどちらでも同じ結果になる。
  const expected = "Dec 30 2026";
  assertEquals(extractOrgMeta("#+DATE: [2026-12-30 Wed]\n", "x").pubDate, expected);
  assertEquals(extractOrgMeta("#+DATE: <2026-12-30 Wed>\n", "x").pubDate, expected);
  assertEquals(extractOrgMeta("#+DATE: [2026-12-30]\n", "x").pubDate, expected);
});

test("extractOrgMeta: #+DATE のタイムスタンプ修飾子 (-- / 時刻 / 繰り返し) を無視する", () => {
  assertEquals(extractOrgMeta("#+DATE: [2026-01-05 Mon 09:00]\n", "x").pubDate, "Jan 5 2026");
  assertEquals(
    extractOrgMeta("#+DATE: [2026-01-05 Mon]--[2026-01-07 Wed]\n", "x").pubDate,
    "Jan 5 2026",
  );
  assertEquals(extractOrgMeta("#+DATE: [2026-01-05 Mon +1w]\n", "x").pubDate, "Jan 5 2026");
});

test("extractOrgMeta: #+DATE が2つあると最初の出現が効く", () => {
  // org のキーワード仕様どおり。貼り残しで公開日が黙ってズレるため、
  // 実記事に重複が無いことは tests/org_post_dates_test.ts が検査する。
  const meta = extractOrgMeta(
    "#+DATE: [2026-12-30 Wed]\n#+DATE: [2026-12-01 Tue]\n",
    "2026-12-01-x",
  );
  assertEquals(meta.pubDate, "Dec 30 2026");
});

test("extractOrgMeta: 不正な月・日付らしからぬ #+DATE は空文字になる", () => {
  assertEquals(extractOrgMeta("#+DATE: [2026-13-01 Thu]\n", "2026-01-01-x").pubDate, "");
  assertEquals(extractOrgMeta("#+DATE: sometime\n", "2026-01-01-x").pubDate, "");
});

test("extractOrgMeta: title 欠落時は stem にフォールバック", () => {
  const meta = extractOrgMeta("#+EMOJI: 🐈\n", "2024-01-01-slug");
  assertEquals(meta.title, "2024-01-01-slug");
  assertEquals(meta.emoji, "🐈");
});

test("extractOrgMeta: #+DRAFT: true で draft になる", () => {
  const meta = extractOrgMeta("#+DRAFT: true\n", "2024-01-01-slug");
  assertEquals(meta.draft, true);
});

test("extractOrgMeta: 空タグ・タグ無しは空配列", () => {
  assertEquals(extractOrgMeta("#+FILETAGS:\n", "2024-01-01-x").tags, []);
  assertEquals(extractOrgMeta("#+TITLE: x\n", "2024-01-01-x").tags, []);
});

test("extractOrgMeta: 先頭以外は大文字小文字を問わず最初の出現を優先", () => {
  const meta = extractOrgMeta("#+TITLE: first\n#+TITLE: second\n", "2024-01-01-x");
  assertEquals(meta.title, "first");
});
