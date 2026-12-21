// Usage: node build-bookmarklet.mjs https://<user>.github.io/<repo>/
// Writes bookmarklet.html (drag link) with the site URL baked in.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const page = process.argv[2] || "http://127.0.0.1:8000/";
const src = readFileSync(path.join(here, "bookmarklet.src.js"), "utf8").replace("__PAGE__", page);
const code = "javascript:" + encodeURIComponent(src.replace(/\n\s*/g, " "));
writeFileSync(
  path.join(here, "bookmarklet.html"),
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>mcworld bookmark</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#1b1f29}
a.fav{display:inline-block;padding:10px 16px;border-radius:8px;background:#1f9d63;color:#fff;text-decoration:none;font-weight:600}
</style></head><body>
<h1>“Send to mcworld” bookmark</h1>
<p>Drag this button to your bookmarks bar. Then, on a sketchfab.com model page, click it.</p>
<p><a class="fav" href="${code}">Send to mcworld</a></p>
<p>On a BuiltByBit map with a 3D preview, the same bookmark opens the model's Sketchfab page: click it a second time there.</p>
<p><a href="./">← Back to the converter</a> · <a href="tutorial.html">Step-by-step tutorial (with animations)</a></p>
</body></html>`
);
writeFileSync(path.join(here, "bookmarklet.txt"), code + "\n");
console.log("ok", page, code.length, "chars");
