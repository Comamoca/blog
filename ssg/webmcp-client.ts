/**
 * WebMCP: ブラウザ内のエージェントにサイト内検索をツールとして公開する。
 * navigator.modelContext が無い環境では何もしない。検索は ox-content のBM25ランタイム (ssg/search.ts)。
 */
export const WEBMCP_SCRIPT = `
(function () {
  var mc = (navigator && navigator.modelContext) || (document && document.modelContext);
  if (!mc || typeof mc.registerTool !== 'function') return;
  var runtime;
  mc.registerTool({
    name: 'search_blog',
    description: 'comamoca.dev の記事を全文検索し、一致した記事のURL・タイトル・抜粋を返す。',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: '検索語' } },
      required: ['query']
    },
    execute: async function (args) {
      runtime = runtime || await import('/search/ox-search.js');
      var results = await runtime.search(args.query, { limit: 10 });
      var items = results.map(function (r) { return { url: r.url, title: r.title, excerpt: r.snippet }; });
      return { content: [{ type: 'text', text: JSON.stringify(items) }] };
    }
  });
})();
`;
