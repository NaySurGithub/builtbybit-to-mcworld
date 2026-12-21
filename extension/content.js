// Adds a "Convert to mcworld" button on BuiltByBit resource pages that have a Sketchfab 3D preview.
(function () {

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

  function findUid() {
    return previewUidFromDoc(document);
  }

  function addButton(uid) {
    if (document.getElementById("mcworld-convert")) return;
    const b = document.createElement("button");
    b.id = "mcworld-convert";
    b.textContent = "Convert to mcworld";
    b.title = "Convert this map's 3D preview model to a Minecraft world";
    b.addEventListener("click", () => {
      b.disabled = true;
      b.textContent = "Converting…";
      const title = (document.title || "").replace(/\s*[|–-]\s*BuiltByBit.*$/i, "").trim();
      chrome.runtime.sendMessage({ type: "convert", uid, title }, (res) => {
        b.disabled = false;
        if (chrome.runtime.lastError || !res || !res.ok) {
          b.textContent = "Convert to mcworld";
          alert("Could not read the 3D model: " + (res && res.error ? res.error : (chrome.runtime.lastError && chrome.runtime.lastError.message) || "unknown error"));
        } else {
          b.textContent = "Convert to mcworld";
        }
      });
    });
    document.body.appendChild(b);
  }

  const uid = findUid();
  if (uid) addButton(uid);
})();
