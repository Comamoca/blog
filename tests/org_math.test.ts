import { test, vi } from "vite-plus/test";
import { assert, assertEquals, assertStringIncludes } from "./_asserts.ts";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

process.env.DISABLE_LINKCARD = "1";

const { renderOrg } = await import("../ssg/org.ts");
const { htmlToMarkdown } = await import("../ssg/markdown.ts");

const render = async (source: string) => (await renderOrg(source, "test.org")).html;
const count = (html: string, needle: string) => html.split(needle).length - 1;

for (const source of [String.raw`\(a^2\)`, "$a^2$"]) {
  test(`数式: ${source} は文中の数式になる`, async () => {
    const html = await render(`前 ${source} 後`);
    assertStringIncludes(html, 'class="katex"');
    assertStringIncludes(html, '<annotation encoding="application/x-tex">a^2</annotation>');
    assert(!html.includes("katex-display"), "別行立てにしないこと");
    assert(/<p>前 [\s\S]* 後\s*<\/p>/.test(html), "前後の文と同じ段落に残ること");
  });
}

for (const source of [
  String.raw`\[a^2\]`,
  "$$a^2$$",
  "\\begin{align}\na &= b \\\\\nc &= d\n\\end{align}",
]) {
  test(`数式: ${JSON.stringify(source)} は別行立ての数式になる`, async () => {
    const html = await render(source);
    assertEquals(count(html, 'class="katex-display"'), 1);
    assert(!html.includes("katex-error"), "エラーにならないこと");
  });
}

test("数式: 区切りの無いマクロ・金額・コードは数式にしない", async () => {
  const html = await render(
    String.raw`\unknown と $5 と $10 と =\(x\)=` +
      "\n\n#+begin_src tex\n\\[ x \\]\n$y$\n#+end_src\n",
  );
  assert(!html.includes("katex"), "KaTeXの出力を含まないこと");
  assertStringIncludes(html, String.raw`\unknown と $5 と $10`);
});

test("数式: 構文エラーは記事を落とさず、ファイル名つきで警告する", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const html = await render(String.raw`前 \(\frac{1\) 後`);
    assertStringIncludes(html, "katex-error");
    assertStringIncludes(html, "後");
    assertEquals(warn.mock.calls.length, 1);
    assertStringIncludes(String(warn.mock.calls[0][0]), "test.org");
  } finally {
    warn.mockRestore();
  }
});

test("数式: フィード用はCSS不要のMathMLだけを出す", async () => {
  const { html } = await renderOrg(String.raw`\(a^2\)`, "test.org", { math: "mathml" });
  assertStringIncludes(html, "<math");
  assert(!html.includes("katex-html"), "CSS前提のHTMLを含まないこと");
});

test("数式: Markdown版はTeXソースへ戻す", async () => {
  const html = await render(
    String.raw`前 \(a_1 * b_2\) 後` + "\n\n" + String.raw`\[\frac{a}{b}\]` + "\n\n- 項目 $c_1$",
  );
  const md = await htmlToMarkdown(`<html><body><main>${html}</main></body></html>`);
  assertEquals(md.trim(), "前 $a_1 * b_2$ 後\n\n$$\n\\frac{a}{b}\n$$\n\n- 項目 $c_1$");
});

const OUTPUT_DIR = process.env.BUILD_OUTPUT_DIR ?? "dist";
const built = await stat(join(OUTPUT_DIR, "blog")).catch(() => null);

test.skipIf(!built)("数式: ビルド出力の記事に構文エラーの数式が無い", async () => {
  const broken: string[] = [];
  for (const entry of await readdir(join(OUTPUT_DIR, "blog"), { recursive: true })) {
    if (!entry.endsWith(".html")) continue;
    const html = await readFile(join(OUTPUT_DIR, "blog", entry), "utf8");
    if (html.includes('class="katex-error"')) broken.push(entry);
  }
  assertEquals(broken, []);
});
