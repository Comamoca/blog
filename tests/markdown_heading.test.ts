import { test } from "vite-plus/test";
import { assert, assertStringIncludes } from "./_asserts.ts";
import { htmlToMarkdown } from "../ssg/markdown.ts";

process.env.DISABLE_LINKCARD = "1";
const { renderOrg } = await import("../ssg/org.ts");

test("Markdown 版の見出しは # が二重にならない", async () => {
  const { html } = await renderOrg("* 一段目\n\n** 二段目\n", "md.org", { headingAnchors: true });
  const md = await htmlToMarkdown(`<html><body><main>${html}</main></body></html>`);

  assertStringIncludes(md, "# 一段目\n");
  assertStringIncludes(md, "## 二段目\n");
  assert(!/^#+ .*#/m.test(md), md);
});
