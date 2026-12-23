// Sketchfab (or BuiltByBit -> Sketchfab) model -> Minecraft Bedrock .mcworld, entirely in the browser.
// 1) model received from the bookmarklet (or a dropped .zip/.glb)  2) rights  3) settings -> convert.

// chrome.* shim: the downloader's lib/ was written for an extension.
// Only runtime.getURL (wasm path) and storage (prefs/key cache) are used.
if (!(globalThis.chrome && globalThis.chrome.runtime && globalThis.chrome.runtime.id)) globalThis.chrome = {
  runtime: { getURL: (p) => new URL(p, location.href).href, connect: () => { throw new Error("no port"); } },
  storage: { local: { get: async () => ({}), set: async () => {} } },
};

// Inside the extension the converter lives in app/, so asset paths must be resolved there.
if (globalThis.chrome && chrome.runtime && chrome.runtime.id) {
  const extGetURL = chrome.runtime.getURL.bind(chrome.runtime);
  chrome.runtime.getURL = (p) => extGetURL("app/" + p);
}

const { downloadModel, } = await import("./lib/pipeline.js");
const { sanitizeName } = await import("./lib/sf-api.js");
const { parseViewerFromEmbed } = await import("./lib/viewer.js");
const { detectMinecraftGlb } = await import("./lib/mcdetect.js");
const { unzipSync, zipSync } = await import("./fflate.js");


// Adds a small info file at the root of the .mcworld (ignored by Minecraft, readable by anyone who unzips it).
const CONVERTER_INFO = {
  generator: "builtbybit-to-mcworld",
  repository: "https://github.com/NaySurGithub/builtbybit-to-mcworld",
  converter: "Unmineways (WebAssembly)",
  version: "1.0.0",
};
function addWorldInfo(worldBytes, sourceInfo) {
  const files = unzipSync(worldBytes);
  const info = { ...CONVERTER_INFO, converted_at: new Date().toISOString(), ...sourceInfo };
  files["mcworld_info.json"] = new TextEncoder().encode(JSON.stringify(info, null, 2));
  return zipSync(files, { level: 6 });
}

const SKETCHFAB_ORIGIN = "https://sketchfab.com";
const $ = (id) => document.getElementById(id);
const worker = new Worker("./worker.js", { type: "module" });

let job = null; // { uid, sourceUrl, info, embedHtml, name, author, glbBlob?, zipBytes? }
let nextId = 1;
const pending = new Map();

worker.onmessage = (e) => {
  const d = e.data;
  const p = pending.get(d.id);
  if (!p) return;
  if (d.type === "log") p.onLog(d.line);
  if (d.type === "done") { pending.delete(d.id); p.resolve(d); }
  if (d.type === "error") { pending.delete(d.id); p.reject(new Error(d.message)); }
};
function convert(params, onLog) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onLog });
    worker.postMessage({ id, ...params });
  });
}

function show(section) {
  for (const id of ["entry", "c1", "c2", "c3", "run", "result"]) {
    $(id).hidden = id !== section;
  }
}
function setSteps(n) {
  for (let i = 1; i <= 3; i++) {
    $("s" + i).className = i < n ? "done" : i === n ? "on" : "";
  }
}
function err(msg) { $("err").textContent = msg || ""; }
function log(line) {
  const el = $("log");
  el.textContent += (el.textContent ? "\n" : "") + line;
  el.scrollTop = el.scrollHeight;
}

// ----- Step 0: receive the model ---------------------------------------------
// The bookmarklet (run on sketchfab.com) opens this page with ?handoff=1, then sends the model.
function acceptModel(uid, embedHtml, pageTitle, texturesResults) {
  const { info, embedHtml: html } = parseViewerFromEmbed(uid, embedHtml);
  job = {
    uid,
    sourceUrl: `${SKETCHFAB_ORIGIN}/models/${uid}`,
    info,
    embedHtml: html,
    name: sanitizeName(info.name || uid),
    author: (info.user && (info.user.displayName || info.user.username)) || "unknown",
    pageTitle,
    texturesResults,
  };
  $("mName").textContent = info.name || uid;
  $("mAuthor").textContent = "by " + job.author;
  $("wname").value = job.name;
  setSteps(1);
  show("c1");
}

window.addEventListener("message", (ev) => {
  if (ev.origin !== SKETCHFAB_ORIGIN) return;
  const d = ev.data || {};
  if (d.type === "mcworld-model" && /^[a-f0-9]{32}$/i.test(d.uid || "")) {
    try {
      acceptModel(d.uid.toLowerCase(), d.embedHtml, d.name, d.textures || null);
    } catch (e) {
      err(e.message);
    }
  }
});

// Opened by the BuiltByBit extension button: the model was already read from the page.
if (new URLSearchParams(location.search).get("from") === "bbb" && globalThis.chrome && chrome.storage) {
  chrome.storage.session.get("pendingModel").then(({ pendingModel }) => {
    if (!pendingModel) { err("No model received. Click 'Convert to mcworld' on the BuiltByBit page again."); return; }
    acceptModel(pendingModel.uid, pendingModel.embedHtml, pendingModel.title, pendingModel.textures);
  });
}

// Tell the bookmarklet we are ready (it opened us, so window.opener is set).
if (new URLSearchParams(location.search).get("handoff") === "1" && window.opener) {
  window.opener.postMessage({ type: "mcworld-ready" }, "*");
}

// Paste a link (skfb.ly or sketchfab.com): we open it, the redirect lands on the model page,
// where the bookmarklet is clicked. A page on GitHub Pages cannot resolve the short link itself (CORS).
$("openLink").onclick = () => {
  err("");
  const raw = $("link").value.trim();
  if (!/^https:\/\/(skfb\.ly\/[A-Za-z0-9]+|(www\.)?sketchfab\.com\/)/i.test(raw)) {
    err("Invalid link: use a skfb.ly/… or sketchfab.com/… link.");
    return;
  }
  const w = window.open(raw, "_blank");
  if (!w) err("Allow pop-ups to open the link.");
  else $("linkHint").hidden = false;
};

// Drop a .zip (from sketchfab-downloader) or a .glb directly.
const drop = $("drop");
drop.addEventListener("dragover", (e) => { e.preventDefault(); });
drop.addEventListener("drop", async (e) => {
  e.preventDefault();
  err("");
  const file = e.dataTransfer.files[0];
  if (!file) return;
  try {
    const lower = file.name.toLowerCase();
    let glb = null;
    if (lower.endsWith(".zip")) {
      const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
      const name = Object.keys(files).find((n) => n.toLowerCase().endsWith(".glb"));
      if (!name) throw new Error("No .glb in this ZIP.");
      glb = new Blob([files[name]]);
    } else if (lower.endsWith(".glb")) {
      glb = file;
    } else {
      throw new Error("Drop a .zip or a .glb.");
    }
    const det = await detectMinecraftGlb(glb);
    if (!det.isMinecraft) {
      throw new Error("This is not a Minecraft map exported by Mineways (no Mineways atlas in the GLB). Nothing was converted.");
    }
    job = { uid: null, sourceUrl: null, glbBlob: glb, name: sanitizeName(file.name.replace(/\.(zip|glb)$/i, "")), author: "local file" };
    $("mName").textContent = file.name;
    $("mAuthor").textContent = "local file · Mineways atlas detected (" + det.atlases[0] + ")";
    $("wname").value = job.name;
    setSteps(1);
    show("c1");
  } catch (e2) {
    err(e2.message);
  }
});

// ----- Confirmations ------------------------------------------------------------
$("c1ok").onclick = () => { setSteps(2); show("c2"); };
$("reset1").onclick = () => { job = null; setSteps(1); show("entry"); };
$("rights").onchange = () => { $("c2ok").disabled = !$("rights").checked; };
$("c2ok").onclick = () => { setSteps(3); show("c3"); };
$("back3").onclick = () => { setSteps(2); show("c2"); };

$("c3ok").onclick = async () => {
  $("c3ok").disabled = true;
  show("run");
  setSteps(3);
  $("log").textContent = "";
  $("stageLine").textContent = "Downloading…";
  const checks = [];
  try {
    // 1. Download (Sketchfab) or use the dropped file
    let glb = job.glbBlob;
    if (!glb) {
      log("Downloading the model from Sketchfab…");
      const dl = await downloadModel(job.sourceUrl, log, {
        downloadTextures: true,
        skipZip: true, // we only need the .glb, no need to zip and unzip 1 GB
        texturesResults: job.texturesResults,
        viewer: { info: job.info, embedHtml: job.embedHtml },
      });
      const glbFile = dl.files.find((f) => f.name.toLowerCase().endsWith(".glb"));
      if (!glbFile) throw new Error("No .glb in the downloaded model.");
      glb = new Blob([glbFile.data]);
    }
    const magic = String.fromCharCode(...new Uint8Array(await glb.slice(0, 4).arrayBuffer()));
    checks.push({
      label: "Download",
      ok: magic === "glTF" && glb.size > 0,
      detail: `${(glb.size / 1048576).toFixed(0)} MB · ${magic === "glTF" ? "valid GLB" : "not a GLB"}`,
    });
    if (magic !== "glTF") throw new Error("The file is not a valid GLB.");

    // Detection: refuse anything that is not a Mineways map (no conversion, no garbage world)
    const det = await detectMinecraftGlb(glb);
    checks.push({
      label: "Minecraft detection",
      ok: det.isMinecraft,
      detail: det.isMinecraft
        ? `Mineways atlas found (${det.atlases[0]})`
        : "no Mineways atlas: not a Minecraft map",
    });
    if (!det.isMinecraft) throw new Error("This is not a Minecraft map exported by Mineways. Nothing was converted.");

    // 2. Convert in the worker
    $("stageLine").textContent = "Converting with Unmineways (WebAssembly)…";
    const biome = Number($("biome").value);
    const yRaw = $("yoff").value;
    const res = await convert({
      glb,
      name: $("wname").value.trim() || job.name,
      biome: Number.isInteger(biome) && biome >= 0 ? biome : 1,
      yOffset: yRaw === "" ? null : Number(yRaw),
      noFill: $("nofill").checked,
      meta: {
        source: job.uid ? "sketchfab" : "local-file",
        source_model_uid: job.uid || "",
        source_model_name: job.info ? job.info.name : job.name,
      },
    }, log);

    res.world = addWorldInfo(res.world, {
      source: job.uid ? "sketchfab" : "local file",
      source_model_uid: job.uid || null,
      source_model_name: job.info ? job.info.name : job.name,
      world_name: $("wname").value.trim() || job.name,
    });

    const m = (re) => { const x = res.stdout.match(re); return x ? Number(x[1]) : null; };
    // "Unmapped Mineways tiles: 0 (100% mapped!)" or "Unmapped Mineways tiles (9):"
    const unmapped = m(/Unmapped Mineways tiles(?::\s*|\s*\()(\d+)/);
    const subChunks = m(/SubChunks:\s*(\d+)/);
    const chunks = m(/Chunks:\s*(\d+)/);
    const blockTypes = m(/Unique Bedrock block types:\s*(\d+)/);
    checks.push({
      label: "Conversion",
      ok: (blockTypes || 0) >= 10 && (unmapped ?? 99) <= 5 && (subChunks || 0) > 0,
      detail: `${blockTypes ?? "?"} block types · ${unmapped ?? "?"} texture type(s) not recognised`,
    });

    if (!checks[checks.length - 1].ok) throw new Error("The converter did not recognise this model's textures as Mineways blocks. Nothing was saved.");

    // 3. Check the .mcworld is a real Bedrock world (zip with level.dat and db/)
    const entries = Object.keys(unzipSync(res.world));
    const hasLevel = entries.some((n) => n.endsWith("level.dat"));
    const hasDb = entries.some((n) => n.startsWith("db/") || n.includes("/db/"));
    checks.push({
      label: "Bedrock world",
      ok: hasLevel && hasDb && (subChunks || 0) > 0,
      detail: `${subChunks ?? "?"} subchunks · ${chunks ?? "?"} chunks · level.dat ${hasLevel ? "present" : "missing"}`,
    });

    renderResult(checks, res);
    $("stageLine").textContent = checks.every((c) => c.ok) ? "Done ✅" : "Done with warnings ⚠️";
  } catch (e) {
    checks.push({ label: "Error", ok: false, detail: e.message });
    renderResult(checks, null);
    $("stageLine").textContent = "Failed ❌";
    err(e.message);
  } finally {
    $("c3ok").disabled = false;
  }
};

function renderResult(checks, res) {
  $("checks").innerHTML = checks.map((c) =>
    `<div class="row"><div class="dot ${c.ok ? "ok" : "ko"}">${c.ok ? "✓" : "✗"}</div>` +
    `<div><b>${c.label}</b><div class="muted">${c.detail}</div></div></div>`).join("");
  $("result").hidden = false;
  if (res) {
    const name = ($("wname").value.trim() || job.name || "world") + ".mcworld";
    const url = URL.createObjectURL(new Blob([res.world], { type: "application/zip" }));
    $("dl").href = url;
    $("dl").download = name;
    const purl = URL.createObjectURL(new Blob([res.preview], { type: "image/png" }));
    $("prev").src = purl;
    $("prev").hidden = false;
  }
}
