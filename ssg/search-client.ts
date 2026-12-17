/**
 * 検索モーダルのクライアントスクリプト。main.tsx/post.tsxの両レイアウトから
 * 使う (レイアウトは互いに独立したトップレベル<html>なので共有できない)。
 *
 * PagefindUI のような既製UIは ox-content 側に無いため、入力欄と結果リストの
 * 描画はここで持つ。BM25本体は `/search/ox-search.js` (ox-content生成の素の
 * ESM) を初回入力時に動的importする。索引 (約3.4MB) のfetchはその中で
 * 遅延して起きるので、検索を開くまでネットワークは一切使わない。
 *
 * devサーバーでもランタイムと索引は配信される (ssg/search-dev.ts)。
 * Pagefind時代と違い `vp dev` でも検索が動く。
 */
import { SEARCH_RUNTIME_OPTIONS, SEARCH_RUNTIME_URL } from "./search.ts";

export const SEARCH_INIT_SCRIPT = `
(function () {
  var INPUT_ID = 'search-input';
  var FIELD_ID = 'search-field';
  var CLEAR_ID = 'search-clear';
  var RESULTS_ID = 'search-results';
  var STATUS_ID = 'search-status';
  var MODAL_ID = 'search_modal';
  var RUNTIME_URL = ${JSON.stringify(SEARCH_RUNTIME_URL)};
  var LIMIT = ${SEARCH_RUNTIME_OPTIONS.limit};
  var DEBOUNCE_MS = 120;

  var runtime = null;
  var timer = null;
  var generation = 0;

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
  }

  /** エスケープ済みスニペットの一致語を <mark> で囲む。 */
  function highlight(snippet, matches) {
    var html = escapeHtml(snippet);
    for (var i = 0; i < matches.length; i++) {
      var term = String(matches[i] || '');
      if (term.length === 0) continue;
      html = html.replace(
        new RegExp(escapeRegExp(escapeHtml(term)), 'gi'),
        function (hit) { return '<mark class="bg-yellow-200 text-inherit">' + hit + '</mark>'; }
      );
    }
    return html;
  }

  function setStatus(message) {
    var status = document.getElementById(STATUS_ID);
    if (status) status.textContent = message;
  }

  function render(results) {
    var list = document.getElementById(RESULTS_ID);
    if (!list) return;

    if (results.length === 0) {
      list.innerHTML = '';
      setStatus('一致する記事はありませんでした');
      return;
    }

    setStatus(results.length + '件');
    var html = '';
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      html += '<li class="border-b border-base-300 last:border-0">'
        + '<a class="block py-2 hover:bg-base-200 rounded px-2" href="' + escapeHtml(r.url) + '">'
        + '<span class="block font-bold">' + escapeHtml(r.title) + '</span>'
        + '<span class="block text-sm opacity-70">' + highlight(r.snippet || '', r.matches || []) + '</span>'
        + '</a></li>';
    }
    list.innerHTML = html;
  }

  function clearResults() {
    var list = document.getElementById(RESULTS_ID);
    if (list) list.innerHTML = '';
    setStatus('');
  }

  /** 入力が空のあいだはクリアボタンを押せなくする。 */
  function syncClearButton(input) {
    var clear = document.getElementById(CLEAR_ID);
    if (clear) clear.disabled = input.value.length === 0;
  }

  async function runSearch(query) {
    var current = ++generation;
    if (query.trim().length === 0) {
      clearResults();
      return;
    }

    try {
      if (!runtime) {
        setStatus('検索インデックスを読み込み中...');
        runtime = await import(RUNTIME_URL);
      }
      var results = await runtime.search(query, { limit: LIMIT });
      // 入力が進んでいたら古い結果で上書きしない
      if (current !== generation) return;
      render(results);
    } catch (err) {
      if (current !== generation) return;
      console.error('[search] failed:', err);
      setStatus('検索を実行できませんでした');
    }
  }

  function initializeSearch() {
    var input = document.getElementById(INPUT_ID);
    if (!input || input.dataset.searchBound === 'true') return;
    input.dataset.searchBound = 'true';

    /** デバウンスを待たずに即検索する (Enter)。 */
    function searchNow() {
      if (timer) clearTimeout(timer);
      timer = null;
      runSearch(input.value);
    }

    input.addEventListener('input', function () {
      var query = input.value;
      syncClearButton(input);
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { runSearch(query); }, DEBOUNCE_MS);
    });

    input.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      searchNow();
    });

    var clear = document.getElementById(CLEAR_ID);
    if (clear) {
      clear.addEventListener('click', function () {
        if (timer) clearTimeout(timer);
        timer = null;
        // 飛んでいる検索の結果で空の一覧を上書きさせない
        generation++;
        input.value = '';
        syncClearButton(input);
        clearResults();
        input.focus();
      });
    }

    // .input を label ではなく div で組んでいるぶん、枠内の余白を踏んだときの
    // フォーカス送り (label の既定動作) をここで補う
    var field = document.getElementById(FIELD_ID);
    if (field) {
      field.addEventListener('mousedown', function (event) {
        if (event.target !== field) return;
        event.preventDefault();
        input.focus();
      });
    }

    syncClearButton(input);

    // モーダルを開いたら入力欄へフォーカスする (daisyUIのcheckbox制御)
    var toggle = document.getElementById(MODAL_ID);
    if (toggle) {
      toggle.addEventListener('change', function () {
        if (toggle.checked) input.focus();
      });
    }
  }

  window.addEventListener('DOMContentLoaded', initializeSearch);
  if (document.readyState !== 'loading') {
    initializeSearch();
  }
})();
`;
