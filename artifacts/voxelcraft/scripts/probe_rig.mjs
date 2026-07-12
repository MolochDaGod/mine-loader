import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import fs from "node:fs";
globalThis.self = globalThis;
const fakeEl = () => ({ style:{}, addEventListener(){}, removeEventListener(){}, setAttribute(){}, appendChild(){}, getContext:()=>null, set src(_v){}, get src(){return "";} });
globalThis.document = { createElementNS: fakeEl, createElement: fakeEl };
globalThis.window = globalThis;
const loader = new FBXLoader();
const load = (f) => { const b = fs.readFileSync(f); return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset+b.byteLength), ""); };
for (const f of process.argv.slice(2)) {
  const g = load(f);
  const bones = []; let skinned = 0, meshes = 0;
  g.traverse(o => { if (o.isBone) bones.push(o.name); if (o.isSkinnedMesh) skinned++; else if (o.isMesh) meshes++; });
  const anims = (g.animations||[]).map(a => `${a.name}(${a.duration.toFixed(2)}s,${a.tracks.length}tr)`);
  console.log("=== " + f.split("/").slice(-1)[0]);
  console.log("  bones:", bones.length, bones.slice(0,8).join(","), bones.length>8?"...":"");
  console.log("  skinnedMeshes:", skinned, "staticMeshes:", meshes, "anims:", anims.join(" | ") || "none");
  if ((g.animations||[])[0]) console.log("  trackNames sample:", g.animations[0].tracks.slice(0,4).map(t=>t.name).join(", "));
}
