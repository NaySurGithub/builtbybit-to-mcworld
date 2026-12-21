(function () {
  var PAGE = "__PAGE__";
  var ORIGIN = new URL(PAGE).origin;
  var html = document.documentElement.outerHTML;
  if (/(^|\.)builtbybit\.com$/.test(location.hostname)) {
    var bb = html.match(/sketchfab\.com\/models\/([a-f0-9]{32})/i) || html.match(/\.init\(\s*["']([a-f0-9]{32})["']/i);
    if (!bb) { alert("No Sketchfab 3D preview on this page."); return; }
    window.open("https://sketchfab.com/models/" + bb[1].toLowerCase());
    alert("The model's Sketchfab page is open. Click the bookmark again there.");
    return;
  }
  if (!/(^|\.)sketchfab\.com$/.test(location.hostname)) {
    alert("Open a model page on sketchfab.com (or a BuiltByBit map).");
    return;
  }
  var m = location.href.match(/[a-f0-9]{32}/i);
  if (!m) { alert("No model ID in this address."); return; }
  var uid = m[0].toLowerCase();
  var texturesP = fetch("/i/models/" + uid + "/textures?optimized=1", { credentials: "omit" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { return j && j.results ? j.results : null; })
    .catch(function () { return null; });
  Promise.all([
    fetch("/models/" + uid + "/embed", { credentials: "omit" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); }),
    texturesP
  ])
    .then(function (both) {
      var embedHtml = both[0];
      var textures = both[1];
      var w = window.open(PAGE + "?handoff=1", "mcworld");
      if (!w) { alert("Allow pop-ups for sketchfab.com and try again."); return; }
      var sent = false;
      function onMsg(ev) {
        if (ev.source !== w || ev.origin !== ORIGIN || sent) return;
        if (!ev.data || ev.data.type !== "mcworld-ready") return;
        sent = true;
        window.removeEventListener("message", onMsg);
        w.postMessage({ type: "mcworld-model", uid: uid, embedHtml: embedHtml, textures: textures, name: document.title }, ORIGIN);
      }
      window.addEventListener("message", onMsg);
    })
    .catch(function (e) { alert("Could not read the model: " + e.message); });
})();
