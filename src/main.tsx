// src/main.tsx
import { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import browser from "webextension-polyfill";

type BgResponse = {
  links?: string[];
  capturing?: boolean;
  blobUrl?: string;
  suggestedName?: string;
};

// helper to send message to background
async function bgMessage(payload: any): Promise<BgResponse> {
  return await browser.runtime.sendMessage(payload);
}

function Popup() {
  const [links, setLinks] = useState<string[]>([]);
  const [capturing, setCapturing] = useState(false);

  async function refresh() {
    const res = await bgMessage({ type: "GET_LINKS" });
    setLinks(res.links || []);
    setCapturing(!!res.capturing);
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="min-w-[360px] text-sm font-sans">
      {/* Header */}
      <header className="flex items-center justify-between px-3 py-2 bg-black text-white">
        <h1 className="text-base font-semibold">M3U8 Sniffer</h1>
        <button
          id="toggleCapture"
          className={`px-3 py-1 rounded-md ${
            capturing ? "bg-green-700" : "bg-gray-700"
          }`}
          title={
            capturing ? "Click to pause capture" : "Click to resume capture"
          }
          onClick={async () => {
            await bgMessage({ type: "TOGGLE_CAPTURE" });
            refresh();
          }}
        >
          {capturing ? "⏵ Capturing" : "⏸ Paused"}
        </button>
      </header>

      {/* Controls */}
      <main className="p-3">
        <div className="flex gap-2 mb-3">
          <button
            onClick={refresh}
            className="px-3 py-1 rounded-md border bg-gray-100 hover:bg-gray-200"
          >
            Refresh
          </button>
          <button
            onClick={async () => {
              const res = await bgMessage({ type: "GET_LINKS" });
              const text = (res.links || []).join("\n");
              await navigator.clipboard.writeText(text);
            }}
            className="px-3 py-1 rounded-md border bg-gray-100 hover:bg-gray-200"
          >
            Copy
          </button>
          <button
            onClick={async () => {
              const res = await bgMessage({ type: "EXPORT_LINKS" });
              if (!res || !res.blobUrl) return;
              const a = document.createElement("a");
              a.href = res.blobUrl;
              a.download = res.suggestedName || "m3u8-links.txt";
              a.click();
            }}
            className="px-3 py-1 rounded-md border bg-gray-100 hover:bg-gray-200"
          >
            Export
          </button>
          <button
            onClick={async () => {
              await bgMessage({ type: "CLEAR_LINKS" });
              refresh();
            }}
            className="px-3 py-1 rounded-md border bg-gray-100 hover:bg-gray-200"
          >
            Clear
          </button>
        </div>

        {/* Links List */}
        {links.length === 0 ? (
          <div className="text-gray-500 text-center py-4">
            No links captured yet.
          </div>
        ) : (
          <ul className="border rounded-md max-h-[400px] overflow-auto">
            {links.map((url, idx) => (
              <li
                key={idx}
                className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-2 py-1 border-b last:border-0"
              >
                <span className="break-all text-xs">{url}</span>
                <button
                  className="px-2 py-1 rounded-md border text-xs bg-white hover:bg-gray-100"
                  onClick={async () => {
                    const randomId = Math.random()
                      .toString(36)
                      .substring(2, 12);
                    const targetUrl = `https://webcinema.vercel.app/watchparty/${randomId}?wpurl=${encodeURIComponent(
                      url
                    )}&method=player`;
                    await bgMessage({ type: "OPEN_LINK", url: targetUrl });
                  }}
                >
                  Open
                </button>
                <button
                  className="px-2 py-1 rounded-md border text-xs bg-white hover:bg-gray-100"
                  onClick={async () => {
                    await navigator.clipboard.writeText(url);
                  }}
                >
                  Copy
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <footer className="px-3 py-2 border-t text-gray-500 text-xs">
        Per-tab capture. Works for cross-origin iframes.
      </footer>
    </div>
  );
}

// render
ReactDOM.createRoot(document.getElementById("root")!).render(<Popup />);
