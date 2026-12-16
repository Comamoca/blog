export default function Search() {
  return (
    <div className="mx-3">
      <label
        htmlFor="search_modal"
        className="text-gray-500 hover:text-gray-700 py-1 border-gray-500 cursor-pointer"
        title="検索"
      >
        <div className="w-3 md:w-10">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            className="lucide lucide-search"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
        </div>
      </label>

      <input type="checkbox" id="search_modal" className="modal-toggle" />
      <div className="modal modal-bottom sm:modal-middle" role="dialog">
        <div className="modal-box">
          <div className="flex flex-col h-96">
            <div className="flex justify-between items-center mb-4">
              {/* ダイアログの見出し。h3にすると全ページのh1より先に出現し見出し階層が
                  崩れるため、文書のアウトラインには含めない非見出し要素にする */}
              <p className="text-lg font-bold">検索</p>
              <label htmlFor="search_modal" className="btn btn-sm btn-circle btn-ghost">
                ✕
              </label>
            </div>
            {/* 入力と結果リストは ssg/search-client.ts が id を頼りに配線する */}
            <input
              type="search"
              id="search-input"
              className="input input-bordered w-full"
              placeholder="記事を検索"
              autocomplete="off"
              aria-label="記事を検索"
              aria-controls="search-results"
            />
            <p id="search-status" className="text-sm opacity-70 mt-2 mb-1" aria-live="polite"></p>
            <ul id="search-results" className="list-none flex-1 overflow-y-auto m-0 p-0"></ul>
          </div>
        </div>
        <label className="modal-backdrop" htmlFor="search_modal">
          Close
        </label>
      </div>
    </div>
  );
}
