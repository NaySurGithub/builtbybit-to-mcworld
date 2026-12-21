// On BuiltByBit listing pages: adds a "3D preview only" button. When on, each map page is checked
// for a Sketchfab 3D preview (cached), and the cards without one are hidden.
(function () {
  const RESOURCE_PATH = /^\/resources\/[^/]+\.\d+\/?$/; // e.g. /resources/some-map.94540/
  const CACHE_KEY = "mcw3d-cache";

  // The real 3D Preview: the "3D Preview" tab link to the Sketchfab model, or the embedded #sketchfabPane.
  function previewUidFromDoc(doc) {
    for (const a of doc.querySelectorAll("a.tabs-tab")) {
      if (a.textContent.trim().toLowerCase() !== "3d preview") continue;
      const m = (a.getAttribute("href") || "").match(/sketchfab\.com\/models\/([a-f0-9]{32})/i);
      if (m) return m[1].toLowerCase();
    }
    const frame = doc.querySelector("#sketchfabPane iframe");
    const fm = frame && (frame.getAttribute("src") || "").match(/sketchfab\.com\/models\/([a-f0-9]{32})/i);
    return fm ? fm[1].toLowerCase() : null;
  }

  function resourceLinks() {
    const seen = new Map();
    for (const a of document.querySelectorAll("a[href]")) {
      let url;
      try { url = new URL(a.getAttribute("href"), location.href); } catch { continue; }
      if (url.hostname !== location.hostname || !RESOURCE_PATH.test(url.pathname)) continue;
      const key = url.pathname;
      if (!seen.has(key)) seen.set(key, { href: url.pathname, anchors: [] });
      seen.get(key).anchors.push(a);
    }
    return [...seen.values()];
  }

  function cardOf(a) {
    return a.closest("li, article, [class*='resource'], [class*='card']") || a.parentElement;
  }

  function loadCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
  }
  function saveCache(c) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* storage full or blocked */ }
  }

  async function hasPreview(href, cache) {
    if (href in cache) return cache[href];
    const res = await fetch(href, { credentials: "include" });
    if (!res.ok) return null; // unknown: do not cache
    const html = await res.text();
    const has = previewUidFromDoc(new DOMParser().parseFromString(html, "text/html")) !== null;
    cache[href] = has;
    return has;
  }

  function mountButton(onToggle) {
    const b = document.createElement("button");
    b.id = "mcw-3d-filter";
    b.textContent = "3D preview only: off";
    b.addEventListener("click", () => onToggle(b));
    document.body.appendChild(b);
    return b;
  }

  async function applyFilter(b, on, links) {
    const cache = loadCache();
    let done = 0;
    const queue = links.slice();
    async function worker() {
      while (queue.length) {
        const link = queue.shift();
        const has = await hasPreview(link.href, cache);
        done++;
        b.textContent = `Checking 3D previews… ${done}/${links.length}`;
        for (const a of link.anchors) {
          const card = cardOf(a);
          if (card) card.style.display = has === false ? "none" : "";
        }
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    saveCache(cache);
    b.textContent = "3D preview only: on";
  }

  function showAll(links) {
    for (const link of links) for (const a of link.anchors) {
      const card = cardOf(a);
      if (card) card.style.display = "";
    }
  }

  const links = resourceLinks();
  if (links.length < 5 || RESOURCE_PATH.test(location.pathname)) return; // not a listing page
  let on = false;
  mountButton((b) => {
    on = !on;
    if (on) applyFilter(b, on, links);
    else { showAll(links); b.textContent = "3D preview only: off"; }
  });
})();
