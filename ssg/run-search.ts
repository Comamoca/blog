/**
 * `vp build` 完了後に実行するエントリポイント。
 * package.json の `build` スクリプトから呼ぶ (ssg/search.ts 参照)。
 *
 * ビルド成果物に
 *   - dist/search-index.json  (BM25索引。下書きは含めない)
 *   - dist/search/ox-search.js (ox-content生成のBM25ランタイム)
 * の2つを足す。Viteプラグインの closeBundle にしないのは、Pagefind時代と
 * 同じく oxContentCustomHost の出力書き出しとの発火順を保証できないため。
 */
import * as fs from "node:fs/promises";
import * as path from "node:path";
import {
  buildBlogSearchIndex,
  buildSearchRuntime,
  SEARCH_INDEX_URL,
  SEARCH_RUNTIME_URL,
} from "./search.ts";

const outDir = process.env.BUILD_OUTPUT_DIR ?? "dist";

const indexJson = await buildBlogSearchIndex(false);
const indexPath = path.join(outDir, SEARCH_INDEX_URL.slice(1));
await fs.writeFile(indexPath, indexJson);

const runtimePath = path.join(outDir, SEARCH_RUNTIME_URL.slice(1));
await fs.mkdir(path.dirname(runtimePath), { recursive: true });
await fs.writeFile(runtimePath, buildSearchRuntime());

const { doc_count: docCount } = JSON.parse(indexJson) as { doc_count: number };
console.log(
  `[search] indexed ${docCount} posts -> ${indexPath} (${(indexJson.length / 1024 / 1024).toFixed(2)} MB)`,
);
