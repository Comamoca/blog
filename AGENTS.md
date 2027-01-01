# Codex Spec-Driven Development

Kiro-style Spec Driven Development implementation using Codex slash commands,
hooks and agents.

## Project Context

### Paths

- Steering: `.kiro/steering/`
- Specs: `.kiro/specs/`
- Commands: `.Codex/commands/`

### Steering vs Specification

**Steering** (`.kiro/steering/`) - Guide AI with project-wide rules and context
**Specs** (`.kiro/specs/`) - Formalize development process for individual
features

### Active Specifications

- Check `.kiro/specs/` for active specifications
- Use `/kiro:spec-status [feature-name]` to check progress

#### Current Specifications

- `typescript-clojure-intro` -
  TypeScriptユーザーに贈るClojure入門という記事を書く (Phase: initialized)
- `linkcard-fix` - リンクカードが表示されていない問題の修正 (Phase:
  implementation-completed)
- `worker-ogp` - OGP画像生成をCloudflare Workersへ移行 (Phase:
  implementation-in-progress)
- `ox-content-migration` - SSG基盤をLumeからox-contentへ移行し、URL互換性を
  維持したままプレビュー反映を高速化する (Phase: implementation-completed。
  Cloudflare Pagesへのデモデプロイと実機確認まで完了。mainへのマージ待ち)
- `org-mode-migration` - 記事・Markdownテンプレート・ビルドシステム・Emacs統合を
  Markdownからorg-modeへ移行する。ox-content custom-hostの`render()`接続点に
  uniorgパイプラインを追加し、URL互換・レイアウト・feed・検索を維持する
  (Phase: tasks-generated)

## Development Guidelines

- Think in English, but generate responses in Japanese
  (思考は英語、回答の生成は日本語で行うように)

## Workflow

### Phase 0: Steering (Optional)

`/kiro:steering` - Create/update steering documents `/kiro:steering-custom` -
Create custom steering for specialized contexts

Note: Optional for new features or small additions. You can proceed directly to
spec-init.

### Phase 1: Specification Creation

1. `/kiro:spec-init [detailed description]` - Initialize spec with detailed
   project description
2. `/kiro:spec-requirements [feature]` - Generate requirements document
3. `/kiro:spec-design [feature]` - Interactive: "Have you reviewed
   requirements.md? [y/N]"
4. `/kiro:spec-tasks [feature]` - Interactive: Confirms both requirements and
   design review

### Phase 2: Progress Tracking

`/kiro:spec-status [feature]` - Check current progress and phases

## Development Rules

1. **Consider steering**: Run `/kiro:steering` before major development
   (optional for new features)
2. **Follow 3-phase approval workflow**: Requirements → Design → Tasks →
   Implementation
3. **Approval required**: Each phase requires human review (interactive prompt
   or manual)
4. **No skipping phases**: Design requires approved requirements; Tasks require
   approved design
5. **Update task status**: Mark tasks as completed when working on them
6. **Keep steering current**: Run `/kiro:steering` after significant changes
7. **Check spec compliance**: Use `/kiro:spec-status` to verify alignment

## Steering Configuration

### Current Steering Files

Managed by `/kiro:steering` command. Updates here reflect command changes.

### Active Steering Files

- `product.md`: Always included - Product context and business objectives
- `tech.md`: Always included - Technology stack and architectural decisions
- `structure.md`: Always included - File organization and code patterns

### Custom Steering Files

<!-- Added by /kiro:steering-custom command -->
<!-- Format:
- `filename.md`: Mode - Pattern(s) - Description
  Mode: Always|Conditional|Manual
  Pattern: File patterns for Conditional mode
-->

### Inclusion Modes

- **Always**: Loaded in every interaction (default)
- **Conditional**: Loaded for specific file patterns (e.g., "*.test.js")
- **Manual**: Reference with `@filename.md` syntax

# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in
this repository.

## Project Overview

This is a personal blog built with
[ox-content](https://github.com/ubugeeei-prod/ox-content) (Rust-core SSG, driven
via a Vite custom-host), using TailwindCSS, DaisyUI, and TypeScript. The blog
supports bilingual content (Japanese/English) and includes RSS feeds, OG image
generation (delegated to a separate Cloudflare Worker, `og/`), and
ox-content's BM25 client-side search.

The site was migrated from Lume (a Deno SSG) to ox-content; see
`.kiro/specs/ox-content-migration/design.md` for the full rationale and
`pre-lume-removal` git tag for the last commit with the old Lume pipeline still
intact (restorable via `git checkout pre-lume-removal -- <path>` or
`git diff pre-lume-removal HEAD` to review what changed).

## Development Commands

### Core Development

```bash
# Development server with hot reload
bun run dev

# Production build
bun run build

# Format code (Oxfmt, bundled with vite-plus; `nix fmt` / pre-commit run the same formatter)
vp run fmt
vp run fmt:check

# Deploy to Cloudflare Pages
bun run build
wrangler pages deploy ./dist --project-name=blog

# Download fonts (used by the OG Worker's font-subsetting pipeline)
vp run download-fonts

# List tags used across articles (org `#+FILETAGS:`)
vp run extract-tags

# Deploy the OG image Worker (og.comamoca.dev)
vp run deploy-og

# Run tests
vp run test
```

All tasks are registered in `package.json` and executed through Vite+'s task
runner (`vp run <task>`); `vp run` with no arguments lists them. The same
commands also work via `bun run <task>`. `deno task <task>` resolves
`package.json` scripts too, but it is not a supported entry point here:
`deno task fmt:check` failed in the tested environment with an env-access
permission error in oxfmt's binding. Resolving a script does not guarantee
execution compatibility. Use `vp run` / `vp run` for all tasks. `npm run` is rejected by the
`devEngines` `packageManager: bun` constraint. The Deno-backed utilities
(`download-fonts`, `extract-tags`) still run on the Deno runtime
(`deno run`) internally, but their task entries live in `package.json`;
`deno.jsonc` no longer defines any tasks.

### Alternative Tools

```bash
# Open blog posts for editing (requires `nu` shell and `fzf`)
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

## Architecture

### Project Structure

```
src/
├── _components/          # Reusable components (TSX, synchronous)
│   ├── Header.tsx       # Main site header with navigation
│   ├── PostList.tsx     # Blog post listing component
│   ├── PostCard.tsx     # Individual post preview card
│   ├── Search.tsx       # 検索モーダル (入力欄 + 結果リスト)
│   ├── Footer.tsx       # Footer component
│   ├── Logo.tsx         # Site logo
│   └── Twemoji.tsx      # Twemoji component
├── _includes/layouts/   # main.tsx / post.tsx
├── blog/                # Blog post org files
├── img/                 # Image assets
├── public/              # favicon.svg, icon.png (served at site root)
├── well-known/          # .well-known directory content
├── consts.ts            # Site constants
└── style.css            # Tailwind v4 entry

ssg/                     # ox-content build logic (ported from plugins/)
├── org.ts                # org→HTML pipeline (uniorg + shiki + linkcard + footnote)
├── org-meta.ts           # org keyword (#+TITLE: etc.) extraction for post listing
├── highlight.ts          # shared Shiki highlighter
├── math.ts               # LaTeX数式のKaTeXレンダリング (uniorg-rehypeのハンドラー)
├── linkcard-rehype.ts     # External link card generation (HAST/rehype plugin)
├── linkcard.ts            # OGP card HTML helpers (shared by linkcard-rehype)
├── footnote.ts            # remark-gfm-compatible footnote post-processing
├── fetchogp.ts             # OGP metadata fetching (linkedom-based)
├── og_metas.ts              # og.comamoca.dev image URL generation
├── feed.ts                   # RSS/JSON Feed, git-history-based dates
├── static-assets.ts           # Serves img/public/well-known
├── search.ts                   # BM25索引生成 (org→JsSearchDocument→napi)
├── search-client.ts             # 検索モーダルのUIスクリプト (main.tsx/post.tsx)
├── search-dev.ts                 # devサーバーへ索引とランタイムを配信
├── run-search.ts                  # Entry point run after `vp build`
└── pages/                          # All/Tech/Diary/Me/Info/Hub/NotFound

host.ts                 # All route definitions (custom-host)
vite.config.ts           # Vite + ox-content custom-host config

scripts/
└── downloadFonts.ts     # Font download for the OG Worker's font subsetting

create.rb                # Blog post creation script
```

### Key Technologies

- **Framework**: ox-content (Rust core) + Vite custom-host
- **Styling**: TailwindCSS v4 + DaisyUI v5
- **Components**: TSX with `@ox-content/vite-plugin`'s bundled synchronous JSX
  runtime (`renderToString`). Not React/Preact.
- **Deployment**: Cloudflare Pages
- **Fonts**: Noto Sans CJK for Japanese support
- **Syntax highlighting**: Shiki (catppuccin-mocha theme)

### Routing

There is no `*.page.tsx` file-naming convention. All routes (articles, listing
pages, static pages, feeds, sitemap, 404) are defined programmatically in
`host.ts`'s `routes()`. To add a URL, add a route there.

公開URL集合は `ssg/posts.ts` の `derivePublishedUrls()` が記事ソースから導出
する。**記事を追加しても `tests/fixtures/urls.txt` を更新する必要はない**。
このfixture は移行時点の凍結スナップショット (481件、うち記事426件) で、
`tests/url_compat_test.ts` が次の2点を検証する:

1. スナップショットの全URLが今も出力に存在する (移行前URLを失っていない)
2. 出力URL集合がソース導出集合と完全一致する (余剰・欠落の両方)

2 が下書き・`.nop`・`flycheck_*` の混入と、新記事の出力漏れを同時に捕まえる。
記事の削除・改名はURL互換性の破壊としてテストが落ちる。

### Component Architecture

Components are plain synchronous functions, imported directly (no
`comp.Header`-style injection):

```tsx
export default function MyComponent() {
  // Component logic
}
```

Do not mark components `async` — the JSX runtime's `renderToString` is
synchronous, so an async component's Promise is silently discarded and it
renders as an empty string. Any async work (fetching data, reading files)
belongs in `host.ts`'s route `render()`, with the resolved data passed to the
component as props.

### Content Management

- Blog posts: org-mode files in `src/blog/` with `#+KEYWORD:` metadata
  (`#+TITLE:` / `#+DESCRIPTION:` / `#+DATE:` / `#+FILETAGS:` / `#+EMOJI:` /
  `#+DRAFT:`)
- Diary entries: Special posts with `-diary.org` suffix
- Image assets: Stored in `src/img/` and served as-is (no build-time
  optimization/resizing)

### 記事ソースの選別

`src/blog/` のファイルが公開記事のソースになるかは `ssg/posts.ts` の
`isPostSource()` が決める。記事として扱うのは org のみで、次は URL も
検索インデックスにも入らない:

- `flycheck_*`: Emacs flycheck の一時ファイル (`.gitignore` 済み)
- `*.nop`: 意図的に無効化した記事 (`2024-10-26-diary.md.nop` など)
- org 以外の拡張子 (`.md` など)

### Drafts

`#+DRAFT: true` を付けた記事は **dev でのみ** 公開され、本番ビルドには一切
含まれない。`host.ts` の `loadPosts(includeDrafts)` が `ctx.mode === "serve"`
(=`vp dev`) のときだけ下書きを拾うことで制御している。

下書きは本番成果物のどこにも現れない: 記事ページ・一覧ページ・RSS/JSON Feed・
sitemap・検索インデックスすべてで除外される (`tests/` に回帰テストが
ある)。下書きの状態で `#+DRAFT:` を外せば、dev のホットリロードで公開状態に
切り替わる。

### Footnotes

脚注は remark-gfm 互換の `<section class="footnotes">` として出力する。
セクションの見出しは置かず、**区切りは水平線 (`<hr>`)** で表現する:

```html
<section class="footnotes">
  <hr />
  <ol>
    <li id="fn.1">…</li>
  </ol>
</section>
```

- `ssg/org.ts` の `footnoteNormalize()` が uniorg-rehype の出力
  (`<h1>Footnotes:</h1>` + `<div class="footnote-definition">`) をこの形状に
  正規化する。戻りリンク (`data-footnote-backref`) も保持される
- `ssg/footnote.ts` は既存のremark-gfm 互換の仕上げ処理 (バックリファレンスの
  調整) のみ担う
- 本文中の水平線 (org の5個以上のダッシュ) と脚注の `<hr>` は独立している

### 数式 (LaTeX)

org の LaTeX 記法を `ssg/math.ts` がビルド時に KaTeX で HTML へ変換する。
クライアントJSは使わない。

- 文中: `\(..\)` / `$..$`、別行立て: `\[..\]` / `$$..$$` /
  `\begin{align}..\end{align}` などの環境
- 区切りの無いマクロ (`\foo`) は数式にせず、書かれたとおりの文字で出す
- CSSとフォントは `src/style.css` が `katex` パッケージから読み込む。HTMLとCSSの
  版がずれないよう、CDNのCSSは使わない
- フィードにはCSSが届かないため、`renderOrg(..., { math: "mathml" })` でMathML
  だけを出す。Markdown版 (`ssg/markdown.ts`) はTeXソース (`$..$`) へ戻す
- 構文エラーの数式は、その箇所だけ赤字で出して `[math]` の警告を出す。ビルド出力
  に残っていると `tests/org_math.test.ts` が落ち、デプロイ前に止まる

### Testing

テストは **Vitest** で走る (`vp test`、または `vp run test` → `vp test`)。
`vite.config.ts` の `test.include` が `tests/**/*.test.ts` と
`tests/**/*_test.ts` の両命名を網羅する。`passWithNoTests` は外して
あるため、includeパターンが壊れて0件になっても素通りせず失敗する。

- テストは `tests/` 配下に置く。アサーションは `tests/_asserts.ts`
  (std/assert互換のNode assertラッパー) からimportする
- ファイル単位の絞り込みは `vp test tests/foo.test.ts` のように
  フィルタを渡す (`vp run test tests/foo.test.ts` でも同じ)
- 整形は `vp run fmt` / `vp run fmt:check` (Oxfmt)。`nix fmt` と pre-commit が
  同じフォーマッタを使う
- `tests/url_compat_test.ts` と `tests/feed_compat_test.ts` はビルド出力
  (`dist/`、`vite.config.ts` の `outDir`) を検査する。`BUILD_OUTPUT_DIR` で
  別ディレクトリを指せる。出力ディレクトリが無い場合はskip
- `tests/published_urls.test.ts` はビルド不要で、ソースツリーだけから公開URL
  を検証する (下書き・`.nop`・`flycheck_*` の除外、固定ページ・ページネーション
  の網羅、凍結スナップショットのURLが今も導出できること)
- `tests/org_post_dates_test.ts` は記事の日付を検査する。URL (ファイル名) と
  `#+DATE:` が同じ日を指すこと、`#+DATE:` が1ファイルに恰好1つあること、
  `[YYYY-MM-DD DOW]` の曜日が日付と一致すること。`loadPosts(true)` を使うので
  下書きも検査対象になる。正規化そのものの単体テストは `tests/org_meta_test.ts`

## Configuration Files

### Primary Config

- `vite.config.ts`: Vite + `oxContentCustomHost` configuration
- `host.ts`: Route definitions
- `package.json`: task definitions (executed via `vp run <task>`) and dependencies
- `deno.jsonc`: Deno config for the two Deno-runtime utility scripts
  (`download-fonts` / `extract-tags`). No test configuration — tests run on
  Vitest via `vp test`

## Custom Features

### Content Generation

- `create.rb`: Ruby script for generating new blog posts and diary entries
- Emits org-mode templates (`#+KEYWORD:` metadata + org headings)
- Support for both regular posts and daily diary entries

### Font Handling

- `scripts/downloadFonts.ts` downloads the Noto Sans CJK corpus consumed by the
  OG Worker's (`og/`) font-subsetting pipeline. Unrelated to the blog's own
  build, which does not generate images at build time.

### Search Functionality

ox-content (Rustコア) のBM25検索を使う。Pagefindからの移行済み。索引生成だけ
自前で持ち、スコアリング・スニペット生成・クライアントランタイムはox-content
本体のものをそのまま使う:

- `ssg/search.ts` が orgソースから `JsSearchDocument` を組み立て、
  `@ox-content/napi` の `buildSearchIndex(documents)` で索引JSONへ直列化する。
  プラグイン同梱の検索 (`vite.config.ts` の `search: false`) を使わないのは、
  `buildSearchIndexFromDirectory()` が **Markdown専用** で org記事しか無い
  このブログでは索引が空になるため。`extensions` に `.org` を足す案は
  ルーティングやcollectionsまで巻き込むので採らない
- 本文はorgソースから直接起こす (HTMLへレンダリングし直さない)。見出しは
  Heading(×5)、`#+begin_src` の中身は Code(×0.5)、タイトルは Title(×10) と
  フィールド別に重み付けされる
- `ssg/run-search.ts` がビルド後段のエントリポイント。`package.json` の
  `build` が `vp build` の後に直列実行し (`vp build && node ... run-search.ts`)、
  `dist/search-index.json` (約3.4MB・gzip 約640KB) と
  `dist/search/ox-search.js` (BM25ランタイム) を書き出す。`closeBundle` にしない
  のはPagefind時代と同じ理由で、`oxContentCustomHost` の出力書き出しより先に
  発火してしまい順序を保証できないため
- `ssg/search-dev.ts` は `vp dev` だけで動くプラグインで、同じ2つのURLを
  ミドルウェアから配信する。**devでも検索が使える** (Pagefind時代は本番ビルド
  のみ)。devの索引には下書き (`#+DRAFT: true`) も含める
- `ssg/search-client.ts` が検索モーダルのUI (入力・結果リスト・ハイライト) を
  持つ。ox-content側に PagefindUI 相当の既製UIが無いため自前実装。`main.tsx` と
  `post.tsx` から `raw()` で挿入する — 素のJSXテキスト子要素にすると
  `<script>` の中でもHTMLエスケープされ、埋め込んだJSが壊れる (`"` → `&quot;`)
- BM25本体 (`/search/ox-search.js`) は初回入力時に動的importされ、索引のfetchは
  さらにその中で遅延して起きる。検索を開くまでネットワークは使わない
- 日本語はCJK1文字ずつのunigramトークンとして索引される (形態素解析もバイグラム
  も無い)。タイトル一致は強いが、本文中心のクエリでは語の隣接を見ないぶん
  ノイズが混じる

### Link Cards

- External link preview generation via `ssg/linkcard-rehype.ts` (HAST/rehype
  plugin), sharing the OGP card helpers in `ssg/linkcard.ts`
- Can be disabled with the `DISABLE_LINKCARD` environment variable

## Development Notes

### File Naming Conventions

- Components: PascalCase TSX files in `src/_components/` or `ssg/pages/`
- Blog posts: `YYYY-MM-DD-title.org` format
- Diary entries: `YYYY-MM-DD-diary.org` format

### Content Guidelines

- Use Japanese as primary language with English support
- Include proper org-mode keywords (`#+TITLE:` / `#+DATE:` 等) in all articles
- Images are stored in `src/img/` and referenced as-is (no build-time
  optimization/resizing)

### dev server の依存関係宣言

`host.ts` の各ルートには `dependencies` を宣言する必要がある。宣言が無いと
devサーバーが応答をキャッシュし続け、ファイルを編集しても反映されない
(エラーは出ない)。

## Deployment

The site deploys to Cloudflare Pages via `.github/workflows/deploy.yaml` on push
to `main`. The build process:

1. `bun run build` — builds the static site to `dist/` (Vite+)
2. `wrangler pages deploy ./dist` — deploys to `comamoca.dev`

CI runs the **full** test suite (`vp run test`) before deploying, not just the
compatibility tests. PRs trigger the workflow when any build- or test-relevant
path changes (`ssg/**`, `host.ts`, `tests/**`, `src/**`, config files, …), so
regressions in the build logic are caught before merge. The `deploy` job itself
never runs on pull requests.

The OG Worker (`og/`) deploys separately, only when its inputs change:
`og/**` (which includes the frozen font charset in `og/data/`), `flake.nix`, and
`flake.lock`. Article edits never trigger the OG jobs: `flake.nix`'s `ogFonts`
subsets Noto Sans CJK from `og/data/charset-ranges.txt` (Unicode ranges) plus
`og/data/jisx0208-kanji.txt` (all JIS X 0208 kanji), never from article text, so
article titles/descriptions are not part of the font corpus.

When a title or description uses a character outside that charset, the render
would draw tofu (□), so `tests/og_charset_test.ts` fails with the offending
codepoints (it also checks the Worker's own string literals). That check runs on
pull requests in the `test-og-charset` job, so a bad title is caught before
merge rather than by the `deploy` job's test suite afterwards. The fix is to add
that range to `og/data/charset-ranges.txt`; because that file lives under
`og/**`, the OG jobs then run and redeploy the Worker with the wider subset.

## Renovate の自動テスト・自動マージ

依存更新 PR (Renovate) には、専用の 2 つの workflow が働く。どちらも
`renovate/` ブランチの PR だけを対象にする。

- `.github/workflows/renovate-test.yaml` — PR ごとに `vp build` と
  `vp run test` (CI と同じテストスイート) を走らせる `Test` Check を作る。
  ビルドは `DISABLE_LINKCARD=1` を有効にして、リンクカード取得のネットワーク
  依存を排除する。テストした HEAD SHA と PR の HEAD SHA が一致することを
  検証する。権限は `contents: read` のみ。
- `.github/workflows/renovate-automerge.yaml` — `Renovate Test` が成功すると
  `workflow_run` で起動する。対象 PR のすべての Check が成功するまで待ち、
  `gh pr merge --merge --match-head-commit` で **merge commit** を作って
  merge する (squash ではない)。merge 後は `GITHUB_TOKEN` の push では
  workflow が起動しないため、`gh workflow run deploy.yaml --ref main` で
  既存のデプロイを明示的に起動する。

判定の作法:

- author 判定は `renovate[bot]` と `app/renovate` の両方を受け付ける。
  GitHub Actions が評価するのは event payload の生値 (`renovate[bot]`) だが、
  `gh pr view --json author` は bot アカウントを `app/renovate` と表示する。
  片方だけを許可すると、対象 PR でジョブが `skipped` になり、merge されない。
- 判定に使うのは、workflow 名 / Check 名ごとに **最新の** run だけ
  (`id` が最大)。concurrency で前の run が `cancelled` になると、それを失敗と
  見て merge が永久にできなくなる。
- `skipped` と `neutral` は許容する。それ以外の失敗 (`failure`, `cancelled`)
  があれば merge しない (Renovate Test が失敗した PR は開いたまま残る)。
