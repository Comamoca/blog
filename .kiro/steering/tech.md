# Technology Stack

## Architecture

**Static Site Generator Architecture**:
[ox-content](https://github.com/ubugeeei-prod/ox-content) の custom-host API
(Vite プラグイン) を用いた静的サイト生成。全ルートを `host.ts`
で自前定義する構成で、ox-content 内蔵のブログモード (`/blog/page/{n}/`
等の固定URL) は使わない。詳細な設計判断は
`.kiro/specs/ox-content-migration/design.md` を参照。

## Frontend Technologies

- **Static Site Generator**: ox-content (Rustコア) + Vite+
  (Vite互換ツールチェーン; custom-host)
- **Component Framework**: JSX/TSX。ランタイムは `@ox-content/vite-plugin`
  同梱の文字列SSR用JSXランタイム (`renderToString`)。React/Preact は未使用
- **Styling**: TailwindCSS v4 (`@tailwindcss/vite`) + DaisyUI v5
- **Typography**: Noto Sans CJK / さわらびゴシック for Japanese character
  support
- **Search**: ox-content のBM25。索引生成だけ自前で持つ (`ssg/search.ts` が
  orgソースから `@ox-content/napi` の `buildSearchIndex(documents)` を呼ぶ。
  プラグイン同梱の索引生成はMarkdown専用でorgを拾えないため `search: false`)。
  `bun run build` の後段 (`ssg/run-search.ts`) が `dist/search-index.json` と
  `dist/search/ox-search.js` を書き、devでは `ssg/search-dev.ts` が同じURLを
  配信する。UIは `src/_components/Search.tsx` + `ssg/search-client.ts` の自前実装
- **Language**: TypeScript

## Backend & Build System

- **Runtime**: Node.js (Vite/ox-contentのビルド・テスト) + Deno
  (フォントDL・タグ抽出のユーティリティスクリプトのみ)
- **Build System**: Vite+ (`vite.config.ts`) + `oxContentCustomHost`
  プラグイン。 `vp dev` / `vp build` / `vp preview` を使用する (`vite` は
  vite-plus-core へ alias される)。整形は Nix treefmt (`vp run fmt` と同じ
  oxfmt)、テストは Vite+同梱の Vitest (`vp test`)。OxfmtのCLIとしての直接使用と
  Oxlintは不採用
- **ルーティング**: `host.ts` が全ルート (記事・一覧・静的ページ・フィード・
  sitemap・404) を自前定義。記事URLはファイルツリー由来で現行 (旧Lume) と
  完全互換
- **orgパイプライン**: `ssg/org.ts`。uniorg (parse→rehype) で org→HAST 化し、
  `rehype-raw`・shiki (catppuccin-mocha)・`ssg/linkcard-rehype.ts`・脚注正規化を
  接続する。メタデータは `ssg/org-meta.ts` が `#+KEYWORD:` を行ベースで抽出する
- **静的アセット**: `ssg/static-assets.ts` が `src/img` / `src/public` /
  `src/well-known` を配信 (dev: ミドルウェア直接配信、build: closeBundleで
  コピー)
- **Asset Optimization**: 画像最適化なし。`src/img/` の画像はそのまま配信

## Development Environment

- **Package Manager**: bun (`package.json` /
  `bun.lock`、`devEngines.packageManager` で指定)
- **Task Runner**: Vite+ task runner (`vp run <task>`、task定義は package.json
  に一本化。`bun run <task>` でも同じ)。フォントDL等の Deno
  ランタイムのスクリプトも package.json scripts 経由 (`deno run` を内部で呼ぶ)。
  `deno task` は廃止済み
- **Alternative Tools**: Just commands for blog management workflows
- **Shell Integration**: Nu shell scripts for content creation workflows

## Deployment & Hosting

- **Primary Host**: Cloudflare Pages
- **Domain**: `comamoca.dev`
- **Build Environment**: `.github/workflows/deploy.yaml` (mainへのpushで発火)
- **CDN**: Cloudflare's global CDN network

## Common Development Commands

### Core Development

```bash
# Development server with hot reload
bun run dev

# Production build
bun run build

# ビルド + Cloudflare Pages へのデプロイ
bun run build
wrangler pages deploy ./dist --project-name=blog

# フォントダウンロード (OG Worker のフォントサブセット素材用)
vp run download-fonts
```

### Content Management (with Just)

```bash
# Open blog posts for editing (requires nu shell and fzf)
just open

# Create new diary entry
just diary

# Create new blog post
just new

# Edit existing diary entries
just edit-diary

# Open latest diary entry
just latest-diary
```

### Testing

```bash
# 全テスト (Vitest)
vp run test

# URL/フィード互換性テストのみ (要ビルド済みdist/)
BUILD_OUTPUT_DIR=dist vp run test tests/url_compat_test.ts tests/feed_compat_test.ts
```

テスト・整形・フォントDL・OGデプロイ等、全タスクの実行入口は `vp run` に
一本化している (task定義は package.json)。`deno task` は廃止済み。
`vp run` と引数なしで実行するとタスク一覧が表示される。

### Development Tools

```bash
# Format code with Nix
nix fmt

# Enter development shell
nix develop
# CIと同じ最小devShell (node/bun/deno/wrangler/vp のみ)
nix develop .#ci
```

## Configuration Files

- **Primary Config**: `vite.config.ts` - Vite+ + ox-content custom-host 設定
- **Routing**: `host.ts` - 全ルート定義
- **Node Config**: `package.json` - タスク定義 (`vp run`) と依存関係
- **Deno Config**: `deno.jsonc` - ユーティリティスクリプト用 (テスト設定は無し。
  テストはVitest `vp test` で実行)
- **Development Nix**: `flake.nix` - Nix development environment

## Plugin Architecture

`ssg/` ディレクトリに移行済みの機能を集約している。

- **orgパイプライン**: `ssg/org.ts` + `ssg/org-meta.ts` + `ssg/highlight.ts` -
  uniorg による org→HTML変換、キーワード抽出、共有 Shiki ハイライタ
- **Link Cards**: `ssg/linkcard-rehype.ts` + `ssg/linkcard.ts` +
  `ssg/fetchogp.ts` - 外部リンクの OGPカード生成 (HAST版プラグイン。 `linkedom`
  でHTML解析)
- **OGPメタタグ**: `ssg/og_metas.ts` - og.comamoca.dev への画像URL生成
- **フィード**: `ssg/feed.ts` - RSS/JSON Feed生成、git履歴からの日付合成
- **一覧・静的ページ**: `ssg/pages/*.tsx` - 一覧/静的ページの表示コンポーネント

## Performance Optimizations

- **開発時反映速度**: リクエスト時レンダリング (Vite dev middleware) による
  O(1)特性。記事数に依存せず編集→反映が実測0.5秒程度 (旧Lumeは記事447本で
  約29秒、暫定対応後でも4.5秒)
- **Image Processing**: None; images are served as-is from `src/img/`
- **Static Generation**: Pre-built HTML for optimal loading performance

## Security Considerations

- **Static Site**: No server-side vulnerabilities
- **Content Security**: org processing with safe rendering
- **Deployment Security**: Cloudflare's security features and SSL/TLS

## Development Workflow

1. **Content Creation**: org files with `#+KEYWORD:` metadata (`src/blog/`)
2. **Component Development**: TSX files with 同期 function exports
   (ox-contentのJSXランタイムは同期のみ。`async` コンポーネントは無言で
   空文字列になる点に注意)
3. **Local Development**: `bun run dev` でVite dev serverを起動
4. **Production Build**: `bun run build`
5. **Deployment**: `.github/workflows/deploy.yaml` 経由でCloudflare Pagesへ

## Dependencies Management

- **Runtime Dependencies**: `package.json` / `bun.lock` (bun)
- **Deno側**: `deno.jsonc` はユーティリティスクリプト用の最小設定のみを管理
  (テストはVitestで実行するためDeno設定に含まれない)
- **Version Control**: `@ox-content/*` パッケージはバージョン固定
  (v3.2.6で検証済み)
