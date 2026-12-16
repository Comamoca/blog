# Project Structure

## Root Directory Organization

```
/
├── src/                    # コンテンツ・コンポーネント・レイアウト
├── ssg/                    # ox-content用ビルドロジック (ルート定義以外)
├── host.ts                 # 全ルート定義 (custom-host)
├── vite.config.ts          # Vite + ox-content custom-host 設定
├── utils/                  # 共有ユーティリティ (paginate.tsのみ)
├── scripts/                # OG Worker用フォントダウンロード等
├── tests/                  # テスト (Deno)
├── tools/                  # 移行補助スクリプト
├── og/                     # OG画像生成Worker (Gleam, 別デプロイ対象)
├── package.json            # npm依存関係とスクリプト
├── deno.jsonc              # Deno設定 (テスト実行用)
├── justfile                # Just command definitions
└── flake.nix               # Nix development environment
```

## Routing Model

ページファイル命名規則 (`*.page.tsx`) は使わない。全ルートを `host.ts` の
`routes()` が動的に構築する。

```ts
// host.ts (抜粋)
export const host = {
  async routes(ctx) {
    // 記事: src/blog/*.org を読んでルートを生成
    // 一覧: /all/{n}/ /tech/{n}/ /diary/{n}/
    // 静的: /me.html /info.html /hub.html
    // フィード: /api/feed.xml /api/feed.json
    // sitemap.xml, 404.html
    return [...];
  },
  notFound() { ... },
};
```

新しいURLを追加する場合は `host.ts` にルートを足す。記事のURLは記事ソースから
`ssg/posts.ts` の `derivePublishedUrls()` が導出するので、記事を追加しても
fixture の更新は不要。`tests/fixtures/urls.txt` は移行時点の凍結スナップショット
(481件) で、`tests/url_compat_test.ts` が「スナップショットのURLが今も出力にある
こと」と「出力URL集合がソース導出集合と完全一致すること」を検証する。

## Source Directory Structure (`src/`)

### Component Organization

```
src/
├── _components/           # 再利用可能なTSXコンポーネント (同期関数)
│   ├── Header.tsx        # サイトヘッダー・ナビゲーション
│   ├── Footer.tsx        # フッター
│   ├── PostList.tsx      # 記事一覧
│   ├── PostCard.tsx      # 記事カード
│   ├── Search.tsx        # 検索モーダル (入力欄 + 結果リスト)
│   ├── Logo.tsx          # サイトロゴ
│   └── Twemoji.tsx       # 絵文字表示
```

### Layout Templates

```
src/_includes/layouts/
├── main.tsx              # 一覧・静的ページ用レイアウト
└── post.tsx              # 記事ページ用レイアウト
```

両レイアウトとも `style.css` をESM importしており、`ssrStylesheets`
(vite.config.ts) がハッシュ付きCSSファイルへの `<link>` を生成する。

### Content Organization

```
src/
├── blog/                 # 記事org
│   ├── YYYY-MM-DD-title.org          # 通常記事
│   └── YYYY-MM-DD-diary.org          # 日報
└── img/                  # 画像アセット (ssg/static-assets.tsが配信)
```

### Shared Code

```
src/
├── consts.ts              # サイト定数 (SITE_TITLE等)
├── style.css               # Tailwind v4 エントリ (@plugin/@theme/@apply含む)
├── public/                 # favicon.svg / icon.png (サイトルート直下に展開)
└── well-known/              # nostr.json 等 (/.well-known/ 配下に展開)
```

## `ssg/` Directory Structure

Lumeプラグインの移植先。ox-content固有のビルドロジックをここに集約する。

```
ssg/
├── posts.ts                # 記事ソースの選別 (isPostSource) と一覧組み立て
│                            # (loadPosts)、公開URLの導出 (derivePublishedUrls)
├── org.ts                 # org→HTMLパイプライン (uniorg + shiki + linkcard + 脚注)
├── org-meta.ts            # orgキーワード抽出 (記事一覧用)
├── highlight.ts           # 共有 Shiki ハイライタ
├── linkcard-rehype.ts      # 外部リンクカード生成 (HAST/rehypeプラグイン)
├── linkcard.ts             # OGPカードHTMLヘルパー (linkcard-rehypeと共用)
├── footnote.ts             # remark-gfm互換の脚注後処理
├── fetchogp.ts              # OGP情報取得 (linkedomでHTML解析、ファイル
│                             キャッシュ)
├── og_metas.ts              # og.comamoca.dev 向け画像URL生成
├── feed.ts                   # RSS/JSON Feed生成、git履歴からの日付合成
├── static-assets.ts          # img/public/well-known の配信
├── search.ts                  # orgソースからBM25索引を生成 (@ox-content/napi)
├── search-client.ts             # 検索モーダルのUIスクリプト
├── search-dev.ts                  # devサーバーへ索引とランタイムを配信
├── run-search.ts                   # `vp build` 後に実行するエントリ
└── pages/                          # 一覧・静的ページの表示コンポーネント
    ├── HomePage.tsx
    ├── AllPage.tsx            # ページ送りUIが独自 (前へ/後へ + 番号)
    ├── TechPage.tsx            # ページ送りUIが独自 (番号のみ)
    ├── DiaryPage.tsx            # ページ送りUIが独自 (前後1件ずつ)
    ├── MePage.tsx
    ├── InfoPage.tsx
    ├── HubPage.tsx
    ├── NotFoundPage.tsx
    └── types.ts                 # PostSummary / PageLink / Pagination 型
```

## Utility and Script Organization

### Utilities (`utils/`)

```
utils/
└── paginate.ts            # buildPageLinks() - ページ送りリンク生成
                            # (host.tsとssg/pages/*.tsxで共有)
```

### Scripts (`scripts/`)

```
scripts/
├── downloadFonts.ts       # OG Worker用フォントサブセット素材のダウンロード
├── extractTags.ts         # 記事からタグ抽出
└── md2org.ts              # Markdown→org変換 (一度きりの移行用、pandoc+Lua)
```

## File Naming Conventions

### Component Files

- **Components**: PascalCase TSX files (e.g., `PostCard.tsx`)
- **Layouts**: `src/_includes/layouts/` 配下のkebab-case TSXファイル
- **ページ表示コンポーネント**: `ssg/pages/` 配下のPascalCase TSXファイル
  (`*Page.tsx` サフィックス)

### Content Files

- **Blog Posts**: `YYYY-MM-DD-title.org` format
- **Diary Entries**: `YYYY-MM-DD-diary.org` format

`.org` 以外のファイル (無効化した記事の `foo.md.nop`、flycheck の一時ファイル) は
`ssg/posts.ts` の `isPostSource()` が落とすので、URLもPagefindの索引も作られない。

## Key Architectural Principles

### Component Architecture

- **同期コンポーネント**: ox-contentのJSXランタイム (`renderToString`) は
  同期のみ対応。`async` 関数コンポーネントはPromiseが無言で破棄され空文字列
  になるため使わない
- **Single Responsibility**: Each component handles one specific UI concern
- **Composition**: `renderToString()` + `raw()` でネストしたコンポーネントを
  文字列合成する (host.ts参照)

### Content Architecture

- **org-First**: Content authored in org-mode with `#+KEYWORD:` metadata
- **Date-Based Organization**: Posts organized chronologically by filename
- **キーワード読み込み**: `ssg/org-meta.ts` が `#+KEYWORD:` を行ベースで
  高速抽出する (host.ts)

### Build Architecture

- **リクエスト時レンダリング**: dev時は該当ルートのみをリクエスト時に
  レンダリングするO(1)特性 (旧LumeはO(n)で記事数に比例して遅化した)
- **dependencies宣言必須**: 各ルートは `dependencies` (ファイル/ディレクトリ)
  を宣言する必要がある。宣言が無いとdevサーバーが応答をキャッシュし続け、
  ファイルを編集しても反映されない

### Testing Architecture

- **URL/フィード互換性テスト**: `tests/url_compat_test.ts` /
  `tests/feed_compat_test.ts` が `tests/fixtures/` のスナップショットと
  ビルド出力 (`BUILD_OUTPUT_DIR` 環境変数で指定) を照合する
- **純粋関数の単体テスト**: `ssg/*.ts` の日付ロジック・OGP URL生成ロジックは
  `tests/ssg_feed_test.ts` / `tests/ssg_og_metas_test.ts` で直接検証する

## Data Flow Patterns

### Content Processing

1. **org Files** (`src/blog/*.org`) → `host.ts` がキーワードを読み
   ルート一覧を構築
2. **リクエスト/ビルド時** → `ssg/org.ts` の `renderOrg` で org→HTML変換
   (uniorg/rehypeプラグイン適用)
3. **JSXレンダリング** → `renderToString()` でレイアウト・ページ
   コンポーネントを文字列化
4. **静的アセット** → `ssg/static-assets.ts` がdev/build両方で配信

### Search Integration

ox-content (Rustコア) のBM25。索引生成だけ自前で持ち、スコアリングと
クライアントランタイムはox-content本体のものを使う。

1. **索引生成** → `ssg/search.ts` が org ソースから検索文書を組み立て、
   `@ox-content/napi` の `buildSearchIndex(documents)` で索引JSONにする
   (記事のみ。一覧ページ・固定ページは索引対象外)
2. **ビルド後** → `bun run build` が `vp build` の後段で `ssg/run-search.ts` を
   実行し、`dist/search-index.json` と `dist/search/ox-search.js` を書き出す
3. **dev** → `ssg/search-dev.ts` が同じ2つのURLをミドルウェアから配信する
   (下書きも含む)。Pagefind時代と違いdevでも検索が使える
4. **クライアント** → `ssg/search-client.ts` のUIスクリプトが
   `main.tsx`/`post.tsx` 共通で `#search-input` / `#search-results` を配線し、
   初回入力時に `/search/ox-search.js` を動的importする

This structure supports efficient development, content management, and
deployment while maintaining clear separation of concerns and scalability for
future growth.
