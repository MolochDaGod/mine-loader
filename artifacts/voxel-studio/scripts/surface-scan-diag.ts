// Headless diagnostic: scan a freshly generated Hearthmere for (a) large dark
// surface patches, (b) any retired meteorite-palette voxels, (c) pale mint
// clusters — to tell whether the "black terrain + off-colored structures" the
// user sees comes from current worldgen or from a stale saved world.
//
// Run: cd artifacts/voxel-studio && npx tsx scripts/surface-scan-diag.ts
import { ChunkWorld } from "../src/engine/core/ChunkWorld";
import { createDefaultRegistry } from "../src/engine/blocks/BlockRegistry";
import { TERRAIN } from "../src/engine/worldgen/Terrain";
import { buildStarterRealm } from "../src/engine/worldgen/StarterRealm";

const world = new ChunkWorld(createDefaultRegistry());
world.suppressEdits = true;
buildStarterRealm(world);
world.suppressEdits = false;

const RETIRED = new Set([0x4b4652, 0x36323e, 0xd96a2a, 0x5fd0c1, 0x4d3f30]);

const lum = (rgb: number) => {
  const r = (rgb >> 16) & 0xff,
    g = (rgb >> 8) & 0xff,
    b = rgb & 0xff;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// 1) retired palette anywhere in the whole field
const retiredHits = new Map<number, number>();
world.forEach((_x, _y, _z, rgb) => {
  const c = rgb & 0xffffff;
  if (RETIRED.has(c)) retiredHits.set(c, (retiredHits.get(c) ?? 0) + 1);
});
console.log(
  "retired-palette voxels:",
  retiredHits.size === 0
    ? "none"
    : [...retiredHits].map(([c, n]) => `#${c.toString(16).padStart(6, "0")}×${n}`).join(" "),
);

// 2) dark surface columns (luminance < 30) within ±200 of origin, cluster them
const dark: { x: number; z: number; c: number }[] = [];
const pale: { x: number; z: number; c: number }[] = [];
for (let x = -200; x <= 200; x++)
  for (let z = -200; z <= 200; z++) {
    const t = world.surfaceTop(x, z);
    if (t <= TERRAIN.sea) continue;
    const c = world.get(x, t, z) & 0xffffff;
    if (c === 0) continue;
    const L = lum(c);
    if (L < 30) dark.push({ x, z, c });
    else {
      // pale mint: high green/blue, washed out
      const r = (c >> 16) & 0xff,
        g = (c >> 8) & 0xff,
        b = c & 0xff;
      if (L > 160 && g > r && b > r * 0.9) pale.push({ x, z, c });
    }
  }
console.log(`dark surface columns (lum<30): ${dark.length}`);
if (dark.length) {
  const colors = new Map<number, number>();
  for (const d of dark) colors.set(d.c, (colors.get(d.c) ?? 0) + 1);
  console.log(
    " dark colors:",
    [...colors]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([c, n]) => `#${c.toString(16).padStart(6, "0")}×${n}`)
      .join(" "),
  );
  const xs = dark.map((d) => d.x),
    zs = dark.map((d) => d.z);
  console.log(
    ` dark bbox x[${Math.min(...xs)}..${Math.max(...xs)}] z[${Math.min(...zs)}..${Math.max(...zs)}]`,
  );
}
console.log(`pale mint-ish surface columns: ${pale.length}`);
if (pale.length) {
  const colors = new Map<number, number>();
  for (const p of pale) colors.set(p.c, (colors.get(p.c) ?? 0) + 1);
  console.log(
    " pale colors:",
    [...colors]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([c, n]) => `#${c.toString(16).padStart(6, "0")}×${n}`)
      .join(" "),
  );
}
