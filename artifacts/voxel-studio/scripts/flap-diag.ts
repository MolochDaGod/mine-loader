// Headless diagnostic: does the flock wing-flap vertex shader actually have
// vertices to move for the bird (Chicken) and skywing (robo_wings) models?
//
// Mirrors EntityModels.normalize (unit height, feet y=0, centered) +
// buildMergedGeometry (bake world transforms), then applies the SAME band
// test as CreatureSystem.makeFlapMaterial:
//   |x| > WING_HINGE_X && WING_BOTTOM_Y < y < WING_TOP_Y
// and reports the fraction of verts in the band and the max displacement the
// shader would produce at full amplitude.
//
// Run: cd artifacts/voxel-studio && npx tsx scripts/flap-diag.ts
import { readFileSync } from "node:fs";

// Node has no ProgressEvent; three's FileLoader fires them when resolving the
// inlined data-URI buffers.
(globalThis as { ProgressEvent?: unknown }).ProgressEvent ??= class ProgressEvent {
  type: string;
  constructor(type: string, _init?: unknown) {
    this.type = type;
  }
};
import { resolve, dirname } from "node:path";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

const WING_HINGE_X = 0.1;
const WING_PIVOT_Y = 0.55;
const WING_TOP_Y = 0.72;
const WING_BOTTOM_Y = 0.3;
const WING_FLAP_AMP = 1.15;

async function loadModel(file: string): Promise<THREE.Object3D> {
  const loader = new GLTFLoader();
  if (file.endsWith(".glb")) {
    // Strip images/textures from the GLB's JSON chunk (node can't decode
    // embedded images) — we only need geometry.
    const bytes = readFileSync(file);
    const jsonLen = bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString("utf8"));
    delete json.images;
    delete json.textures;
    for (const m of json.materials ?? []) {
      if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture;
      delete m.normalTexture;
      delete m.emissiveTexture;
      delete m.occlusionTexture;
    }
    let jsonText = JSON.stringify(json);
    while (Buffer.byteLength(jsonText) % 4 !== 0) jsonText += " ";
    const jsonBuf = Buffer.from(jsonText, "utf8");
    const rest = bytes.subarray(20 + jsonLen); // remaining chunks (BIN)
    const out = Buffer.alloc(12 + 8 + jsonBuf.length + rest.length);
    bytes.copy(out, 0, 0, 12);
    out.writeUInt32LE(out.length, 8);
    out.writeUInt32LE(jsonBuf.length, 12);
    out.writeUInt32LE(0x4e4f534a, 16); // 'JSON'
    jsonBuf.copy(out, 20);
    rest.copy(out, 20 + jsonBuf.length);
    const ab = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    const gltf = await new Promise<GLTF>((res, rej) => loader.parse(ab, "", res, rej));
    return gltf.scene;
  }
  // .gltf: inline external buffers as data URIs, strip textures/images so no
  // network fetches happen (we only need positions).
  const dir = dirname(file);
  const json = JSON.parse(readFileSync(file, "utf8"));
  for (const buf of json.buffers ?? []) {
    if (buf.uri && !buf.uri.startsWith("data:")) {
      const data = readFileSync(resolve(dir, decodeURIComponent(buf.uri)));
      buf.uri = `data:application/octet-stream;base64,${data.toString("base64")}`;
    }
  }
  delete json.images;
  delete json.textures;
  for (const m of json.materials ?? []) {
    if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture;
    delete m.normalTexture;
    delete m.emissiveTexture;
    delete m.occlusionTexture;
    delete m.metallicRoughnessTexture;
  }
  const text = JSON.stringify(json);
  const gltf = await new Promise<GLTF>((res, rej) =>
    loader.parse(text, "", res, rej),
  );
  return gltf.scene;
}

/** EntityModels.normalize, verbatim semantics. */
function normalize(obj: THREE.Object3D): THREE.Object3D {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const h = size.y > 1e-4 ? size.y : 1;
  const s = 1 / h;
  obj.scale.multiplyScalar(s);
  obj.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  const wrap = new THREE.Group();
  wrap.add(obj);
  return wrap;
}

/** EntityModels.buildMergedGeometry, positions only. */
function mergedPositions(root: THREE.Object3D): Float32Array {
  root.updateMatrixWorld(true);
  const out: number[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!(mesh as { isMesh?: boolean }).isMesh || !mesh.geometry) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    g.dispose();
  });
  return new Float32Array(out);
}

function report(name: string, pos: Float32Array, hideFeetBelow = 0): void {
  const n = pos.length / 3;
  let inBand = 0;
  let kept = 0;
  let maxDisp = 0;
  let maxAbsX = 0;
  const box = { minY: Infinity, maxY: -Infinity, minX: Infinity, maxX: -Infinity };
  const sa = Math.sin(WING_FLAP_AMP);
  const ca = Math.cos(WING_FLAP_AMP);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    if (y < hideFeetBelow) continue; // feet trim approximation
    kept++;
    box.minY = Math.min(box.minY, y);
    box.maxY = Math.max(box.maxY, y);
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    maxAbsX = Math.max(maxAbsX, Math.abs(x));
    const side = Math.sign(x);
    const past = Math.abs(x) - WING_HINGE_X;
    const band = y > WING_BOTTOM_Y && y < WING_TOP_Y;
    if (past > 0 && band) {
      inBand++;
      const hx = side * WING_HINGE_X;
      const dx = x - hx;
      const dy = y - WING_PIVOT_Y;
      const nx = hx + dx * ca - dy * sa * side;
      const ny = WING_PIVOT_Y + dx * sa * side + dy * ca;
      maxDisp = Math.max(maxDisp, Math.hypot(nx - x, ny - y));
    }
  }
  console.log(
    `${name}: verts=${n} keptAfterFeetTrim=${kept} inFlapBand=${inBand} (${((inBand / Math.max(kept, 1)) * 100).toFixed(1)}%)` +
      `\n  bbox x=[${box.minX.toFixed(2)},${box.maxX.toFixed(2)}] y=[${box.minY.toFixed(2)},${box.maxY.toFixed(2)}] max|x|=${maxAbsX.toFixed(2)}` +
      `\n  max shader displacement at full amp = ${maxDisp.toFixed(3)} (unit-height units)`,
  );
}

async function main(): Promise<void> {
  const pub = resolve(import.meta.dirname, "../public");
  const chicken = await loadModel(resolve(pub, "assets/creature/cube-world/Chicken.gltf"));
  report("bird (Chicken.gltf, hideFeetBelow=0.22)", mergedPositions(normalize(chicken)), 0.22);
  const wings = await loadModel(resolve(pub, "assets/creature/wings/robo_wings.glb"));
  report("skywing (robo_wings.glb)", mergedPositions(normalize(wings)));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
