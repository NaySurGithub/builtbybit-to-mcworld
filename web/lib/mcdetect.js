// Is this .glb a Minecraft map exported by Mineways?
//
// Rule (no false positive on ordinary models): the GLB JSON must reference a texture atlas whose name
// is one Mineways writes ("Mineways2Skfb-RGBA.png", "terrainExt.png", ...). Titles, tags and
// descriptions are NOT used: they are unreliable (a real map can be called "Epic Dungeons").
// Models without that atlas are refused rather than converted into garbage.

const ATLAS_NAME = /mineways|terrainext/i;

function readGlbJson(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(...bytes.subarray(0, 4));
  if (magic !== "glTF") throw new Error("Not a GLB file (no glTF header).");
  const chunkLen = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== 0x4e4f534a) throw new Error("GLB has no JSON chunk at the start.");
  const json = new TextDecoder().decode(bytes.subarray(20, 20 + chunkLen));
  return JSON.parse(json);
}

// Reads only the header and JSON chunk of a Blob (no need to load a 1 GB file).
export async function detectMinecraftGlb(blob) {
  const head = new Uint8Array(await blob.slice(0, 20).arrayBuffer());
  const chunkLen = new DataView(head.buffer).getUint32(12, true);
  const bytes = new Uint8Array(await blob.slice(0, 20 + chunkLen).arrayBuffer());
  const gltf = readGlbJson(bytes);

  const atlases = (gltf.images || [])
    .map((i) => i.name || i.uri || "")
    .filter((n) => ATLAS_NAME.test(n));
  const materials = (gltf.materials || []).map((m) => m.name || "").filter(Boolean);

  return {
    isMinecraft: atlases.length > 0,
    atlases,
    materialsSample: materials.slice(0, 8),
    materialCount: materials.length,
  };
}
