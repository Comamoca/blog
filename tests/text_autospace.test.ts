import { test } from "vite-plus/test";
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "@ox-content/vite-plugin";
import { assert } from "./_asserts.ts";
import MainLayout from "../src/_includes/layouts/main.tsx";
import PostLayout from "../src/_includes/layouts/post.tsx";

const OUTPUT_DIR = process.env.BUILD_OUTPUT_DIR ?? "dist";
const outputReady = existsSync(OUTPUT_DIR) && statSync(OUTPUT_DIR).isDirectory();
const t = outputReady ? test : test.skip;

const bodyClasses = (html: string): string[] =>
  html.match(/<body\b[^>]*\sclass="([^"]*)"/)?.[1].split(/\s+/) ?? [];

test("main レイアウト: body に text-autospace-normal を付ける", () => {
  const html = renderToString(MainLayout({ title: "t", children: "本文" }) as any);
  assert(bodyClasses(html).includes("text-autospace-normal"), html);
});

test("post レイアウト: body に text-autospace-normal を付ける", () => {
  const html = renderToString(
    PostLayout({ title: "t", children: "本文", pubDate: "Jan 1 2027", emoji: "🎍" }) as any,
  );
  assert(bodyClasses(html).includes("text-autospace-normal"), html);
});

const builtCss = (): string =>
  globSync("**/*.css", { cwd: OUTPUT_DIR })
    .map((file) => readFileSync(join(OUTPUT_DIR, file), "utf-8"))
    .join("\n");

t("ビルド済みCSS: text-autospace-normal が normal を指定する", () => {
  assert(/\.text-autospace-normal\s*\{\s*text-autospace:\s*normal\b/.test(builtCss()));
});

t("ビルド済みCSS: pre と code は no-autospace になる", () => {
  const rules = builtCss().matchAll(/([^{}]+)\{[^{}]*text-autospace:\s*no-autospace\b/g);
  const selectors = [...rules].flatMap((m) => m[1].split(",").map((s) => s.trim()));
  assert(selectors.includes("pre"), selectors.join(" | "));
  assert(selectors.includes("code"), selectors.join(" | "));
});
