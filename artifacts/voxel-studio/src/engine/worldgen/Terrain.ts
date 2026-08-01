import type { ChunkWorld } from "../core/ChunkWorld";
import { clampXZ, clampY } from "../core/constants";
import { hexToInt } from "../palette";
import { BLOCK_CATALOG } from "../blocks/catalog";

// ---------------------------------------------------------------------------
// Terrain — the ONE shared "understanding" of natural ground for the whole app.
// ---------------------------------------------------------------------------
// Every surface that should read as natural land is built from this module:
//   - the default world (worldgen/StarterRealm.ts),
//   - the per-mode wilderness battlefield (worldgen/Arenas.ts),
//   - the AI `terrain` generator (generators/GeneratorRegistry.ts).
// It owns ONE deterministic fbm value-noise heightfield + ONE column painter +
// ONE biome colour rule, so terrain looks and behaves the same everywhere. This
// module is pure geometry/math — it must NEVER import Engine.ts.
// ---------------------------------------------------------------------------

/** Shared elevation reference points (in voxel cells). */
export const TERRAIN = {
  sea: 4, // ocean / lake surface level
  ground: 8, // nominal flat build / plaza elevation
  seabed: 1, // ocean floor
  snowLine: 30, // tops at/above this on a mountain read as snow
  // Altitude bands for natural forest scatter (Minecraft-style zoning):
  // lowlands get mixed broadleaf woods, mid slopes turn to pine, near the
  // treeline pines thin out, and nothing grows at/above the snow line.
  pineLine: 16, // at/above: conifers only
  treeLine: 24, // at/above: sparse conifers only
};

/** Shared natural-terrain palette (used by every terrain builder). */
export const TC = {
  grass: hexToInt("#5fa24b"),
  grassDark: hexToInt("#4d8a3d"),
  dirt: hexToInt("#7a5230"),
  stone: hexToInt("#6f7782"),
  stoneDark: hexToInt("#565d68"),
  rock: hexToInt("#7c8490"),
  sand: hexToInt("#d9c08a"),
  water: hexToInt("#3f7fb5"),
  snow: hexToInt("#f4f7fb"),
  trunk: hexToInt("#6b4a2b"),
  leafOak: hexToInt("#3c6b3a"),
  leafOakLt: hexToInt("#4f8044"),
  leafPine: hexToInt("#274d3d"),
  // Broadleaf variant canopies (autumn red-orange, golden yellow) so lowland
  // woods read as mixed forest instead of one flat green.
  leafAutumn: hexToInt("#b0562a"),
  leafAutumnLt: hexToInt("#c97a35"),
  leafGold: hexToInt("#c9a227"),
  leafGoldLt: hexToInt("#dbbc4e"),
};

// --------------------------------------------------------- value-noise (fbm)
// Deterministic, organic noise so terrain reads as broad rolling hills rather
// than a repeating sin/cos grid. Pure integer hashing — no allocation, the same
// result every load. Single source of truth shared by all terrain builders.
export function hash2(ix: number, iz: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 2246822519)) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return (h >>> 0) / 4294967295;
}
export function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sz) + (c * (1 - sx) + d * sx) * sz;
}
export function fbm(x: number, z: number, seed: number, octaves = 4): number {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * freq, z * freq, seed + o);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm; // 0..1
}

/** A conical mountain the heightfield can raise. */
export interface Mountain {
  x: number;
  z: number;
  r: number;
  height: number;
}
/** A disc held flat (e.g. a spawn clearing) blended back into organic terrain. */
export interface FlatPatch {
  x: number;
  z: number;
  r: number; // fully flat within this radius
  blend: number; // organic terrain ramps back over this margin
  level?: number; // target elevation (default ground)
}

export interface TerrainOptions {
  seed?: number;
  groundLevel?: number; // base elevation (default TERRAIN.ground)
  hillAmp?: number; // rolling-hill amplitude in cells (default 10)
  mountains?: Mountain[];
  flats?: FlatPatch[];
  /** Ring the map with ocean: dry land inside `landRadius`, sand ramp to `beachRadius`. */
  island?: { landRadius: number; beachRadius: number };
}

/** Largest mountain contribution at a column (used for the snow/rock biome test). */
function mountainRise(x: number, z: number, o: TerrainOptions): number {
  const ms = o.mountains;
  if (!ms) return 0;
  const seed = o.seed ?? 1;
  let best = 0;
  for (const m of ms) {
    const md = Math.hypot(x - m.x, z - m.z);
    if (md >= m.r) continue;
    const rise = Math.pow(1 - md / m.r, 1.7) * m.height * (0.7 + 0.3 * fbm(x * 0.2, z * 0.2, seed + 13));
    if (rise > best) best = rise;
  }
  return best;
}

/**
 * The natural ground height (terrain top, no water) at a column. Broad fbm hills
 * + optional mountains, with flat patches blended in and an optional ocean ring.
 */
export function sampleHeight(x: number, z: number, o: TerrainOptions = {}): number {
  const seed = o.seed ?? 1;
  const g = o.groundLevel ?? TERRAIN.ground;
  const amp = o.hillAmp ?? 10;
  // Low base frequency so the bigger world reads as broad rolling country, not noise.
  const hills = (fbm(x * 0.022, z * 0.022, seed) - 0.5) * amp;
  const detail = (fbm(x * 0.085, z * 0.085, seed + 7) - 0.5) * 3;
  let raw = g + hills + detail + mountainRise(x, z, o);

  // Flat patches (spawn clearings, plazas) smoothly pulled to their level.
  if (o.flats) {
    for (const f of o.flats) {
      const d = Math.hypot(x - f.x, z - f.z);
      const t = Math.max(0, Math.min(1, 1 - (d - f.r) / f.blend));
      raw = raw * (1 - t) + (f.level ?? g) * t;
    }
  }

  // Ocean ring: never flood the inland core, ramp down to the seabed past it.
  if (o.island) {
    const { landRadius, beachRadius } = o.island;
    const d = Math.hypot(x, z);
    if (d <= landRadius) {
      raw = Math.max(raw, TERRAIN.sea + 1);
    } else if (d <= beachRadius) {
      const t = (d - landRadius) / (beachRadius - landRadius);
      raw = raw * (1 - t) + TERRAIN.seabed * t;
    } else {
      raw = TERRAIN.seabed;
    }
  }
  return Math.round(raw);
}

// ------------------------------------------------------------- underground
// Mineable strata beneath every natural column (starter realm, arenas, AI
// terrain — anything painted through paintColumn). Depth-gated ore pockets in
// the stone zone, lava pools near the floor, and an unbreakable bedrock layer
// at y=0 so mining can never punch through the world.
//
// Ore colors come from the block catalog's FINAL hexes (buildCatalog nudges
// collisions), so every seeded voxel resolves to the right BlockDef — flags,
// hazard and mining drop all flow through the registry with zero extra wiring.
function catalogInt(name: string): number {
  const b = BLOCK_CATALOG.find((r) => r.name === name);
  if (!b) throw new Error(`Terrain strata: catalog block missing: ${name}`);
  return hexToInt(b.hex);
}

/** Underground block colours (resolved once from the catalog at module init). */
export const STRATA = {
  bedrock: catalogInt("Bedrock"),
  coal: catalogInt("Coal Seam"),
  iron: catalogInt("Iron Vein"),
  gold: catalogInt("Gold Nugget Ore"),
  lapis: catalogInt("Lapis Ore"),
  redstone: catalogInt("Redstone Ore"),
  diamond: catalogInt("Diamond Vein"),
  lava: catalogInt("Lava Flow Block"),
};

/** Deterministic per-voxel hash built on the shared 2D hash. */
export function hash3(x: number, y: number, z: number, seed: number): number {
  return hash2(x + Math.imul(y, 7349), z - Math.imul(y, 1259), seed);
}

/**
 * Block colour for the deep zone of a column (y < top - 2). Ores form small
 * 2×2×2 pockets (the hash is sampled on quantized cells so a whole pocket
 * resolves to one ore), gated by depth: coal anywhere in stone, iron mid,
 * gold/lapis/redstone deep, diamond + lava pools just above bedrock.
 */
export function undergroundColor(
  x: number,
  y: number,
  z: number,
  seed = 0,
  noLava = false,
): number {
  if (y <= 0) return STRATA.bedrock;
  // Ragged second bedrock row so the floor doesn't read as one flat sheet.
  if (y === 1 && hash3(x, y, z, 71 + seed) < 0.35) return STRATA.bedrock;
  // One roll per 2×2×2 pocket; disjoint bands = exactly one ore per pocket.
  // The world seed shifts the hash so every seed deals its own ore layout.
  const r = hash3(x >> 1, y >> 1, z >> 1, 137 + Math.imul(seed, 31));
  // Lava pools are suppressed under settlement flats (`noLava`): NPC/nav
  // grounding scans bottom-up, and a liquid pocket beneath a town anchor
  // reads as a hole. Suppressed pockets become plain stone.
  if (y <= 3 && r < 0.008) return noLava ? TC.stone : STRATA.lava;
  if (y <= 4 && r >= 0.008 && r < 0.017) return STRATA.diamond;
  if (y <= 6 && r >= 0.017 && r < 0.03) return STRATA.redstone;
  if (y <= 7 && r >= 0.03 && r < 0.043) return STRATA.lapis;
  if (y <= 9 && r >= 0.043 && r < 0.058) return STRATA.gold;
  if (y <= 16 && r >= 0.058 && r < 0.09) return STRATA.iron;
  if (r >= 0.09 && r < 0.14) return STRATA.coal;
  return TC.stone;
}

/** Surface block colour for a column by elevation/biome. */
export function columnColor(top: number, y: number, onMtn: boolean): number {
  if (y === top) {
    if (top <= TERRAIN.sea + 1) return TC.sand;
    if (onMtn) return top >= TERRAIN.snowLine ? TC.snow : TC.rock;
    return TC.grass;
  }
  if (y >= top - 2) return onMtn ? TC.stoneDark : TC.dirt;
  return TC.stone;
}

/** Stack one terrain column (y=0..top) and fill ocean water up to the sea level. */
export function paintColumn(w: ChunkWorld, x: number, z: number, o: TerrainOptions = {}): number {
  const gx = clampXZ(x);
  const gz = clampXZ(z);
  const top = sampleHeight(x, z, o);
  const onMtn = mountainRise(x, z, o) > 6;
  // Suppress lava pockets under settlement flats (spawn clearing, plazas):
  // NPC/nav grounding scans bottom-up, so a liquid pocket beneath a town
  // anchor would read as a hole in the ground.
  const inFlat = (o.flats ?? []).some((f) => Math.hypot(x - f.x, z - f.z) <= f.r + f.blend);
  for (let y = 0; y <= top; y++) {
    // y=0 is ALWAYS bedrock (even under shallow seabed columns whose whole
    // stack is "surface band") so mining can never punch through the world.
    // Surface band (top 3 cells) keeps the biome look; everything deeper is
    // the shared mineable underground (ores / lava / bedrock).
    const c =
      y === 0
        ? STRATA.bedrock
        : y >= top - 2
          ? columnColor(top, y, onMtn)
          : undergroundColor(gx, y, gz, o.seed ?? 1, inFlat);
    w.setColor(gx, clampY(y), gz, c);
  }
  for (let y = top + 1; y <= TERRAIN.sea; y++) w.setColor(gx, clampY(y), gz, TC.water);
  return top;
}

/**
 * Fill a circular region of natural terrain. The single entry point every world
 * builder uses to lay down ground before stamping structures/scatter on top.
 */
export function paintTerrain(w: ChunkWorld, radius: number, o: TerrainOptions = {}): void {
  const R = Math.round(radius);
  const R2 = R * R;
  for (let x = -R; x <= R; x++)
    for (let z = -R; z <= R; z++) {
      if (x * x + z * z > R2) continue;
      paintColumn(w, x, z, o);
    }
}

/** Natural tree kinds the shared scatter logic can plant. */
export type ForestTreeKind = "oak" | "pine" | "autumn" | "golden";

/**
 * Altitude-banded tree pick for a surface column (the shared biome zoning all
 * world builders use). Returns null where nothing grows: beaches/water
 * (top ≤ sea+1) and at/above the snow line. Near the treeline only sparse
 * conifers survive; the pine band is conifers only; the lowlands roll a mixed
 * broadleaf pool (mostly oak, with autumn/golden groves and some pine).
 */
export function treeKindFor(top: number, rng: () => number): ForestTreeKind | null {
  if (top <= TERRAIN.sea + 1) return null; // beach sand / water
  if (top >= TERRAIN.snowLine) return null; // snow — bare rock
  if (top >= TERRAIN.treeLine) return rng() < 0.2 ? "pine" : null; // sparse
  if (top >= TERRAIN.pineLine) return "pine";
  const r = rng();
  if (r < 0.55) return "oak";
  if (r < 0.7) return "autumn";
  if (r < 0.8) return "golden";
  return "pine";
}

/** Plant a deterministic tree on the existing surface (skips water/ocean). */
export function placeTree(
  w: ChunkWorld,
  cx: number,
  cz: number,
  rng: () => number,
  kind: ForestTreeKind = "oak",
): void {
  const base = w.surfaceTop(clampXZ(cx), clampXZ(cz));
  if (base < TERRAIN.sea + 1) return;
  if (kind === "pine") {
    const h = 6 + Math.floor(rng() * 3);
    for (let y = 1; y <= h; y++) w.setColor(clampXZ(cx), clampY(base + y), clampXZ(cz), TC.trunk);
    let r = 3;
    for (let y = 2; y <= h + 1; y++) {
      const rr = Math.max(0, Math.round(r));
      for (let x = -rr; x <= rr; x++)
        for (let z = -rr; z <= rr; z++)
          if (x * x + z * z <= rr * rr)
            w.setColor(clampXZ(cx + x), clampY(base + y), clampXZ(cz + z), TC.leafPine);
      r -= 0.45;
    }
    w.setColor(clampXZ(cx), clampY(base + h + 2), clampXZ(cz), TC.leafPine);
    return;
  }
  // Broadleaf canopy (oak / autumn / golden share the shape, differ in leaves).
  const leaves: [number, number] =
    kind === "autumn"
      ? [TC.leafAutumn, TC.leafAutumnLt]
      : kind === "golden"
        ? [TC.leafGold, TC.leafGoldLt]
        : [TC.leafOak, TC.leafOakLt];
  const h = 4 + Math.floor(rng() * 2);
  for (let y = 1; y <= h; y++) w.setColor(clampXZ(cx), clampY(base + y), clampXZ(cz), TC.trunk);
  const cy = base + h;
  for (let x = -2; x <= 2; x++)
    for (let y = -1; y <= 2; y++)
      for (let z = -2; z <= 2; z++) {
        if (x * x + y * y + z * z > 5 + rng() * 2) continue;
        const leaf = rng() > 0.4 ? leaves[0] : leaves[1];
        w.setColor(clampXZ(cx + x), clampY(cy + y), clampXZ(cz + z), leaf);
      }
}

/** Plant a small rock cluster on the surface. */
export function placeRock(w: ChunkWorld, cx: number, cz: number, rng: () => number): void {
  const base = w.surfaceTop(clampXZ(cx), clampXZ(cz));
  if (base < TERRAIN.sea + 1) return;
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) + Math.abs(dz) > 1 && rng() < 0.5) continue;
      const h = 1 + Math.floor(rng() * 2);
      for (let y = 1; y <= h; y++)
        w.setColor(clampXZ(cx + dx), clampY(base + y), clampXZ(cz + dz), TC.rock);
    }
}
