/**
 * Shiki ハイライタ生成と rehype ラッパーを markdown / org の両パイプラインで
 * 共有するためのモジュール。テーマ (catppuccin-mocha)・言語リスト・
 * `inline: "tailing-curly-colon"` は現状維持。
 */
import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import { bundledLanguages, bundledThemes, createHighlighter } from "shiki";
import type { LanguageRegistration, ThemeRegistration } from "shiki";

/** org テーブル行に付ける独自スコープ (catppuccin-mocha には無いので色も足す)。 */
const ORG_TABLE_SCOPE = "markup.table.org";
const ORG_TABLE_PUNCTUATION_SCOPE = "punctuation.definition.table.org";

/**
 * shiki の org 文法 (`source.org`) はテーブルのルールを一切持たないため、
 * `| a | b |` の行が素の前景色のまま出てハイライトされない。行頭の `|` から
 * 行末までを 1 領域として拾うルールを注入し、Emacs の `org-table` 相当の色を
 * 当てる。領域内には元の `#common` を含めるので、セル内のリンクなどは従来の
 * 色付けが残る。
 */
function withOrgTableRule(lang: LanguageRegistration): LanguageRegistration {
  const tableRule = {
    begin: "^\\s*(?=\\|)",
    end: "$",
    name: ORG_TABLE_SCOPE,
    patterns: [
      // 区切り行 (`|---+---|`) の罫線部分。`|` 直後に限定しているので、
      // セル本文中のハイフン (`nix-quick-install-action` など) は拾わない。
      { match: "\\|[-+]+", name: ORG_TABLE_PUNCTUATION_SCOPE },
      { match: "\\|", name: ORG_TABLE_PUNCTUATION_SCOPE },
      { include: "#common" },
    ],
  };

  // 見出し (`^\s*\*+\s+`) のルールより後、`#common` より前に挿す。
  const patterns = [...(lang.patterns ?? [])];
  const commonAt = patterns.findIndex((p) => (p as { include?: string }).include === "#common");
  patterns.splice(commonAt === -1 ? patterns.length : commonAt, 0, tableRule);

  return { ...lang, patterns } as LanguageRegistration;
}

/** org 文法だけ差し替えた、shiki の org バンドル (埋め込み言語ごと)。 */
async function orgLanguages(): Promise<LanguageRegistration[]> {
  const bundle = (await bundledLanguages.org()).default as unknown as LanguageRegistration[];
  return bundle.map((lang) => (lang.scopeName === "source.org" ? withOrgTableRule(lang) : lang));
}

/** 注入した org テーブルのスコープに色を足した catppuccin-mocha。 */
async function catppuccinMochaWithOrgTable(): Promise<ThemeRegistration> {
  const theme = structuredClone(
    (await bundledThemes["catppuccin-mocha"]()).default as unknown as ThemeRegistration,
  );
  theme.tokenColors = [
    ...(theme.tokenColors ?? []),
    {
      scope: [ORG_TABLE_SCOPE, ORG_TABLE_PUNCTUATION_SCOPE],
      // catppuccin の blue。Emacs 側の org-table と同じ系統の色に合わせる。
      settings: { foreground: "#89b4fa" },
    },
  ];
  return theme;
}

const highlighter = await createHighlighter({
  themes: [await catppuccinMochaWithOrgTable()],
  langs: [
    "v",
    "js",
    "ts",
    "nix",
    "py",
    "sh",
    "lua",
    "html",
    "viml",
    "rust",
    "lisp",
    "yaml",
    "scala",
    "elisp",
    "gleam",
    "clojure",
    "ssh-config",
    await orgLanguages(),
  ],
});

type ShikiOptions = Parameters<typeof rehypeShikiFromHighlighter>[1];

/**
 * unified の rehype プラグインとして使える、ハイライタを閉じ込めたラッパー。
 * `@shikijs/rehype/core` は (highlighter, options) => transformer を返す関数なので
 * そのままこの highlighter を束縛して返す。
 */
export function shiki(opts: ShikiOptions) {
  return rehypeShikiFromHighlighter(highlighter, opts);
}

export const SHIKI_OPTIONS: ShikiOptions = {
  themes: { light: "catppuccin-mocha", dark: "catppuccin-mocha" },
  inline: "tailing-curly-colon",
  // 既定の 500ms 制限だと、文法の初回 JIT が重い行 (elisp など) で
  // vscode-textmate が行の途中で打ち切り、残りを打ち切り時点のスコープ色で
  // 出力する。負荷次第で同じ入力から別の HTML が出るため無制限にする。
  // 実測では制限を外してもビルド時間は無視できる差だった。
  tokenizeTimeLimit: 0,
};
