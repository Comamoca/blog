/**
 * devサーバーへ検索インデックスと検索ランタイムを生やすViteプラグイン。
 *
 * 本番ビルドでは `ssg/run-search.ts` が `dist/` へ静的ファイルとして書き出す
 * ので、このプラグインは `vp dev` のときだけ動く (`apply: "serve"`)。
 * 索引は初回リクエスト時に作り、`src/blog/` の変更で作り直す。下書き
 * (`#+DRAFT: true`) もdevでは検索に出す。
 *
 * ox-content本体の `ox-content:search` プラグインも同じ `/search-index.json`
 * にミドルウェアを張るが、`vite.config.ts` で `search: false` にしてあるため
 * 競合しない (無効時は resolveId/load も含め何もしない)。
 */
import type { Plugin } from "vite";
import * as path from "node:path";
import { BLOG_DIR, isPostSource, REPO_ROOT } from "./posts.ts";
import {
  buildBlogSearchIndex,
  buildSearchRuntime,
  SEARCH_INDEX_URL,
  SEARCH_RUNTIME_URL,
} from "./search.ts";

export function searchDev(): Plugin {
  return {
    name: "blog:search-dev",
    apply: "serve",

    configureServer(server) {
      const blogDir = path.join(REPO_ROOT, BLOG_DIR);
      let indexJson: string | null = null;
      let runtimeJs: string | null = null;

      server.watcher.on("all", (event, file) => {
        if (event !== "add" && event !== "change" && event !== "unlink") return;
        if (path.dirname(path.resolve(file)) !== blogDir) return;
        if (!isPostSource(path.basename(file))) return;
        indexJson = null;
      });

      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";

        if (url === SEARCH_RUNTIME_URL) {
          runtimeJs ??= buildSearchRuntime();
          res.setHeader("Content-Type", "text/javascript; charset=utf-8");
          res.end(runtimeJs);
          return;
        }

        if (url === SEARCH_INDEX_URL) {
          try {
            indexJson ??= await buildBlogSearchIndex(true);
          } catch (err) {
            next(err);
            return;
          }
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(indexJson);
          return;
        }

        next();
      });
    },
  };
}
