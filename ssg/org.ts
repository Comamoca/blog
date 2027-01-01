/**
 * org 記事のレンダリングパイプライン。
 *
 * unified で org → orgast (uniorg-parse) → hast (uniorg-rehype、数式は math.ts) → 生HTML
 * (rehype-raw) → コードハイライト (shiki, catppuccin-mocha) → リンクカード
 * (linkcardRehype) → 画像属性の正規化 (imageAttrNormalize) → 脚注正規化
 * (footnoteNormalize) → 見出しアンカー (任意) → HTML 文字列、の順に処理し、
 * 最後に既存の footnotePost (remark-gfm 互換の脚注仕上げ) を適用する。
 * ox-content の transformMarkdown は通さない (org 専用のパイプライン)。
 */
import { unified } from "unified";
import uniorgParse from "uniorg-parse";
import uniorgRehype, { type Options as UniorgRehypeOptions } from "uniorg-rehype";
import rehypeRaw from "rehype-raw";
import rehypeStringify from "rehype-stringify";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";

import { shiki, SHIKI_OPTIONS } from "./highlight.ts";
import linkcardRehype from "./linkcard-rehype.ts";
import { footnotePost } from "./footnote.ts";
import { mathHandlers, type MathOutput } from "./math.ts";

// uniorg-rehype が生成する HAST を、このモジュールが操作する範囲だけを表す
// 最小の構造型。`hast` / `@types/hast` パッケージは Deno テストから型解決でき
// ないため自前定義する (実行時の木構造は変えない)。
type HastText = { type: "text"; value: string };
type HastElement = {
  type: "element";
  tagName: string;
  properties: Record<string, unknown>;
  children: HastNode[];
};
type HastNode = HastElement | HastText;
type HastRoot = { type: "root"; children: HastNode[] };

function isElement(node: unknown): node is HastElement {
  return typeof node === "object" && node !== null && "type" in node && node.type === "element";
}

function isRoot(node: unknown): node is HastRoot {
  return (
    typeof node === "object" &&
    node !== null &&
    "type" in node &&
    node.type === "root" &&
    "children" in node &&
    Array.isArray(node.children)
  );
}

function textContent(node: HastElement): string {
  return node.children
    .map((child) => {
      if (child.type === "text") return child.value;
      if (child.type === "element") return textContent(child);
      return "";
    })
    .join("");
}

function hasClassName(node: HastElement, name: string): boolean {
  const className = node.properties.className;
  if (className === undefined) return false;
  return Array.isArray(className) ? className.includes(name) : className === name;
}

/**
 * uniorg-rehype の脚注定義 `<div class="footnote-definition">` を remark-gfm 相当の
 * `<li id="fn.N">` に変換する。番号は `<ol>` の自動採番に任せるため
 * `<sup>N</sup>` を捨て、戻りリンク (`data-footnote-backref`) を末尾に付ける。
 */
function footnoteDefinitionToLi(div: HastElement): HastElement {
  let footnum: HastElement | undefined;
  let footdef: HastElement | undefined;

  for (const child of div.children) {
    if (!isElement(child)) continue;
    if (child.tagName === "sup") {
      const anchor = child.children.find(isElement);
      if (anchor !== undefined && anchor.tagName === "a") footnum = anchor;
    } else if (child.tagName === "div" && hasClassName(child, "footdef")) {
      footdef = child;
    }
  }

  const id = typeof footnum?.properties.id === "string" ? footnum.properties.id : undefined;
  const backrefHref = typeof footnum?.properties.href === "string" ? footnum.properties.href : "#";

  const backref: HastElement = {
    type: "element",
    tagName: "a",
    properties: {
      href: backrefHref,
      "data-footnote-backref": "",
      className: ["data-footnote-backref"],
      ariaLabel: "Back to reference",
    },
    children: [{ type: "text", value: "↩" }],
  };

  const properties: Record<string, unknown> = {};
  if (id !== undefined) properties.id = id;

  return {
    type: "element",
    tagName: "li",
    properties,
    children: [...(footdef?.children ?? []), backref],
  };
}

/**
 * uniorg-rehype の脚注出力 (`<h1>Footnotes:</h1>` + `<div class="footnote-definition">`)
 * を、既存 footnotePost とサイト CSS が期待する remark-gfm 形状へ正規化する。
 */
function footnoteNormalize() {
  return (tree: unknown) => {
    if (!isRoot(tree)) return;
    const children = tree.children;

    let headingIdx = -1;
    for (let i = 0; i < children.length; i++) {
      const n = children[i];
      if (isElement(n) && n.tagName === "h1" && textContent(n) === "Footnotes:") {
        headingIdx = i;
        break;
      }
    }
    if (headingIdx === -1) return;

    const liNodes: HastElement[] = [];
    let endIdx = children.length;
    for (let i = headingIdx + 1; i < children.length; i++) {
      const n = children[i];
      if (isElement(n) && n.tagName === "div" && hasClassName(n, "footnote-definition")) {
        liNodes.push(footnoteDefinitionToLi(n));
      } else {
        endIdx = i;
        break;
      }
    }

    const section: HastElement = {
      type: "element",
      tagName: "section",
      properties: { className: ["footnotes"] },
      children: [
        // 脚注セクションは見出しを持たない。区切りは水平線 (hr) で表現する。
        {
          type: "element",
          tagName: "hr",
          properties: {},
          children: [],
        },
        {
          type: "element",
          tagName: "ol",
          properties: {},
          children: liNodes,
        },
      ],
    };

    children.splice(headingIdx, endIdx - headingIdx, section);
  };
}

/**
 * uniorg-rehype は画像1枚だけの行を `<p><img></p>` にする。旧サイトで画像を
 * 直接 HTML で書いていた箇所には `<p>` が無く、段落の余白分だけ画像の位置が
 * ずれる。また `#+attr_html: :width 450` の属性は画像ではなく `<p>` に付く
 * (`<p width="450">` は HTML として不正)。
 *
 * 属性付きの画像段落だけを畳む。`[[file:...]]` だけの素の画像行は、移行前の
 * サイトでも `<p>` に包まれていたため、そのまま残して見た目を保つ。
 */
function imageParagraphNormalize() {
  return (tree: unknown) => {
    if (!isRoot(tree)) return;
    walk(tree.children);
  };

  function walk(nodes: HastNode[]) {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!isElement(node)) continue;
      const image = node.tagName === "p" ? unwrapSoleImage(node) : undefined;
      if (image) {
        nodes[i] = image;
        continue;
      }
      walk(node.children);
    }
  }

  /** 属性付きかつ画像1枚だけの段落なら、属性を画像へ寄せて画像を返す。 */
  function unwrapSoleImage(paragraph: HastElement): HastElement | undefined {
    if (Object.keys(paragraph.properties).length === 0) return;
    const children = paragraph.children.filter(
      (child) => child.type !== "text" || child.value.trim() !== "",
    );
    if (children.length !== 1) return;
    const image = children[0];
    if (!isElement(image) || image.tagName !== "img") return;

    for (const [key, value] of Object.entries(paragraph.properties)) {
      if (image.properties[key] === undefined) image.properties[key] = value;
    }
    return image;
  }
}

/**
 * verbatim ブロック (`#+begin_src` / `#+begin_example` など) の中で、見出しに
 * 見える行を org 標準のカンマエスケープ (`,** foo`) へ変換する。
 *
 * uniorg-parse は section を切り出す段階で見出しらしき行をブロックより先に
 * 走査するため、囲っている見出しより浅いレベルの `**` がブロック内にあると、
 * そこで section が切れて `#+begin_src` ごと消える (ブロックの中身が素の org
 * としてパースされ、テーブルや keyword になってしまう)。Emacs の
 * `org-edit-special` が書き戻すのと同じエスケープを入力側で補うことで、
 * 記事側ではエスケープなしの素のまま書ける。
 *
 * カンマは uniorg-parse が `src-block` の value を作るときに剥がすので、
 * 出力される本文は変わらない。既に `,` が付いている行は対象外。
 */
export function escapeHeadlinesInBlocks(source: string): string {
  const begin = /^[ \t]*#\+begin_(\S+)/i;
  const headline = /^\*+(?:[ \t]|$)/;
  let blockType: string | null = null;

  return source
    .split("\n")
    .map((line) => {
      if (blockType === null) {
        const match = begin.exec(line);
        if (match) blockType = match[1].toLowerCase();
        return line;
      }

      if (line.trim().toLowerCase() === `#+end_${blockType}`) {
        blockType = null;
        return line;
      }

      return headline.test(line) ? `,${line}` : line;
    })
    .join("\n");
}

/** 読み上げラベル用の見出し文字列。脚注番号 (`<sup>`) は含めない。 */
function headingLabel(node: HastElement): string {
  return node.children
    .map((child) => {
      if (child.type === "text") return child.value;
      if (child.type === "element" && child.tagName !== "sup") return headingLabel(child);
      return "";
    })
    .join("");
}

/**
 * 見出しの先頭に置くアンカーリンクの設定 (rehype-autolink-headings)。
 * レベル分の `#` がマーカーとリンクを兼ねる。
 */
const HEADING_ANCHOR_OPTIONS = {
  behavior: "prepend" as const,
  properties: (heading: unknown) => ({
    className: ["heading-anchor"],
    ariaLabel: `「${headingLabel(heading as HastElement).trim()}」へのリンク`,
  }),
  content: (heading: unknown) => ({
    type: "text" as const,
    value: "#".repeat(Number((heading as HastElement).tagName[1])),
  }),
};

// DISABLE_LINKCARD で linkcard プラグイン自体を外す
// (ネットワーク越しのOGP取得を伴うため)。
const DISABLE_LINKCARD = process.env.DISABLE_LINKCARD !== undefined;

export async function renderOrg(
  source: string,
  file: string,
  {
    headingAnchors = false,
    math = "htmlAndMathml",
  }: { headingAnchors?: boolean; math?: MathOutput } = {},
): Promise<{ html: string }> {
  try {
    const processor = unified()
      .use(uniorgParse, { useSubSuperscripts: false })
      .use(uniorgRehype, {
        handlers: mathHandlers(file, math) as UniorgRehypeOptions["handlers"],
      })
      .use(rehypeRaw)
      .use(shiki, SHIKI_OPTIONS);
    if (!DISABLE_LINKCARD) processor.use(linkcardRehype);

    processor.use(imageParagraphNormalize).use(footnoteNormalize);
    // footnoteNormalize は見出しの textContent を見るため、装飾はその後に行う。
    // id に `#` が混ざらないよう、rehypeSlug を先に適用する。
    if (headingAnchors) {
      processor.use(rehypeSlug).use(rehypeAutolinkHeadings, HEADING_ANCHOR_OPTIONS);
    }

    const result = await processor
      .use(rehypeStringify, { allowDangerousHtml: true })
      .process(escapeHeadlinesInBlocks(source));

    return { html: footnotePost(String(result)) };
  } catch (error) {
    throw new Error(`Failed to render org file: ${file}: ${(error as Error).message}`);
  }
}
