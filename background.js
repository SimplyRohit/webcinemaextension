/* 
  Firefox background script (Manifest V2)
  - Captures .m3u8 / .mpd from all frames (main + iframes)
  - Stores per-tab
  - Handles redirects so final resolved URLs are also captured
  - Exposes messaging API for popup (get/clear/export/open/capture toggle)
*/

const FILTER_EXTENSIONS = [".m3u8", ".mpd"]; // extend if you like
const linksByTab = new Map(); // tabId -> Set<string>
const captureEnabledByTab = new Map(); // tabId -> boolean (default true)

/** Ensure per-tab structures exist */
function ensureTab(tabId) {
  if (!linksByTab.has(tabId)) linksByTab.set(tabId, new Set());
  if (!captureEnabledByTab.has(tabId)) captureEnabledByTab.set(tabId, true);
}

/** Returns true if URL matches our interest */
function isTargetUrl(url) {
  const lower = url.toLowerCase();
  return FILTER_EXTENSIONS.some((ext) => lower.includes(ext));
}

/** Add link to a tab store */
function addLink(tabId, url) {
  if (typeof tabId !== "number") return;
  ensureTab(tabId);
  if (!captureEnabledByTab.get(tabId)) return; // respect toggle
  const set = linksByTab.get(tabId);
  set.add(url);
  // Persist a light snapshot for popup reloads
  browser.storage.local
    .set({ [`tab_${tabId}`]: Array.from(set) })
    .catch(() => {});
}

/** Clear links for a tab */
function clearLinks(tabId) {
  linksByTab.set(tabId, new Set());
  browser.storage.local.remove(`tab_${tabId}`).catch(() => {});
}

/** WebRequest listeners */

// 1) Direct requests (XMLHttpRequest/fetch/media/etc.)
browser.webRequest.onBeforeRequest.addListener(
  (details) => {
    try {
      if (isTargetUrl(details.url)) {
        addLink(details.tabId, details.url);
      }
    } catch (_) {}
  },
  { urls: ["<all_urls>"] },
  []
);

// 2) Redirects (so we capture the final Location as well)
browser.webRequest.onBeforeRedirect.addListener(
  (details) => {
    try {
      if (details.redirectUrl && isTargetUrl(details.redirectUrl)) {
        addLink(details.tabId, details.redirectUrl);
      }
    } catch (_) {}
  },
  { urls: ["<all_urls>"] }
);

// Housekeeping: clear on tab close
browser.tabs.onRemoved.addListener((tabId) => {
  linksByTab.delete(tabId);
  captureEnabledByTab.delete(tabId);
  browser.storage.local.remove(`tab_${tabId}`).catch(() => {});
});

// Housekeeping: clear when tab navigates (fresh page load)
browser.tabs.onUpdated.addListener((tabId, changeInfo, _tab) => {
  if (changeInfo.status === "loading") {
    clearLinks(tabId);
    // Keep capture setting as-is; do not flip it on navigation
  }
});

/** Messaging API for popup */
browser.runtime.onMessage.addListener(async (msg, sender) => {
  if (!msg || !msg.type) return;

  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const tabId = tab ? tab.id : sender.tab && sender.tab.id;

  switch (msg.type) {
    case "GET_LINKS": {
      ensureTab(tabId);
      const links = Array.from(linksByTab.get(tabId));
      return { links, capturing: captureEnabledByTab.get(tabId) === true };
    }

    case "CLEAR_LINKS": {
      clearLinks(tabId);
      return { ok: true };
    }

    case "TOGGLE_CAPTURE": {
      ensureTab(tabId);
      const current = captureEnabledByTab.get(tabId);
      captureEnabledByTab.set(tabId, !current);
      return { capturing: !current };
    }

    case "OPEN_LINK": {
      if (msg.url) await browser.tabs.create({ url: msg.url });
      return { ok: true };
    }

    case "EXPORT_LINKS": {
      ensureTab(tabId);
      const links = Array.from(linksByTab.get(tabId));
      const blob = new Blob([links.join("\n") + "\n"], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      // Return an object URL; popup will trigger the download
      return { blobUrl: url, suggestedName: "m3u8-links.txt" };
    }

    default:
      return;
  }
});
