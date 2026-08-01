import { PALETTE, hexToInt } from "../palette";
import { colorOf } from "../core/constants";
import { BLOCK_CATALOG } from "./catalog";

// ---------------------------------------------------------------------------
// Block registry — data-driven block type definitions.
// ---------------------------------------------------------------------------
// Voxels are stored as colors, so a block "type" is keyed by its RGB value.
// Registering a block is pure data (no meshing/collision code changes): give it
// a name, color and flags. The mesher consults `transparent` for face culling
// and physics consults `solid` for collision. Unknown colors (e.g. a custom
// color picked in the UI) fall back to a sensible default: solid + opaque.
//
// To add a new kind of block, call `registry.register({ name, rgb, ... })` —
// for example a non-solid, see-through block:
//   registry.register({ name: "Glass", rgb: 0x9fd8ff, transparent: true });
// ---------------------------------------------------------------------------
/** Liquid family — drives flow speed/range in the liquid sim and play-mode physics. */
export type LiquidKind = "water" | "lava";

export interface BlockDef {
  name: string;
  rgb: number;
  /** Whether the block blocks player/physics movement. Default true. */
  solid: boolean;
  /** Whether neighbors should still draw faces against it. Default false. */
  transparent: boolean;
  /** Hint for future emissive materials. Default false. */
  emissive: boolean;
  /**
   * Liquid (e.g. water): still rendered, but not a valid standing surface.
   * Ground spawning/snapping skips liquids so entities don't perch on the
   * water surface. Default false.
   */
  liquid: boolean;
  /**
   * Liquid family for the flow sim + player physics (swim vs burn). Only set on
   * liquids. Water flows fast/far; lava flows slow/short and is hazardous.
   */
  liquidKind?: LiquidKind;
  /** Contact damage per second dealt to the player standing in it (e.g. lava). */
  hazardDps?: number;
  /**
   * Inventory item id produced when this block is mined. Omitted = no drop
   * (e.g. liquids, decorative blocks). The matching item must be defined in the
   * game-ui state for the pickup to land (see game-ui/materials.ts).
   */
  dropId?: string;
  /** How many of `dropId` a single mined voxel yields. Default 1. */
  dropQty?: number;
  /**
   * Cannot be mined/removed by the Mine tool or harvest stance (the bedrock
   * world floor). Default false.
   */
  unbreakable: boolean;
}

export type BlockInput = Pick<BlockDef, "name" | "rgb"> & Partial<BlockDef>;

export class BlockRegistry {
  private byColor = new Map<number, BlockDef>();

  register(input: BlockInput): BlockDef {
    const def: BlockDef = {
      solid: true,
      transparent: false,
      emissive: false,
      liquid: false,
      unbreakable: false,
      ...input,
      rgb: input.rgb & 0xffffff,
    };
    this.byColor.set(def.rgb, def);
    return def;
  }

  getByColor(rgb: number): BlockDef | undefined {
    return this.byColor.get(rgb & 0xffffff);
  }

  /** Solid for collision — defaults to true for unregistered colors. */
  isSolid(value: number): boolean {
    if (value === 0) return false;
    const def = this.byColor.get(colorOf(value));
    return def ? def.solid : true;
  }

  /** Transparent for meshing — defaults to false for unregistered colors. */
  isTransparent(value: number): boolean {
    if (value === 0) return false;
    const def = this.byColor.get(colorOf(value));
    return def ? def.transparent : false;
  }

  /** Liquid (non-standing surface) — defaults to false for unregistered colors. */
  isLiquid(value: number): boolean {
    if (value === 0) return false;
    const def = this.byColor.get(colorOf(value));
    return def ? def.liquid : false;
  }

  /** Liquid family (water/lava) for a voxel, or null if not a known liquid. */
  liquidKind(value: number): LiquidKind | null {
    if (value === 0) return null;
    const def = this.byColor.get(colorOf(value));
    return def?.liquid ? def.liquidKind ?? "water" : null;
  }

  /** Contact damage/sec for a voxel (0 for non-hazardous / unknown colors). */
  hazardDps(value: number): number {
    if (value === 0) return 0;
    const def = this.byColor.get(colorOf(value));
    const raw = def?.hazardDps ?? 0;
    // Clamp at read-time so a stray registry value can never spike player damage.
    return Math.max(0, Math.min(raw, MAX_HAZARD_DPS));
  }

  /** Unbreakable (bedrock) — defaults to false for unregistered colors. */
  isUnbreakable(value: number): boolean {
    if (value === 0) return false;
    const def = this.byColor.get(colorOf(value));
    return def ? def.unbreakable : false;
  }

  /** Mining drop for a voxel, or null when it yields nothing. */
  getDrop(value: number): { id: string; qty: number } | null {
    if (value === 0) return null;
    const def = this.byColor.get(colorOf(value));
    if (!def?.dropId) return null;
    // Clamp the yield so a single mined voxel can never flood the inventory.
    return { id: def.dropId, qty: Math.max(1, Math.min(def.dropQty ?? 1, MAX_DROP_QTY)) };
  }
}

/** Hard ceilings so registry-derived material values stay bounded at read-time. */
const MAX_HAZARD_DPS = 100;
const MAX_DROP_QTY = 16;

/**
 * Mining drops keyed by palette block name. Several blocks fold into one
 * resource (best-practice: grass yields dirt, slate yields stone, rust yields
 * iron). Decorative/neon blocks and liquids intentionally drop nothing. The ids
 * here MUST match the item ids defined in `game-ui/materials.ts`.
 */
const MATERIAL_DROPS: Record<string, string> = {
  Slate: "stone",
  Stone: "stone",
  Bone: "bone",
  Sand: "sand",
  Dirt: "dirt",
  Grass: "dirt",
  Moss: "moss",
  Pine: "wood",
  Gold: "gold",
  Rust: "iron",
  Iron: "iron",
  Coal: "coal",
  Snow: "snow",
};

/** Per-second contact damage dealt by standing in lava. */
export const LAVA_HAZARD_DPS = 12;

/** Build a registry pre-populated from the curated palette. */
export function createDefaultRegistry(): BlockRegistry {
  const reg = new BlockRegistry();
  for (const b of PALETTE) {
    const isWater = /water/i.test(b.name);
    const isLava = /lava/i.test(b.name);
    const isLiquid = isWater || isLava;
    reg.register({
      name: b.name,
      rgb: hexToInt(b.hex),
      // Liquids are non-solid so the player can wade/swim/sink through them.
      solid: !isLiquid,
      liquid: isLiquid,
      liquidKind: isWater ? "water" : isLava ? "lava" : undefined,
      hazardDps: isLava ? LAVA_HAZARD_DPS : undefined,
      emissive: isLava,
      dropId: MATERIAL_DROPS[b.name],
    });
  }
  // The starter realm uses its own ocean/river blue; mark it liquid water too so
  // entities never tread on the surface and the flow sim treats it as water.
  reg.register({
    name: "Sea Water",
    rgb: hexToInt("#3f7fb5"),
    solid: false,
    liquid: true,
    liquidKind: "water",
  });
  // The large sci-fi/industrial block catalog (engine/blocks/catalog.ts). Each
  // entry carries its own flags + harvest drop, so registering is pure data —
  // emissive/transparent/liquid/hazard all flow straight through. Catalog hexes
  // are guaranteed unique (incl. vs. the palette above) by buildCatalog().
  for (const b of BLOCK_CATALOG) {
    reg.register({
      name: b.name,
      rgb: hexToInt(b.hex),
      solid: b.solid ?? !b.liquid,
      transparent: b.transparent ?? false,
      emissive: b.emissive ?? false,
      liquid: b.liquid ?? false,
      liquidKind: b.liquidKind,
      hazardDps: b.hazardDps,
      dropId: b.dropId,
      unbreakable: b.unbreakable ?? false,
    });
  }
  return reg;
}
