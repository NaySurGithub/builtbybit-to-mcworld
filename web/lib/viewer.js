// Parses the Sketchfab viewer data out of a model's embed HTML.
// The embed HTML is fetched by the bookmarklet from sketchfab.com itself (same origin, so no CORS),
// then handed to this page. Same logic as sf-api.js fetchViewerInfo, minus the network call.

export function parseViewerFromEmbed(uid, embedHtml) {
  let m = embedHtml.match(/id="js-dom-data-prefetched-data"><!--([\s\S]*?)-->/);
  if (!m) {
    m = embedHtml.match(/js-dom-data-prefetched-data[^>]*>\s*<!--([\s\S]*?)-->/);
  }
  if (!m) throw new Error("Viewer data not found (private or deleted model?)");
  const raw = m[1].replace(/&#34;/g, '"');
  const data = JSON.parse(raw);
  let key = `/i/models/${uid}`;
  if (!(key in data)) {
    const alt = Object.keys(data).find((k) => k.startsWith(`/i/models/${uid}`));
    if (!alt) throw new Error(`Model ${uid} missing from viewer data`);
    key = alt;
  }
  return { info: data[key], embedHtml };
}
