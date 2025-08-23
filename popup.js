// Popup UI logic
const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");
const refreshBtn = document.getElementById("refresh");
const copyBtn = document.getElementById("copyAll");
const exportBtn = document.getElementById("exportAll");
const clearBtn = document.getElementById("clearAll");
const toggleBtn = document.getElementById("toggleCapture");

// Helper for messaging the background
async function bgMessage(payload) {
  return await browser.runtime.sendMessage(payload);
}

function render(links) {
  listEl.innerHTML = "";
  if (!links || links.length === 0) {
    emptyEl.style.display = "block";
    return;
  }
  emptyEl.style.display = "none";
  links.forEach((url) => {
    const li = document.createElement("li");
    li.className = "item";

    const urlSpan = document.createElement("span");
    urlSpan.className = "url";
    urlSpan.textContent = url;

    const openBtn = document.createElement("button");
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", async () => {
      const randomId = Math.random().toString(36).substring(2, 12); // random string
      const targetUrl = `https://webcinema.vercel.app/watchparty/${randomId}?wpurl=${encodeURIComponent(
        url
      )}&method=player`;
      await bgMessage({ type: "OPEN_LINK", url: targetUrl });
    });

    const copyBtn = document.createElement("button");
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(url);
    });

    li.appendChild(urlSpan);
    li.appendChild(openBtn);
    li.appendChild(copyBtn);
    listEl.appendChild(li);
  });
}

async function refresh() {
  const res = await bgMessage({ type: "GET_LINKS" });
  render(res.links || []);
  if (res.capturing) {
    toggleBtn.classList.add("active");
    toggleBtn.textContent = "⏵ Capturing";
    toggleBtn.title = "Click to pause capture";
  } else {
    toggleBtn.classList.remove("active");
    toggleBtn.textContent = "⏸ Paused";
    toggleBtn.title = "Click to resume capture";
  }
}

refreshBtn.addEventListener("click", refresh);

copyBtn.addEventListener("click", async () => {
  const res = await bgMessage({ type: "GET_LINKS" });
  const text = (res.links || []).join("\n");
  await navigator.clipboard.writeText(text);
});

exportBtn.addEventListener("click", async () => {
  const res = await bgMessage({ type: "EXPORT_LINKS" });
  if (!res || !res.blobUrl) return;
  const a = document.createElement("a");
  a.href = res.blobUrl;
  a.download = res.suggestedName || "m3u8-links.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke later; Firefox handles life-cycle for object URLs within popup, safe to skip explicit revoke here
});

clearBtn.addEventListener("click", async () => {
  await bgMessage({ type: "CLEAR_LINKS" });
  await refresh();
});

toggleBtn.addEventListener("click", async () => {
  const res = await bgMessage({ type: "TOGGLE_CAPTURE" });
  await refresh();
});

// First load
refresh();
