/**
 * org の LaTeX 断片 (`\(..\)` `$..$` `\[..\]` `$$..$$`) と環境
 * (`\begin{..}..\end{..}`) を、ビルド時に KaTeX で HTML へ変換する。
 *
 * uniorg-rehype の既定の出力は、別行立ての `\[..\]` も文中の数式と同じ
 * `math-inline` にして区別を失う。そのため orgast のハンドラーとして差し込み、
 * 元の区切り記号から表示形式を決める。
 */
import katex from "katex";

/** `mathml` は KaTeX の CSS が届かないフィード向け。 */
export type MathOutput = "htmlAndMathml" | "mathml";

type LatexNode = { value: string };
type LatexFragment = LatexNode & { contents: string };
type RawHtml = { type: "raw"; value: string };
type Text = { type: "text"; value: string };

export function mathHandlers(file: string, output: MathOutput) {
  const render = (tex: string, displayMode: boolean): RawHtml => {
    const options = { displayMode, output };
    try {
      return { type: "raw", value: katex.renderToString(tex, options) };
    } catch (error) {
      // 書きかけの数式で dev サーバーごと落とさないよう、該当箇所だけを赤字で
      // 出す。公開前の検出は tests/org_math.test.ts がビルド出力に対して行う。
      console.warn(`[math] ${file}: ${(error as Error).message}`);
      return {
        type: "raw",
        value: katex.renderToString(tex, { ...options, throwOnError: false }),
      };
    }
  };

  return {
    "latex-fragment": ({ value, contents }: LatexFragment): RawHtml | Text => {
      // 区切りの無いマクロ (`\foo`) も latex-fragment として届く。数式ではない
      // ので、書かれたとおりの文字で出す。
      if (!/^(?:\$|\\[([])/.test(value)) return { type: "text", value };
      return render(contents, /^(?:\$\$|\\\[)/.test(value));
    },
    "latex-environment": ({ value }: LatexNode): RawHtml => render(value, true),
  };
}
