import { test } from "vite-plus/test";
import { assert, assertEquals, assertStringIncludes } from "./_asserts.ts";

// linkcard はネットワーク越しのOGP取得を伴うため、テストでは無効化して
// 裸URLが autolink のまま残ることを検証する (org.ts はモジュールロード時に
// DISABLE_LINKCARD を読むため、動的 import の前に設定する)。
process.env.DISABLE_LINKCARD = "1";

const { renderOrg } = await import("../ssg/org.ts");

// 脚注・#+begin_src・裸URL・テーブル・#+begin_export html を含む org 記事。
const FIXTURE = `#+TITLE: Test Post
#+DATE: [2025-10-09 Thu]

* Heading

Some text with a note.[fn:1]

#+begin_src ts
const x: number = 1;
#+end_src

https://example.com/

| a | b |
|---+---|
| 1 | 2 |

#+begin_export html
<div class="raw-box">raw</div>
#+end_export

[fn:1] This is the footnote body.
`;

test("org レンダリング: 脚注が remark-gfm 形状に正規化される", async () => {
  const { html } = await renderOrg(FIXTURE, "test.org");

  assertStringIncludes(
    html,
    `<a href="#fn.1" class="footref" id="fnr.1" role="doc-backlink">`,
    "本文の脚注参照が footref アンカーになること",
  );
  assertStringIncludes(
    html,
    `<section class="footnotes">`,
    "脚注セクションが section.footnotes になること",
  );
  assertStringIncludes(html, `<hr>`, "脚注セクションの見出しの代わりに水平線 (hr) が置かれること");
  assert(
    !html.includes(`id="footnote-label"`),
    "脚注セクションに footnote-label 見出しが残らないこと",
  );
  assertStringIncludes(html, `<li id="fn.1">`, '脚注定義が <li id="fn.N"> になること');
  assertStringIncludes(
    html,
    `data-footnote-backref`,
    "戻りリンクが data-footnote-backref 属性を持つこと",
  );
});

test("org レンダリング: コード・裸URL・テーブル・export html が変換される", async () => {
  const { html } = await renderOrg(FIXTURE, "test.org");

  assertStringIncludes(
    html,
    `<pre class="shiki`,
    "#+begin_src が Shiki ハイライトされた <pre> になること",
  );
  assertStringIncludes(
    html,
    `catppuccin-mocha`,
    "Shiki テーマ (catppuccin-mocha) が適用されること",
  );
  assertStringIncludes(
    html,
    `<a href="https://example.com/">https://example.com/</a>`,
    "裸URLが autolink されること (DISABLE_LINKCARD によりカード化されない)",
  );
  assertStringIncludes(
    html,
    `<table><thead><tr><th>a</th><th>b</th>`,
    "テーブルが <table> に変換されること",
  );
  assertStringIncludes(
    html,
    `<div class="raw-box">raw</div>`,
    "#+begin_export html の生HTMLが素通しされること",
  );
});

/** 脚注セクションの境界条件。 */
const fnWrap = (body: string) => `#+TITLE: T\n#+DATE: [2025-10-09 Thu]\n\n${body}\n`;

test("org レンダリング: 脚注なしでは脚注セクションが出ない", async () => {
  const { html } = await renderOrg(fnWrap("本文だけ。"), "test.org");

  assert(!html.includes(`class="footnotes"`), "脚注セクションが作られないこと");
  assert(!html.includes(`id="footnote-label"`), "footnote-label が無いこと");
});

test("org レンダリング: 複数脚注でも区切りの hr は1つだけ", async () => {
  const { html } = await renderOrg(
    fnWrap("A.[fn:1] B.[fn:2] C.[fn:3]\n\n[fn:1] one\n[fn:2] two\n[fn:3] three"),
    "test.org",
  );

  assertStringIncludes(html, `<section class="footnotes"><hr><ol>`, "hr の直後に ol が続くこと");
  assertEquals(
    (html.match(/<section class="footnotes"><hr>/g) ?? []).length,
    1,
    "脚注セクションの hr が1つだけであること",
  );
  for (const n of [1, 2, 3]) {
    assertStringIncludes(html, `<li id="fn.${n}">`, `fn.${n} があること`);
  }
});

test("org レンダリング: 本文の水平線と脚注の水平線が混同されない", async () => {
  // org の水平線は5個以上のダッシュ (4個は段落になる)
  const { html } = await renderOrg(
    fnWrap("前段\n\n-----\n\n中段。[fn:1]\n\n[fn:1] note"),
    "test.org",
  );

  assertEquals(
    (html.match(/<hr>/g) ?? []).length,
    2,
    "本文の hr と脚注セクションの hr の計2個であること",
  );
  assertStringIncludes(
    html,
    `<section class="footnotes"><hr><ol>`,
    "脚注側の hr が_section 内_にあること",
  );
});

test("org レンダリング: 脚注セクション内に見出し要素が残らない", async () => {
  const { html } = await renderOrg(fnWrap("A.[fn:1]\n\n[fn:1] one"), "test.org");

  const section = html.slice(html.indexOf(`<section class="footnotes">`));
  assert(!/<h[1-6][\s>]/.test(section), "脚注セクション内に見出し要素が無いこと");
  assertStringIncludes(html, `data-footnote-backref`, "戻りリンクがあること");
  assertStringIncludes(html, `↩︎`, "戻りリンクの記号が ↩︎ になること");
});

test("org レンダリング: 画像の #+attr_html が画像側にだけ付く", async () => {
  const { html } = await renderOrg(
    fnWrap(`#+attr_html: :width 450\n[[file:../img/a.png]]`),
    "test.org",
  );

  assertStringIncludes(html, `<img width="450"`, "#+attr_html の width が img に付くこと");
  assert(!html.includes(`<p width`), "段落側に width が残らないこと");
});

test("org レンダリング: 中央寄せブロック内の画像属性も画像側に付く", async () => {
  const { html } = await renderOrg(
    fnWrap(`#+begin_center\n#+attr_html: :width 450\n[[file:../img/a.png]]\n#+end_center`),
    "test.org",
  );

  assertStringIncludes(
    html,
    `<div class="center"><img width="450"`,
    "div.center の中で画像にだけ width が付くこと",
  );
  assert(!/<p width/.test(html), "段落側に width が残らないこと");
  assertStringIncludes(html, `</div>`, "中央寄せの div が閉じていること");
});

// uniorg-parse は section を切り出す段階で見出しらしき行をブロックより先に
// 走査するため、囲っている見出しより浅いレベルの `**` がブロック内にあると
// `#+begin_src` ごと消える。escapeHeadlinesInBlocks がこれを吸収する。
test("org レンダリング: ブロック内の見出しらしき行でコードブロックが壊れない", async () => {
  const { html } = await renderOrg(
    fnWrap(
      `*** 深い見出し\n#+begin_src org\n#+BEGIN: om-dash-github :repo "a/b"\n** TODO pull requests (a/b)\n| state | no. |\n|-------+-----|\n| OPEN  | #1  |\n#+END:\n#+end_src`,
    ),
    "test.org",
  );

  assert(
    /<pre class="shiki[\s\S]*?\*\* TODO pull requests \(a\/b\)[\s\S]*?<\/pre>/.test(html),
    "`** TODO` 行がハイライト済みコードブロックの中に収まること",
  );
  assert(
    !/<h[1-6][^>]*>[^<]*TODO pull requests/.test(html),
    "ブロック内の `**` が見出しとして漏れないこと",
  );
  assert(!html.includes("<table"), "ブロック内のテーブルが org のテーブルとして解釈されないこと");
  assert(!html.includes(",**"), "エスケープ用のカンマが出力に残らないこと");
});

test("org レンダリング: ブロック外の見出しはそのまま見出しになる", async () => {
  const { html } = await renderOrg(
    fnWrap(`#+begin_src ts\nconst x = 1;\n#+end_src\n\n** 見出し\n\n本文。`),
    "test.org",
  );

  assert(/<h\d[^>]*>[\s\S]*?見出し/.test(html), "ブロックの外の `**` は見出しのままであること");
  assert(!html.includes(",**"), "ブロック外の行にカンマが付かないこと");
});

// shiki の org 文法はテーブルのルールを持たないため、ssg/highlight.ts で
// 行頭 `|` の行を拾うルールを注入している。
test("org レンダリング: org ブロック内のテーブルがハイライトされる", async () => {
  const { html } = await renderOrg(
    fnWrap(`#+begin_src org\n| state | no. |\n|-------+-----|\n| OPEN  | #1  |\n#+end_src`),
    "test.org",
  );

  const block = html.slice(html.lastIndexOf("<pre", html.indexOf("state")), html.indexOf("</pre>"));
  for (const row of ["| state | no. |", "|-------+-----|"]) {
    const line = block.split("\n").find((l) => l.includes(row));
    assert(line !== undefined, `テーブル行 ${row} が出力に含まれること`);
    assertStringIncludes(line, "#89B4FA", `テーブル行 ${row} に色が付くこと`);
  }
});

test("org レンダリング: 他言語のハイライトはテーマ差し替えの影響を受けない", async () => {
  const { html } = await renderOrg(
    fnWrap("#+begin_src ts\nconst x: number = 1;\n#+end_src"),
    "test.org",
  );

  assertStringIncludes(html, `<pre class="shiki`, "ts ブロックがハイライトされること");
  assert(/color:#CBA6F7/i.test(html), "catppuccin-mocha のキーワード色が出ること");
});

const HEADINGS = `#+TITLE: Headings

* はじめに

** 同じ見出し

** 同じ見出し

*** 三段目[fn:1]

[fn:1] 見出しの脚注。
`;

const anchorsOf = (html: string) => [
  ...html.matchAll(
    /<h([1-6]) id="([^"]*)"><a class="heading-anchor" aria-label="([^"]*)" href="#([^"]*)">(#+)<\/a>/g,
  ),
];

test("見出しアンカー: レベル分の # と自身の id へのリンクが先頭に付く", async () => {
  const { html } = await renderOrg(HEADINGS, "headings.org", { headingAnchors: true });
  const anchors = anchorsOf(html);

  assertEquals(
    anchors.map((m) => m[5]),
    ["#", "##", "##", "###"],
  );
  for (const [, level, id, , href, marker] of anchors) {
    assertEquals(marker.length, Number(level));
    assertEquals(href, id);
  }
  assertEquals(anchors[0][2], "はじめに", "日本語見出しの id に # が混ざらないこと");
  assertEquals(anchors[0][3], "「はじめに」へのリンク");
  assertEquals(anchors[3][3], "「三段目」へのリンク", "脚注番号は読み上げラベルに含めない");
  assertEquals(new Set(anchors.map((m) => m[2])).size, anchors.length, "id が重複しないこと");
});

test("見出しアンカー: 見出し内の脚注参照と脚注セクションが壊れない", async () => {
  const { html } = await renderOrg(HEADINGS, "headings.org", { headingAnchors: true });

  assertStringIncludes(html, `href="#fn.1" class="footref"`);
  assertStringIncludes(html, `<section class="footnotes">`);
  assert(!html.includes("Footnotes:"), "脚注セクションに見出しが出ないこと");
});

test("見出しアンカー: option なしでは id もアンカーも付かない", async () => {
  const { html } = await renderOrg(HEADINGS, "headings.org");

  assertStringIncludes(html, "<h1>はじめに</h1>");
  assert(!html.includes("heading-anchor"));
  assert(!/<h[1-6] id=/.test(html));
});
