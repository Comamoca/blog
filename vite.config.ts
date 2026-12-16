import { defineConfig, lazyPlugins } from "vite-plus";
import { oxContentCustomHost } from "@ox-content/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { staticAssets } from "./ssg/static-assets.ts";
import { searchDev } from "./ssg/search-dev.ts";

export default defineConfig({
  // Oxfmt/Oxlint (vp check) は採用しない。整形は Nix treefmt (`vp run fmt` と
  // 同じoxfmt)、テストは Vite+同梱のVitest (`vp test`) を使うため。
  // Vite+ は Vite の置き換え (dev/build/preview) とタスク実行
  // (vp run) として使う。
  // ox-content 同梱の文字列SSR用JSXランタイムを使う (React/Preact不要)。
  // Vite 8 では transform を Oxc が担うため oxc に指定する。esbuild を
  // 併記すると oxc 側が優先され「esbuild は無視される」警告が出る。
  oxc: {
    jsx: { runtime: "automatic", importSource: "@ox-content/vite-plugin" },
  },
  // テストはVitest (`vp test` / `vp run test`) で実行する。tests/ 配下に
  // *.test.ts と *_test.ts の両方の命名が混在しているため両方を網羅する
  // (.direnv/** はnix flake inputのシンボリックフォレストで巨大なため除外)。
  // passWithNoTestsを外している: includeパターンが壊れて0件になったら
  // 素通りせず失敗させる。
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*_test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/.direnv/**", "og/**"],
  },
  server: {
    watch: {
      // .direnv/flake-inputs は nix flake input への symlink で、辿ると
      // nixpkgs 全体のような巨大なソースツリーに繋がる。監視対象に入ると
      // ENOSPC (file watcher upper limit) でdevサーバーが落ちるため除外する。
      ignored: ["**/.direnv/**", "**/.git/**", "**/dist/**"],
    },
  },
  // タスクの入口は package.json の scripts に集約し、`vp run <task>` で
  // 実行する (package.json の script も vp run の task として扱われる)。
  //   vp run test           テスト (Vitest)
  //   vp run fmt            整形 (oxfmt)
  //   vp run fmt:check      整形チェック
  //   vp run download-fonts フォントDL (Denoスクリプト)
  //   vp run deploy-og      OG Workerのデプロイ
  // Deno はテスト実行には使わない (Denoスクリプトのランタイムとしてのみ使う)。
  plugins: lazyPlugins(() => [
    tailwindcss(),
    oxContentCustomHost({
      host: "./host.ts",
      oxContent: {
        srcDir: "src",
        outDir: "dist",
        // 検索は ox-content のBM25を使うが、索引生成だけは自前で行うため
        // プラグイン側の検索機能は切る。`buildSearchIndexFromDirectory()` が
        // Markdown専用で、org記事しか無いこのブログでは索引が空になるため
        // (詳細と接続点は ssg/search.ts)。スコアリングとクライアント
        // ランタイムは ox-content 本体のものを使っている。
        search: false,
        // JSDoc由来のAPIドキュメント生成はこのブログでは不要
        docs: false,
      },
      dev: {
        // 記事の追加・削除・frontmatter変更でルート一覧を作り直す
        routeDependencies: [{ path: "src/blog", kind: "directory" }],
      },
      build: {
        // Vite の transformIndexHtml をルートごとに呼ぶと474ルートで数十秒かかる。
        // アセット注入 (CSSリンク等) はこちらの render() 側で完結しているため
        // 不要で、切ってビルド時間を短縮する。
        transformHtml: false,
      },
      // レイアウトが import した CSS (style.css) を本番成果物として書き出す
      ssrStylesheets: { modules: ["/src/_includes/layouts/post.tsx"] },
    }),
    staticAssets(),
    searchDev(),
  ]),
});
