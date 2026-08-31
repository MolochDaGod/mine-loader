/**
 * Harvest debris pool — instanced chunks with **top-tier** per-instance colliders.
 *
 * Physics (pure, headless):
 *  - Sphere colliders (radius from scale) — robust vs thin AABB tunneling
 *  - Substeps (default 4) for ground/rest contacts
 *  - Ground plane + optional terrain height sample
 *  - Bounce + friction + angular damping + sleep
 *  - Layer metadata for TOOL_HIT_MASK (DEBRIS)
 *
 * Rendering is separate (engine owns InstancedMesh); this module owns state.
 */

import { HarvestLayer } from "./layers";
import type { ChunkBurstSpec } from "./animation";
import { rngForHarvestHit } from "./uuid";

export interface DebrisChunk {
  active: boolean;
  /** Center world position */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Euler rates (rad/s) */
  wx: number;
  wy: number;
  wz: number;
  /** Orientation euler for matrix (rad) */
  rx: number;
  ry: number;
  rz: number;
  /** Uniform scale */
  scale: number;
  /** Sphere collider radius (world) */
  radius: number;
  life: number;
  maxLife: number;
  resting: boolean;
  /** Bounce restitution 0..1 */
  bounce: number;
  friction: number;
  /** Color index for multi-material pools (0..n) */
  colorIndex: number;
  /** Instanced pool lane: rock chips vs foliage/farm flakes. */
  kind: "rock" | "foliage" | "farm";
  /** Harvest instance this chip belongs to (`hrvi_`). */
  instanceId?: string;
  locationId?: string;
  hitIndex?: number;
  /**
   * Stylized rock multipack isolation for dig/mine visuals.
   * packKey: "70_stylized_rocks" | "stylised_rocks"
   */
  packKey?: string;
  meshName?: string;
}

export interface DebrisTerrainSample {
  /** Ground Y under (x,z); null = use planeY only */
  groundY: number | null;
}

export interface DebrisSpawnOpts {
  origin: { x: number; y: number; z: number };
  spec: ChunkBurstSpec;
  /** Palette size for colorIndex */
  paletteSize?: number;
  rand?: () => number;
  /**
   * Dig / mine / harvest_break — smaller rock chunks from stylized packs.
   * When set, scale is forced into ROCK_DEBRIS_SCALE-like ranges and mesh picks attach.
   */
  rockDebris?: {
    scaleMin: number;
    scaleMax: number;
    /** (i) => { packKey, meshName } */
    pickMesh?: (i: number, rand: () => number) => {
      packKey: string;
      meshName: string;
    };
  };
  kind?: DebrisChunk["kind"];
  /** Bind debris to harvest UUID — also seeds rand when `rand` omitted. */
  instanceId?: string;
  locationId?: string;
  hitIndex?: number;
}

const MAX_DEFAULT = 256;

export class DebrisPool {
  readonly max: number;
  readonly chunks: DebrisChunk[];
  private planeY: number;
  private grav: number;
  private substeps: number;

  constructor(opts?: {
    max?: number;
    planeY?: number;
    gravity?: number;
    substeps?: number;
  }) {
    this.max = opts?.max ?? MAX_DEFAULT;
    this.planeY = opts?.planeY ?? 0;
    this.grav = opts?.gravity ?? 18;
    this.substeps = Math.max(1, Math.min(8, opts?.substeps ?? 4));
    this.chunks = [];
    for (let i = 0; i < this.max; i++) {
      this.chunks.push(this.emptyChunk());
    }
  }

  private emptyChunk(): DebrisChunk {
    return {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      wx: 0,
      wy: 0,
      wz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      scale: 1,
      radius: 0.12,
      life: 0,
      maxLife: 1,
      resting: false,
      bounce: 0.28,
      friction: 0.72,
      colorIndex: 0,
      kind: "rock",
      packKey: undefined,
      meshName: undefined,
      instanceId: undefined,
      locationId: undefined,
      hitIndex: undefined,
    };
  }

  activeCount(): number {
    let n = 0;
    for (const c of this.chunks) if (c.active) n++;
    return n;
  }

  /** Layer bit for debris colliders. */
  static layer(): number {
    return HarvestLayer.DEBRIS;
  }

  spawnBurst(opts: DebrisSpawnOpts): number {
    const rand =
      opts.rand ??
      (opts.instanceId
        ? rngForHarvestHit(opts.instanceId, opts.hitIndex ?? 0)
        : Math.random);
    const count = Math.min(opts.spec.count, this.max);
    const palette = Math.max(1, opts.paletteSize ?? 4);
    const rock = opts.rockDebris;
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const slot = this.chunks.find((c) => !c.active);
      if (!slot) break;
      const ang = rand() * Math.PI * 2;
      const elev = 0.25 + rand() * 0.85;
      const speed = opts.spec.impulse * (0.55 + rand() * 0.7);
      // Dig/mine: small pebbles (0.08–0.42); default harvest boxes stay larger
      const s = rock
        ? rock.scaleMin + rand() * (rock.scaleMax - rock.scaleMin)
        : 0.35 + rand() * 0.85;
      slot.active = true;
      slot.resting = false;
      slot.x = opts.origin.x + (rand() - 0.5) * 0.15;
      slot.y = opts.origin.y + (rand() - 0.5) * 0.1;
      slot.z = opts.origin.z + (rand() - 0.5) * 0.15;
      slot.vx = Math.cos(ang) * Math.cos(elev) * speed;
      slot.vy = Math.sin(elev) * speed * opts.spec.lift * 0.45 + speed * 0.35;
      slot.vz = Math.sin(ang) * Math.cos(elev) * speed;
      slot.wx = (rand() - 0.5) * 14;
      slot.wy = (rand() - 0.5) * 14;
      slot.wz = (rand() - 0.5) * 14;
      slot.rx = rand() * Math.PI * 2;
      slot.ry = rand() * Math.PI * 2;
      slot.rz = rand() * Math.PI * 2;
      slot.scale = s;
      slot.radius = 0.08 * s + 0.04; // sphere collider (tighter for small rocks)
      slot.life = opts.spec.life * (0.75 + rand() * 0.4);
      slot.maxLife = slot.life;
      slot.bounce = 0.22 + rand() * 0.18;
      slot.friction = 0.65 + rand() * 0.2;
      slot.colorIndex = (rand() * palette) | 0;
      slot.kind = opts.kind ?? debrisKindForFx(opts.spec.fx);
      slot.instanceId = opts.instanceId;
      slot.locationId = opts.locationId;
      slot.hitIndex = opts.hitIndex;
      if (rock?.pickMesh) {
        const m = rock.pickMesh(i, rand);
        slot.packKey = m.packKey;
        slot.meshName = m.meshName;
      } else {
        slot.packKey = undefined;
        slot.meshName = undefined;
      }
      spawned++;
    }
    return spawned;
  }

  /**
   * Integrate physics with substeps. `sampleTerrain(x,z)` returns ground Y or null.
   */
  update(
    dt: number,
    sampleTerrain?: (x: number, z: number) => DebrisTerrainSample | null,
  ): void {
    if (dt <= 0) return;
    const steps = this.substeps;
    const h = dt / steps;
    for (const c of this.chunks) {
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        continue;
      }
      if (c.resting) {
        // still age out while resting
        continue;
      }
      for (let s = 0; s < steps; s++) {
        c.vy -= this.grav * h;
        c.x += c.vx * h;
        c.y += c.vy * h;
        c.z += c.vz * h;
        c.rx += c.wx * h;
        c.ry += c.wy * h;
        c.rz += c.wz * h;
        // angular damping
        const damp = Math.exp(-1.8 * h);
        c.wx *= damp;
        c.wy *= damp;
        c.wz *= damp;

        let ground = this.planeY + c.radius;
        if (sampleTerrain) {
          const t = sampleTerrain(c.x, c.z);
          if (t && t.groundY != null) {
            ground = Math.max(ground, t.groundY + c.radius);
          }
        }
        if (c.y < ground) {
          c.y = ground;
          if (c.vy < 0) {
            c.vy = -c.vy * c.bounce;
            // friction on horizontal
            c.vx *= 1 - c.friction;
            c.vz *= 1 - c.friction;
            c.wx *= 0.5;
            c.wz *= 0.5;
          }
          // sleep
          const speed = Math.hypot(c.vx, c.vy, c.vz);
          if (speed < 0.35 && Math.abs(c.vy) < 0.5) {
            c.vx = 0;
            c.vy = 0;
            c.vz = 0;
            c.wx = 0;
            c.wy = 0;
            c.wz = 0;
            c.resting = true;
            break;
          }
        }
      }
    }
  }

  /** Active sphere colliders for tool / world queries. */
  colliders(): {
    x: number;
    y: number;
    z: number;
    radius: number;
    layer: number;
  }[] {
    const out: {
      x: number;
      y: number;
      z: number;
      radius: number;
      layer: number;
    }[] = [];
    const layer = DebrisPool.layer();
    for (const c of this.chunks) {
      if (!c.active) continue;
      out.push({ x: c.x, y: c.y, z: c.z, radius: c.radius, layer });
    }
    return out;
  }

  clear(): void {
    for (const c of this.chunks) c.active = false;
  }
}

export function debrisKindForFx(
  fx: ChunkBurstSpec["fx"],
): DebrisChunk["kind"] {
  if (fx === "leaf") return "foliage";
  if (fx === "splash") return "farm";
  return "rock";
}

/** Map break FX to debris palette (hex). */
export function debrisPaletteForFx(
  fx: ChunkBurstSpec["fx"],
): number[] {
  switch (fx) {
    case "leaf":
      return [0x3d7a2c, 0x5fa83a, 0x2a4f1c, 0x8bc34a];
    case "spark":
      return [0xffe08a, 0xffffff, 0x7ecbff, 0xffc23c];
    case "splash":
      return [0x4aa3ff, 0x8fd0ff, 0xffffff, 0x2a6fbf];
    case "bone":
      return [0xf0e6d2, 0xd4c4a8, 0xb8a888, 0x8a7a62];
    case "dust":
    default:
      // Stone / dig dirt tones (matches stylized rock packs)
      return [0x8a7a62, 0xa89878, 0x6b5b45, 0xc4b49a, 0x5c5040, 0x9a8b72];
  }
}

/**
 * Attach rock multipack mesh picks for dig/mine/break bursts.
 * Prefer 70_stylized_rocks Object_* for compact chunks; Plain_Rock* as fallback.
 */
export function rockDebrisPickMesh(
  i: number,
  rand: () => number,
): { packKey: string; meshName: string } {
  if (rand() < 0.7) {
    // Object_2 … Object_71
    const n = 2 + Math.floor(rand() * 70);
    return { packKey: "70_stylized_rocks", meshName: `Object_${n}` };
  }
  const plain = 1 + Math.floor(rand() * 24);
  return { packKey: "stylised_rocks", meshName: `Plain_Rock${plain}` };
}

/** Scale ranges for dig / mine / harvest_break rock debris. */
export const ROCK_DEBRIS_SCALE_RANGES = {
  dig: { min: 0.08, max: 0.28 },
  mine: { min: 0.12, max: 0.38 },
  harvest_break: { min: 0.14, max: 0.42 },
} as const;
