import * as THREE from "three";
import type { EffectTrigger } from "@workspace/items";
import { ChunkWorld } from "../core/ChunkWorld";
import { colorOf } from "../core/constants";
import { hexToInt, intToHex } from "../palette";
import { EffectsSystem } from "../effects/EffectsSystem";
import { ItemEffects } from "../effects/ItemEffects";

/** Declarative VFX the Mine tool fires when a block is removed. Spawned through
 *  the bounded ItemEffects processor (data, not an inline effect name). */
const BLOCK_BREAK_TRIGGERS: EffectTrigger[] = [
  { event: "onBreak", effect: "blockbreak", count: 10 },
];

// ---------------------------------------------------------------------------
// Tool registry — editor tools as data-driven, swappable modules.
// ---------------------------------------------------------------------------
// Each tool implements `apply(world, hit, ctx)`. The engine handles raycasting
// and pointer events, then hands the resolved hit to the active tool. Adding a
// new tool/brush behavior is just registering another object — no engine edits.
// Box-fill is drag-based, so the engine drives it directly via the generator
// registry; it is still registered here so the UI can list it.
// ---------------------------------------------------------------------------

export interface ToolHit {
  /** Cell where a new block would be placed (empty cell against the face). */
  place: THREE.Vector3;
  /** Cell of the existing block under the cursor. */
  remove: THREE.Vector3;
  /** Face normal of the picked surface (used by the flood-fill tool to choose
   *  which plane / "layer" to fill). Optional: drag-based callers omit it. */
  normal?: THREE.Vector3;
}

export interface ToolContext {
  /** Active color as hex string. */
  color: string;
  /** Brush radius (1 = single cell). */
  brush: number;
  /** Raw effects system (kept for standalone/test callers). */
  effects: EffectsSystem;
  /** The bounded trigger processor (injected by the Engine). Tools fire their
   *  declared triggers through this rather than naming effects inline. Optional
   *  so non-engine callers (tests) can omit it. */
  itemEffects?: ItemEffects;
  /** Eyedropper callback: report a sampled color back to the UI/engine. */
  onPickColor: (hex: string) => void;
  /**
   * Harvest callback: report a mined block's drop so the engine can route it
   * into the inventory. The world's registry decides the item id/qty; liquids
   * and decorative blocks drop nothing (no call). Optional so non-engine callers
   * (tests) can omit it.
   */
  onHarvest?: (itemId: string, qty: number) => void;
}

export interface ToolDef {
  id: string;
  label: string;
  hint: string;
  /** Whether the tool acts on a click (true) or a drag region (false). */
  click: boolean;
  apply(world: ChunkWorld, hit: ToolHit, ctx: ToolContext): void;
}

/** Hard cap on how many voxels a single flood-fill may recolour, so filling a
 *  huge contiguous surface (e.g. the whole terrain layer) can't lock up the
 *  re-meshing pass. Generous enough for any normal room/wall/floor. */
const MAX_FILL = 20000;

function forBrush(
  center: THREE.Vector3,
  radius: number,
  fn: (x: number, y: number, z: number) => void,
): void {
  const r = radius - 1;
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++)
      for (let dz = -r; dz <= r; dz++) fn(center.x + dx, center.y + dy, center.z + dz);
}

export const TOOLS: ToolDef[] = [
  {
    id: "add",
    label: "Build",
    hint: "Place blocks",
    click: true,
    apply(world, hit, ctx) {
      const rgb = hexToInt(ctx.color);
      forBrush(hit.place, ctx.brush, (x, y, z) => world.setColor(x, y, z, rgb));
    },
  },
  {
    id: "remove",
    label: "Mine",
    hint: "Remove blocks",
    click: true,
    apply(world, hit, ctx) {
      forBrush(hit.remove, ctx.brush, (x, y, z) => {
        const v = world.get(x, y, z);
        // Bedrock (unbreakable) is the world floor — mining skips it so the
        // player can never open holes into the void below y=0.
        if (v !== 0 && !world.registry.isUnbreakable(v)) {
          // Sample the drop BEFORE removing — liquids/decorative blocks yield
          // nothing, everything else routes a resource into the inventory.
          const drop = world.registry.getDrop(v);
          world.remove(x, y, z);
          if (drop && ctx.onHarvest) ctx.onHarvest(drop.id, drop.qty);
          const at = new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5);
          const color = colorOf(v);
          if (ctx.itemEffects) {
            ctx.itemEffects.fire(BLOCK_BREAK_TRIGGERS, "onBreak", { position: at, color });
          } else {
            ctx.effects.spawn("blockbreak", { position: at, color, count: 10 });
          }
        }
      });
    },
  },
  {
    id: "paint",
    label: "Paint",
    hint: "Recolor blocks",
    click: true,
    apply(world, hit, ctx) {
      const rgb = hexToInt(ctx.color);
      forBrush(hit.remove, ctx.brush, (x, y, z) => {
        if (world.has(x, y, z)) world.setColor(x, y, z, rgb);
      });
    },
  },
  {
    id: "fill",
    label: "Fill",
    hint: "Flood-fill a layer to its edges",
    click: true,
    apply(world, hit, ctx) {
      const rgb = hexToInt(ctx.color);
      const s = hit.remove;
      if (!world.has(s.x, s.y, s.z)) return;
      const from = colorOf(world.get(s.x, s.y, s.z));
      if (from === rgb) return; // painting the same colour: nothing to do.
      // The "layer" is the plane perpendicular to the clicked face: hold the
      // dominant face-normal axis fixed and flood across the other two,
      // recolouring every connected block that shares the start colour and
      // stopping at any edge (a different colour or empty space).
      const n = hit.normal ?? new THREE.Vector3(0, 1, 0);
      const ax = Math.abs(n.x);
      const ay = Math.abs(n.y);
      const az = Math.abs(n.z);
      const axis = ax >= ay && ax >= az ? 0 : az >= ay ? 2 : 1;
      const steps: [number, number, number][] =
        axis === 0
          ? [
              [0, 1, 0],
              [0, -1, 0],
              [0, 0, 1],
              [0, 0, -1],
            ]
          : axis === 1
            ? [
                [1, 0, 0],
                [-1, 0, 0],
                [0, 0, 1],
                [0, 0, -1],
              ]
            : [
                [1, 0, 0],
                [-1, 0, 0],
                [0, 1, 0],
                [0, -1, 0],
              ];
      // Numeric visited-key (coords are well within ±1024) avoids string churn.
      const enc = (x: number, y: number, z: number) =>
        x + 1024 + (y + 1024) * 4096 + (z + 1024) * 4096 * 4096;
      const seen = new Set<number>([enc(s.x, s.y, s.z)]);
      const stack: [number, number, number][] = [[s.x, s.y, s.z]];
      let filled = 0;
      while (stack.length > 0 && filled < MAX_FILL) {
        const [x, y, z] = stack.pop()!;
        world.setColor(x, y, z, rgb);
        filled++;
        for (const [dx, dy, dz] of steps) {
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          const k = enc(nx, ny, nz);
          if (seen.has(k)) continue;
          if (!world.has(nx, ny, nz)) continue;
          if (colorOf(world.get(nx, ny, nz)) !== from) continue;
          seen.add(k);
          stack.push([nx, ny, nz]);
        }
      }
    },
  },
  {
    id: "box",
    label: "Box",
    hint: "Drag to fill a region",
    click: false,
    apply() {
      /* drag-based; handled by the engine via the generator registry */
    },
  },
  {
    id: "pick",
    label: "Pick",
    hint: "Sample a color",
    click: true,
    apply(world, hit, ctx) {
      const v = world.get(hit.remove.x, hit.remove.y, hit.remove.z);
      if (v !== 0) ctx.onPickColor(intToHex(colorOf(v)));
    },
  },
];

export class ToolRegistry {
  private map = new Map<string, ToolDef>();

  constructor(tools: ToolDef[] = TOOLS) {
    for (const t of tools) this.map.set(t.id, t);
  }

  get(id: string): ToolDef | undefined {
    return this.map.get(id);
  }

  list(): ToolDef[] {
    return [...this.map.values()];
  }
}

export type ToolId = (typeof TOOLS)[number]["id"];
