// Service worker: reads the Sketchfab model of a BuiltByBit map (host permissions: no CORS),
// stores it for the converter page, and opens the converter.
const UA_HEADERS = { Accept: "text/html,application/json,*/*;q=0.8" };

async function readModel(uid, title) {
  const embedRes = await fetch(`https://sketchfab.com/models/${uid}/embed`, { credentials: "omit", headers: UA_HEADERS });
  if (!embedRes.ok) throw new Error(`Sketchfab embed: HTTP ${embedRes.status}`);
  const embedHtml = await embedRes.text();

  let textures = null;
  try {
    const tRes = await fetch(`https://sketchfab.com/i/models/${uid}/textures?optimized=1`, { credentials: "omit", headers: UA_HEADERS });
    if (tRes.ok) {
      const j = await tRes.json();
      textures = j.results || null;
    }
  } catch { /* the converter will try again itself */ }

  return { uid, embedHtml, textures, title };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "convert") {
    (async () => {
      try {
        const model = await readModel(msg.uid, msg.title);
        await chrome.storage.session.set({ pendingModel: model });
        await chrome.tabs.create({ url: chrome.runtime.getURL("app/index.html?from=bbb") });
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e.message || String(e) });
      }
    })();
    return true; // async response
  }
});
