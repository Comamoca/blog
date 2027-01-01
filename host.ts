/**
 * ox-content custom-host のルート定義。
 *
 * 内蔵ブログモード (`blog` オプション) は使わない。生成URLが
 * `/blog/page/{n}/`・`/blog/tags/{slug}/` に固定されており、現行の
 * `/all/{n}/`・`/tech/{n}/`・`/diary/{n}/` と互換性がないため。
 * 代わりに全ルートをここで自前定義し、URL互換性を設計上保証する。
 *
 * 記事メタデータは org キーワード (#+TITLE: 等) を ssg/org-meta.ts で行ベース抽出し、
 * ox-content の srcDir スキャンには依存せず src/blog を直接列挙する。
 */
import * as fs from "node:fs/promises";
import { raw, renderToString } from "@ox-content/vite-plugin";

import { renderOrg } from "./ssg/org.ts";
import { buildOgImageUrl } from "./ssg/og_metas.ts";
import { adjacentDiaries } from "./ssg/diary-nav.ts";
import { BLOG_DIR, PAGE_SIZE, REPO_ROOT, loadPosts, type Post } from "./ssg/posts.ts";
import {
  combineDate,
  type FeedItem,
  firstCommitTimes,
  latestArticleCommitDate,
  renderJsonFeed,
  renderRss,
} from "./ssg/feed.ts";

import PostLayout from "./src/_includes/layouts/post.tsx";
import MainLayout from "./src/_includes/layouts/main.tsx";
import HomePage from "./ssg/pages/HomePage.tsx";
import AllPage from "./ssg/pages/AllPage.tsx";
import TechPage from "./ssg/pages/TechPage.tsx";
import DiaryPage from "./ssg/pages/DiaryPage.tsx";
import MePage from "./ssg/pages/MePage.tsx";
import InfoPage from "./ssg/pages/InfoPage.tsx";
import McpPage from "./ssg/pages/McpPage.tsx";
import HubPage from "./ssg/pages/HubPage.tsx";
import NotFoundPage from "./ssg/pages/NotFoundPage.tsx";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "./src/consts.ts";
import { buildPageLinks } from "./utils/paginate.ts";
import type { PageLink, Pagination, PostSummary } from "./ssg/pages/types.ts";

function toSummary(p: Post): PostSummary {
  return { title: p.title, url: p.url, description: p.description };
}

function paginate(
  items: Post[],
  urlPrefix: string,
): Array<{ page: number; pagination: Pagination; results: Post[] }> {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const out = [];
  for (let page = 1; page <= totalPages; page++) {
    const results = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    out.push({
      page,
      results,
      pagination: {
        page,
        totalPages,
        previous: page > 1 ? `${urlPrefix}${page - 1}/` : null,
        next: page < totalPages ? `${urlPrefix}${page + 1}/` : null,
      },
    });
  }
  return out;
}

function toPageLinks(current: number, totalPages: number, urlPrefix: string): PageLink[] {
  return buildPageLinks(current, totalPages).map((l) =>
    "omitted" in l ? { omitted: true } : { page: l.page, url: `${urlPrefix}${l.page}/` },
  );
}

const DOC_PROLOGUE = "<!doctype html>";

export const host = {
  async routes(ctx: any) {
    // 開発サーバー ("serve") では下書きも表示して確認できるようにする。
    // 本番ビルド ("build") では下書きを公開しない。
    const posts = await loadPosts(ctx.mode === "serve");
    const articles = posts.filter((p) => !p.isDiary);
    const diaries = posts.filter((p) => p.isDiary);
    const techArticles = articles.filter((p) => p.tags.includes("tech"));

    // 全ルートで同一CSSを参照するため、リクエストのたびに再計算せず一度だけ呼ぶ
    const cssHrefs: string[] = ctx.assets
      .ssrStylesheets({ modules: ["/src/_includes/layouts/post.tsx"] })
      .stylesheets.map((s: any) => s.href)
      .filter(Boolean);
    const styles = () => cssHrefs;

    const articleRoutes = posts.map((p) => ({
      path: p.url,
      title: p.title,
      description: p.description,
      inputPath: p.file,
      // 日報は前後リンクを持つので、日報の追加・削除も dev に反映させる
      dependencies: [
        { path: p.relFile, kind: "file" as const },
        ...(p.isDiary ? [{ path: BLOG_DIR, kind: "directory" as const }] : []),
      ],
      render: async () => {
        const source = await fs.readFile(p.file, "utf8");
        const { html } = await renderOrg(source, p.file, { headingAnchors: true });
        const body = renderToString(
          PostLayout({
            title: p.title,
            pubDate: p.pubDateRaw,
            emoji: p.emoji,
            styles: styles(),
            description: p.description,
            ogImage: buildOgImageUrl("post", p.title, p.description),
            canonicalUrl: `${SITE_URL}${p.url}`,
            children: raw(html),
            diaryNav: p.isDiary ? adjacentDiaries(posts, p.stem) : undefined,
          }) as any,
        );
        return { html: `${DOC_PROLOGUE}${body}` };
      },
    }));

    const blogDeps = [{ path: BLOG_DIR, kind: "directory" as const }];

    const allRoutes = paginate(articles, "/all/").map(({ page, pagination, results }) => {
      const description = `${SITE_TITLE}の全記事一覧 (${page}/${pagination.totalPages}ページ目)`;
      return {
        path: `/all/${page}/`,
        title: "全ての記事",
        dependencies: blogDeps,
        render: () => {
          const body = renderToString(
            MainLayout({
              title: "全ての記事",
              styles: styles(),
              description,
              ogImage: buildOgImageUrl("main", "全ての記事", description),
              canonicalUrl: `${SITE_URL}/all/${page}/`,
              children: raw(
                renderToString(
                  AllPage({
                    posts: results.map(toSummary),
                    pagination,
                    pageLinks: toPageLinks(page, pagination.totalPages, "/all/"),
                  }) as any,
                ),
              ),
            }) as any,
          );
          return { html: `${DOC_PROLOGUE}${body}` };
        },
      };
    });

    const techRoutes = paginate(techArticles, "/tech/").map(({ page, pagination, results }) => {
      const description = `${SITE_TITLE}の技術記事一覧 (${page}/${pagination.totalPages}ページ目)`;
      return {
        path: `/tech/${page}/`,
        title: "全ての技術記事",
        dependencies: blogDeps,
        render: () => {
          const body = renderToString(
            MainLayout({
              title: "全ての技術記事",
              styles: styles(),
              description,
              ogImage: buildOgImageUrl("main", "全ての技術記事", description),
              canonicalUrl: `${SITE_URL}/tech/${page}/`,
              children: raw(
                renderToString(
                  TechPage({
                    posts: results.map(toSummary),
                    pageLinks: toPageLinks(page, pagination.totalPages, "/tech/"),
                  }) as any,
                ),
              ),
            }) as any,
          );
          return { html: `${DOC_PROLOGUE}${body}` };
        },
      };
    });

    const diaryRoutes = paginate(diaries, "/diary/").map(({ page, pagination, results }) => {
      const description = `${SITE_TITLE}の日報一覧 (${page}/${pagination.totalPages}ページ目)`;
      return {
        path: `/diary/${page}/`,
        title: "すべての日報",
        dependencies: blogDeps,
        render: () => {
          const body = renderToString(
            MainLayout({
              title: "すべての日報",
              styles: styles(),
              description,
              ogImage: buildOgImageUrl("main", "すべての日報", description),
              canonicalUrl: `${SITE_URL}/diary/${page}/`,
              children: raw(
                renderToString(
                  DiaryPage({
                    posts: results.map((p) => ({
                      ...toSummary(p),
                      isDiary: true,
                    })),
                    pagination,
                  }) as any,
                ),
              ),
            }) as any,
          );
          return { html: `${DOC_PROLOGUE}${body}` };
        },
      };
    });

    const homeRoute = {
      path: "/",
      title: SITE_TITLE,
      dependencies: blogDeps,
      render: () => {
        const body = renderToString(
          MainLayout({
            title: SITE_TITLE,
            styles: styles(),
            description: SITE_DESCRIPTION,
            ogImage: buildOgImageUrl("main", SITE_TITLE, SITE_DESCRIPTION),
            canonicalUrl: `${SITE_URL}/`,
            children: raw(renderToString(HomePage({ posts: articles.map(toSummary) }) as any)),
          }) as any,
        );
        return { html: `${DOC_PROLOGUE}${body}` };
      },
    };

    const meRoute = {
      path: "/me.html",
      title: "About Me",
      render: () => {
        const body = renderToString(
          MainLayout({
            title: "About Me",
            styles: styles(),
            description: SITE_DESCRIPTION,
            ogImage: buildOgImageUrl("main", "About Me", SITE_DESCRIPTION),
            canonicalUrl: `${SITE_URL}/me.html`,
            children: raw(renderToString(MePage({}) as any)),
          }) as any,
        );
        return { html: `${DOC_PROLOGUE}${body}` };
      },
    };

    const infoRoute = {
      path: "/info.html",
      title: "このブログについて",
      render: () => {
        const body = renderToString(
          PostLayout({
            title: "このブログについて",
            pubDate: "",
            emoji: "❓",
            styles: styles(),
            description: SITE_DESCRIPTION,
            ogImage: buildOgImageUrl("post", "このブログについて", SITE_DESCRIPTION),
            canonicalUrl: `${SITE_URL}/info.html`,
            children: raw(renderToString(InfoPage({}) as any)),
          }) as any,
        );
        return { html: `${DOC_PROLOGUE}${body}` };
      },
    };

    const mcpTitle = `${SITE_TITLE} API & Agent Tools`;
    const mcpDescription = "comamoca.dev のMCPツール・API・機械可読ドキュメントの一覧。";
    const mcpRoute = {
      path: "/mcp.html",
      title: mcpTitle,
      render: () => {
        const body = renderToString(
          PostLayout({
            title: mcpTitle,
            pubDate: "",
            emoji: "🤖",
            styles: styles(),
            description: mcpDescription,
            ogImage: buildOgImageUrl("post", mcpTitle, mcpDescription),
            canonicalUrl: `${SITE_URL}/mcp.html`,
            children: raw(renderToString(McpPage({}) as any)),
          }) as any,
        );
        return { html: `${DOC_PROLOGUE}${body}` };
      },
    };

    const hubRoute = {
      path: "/hub.html",
      title: "Hub",
      render: () => {
        const body = renderToString(
          MainLayout({
            title: "Hub",
            styles: styles(),
            description: SITE_DESCRIPTION,
            ogImage: buildOgImageUrl("main", "Hub", SITE_DESCRIPTION),
            canonicalUrl: `${SITE_URL}/hub.html`,
            children: raw(renderToString(HubPage({}) as any)),
          }) as any,
        );
        return { html: `${DOC_PROLOGUE}${body}` };
      },
    };

    // フィード: 現行 Lume と同じ内容・同じパスで出す。
    //  - query "posts" 相当 = 日報を含む全記事 (posts) から新しい順に10件
    //  - 日付は git_date と同じ規則 (ファイル名の日 + 初回コミットの時刻)
    const commitTimes = firstCommitTimes(REPO_ROOT, BLOG_DIR);
    const feedCandidates = posts.slice(0, 30).map((p) => ({
      post: p,
      published: combineDate(
        new Date(`${p.stem.slice(0, 10)}T00:00:00Z`),
        commitTimes.get(`${BLOG_DIR}/${p.stem}.org`),
      ),
    }));
    feedCandidates.sort((a, b) => b.published.getTime() - a.published.getTime());

    const feedItems: FeedItem[] = await Promise.all(
      feedCandidates.slice(0, 10).map(async ({ post: p, published }) => {
        const source = await fs.readFile(p.file, "utf8");
        const { html } = await renderOrg(source, p.file, { math: "mathml" });
        return { title: p.title, url: p.url, contentHtml: html, published };
      }),
    );
    const lastBuild = latestArticleCommitDate(REPO_ROOT, BLOG_DIR);

    const feedRoutes = [
      {
        path: "/api/feed.xml",
        dependencies: blogDeps,
        render: () => ({
          contentType: "application/xml",
          body: renderRss(feedItems, lastBuild),
        }),
      },
      {
        path: "/api/feed.json",
        dependencies: blogDeps,
        render: () => ({
          contentType: "application/json",
          body: renderJsonFeed(feedItems),
        }),
      },
    ];

    // notFound() は開発サーバーの未マッチ応答にのみ使われ、静的ビルドでは
    // ファイルが出力されない。/404.html は明示的なルートとして持つ必要がある。
    const notFoundRoute = {
      path: "/404.html",
      title: "Page Not Found",
      render: () => {
        const body = renderToString(
          MainLayout({
            title: "Page Not Found",
            description: SITE_DESCRIPTION,
            styles: styles(),
            children: raw(renderToString(NotFoundPage({}) as any)),
          }) as any,
        );
        return { html: `${DOC_PROLOGUE}${body}`, status: 404 };
      },
    };

    // sitemap.xml: /404.html と /api/* を除く全ページURLを含む
    // (現行 sitemap プラグインの出力を本番で確認して合わせた)。
    const sitemapEntries = [
      homeRoute,
      ...articleRoutes,
      ...allRoutes,
      ...techRoutes,
      ...diaryRoutes,
      meRoute,
      infoRoute,
      hubRoute,
      mcpRoute,
    ].map((r) => r.path);

    const sitemapRoute = {
      path: "/sitemap.xml",
      render: () => {
        const lastmod = lastBuild.toISOString();
        const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemapEntries
  .map((p) => `  <url><loc>${SITE_URL}${p}</loc><lastmod>${lastmod}</lastmod></url>`)
  .join("\n")}
</urlset>
`;
        return { contentType: "application/xml", body };
      },
    };

    // sitemap.md: エージェント向けのMarkdown版サイトマップ。XML版 (/sitemap.xml) は
    // クローラ向けのURL一覧のみで記事タイトル・説明を持たないため、構造化ドキュメント
    // 階層としては別に用意する (agent-ready.dev のAgent Readability Specが要求)。
    const sitemapMdRoute = {
      path: "/sitemap.md",
      render: () => {
        const entry = (p: Post) =>
          `- [${p.title}](${SITE_URL}${p.url})${p.description ? `: ${p.description}` : ""}`;
        const body = `# ${SITE_TITLE} Sitemap

> 全ページのMarkdown版一覧。機械可読なURL一覧のみが必要な場合は [sitemap.xml](${SITE_URL}/sitemap.xml) を使う。

## Tech Articles

${techArticles.map(entry).join("\n")}

## Other Articles

${articles
  .filter((p) => !p.tags.includes("tech"))
  .map(entry)
  .join("\n")}

## Diary

${diaries.map(entry).join("\n")}

## Listing pages

- [全ての記事](${SITE_URL}/all/1): ページネーション一覧
- [技術記事](${SITE_URL}/tech/1): ページネーション一覧
- [日記](${SITE_URL}/diary/1): ページネーション一覧

## Static pages

- [About](${SITE_URL}/me.html)
- [Info](${SITE_URL}/info.html)
- [Hub](${SITE_URL}/hub.html)
`;
        return { contentType: "text/markdown; charset=utf-8", body };
      },
    };

    return [
      homeRoute,
      ...articleRoutes,
      ...allRoutes,
      ...techRoutes,
      ...diaryRoutes,
      meRoute,
      infoRoute,
      hubRoute,
      mcpRoute,
      notFoundRoute,
      sitemapRoute,
      sitemapMdRoute,
      ...feedRoutes,
    ];
  },

  notFound(context: { url: URL; assets: any }) {
    // devサーバーの未マッチ要求のうち、静的アセットやVite内部リクエストは
    // undefined を返して Vite の通常パイプライン (CSS変換・静的配信) に
    // フォールスルーさせる。ここで常に404ページを返すと、/src/style.css や
    // /@vite/client まで横取りして dev で CSS が一切効かなくなる
    // (ox-content SSGモードの shouldSkip と同等の判定)。
    const pathname = context.url.pathname;
    const viteInternalPrefixes = ["/@vite/", "/@fs/", "/@id/", "/__"];
    if (
      viteInternalPrefixes.some((prefix) => pathname.startsWith(prefix)) ||
      pathname.includes("/node_modules/") ||
      /\.(?:js|ts|css|scss|less|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|eot|json|map|mp4|webm|mp3|pdf)$/i.test(
        pathname,
      )
    ) {
      return undefined;
    }

    // 全ルートと同一CSSを参照する (routes() の cssHrefs と同じ計算)
    const cssHrefs: string[] = context.assets
      .ssrStylesheets({ modules: ["/src/_includes/layouts/post.tsx"] })
      .stylesheets.map((s: any) => s.href)
      .filter(Boolean);

    const body = renderToString(
      MainLayout({
        title: "Page Not Found",
        description: SITE_DESCRIPTION,
        styles: cssHrefs,
        children: raw(renderToString(NotFoundPage({}) as any)),
      }) as any,
    );
    return { html: `${DOC_PROLOGUE}${body}`, status: 404 };
  },
};

export default host;
