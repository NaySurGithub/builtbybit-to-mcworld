// BuiltByBit listing pages: a "3D preview only" button.
// When on, the grid is rebuilt with only the cards whose map has a real 3D Preview, scanning the
// following listing pages until the page is full again. Off restores the original grid.
(function () {
  const CARD = ".structItem--resource";
  const RESOURCE_PATH = /^\/resources\/[^/]+\.\d+\/?$/; // e.g. /resources/some-map.94540/
  const CACHE_KEY = "mcw3d-cache";
  const MAX_PAGES = 15; // safety limit per click
  const CONCURRENCY = 1;      // one request at a time: BuiltByBit answers 429 (too many requests) otherwise
  const DELAY_MS = 1500;      // pause between requests
  const MAX_RETRIES = 4;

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

  function cardLink(card) {
    for (const a of card.querySelectorAll("a[href]")) {
      const u = new URL(a.getAttribute("href"), location.href);
      if (u.hostname === location.hostname && RESOURCE_PATH.test(u.pathname)) return u.pathname;
    }
    return null;
  }

  function loadCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
  }
  function saveCache(c) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* storage blocked */ }
  }

  async function hasPreview(path, cache) {
    if (path in cache) return cache[path];
    let res = null;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      await sleep(DELAY_MS);
      try { res = await fetch(path, { credentials: "include" }); } catch { res = null; }
      if (res && res.ok) break;
      if (res && res.status === 429) {
        // wait longer each time, honouring Retry-After when the server gives it
        const ra = Number(res.headers.get("Retry-After")) || 0;
        await sleep(Math.max(ra * 1000, 10000 * (attempt + 1)));
      }
    }
    if (!res || !res.ok) { stats.failed++; stats.lastStatus = res ? res.status : "network"; return null; } // not cached
    const has = previewUidFromDoc(new DOMParser().parseFromString(await res.text(), "text/html")) !== null;
    cache[path] = has;
    return has;
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function pageUrl(n) {
    const u = new URL(location.href);
    u.searchParams.set("page", String(n));
    return u.toString();
  }

  // Cards of listing page n, parsed from the server HTML (same cookies, same site).
  async function listingCards(n) {
    await sleep(DELAY_MS);
    const res = await fetch(pageUrl(n), { credentials: "include" });
    if (!res.ok) return [];
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    return [...doc.querySelectorAll(CARD)];
  }

  function currentCards() {
    return [...document.querySelectorAll(CARD)];
  }

  function mountButton(onToggle) {
    const b = document.createElement("button");
    b.id = "mcw-3d-filter";
    b.textContent = "3D preview only: off";
    b.addEventListener("click", () => onToggle(b));
    document.body.appendChild(b);
    return b;
  }

  let original = null; // { parent, marker, nodes }
  const stats = { failed: 0, lastStatus: null };

  async function applyFilter(b) {
    const cards = currentCards();
    if (!cards.length) return;
    const target = cards.length;
    const parent = cards[0].parentElement;
    const cache = loadCache();
    const matches = [];
    const seen = new Set();
    let scanned = 0;

    for (let page = currentPage(); page < currentPage() + MAX_PAGES && matches.length < target; page++) {
      const pageCards = page === currentPage() ? cards : await listingCards(page);
      if (!pageCards.length) break;
      const queue = pageCards.filter((c) => {
        const link = cardLink(c);
        if (!link || seen.has(link)) return false;
        seen.add(link);
        return true;
      });
      for (let i = 0; i < queue.length && matches.length < target; i += CONCURRENCY) {
        const batch = queue.slice(i, i + CONCURRENCY);
        const results = await Promise.all(batch.map(async (c) => ({ c, has: await hasPreview(cardLink(c), cache) })));
        for (const r of results) {
          scanned++;
          if (r.has && matches.length < target) matches.push(r.c);
        }
        const failNote = stats.failed ? ` · ${stats.failed} failed (HTTP ${stats.lastStatus})` : "";
        b.textContent = `Checking 3D previews… ${scanned} maps, ${matches.length}/${target}${failNote}`;
      }
    }
    saveCache(cache);
    console.info("[mcw] scanned", scanned, "matches", matches.length, "failed", stats.failed, "lastStatus", stats.lastStatus);

    // Rebuild the grid with the matching cards, keeping the original ones for "off".
    const marker = document.createComment("mcw-3d-grid");
    original = { parent, marker, nodes: cards };
    for (const c of cards) c.remove();
    parent.insertBefore(marker, parent.firstChild);
    const frag = document.createDocumentFragment();
    for (const m of matches) frag.appendChild(document.importNode(m, true));
    parent.insertBefore(frag, marker.nextSibling);
    b.textContent = matches.length ? `3D preview only: on (${matches.length})` : "3D preview only: on (none found)";
  }

  function restore(b) {
    if (original) {
      const { parent, marker, nodes } = original;
      document.querySelectorAll(CARD).forEach((n) => n.remove());
      for (const n of nodes) parent.insertBefore(n, marker); // in order, all before the marker
      marker.remove();
      original = null;
    }
    b.textContent = "3D preview only: off";
  }

  function currentPage() {
    return Number(new URL(location.href).searchParams.get("page")) || 1;
  }

  // Only on listing pages (not on a single map page).
  if (RESOURCE_PATH.test(location.pathname) || currentCards().length < 3) return;
  let on = false;
  const b = mountButton(async (btn) => {
    if (on) { restore(btn); on = false; return; }
    on = true;
    btn.disabled = true;
    try { await applyFilter(btn); } finally { btn.disabled = false; }
  });
})();
