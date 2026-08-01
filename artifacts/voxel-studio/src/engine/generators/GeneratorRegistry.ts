import { ChunkWorld } from "../core/ChunkWorld";
import {
  clampXZ,
  clampY,
  MAX_BOX_VOLUME,
  MAX_GEN_RADIUS,
  MAX_HEIGHT,
  MAX_RADIUS,
} from "../core/constants";
import { hexToInt } from "../palette";
import { paintColumn, type TerrainOptions } from "../worldgen/Terrain";

// ---------------------------------------------------------------------------
// Generator registry — modular world generators & shape stamps.
// ---------------------------------------------------------------------------
// Each generator is a pure function from (world, params) to voxel edits. They
// are registered by name so tools and the AI ally can invoke them uniformly,
// and new generators (caves, trees, towers, fractals...) can be added without
// touching the engine or mesher — just register another function:
//   registry.register("myShape", (world, p) => { ... });
// All writes go through ChunkWorld.setColor and should clamp to world bounds so
// a generator can never run away into an unbounded loop.
// ---------------------------------------------------------------------------

export interface GeneratorParams {
  x?: number;
  y?: number;
  z?: number;
  x2?: number;
  y2?: number;
  z2?: number;
  radius?: number;
  height?: number;
  color?: number; // RGB int
  color2?: number; // RGB int
  seed?: number;
}

export type Generator = (world: ChunkWorld, params: GeneratorParams) => void;

export class GeneratorRegistry {
  private map = new Map<string, Generator>();

  register(name: string, fn: Generator): void {
    this.map.set(name.toLowerCase(), fn);
  }

  has(name: string): boolean {
    return this.map.has(name.toLowerCase());
  }

  run(name: string, world: ChunkWorld, params: GeneratorParams): boolean {
    const fn = this.map.get(name.toLowerCase());
    if (!fn) return false;
    fn(world, params);
    return true;
  }
}

// Deterministic PRNG so terrain generation is reproducible from a seed.
export function mulberry32(seed: number): () => number {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --------------------------------------------------------------- built-ins
export function box(world: ChunkWorld, p: GeneratorParams): void {
  const color = p.color ?? hexToInt("#737d8c");
  const x0 = clampXZ(Math.min(p.x ?? 0, p.x2 ?? p.x ?? 0));
  const x1 = clampXZ(Math.max(p.x ?? 0, p.x2 ?? p.x ?? 0));
  const y0 = clampY(Math.min(p.y ?? 0, p.y2 ?? p.y ?? 0));
  const y1 = clampY(Math.max(p.y ?? 0, p.y2 ?? p.y ?? 0));
  const z0 = clampXZ(Math.min(p.z ?? 0, p.z2 ?? p.z ?? 0));
  const z1 = clampXZ(Math.max(p.z ?? 0, p.z2 ?? p.z ?? 0));
  // Bound the work, not just the coords: a single fill can never stall the
  // main thread no matter how large the world / the requested span is.
  let budget = MAX_BOX_VOLUME;
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) {
        if (budget-- <= 0) return;
        world.setColor(x, y, z, color);
      }
}

export function removeBox(world: ChunkWorld, p: GeneratorParams): void {
  const x0 = clampXZ(Math.min(p.x ?? 0, p.x2 ?? p.x ?? 0));
  const x1 = clampXZ(Math.max(p.x ?? 0, p.x2 ?? p.x ?? 0));
  const y0 = clampY(Math.min(p.y ?? 0, p.y2 ?? p.y ?? 0));
  const y1 = clampY(Math.max(p.y ?? 0, p.y2 ?? p.y ?? 0));
  const z0 = clampXZ(Math.min(p.z ?? 0, p.z2 ?? p.z ?? 0));
  const z1 = clampXZ(Math.max(p.z ?? 0, p.z2 ?? p.z ?? 0));
  let budget = MAX_BOX_VOLUME;
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) {
        if (budget-- <= 0) return;
        world.remove(x, y, z);
      }
}

export function sphere(world: ChunkWorld, p: GeneratorParams): void {
  const color = p.color ?? hexToInt("#737d8c");
  const r = Math.max(1, Math.min(MAX_RADIUS, Math.round(p.radius ?? 3)));
  const cx = p.x ?? 0;
  const cy = p.y ?? 0;
  const cz = p.z ?? 0;
  for (let x = -r; x <= r; x++)
    for (let y = -r; y <= r; y++)
      for (let z = -r; z <= r; z++)
        if (x * x + y * y + z * z <= r * r)
          world.setColor(clampXZ(cx + x), clampY(cy + y), clampXZ(cz + z), color);
}

export function cylinder(world: ChunkWorld, p: GeneratorParams): void {
  const color = p.color ?? hexToInt("#737d8c");
  const r = Math.max(1, Math.min(MAX_RADIUS, Math.round(p.radius ?? 2)));
  const h = Math.max(1, Math.min(MAX_HEIGHT, Math.round(p.height ?? 4)));
  const cx = p.x ?? 0;
  const cy = p.y ?? 0;
  const cz = p.z ?? 0;
  for (let y = 0; y < h; y++)
    for (let x = -r; x <= r; x++)
      for (let z = -r; z <= r; z++)
        if (x * x + z * z <= r * r)
          world.setColor(clampXZ(cx + x), clampY(cy + y), clampXZ(cz + z), color);
}

export function terrain(world: ChunkWorld, p: GeneratorParams): void {
  world.clear();
  // Fully delegates to the shared heightfield + biome painter (worldgen/Terrain.ts)
  // so AI-generated terrain reads IDENTICALLY to the default world and the
  // battlefields — there is exactly one terrain "understanding" in the engine.
  const seed = (p.seed || 1) >>> 0;
  const r = Math.max(8, Math.min(MAX_GEN_RADIUS, Math.round(p.radius ?? 64)));
  const r2 = r * r;
  const opts: TerrainOptions = { seed, hillAmp: 12 };
  for (let x = -r; x <= r; x++)
    for (let z = -r; z <= r; z++) {
      if (x * x + z * z > r2) continue;
      paintColumn(world, x, z, opts);
    }
}

export function flat(world: ChunkWorld, p: GeneratorParams): void {
  world.clear();
  const color = p.color ?? hexToInt("#5fa24b");
  const r = Math.max(4, Math.min(MAX_GEN_RADIUS, Math.round(p.radius ?? 48)));
  for (let x = -r; x <= r; x++)
    for (let z = -r; z <= r; z++) world.setColor(clampXZ(x), 0, clampXZ(z), color);
}

/** Registry pre-populated with the built-in generators. */
export function createDefaultGenerators(): GeneratorRegistry {
  const reg = new GeneratorRegistry();
  reg.register("box", box);
  reg.register("fill", box);
  reg.register("removebox", removeBox);
  reg.register("sphere", sphere);
  reg.register("cylinder", cylinder);
  reg.register("terrain", terrain);
  reg.register("flat", flat);
  return reg;
}
