/**
 * Headless diagnostic for the lobby flyover tour: rebuilds the starter realm,
 * replays the exact keyframe math from Engine.startIntroFlyover, and reports
 * per-stop camera altitude, pitch (up/down), distance to the look target, and
 * whether any stop or segment leaves the generated terrain (past the RIM),
 * which would show the raw world edge on camera.
 */
import { ChunkWorld } from "../src/engine/core/ChunkWorld";
import { createDefaultRegistry } from "../src/engine/blocks/BlockRegistry";
import { buildStarterRealm } from "../src/engine/worldgen/StarterRealm";
import { TERRAIN } from "../src/engine/worldgen/Terrain";
import { BOUND_Y } from "../src/engine/core/constants";

const world = new ChunkWorld(createDefaultRegistry());
world.suppressEdits = true;
buildStarterRealm(world);

const maxY = Math.ceil(BOUND_Y);
const top = (x: number, z: number) => world.surfaceTop(Math.round(x), Math.round(z), maxY);
const topNear = (x: number, z: number): number => {
  let h = 0;
  for (let dx = -6; dx <= 6; dx += 6)
    for (let dz = -6; dz <= 6; dz += 6) h = Math.max(h, top(x + dx, z + dz));
  return h;
};
const segMax = (ax: number, az: number, bx: number, bz: number): number => {
  const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
  let h = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    h = Math.max(h, top(ax + (bx - ax) * t, az + (bz - az) * t));
  }
  return h;
};

let shoreZ = 150;
for (let z = 120; z <= 205; z++) {
  if (top(8, z) <= TERRAIN.sea) {
    shoreZ = z - 1;
    break;
  }
}
const g0 = TERRAIN.ground;
console.log(`shoreZ=${shoreZ}  sea=${TERRAIN.sea}  ground=${g0}`);

const stops = [
  { name: "shore/harbor", x: 30, z: shoreZ - 20, look: [8, TERRAIN.sea + 1, shoreZ + 2], up: 16, fov: 52 },
  { name: "swing inland", x: 34, z: 130, look: [0, g0, 40], up: 14, fov: 54 },
  { name: "south fields", x: 36, z: 48, look: [0, g0 + 4, 0], up: 12, fov: 52 },
  { name: "plaza east", x: 42, z: -4, look: [0, g0 + 3, 0], up: 12, fov: 48 },
  { name: "north smithy", x: 10, z: -50, look: [14, g0 + 4, 4], up: 14, fov: 52 },
  { name: "NW vista", x: -48, z: -30, look: [-100, g0 + 14, -88], up: 30, fov: 55 },
  { name: "west woods", x: -58, z: 40, look: [0, g0 + 6, 0], up: 14, fov: 54 },
] as const;

const RIM = 206;
const n = stops.length;
const ys = stops.map((s, i) => {
  const prev = stops[(i - 1 + n) % n];
  const next = stops[(i + 1) % n];
  const local = topNear(s.x, s.z) + s.up;
  const seg = Math.max(segMax(prev.x, prev.z, s.x, s.z), segMax(s.x, s.z, next.x, next.z)) + 9;
  return Math.max(local, seg, TERRAIN.sea + 8);
});

for (let i = 0; i < n; i++) {
  const s = stops[i];
  const y = ys[i];
  const [lx, ly, lz] = s.look;
  const dx = lx - s.x;
  const dy = ly - y;
  const dz = lz - s.z;
  const distXZ = Math.hypot(dx, dz);
  const pitchDeg = (Math.atan2(dy, distXZ) * 180) / Math.PI; // + = looking UP
  const r = Math.hypot(s.x, s.z);
  const beyondRim = r > RIM ? `  *** BEYOND RIM (r=${r.toFixed(0)}) ***` : "";
  console.log(
    `${s.name.padEnd(15)} cam=(${s.x},${y.toFixed(1)},${s.z}) ` +
      `terrainHere=${top(s.x, s.z)} look=(${lx},${ly},${lz}) dist=${distXZ.toFixed(0)} ` +
      `pitch=${pitchDeg.toFixed(1)}° fov=${s.fov}${beyondRim}`,
  );
}
