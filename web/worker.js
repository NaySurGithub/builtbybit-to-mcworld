// Runs unmineways (WebAssembly) off the main thread.
// The .glb is mounted with WORKERFS, so the 1 GB file is read from the Blob on demand, not copied.
import createUnmineways from "./wasm/unmineways.js";

let modulePromise = null;
function getModule(log) {
  if (!modulePromise) {
    modulePromise = createUnmineways({
      noInitialRun: true,
      // .wasm and .data live next to unmineways.js in ./wasm/, not at the site root
      locateFile: (file) => new URL("./wasm/" + file, import.meta.url).href,
      print: (s) => log(s),
      printErr: (s) => log(s),
    });
  }
  return modulePromise;
}

self.onmessage = async (e) => {
  const { id, glb, name, biome, yOffset, noFill, meta } = e.data;
  const lines = [];
  const log = (line) => {
    lines.push(line);
    self.postMessage({ type: "log", id, line });
  };
  let M = null;
  try {
    M = await getModule(log);
    for (const dir of ["/in", "/out"]) {
      try { M.FS.mkdir(dir); } catch { /* already there */ }
    }
    M.FS.mount(M.WORKERFS, { blobs: [{ name: "model.glb", data: glb }] }, "/in");

    const args = [
      "/in/model.glb",
      "-o", "/out/world.mcworld",
      "--name", name,
      "--biome", String(biome),
      "--palette", "/data/block_palette.nbt",
      "--preview", "/out/preview.png",
    ];
    if (yOffset != null) args.push("--y-offset", String(yOffset));
    if (noFill) args.push("--no-fill-interior");
    for (const [k, v] of Object.entries(meta || {})) args.push("--meta", `${k}=${String(v).replace(/[\r\n]/g, " ")}`);

    const code = M.callMain(args);
    if (code !== 0) {
      // Surface the real reason (the last "Error: ..." line) instead of only the exit code
      const reason = lines.filter((l) => /error/i.test(l)).pop();
      throw new Error(reason || `unmineways exited with code ${code}`);
    }

    const world = M.FS.readFile("/out/world.mcworld");
    const preview = M.FS.readFile("/out/preview.png");
    self.postMessage(
      { type: "done", id, world, preview, stdout: lines.join("\n") },
      [world.buffer, preview.buffer]
    );
  } catch (err) {
    self.postMessage({ type: "error", id, message: err && err.message ? err.message : String(err) });
  } finally {
    if (M) {
      for (const p of ["/out/world.mcworld", "/out/preview.png"]) {
        try { M.FS.unlink(p); } catch { /* ignore */ }
      }
      try { M.FS.unmount("/in"); } catch { /* ignore */ }
    }
  }
};
