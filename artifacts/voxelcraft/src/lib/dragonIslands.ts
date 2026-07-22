/**
 * Dragon roost islands — mountain rim + bowl for each god-aspect (and Namma).
 *
 * Terrain is voxel (Three.js meshed by VoxelEngine genArena + blockEdits).
 * Content: harvestables, props, optional water. Roost pad at bowl center hosts
 * the god-dragon boss (danger-room / setFleetPlayer playtests).
 *
 * Lobby: MAP_TEMPLATES id `dragon-*`
 * URL:  #/play?boss=usurper  (auto-loads matching island)
 * Sector: export DRAGON_ISLAND_SECTOR_META for GrudgeBuilder worldMapSectors pins
 *
 * @see docs/DANGER_ROOM_PLAY.md
 * @see docs/DRAGON_ISLANDS.md
 */

import type {
  BlockEdit,
  HarvestableObject,
  MapSpec,
  PropObject,
  SceneDoc,
  Vec3,
} from "./editorTypes";
import { emptyScene, newId } from "./editorTypes";
import {
  WORLD_FILE_FORMAT,
  type WorldFile,
  type WorldFileParams,
} from "./worldShare";
import type { BossAspectId } from "./dangerRoom/dragonBossKits";
import { DRAGON_BOSS_KITS } from "./dangerRoom/dragonBossKits";
import { locationIdForCell } from "./harvest/uuid";

/* -------------------------------------------------------------------------- */
/* Theme kits                                                                 */
/* -------------------------------------------------------------------------- */

export interface DragonIslandTheme {
  aspectId: BossAspectId;
  name: string;
  blurb: string;
  icon: string;
  /** Arena floor Y */
  ground: number;
  /** Max mountain rim height above ground */
  peakHeight: number;
  floorBlock: string;
  wallBlock: string;
  mountainBlock: string;
  peakBlock: string;
  /** Bowl floor pad block (roost) */
  roostBlock: string;
  wallHeight: number;
  /** Element accent for water / lava */
  hazard?: "water" | "lava" | "none";
  harvestPool: string[];
  propPool: string[];
  seed: number;
  chunkIdx: number;
  tod: number;
  /** Sector id when promoted to Warlords open world */
  sectorId: string;
}

const THEMES: Record<BossAspectId, DragonIslandTheme> = {
  usurper: {
    aspectId: "usurper",
    name: "Solar Spire — Usurper Roost",
    blurb:
      "Fire-aspect mountain bowl. Ash stone rim, crystal + ore on the slopes, Usurper roosts in the caldera.",
    icon: "🔥",
    ground: 40,
    peakHeight: 22,
    floorBlock: "stone",
    wallBlock: "brickGrey",
    mountainBlock: "stone",
    peakBlock: "deep",
    roostBlock: "brick",
    wallHeight: 14,
    hazard: "lava",
    harvestPool: [
      "iron_ore_node",
      "gold_ore_node",
      "crystal_node",
      "rock_chunk",
      "rare_ore_node",
    ],
    propPool: ["rock3", "rock12", "campfire", "chest", "torch", "meteor"],
    seed: 71001,
    chunkIdx: 4, // 128
    tod: 17,
    sectorId: "dragon_usurper_spire",
  },
  nightmare: {
    aspectId: "nightmare",
    name: "Winter Veil — Nightmare Roost",
    blurb:
      "Frost bowl under high peaks. Snow-stone rim, crystal harvest, Nightmare circles the cold roost.",
    icon: "❄️",
    ground: 42,
    peakHeight: 24,
    floorBlock: "stone",
    wallBlock: "brickGrey",
    mountainBlock: "stone",
    peakBlock: "snow",
    roostBlock: "stone",
    wallHeight: 16,
    hazard: "water",
    harvestPool: [
      "crystal_node",
      "rock_chunk",
      "mossy_rock_chunk",
      "iron_ore_node",
      "herb_moonpetal",
    ],
    propPool: ["rock3", "campfire", "chest", "torch", "nature_tree_vol1"],
    seed: 71002,
    chunkIdx: 4,
    tod: 6,
    sectorId: "dragon_nightmare_veil",
  },
  soul_eater: {
    aspectId: "soul_eater",
    name: "Void Caldera — Soul Eater Roost",
    blurb:
      "Shadow mountain with a deep bowl. Crystal + rare ore; Soul Eater roosts where light fails.",
    icon: "🌑",
    ground: 38,
    peakHeight: 26,
    floorBlock: "deep",
    wallBlock: "brickGrey",
    mountainBlock: "deep",
    peakBlock: "stone",
    roostBlock: "brick",
    wallHeight: 18,
    hazard: "none",
    harvestPool: [
      "crystal_node",
      "rare_ore_node",
      "gold_ore_node",
      "rock_chunk",
      "iron_ore_node",
    ],
    propPool: ["rock11", "campfire", "chest", "torch", "meteor"],
    seed: 71003,
    chunkIdx: 4,
    tod: 20,
    sectorId: "dragon_soul_eater_void",
  },
  boar: {
    aspectId: "boar",
    name: "World-Spine — Boar Roost",
    blurb:
      "Massive stone mountain, shallow bowl plateau. Heavy ore, rock harvest; Boar Dragon digs in.",
    icon: "🐗",
    ground: 44,
    peakHeight: 20,
    floorBlock: "stone",
    wallBlock: "brickGrey",
    mountainBlock: "stone",
    peakBlock: "stone",
    roostBlock: "dirt",
    wallHeight: 12,
    hazard: "none",
    harvestPool: [
      "rock_chunk",
      "mossy_rock_chunk",
      "iron_ore_node",
      "gold_ore_node",
      "oak_tree",
    ],
    propPool: ["rock3", "rock11", "campfire", "chest", "nature_tree_vol1"],
    seed: 71004,
    chunkIdx: 4,
    tod: 12,
    sectorId: "dragon_boar_spine",
  },
  terror_bringer: {
    aspectId: "terror_bringer",
    name: "True Sky Peak — Terror Bringer",
    blurb:
      "Highest mountain bowl — Father Sky’s unmasked brood. Gold, crystal, and judgment stone.",
    icon: "⚡",
    ground: 36,
    peakHeight: 30,
    floorBlock: "stone",
    wallBlock: "brickGrey",
    mountainBlock: "stone",
    peakBlock: "gold",
    roostBlock: "brick",
    wallHeight: 20,
    hazard: "lava",
    harvestPool: [
      "gold_ore_node",
      "crystal_node",
      "rare_ore_node",
      "iron_ore_node",
      "rock_chunk",
    ],
    propPool: ["rock12", "campfire", "chest", "torch", "weapon_rack", "meteor"],
    seed: 71005,
    chunkIdx: 5, // 256 — apex fight needs space
    tod: 16,
    sectorId: "dragon_terror_true_sky",
  },
  namma: {
    aspectId: "namma",
    name: "Ethereal Falls Roost — Mother Current",
    blurb:
      "Sea-rim mountain bowl with luminous water. Coral rock, crystal; Namma’s leviathan form rises in the bowl.",
    icon: "🌊",
    ground: 40,
    peakHeight: 18,
    floorBlock: "sand",
    wallBlock: "brickGrey",
    mountainBlock: "stone",
    peakBlock: "sand",
    roostBlock: "sand",
    wallHeight: 14,
    hazard: "water",
    harvestPool: [
      "crystal_node",
      "rock_chunk",
      "mossy_rock_chunk",
      "palm_tree",
      "berry_bush",
    ],
    propPool: ["palm", "campfire", "chest", "torch", "rowboat"],
    seed: 71006,
    chunkIdx: 4,
    tod: 14,
    sectorId: "ethereal_falls", // aligns with GrudgeBuilder sector
  },
};

export function getDragonIslandTheme(aspect: BossAspectId): DragonIslandTheme {
  return THEMES[aspect];
}

export function listDragonIslandThemes(): DragonIslandTheme[] {
  return Object.values(THEMES);
}

/** chunkIdx → block footprint (matches VoxelEngine CHUNK_SIZES) */
function chunkBlocks(chunkIdx: number): number {
  const sizes = [16, 32, 64, 96, 128, 256, 512, 1024];
  return sizes[Math.max(0, Math.min(sizes.length - 1, chunkIdx))] ?? 128;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mountain ring + central bowl height (blocks above ground).
 * d = normalized distance from center 0..1 (to arena edge).
 */
export function mountainBowlHeight(
  d: number,
  peakHeight: number,
): number {
  if (d < 0.14) return 0; // roost pad (flat bowl floor)
  if (d < 0.28) {
    // gentle slope out of roost
    return Math.floor(((d - 0.14) / 0.14) * 3);
  }
  // Primary mountain ring peaks ~0.55–0.72
  const ring = Math.exp(-Math.pow((d - 0.62) * 3.6, 2));
  // Outer shoulder toward wall
  const outer = d > 0.82 ? ((d - 0.82) / 0.18) * (peakHeight * 0.35) : 0;
  // Inner face of ring
  const face = d > 0.28 && d < 0.5 ? ((d - 0.28) / 0.22) * peakHeight * 0.45 : 0;
  const h = Math.max(face, ring * peakHeight + outer);
  return Math.max(0, Math.min(peakHeight, Math.floor(h)));
}

/**
 * South approach corridor — flattens a walkable ramp from spawn toward roost
 * so the mountain ring does not wall the player out of the bowl.
 * Returns residual height after gate carve (0..peak).
 */
export function approachRampHeight(
  x: number,
  z: number,
  size: number,
  baseH: number,
): number {
  if (baseH <= 0) return baseH;
  const C = size / 2;
  // Corridor half-width grows slightly toward the bowl entrance
  const corridorHalf = size * 0.055;
  if (Math.abs(x - C) > corridorHalf) return baseH;
  // Only carve south of center (spawn side → roost)
  if (z >= C - 1) return baseH;
  // Outer rim: keep a low wall lip; mid: ramp 0→3; near bowl: open
  const t = (C - z) / C; // 1 at south edge, 0 at center
  const cap = t > 0.55 ? Math.floor(2 + (t - 0.55) * 8) : Math.floor(t * 5);
  return Math.min(baseH, Math.max(0, cap));
}

/** Build solid mountain columns as blockEdits (efficient surface stacks). */
export function buildMountainBlockEdits(
  theme: DragonIslandTheme,
  size: number,
): BlockEdit[] {
  const edits: BlockEdit[] = [];
  const G = theme.ground;
  const C = size / 2;
  const maxR = size * 0.48;
  // Coarser grid on large maps; solid columns still read as mountains when meshed
  const step = size >= 200 ? 3 : size >= 96 ? 2 : 1;

  for (let z = 2; z < size - 2; z += step) {
    for (let x = 2; x < size - 2; x += step) {
      const dx = (x + 0.5 - C) / maxR;
      const dz = (z + 0.5 - C) / maxR;
      const d = Math.hypot(dx, dz);
      if (d > 1.05) continue;
      let h = mountainBowlHeight(d, theme.peakHeight);
      // Noise breakup
      const n =
        Math.sin(x * 0.31 + theme.seed) * Math.cos(z * 0.27) * 1.4 +
        Math.sin((x + z) * 0.11) * 0.8;
      if (h > 2) h = Math.max(0, h + Math.floor(n));
      // Walkable south gate into the bowl roost
      h = approachRampHeight(x + step * 0.5, z + step * 0.5, size, h);
      if (h <= 0) {
        if (d < 0.14) {
          for (let sx = 0; sx < step; sx++)
            for (let sz = 0; sz < step; sz++)
              if (x + sx < size - 2 && z + sz < size - 2)
                edits.push({ x: x + sx, y: G, z: z + sz, type: theme.roostBlock });
        }
        continue;
      }
      // Surface + every 2nd subsurface (cuts edit count ~2×, still collides as mass)
      for (let y = 1; y <= h; y++) {
        if (y < h && y % 2 === 0) continue;
        const type = y >= h - 1 && h > 8 ? theme.peakBlock : theme.mountainBlock;
        for (let sx = 0; sx < step; sx++) {
          for (let sz = 0; sz < step; sz++) {
            const xx = x + sx;
            const zz = z + sz;
            if (xx >= size - 2 || zz >= size - 2) continue;
            edits.push({ x: xx, y: G + y, z: zz, type });
          }
        }
      }
    }
  }
  return edits;
}

function scatterHarvest(
  theme: DragonIslandTheme,
  size: number,
  rng: () => number,
): HarvestableObject[] {
  const out: HarvestableObject[] = [];
  const C = size / 2;
  const G = theme.ground;
  const maxR = size * 0.48;
  const count = 28 + Math.floor(rng() * 16);

  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    // Prefer mid-slope (0.35–0.75) for harvest
    const d = 0.35 + rng() * 0.4;
    const x = Math.floor(C + Math.cos(ang) * d * maxR);
    const z = Math.floor(C + Math.sin(ang) * d * maxR);
    if (x < 4 || z < 4 || x >= size - 4 || z >= size - 4) continue;
    const h = mountainBowlHeight(d, theme.peakHeight);
    const defId =
      theme.harvestPool[Math.floor(rng() * theme.harvestPool.length)]!;
    const y = G + h + 1;
    const locationId = locationIdForCell(theme.seed, x, y, z, defId);
    out.push({
      id: newId(),
      kind: "harvestable",
      defId,
      pos: { x, y, z },
      locationId,
      yaw: rng() * Math.PI * 2,
      scale: 0.9 + rng() * 0.3,
    });
  }
  return out;
}

function scatterProps(
  theme: DragonIslandTheme,
  size: number,
  rng: () => number,
): PropObject[] {
  const out: PropObject[] = [];
  const C = size / 2;
  const G = theme.ground;
  const maxR = size * 0.48;
  const n = 18 + Math.floor(rng() * 12);

  // Fixed landmarks near spawn path
  out.push({
    id: newId(),
    kind: "prop",
    model: "campfire",
    pos: { x: C, y: G + 1, z: Math.floor(C * 0.35) },
    yaw: 0,
    scale: 1,
  });
  out.push({
    id: newId(),
    kind: "prop",
    model: "chest",
    pos: { x: C + 3, y: G + 1, z: Math.floor(C * 0.35) },
    yaw: 0.4,
    scale: 1,
  });
  out.push({
    id: newId(),
    kind: "prop",
    model: "weapon_rack",
    pos: { x: C - 4, y: G + 1, z: Math.floor(C * 0.32) },
    yaw: 0,
    scale: 1,
  });

  for (let i = 0; i < n; i++) {
    const ang = rng() * Math.PI * 2;
    const d = 0.4 + rng() * 0.45;
    const x = Math.floor(C + Math.cos(ang) * d * maxR);
    const z = Math.floor(C + Math.sin(ang) * d * maxR);
    if (x < 4 || z < 4 || x >= size - 4 || z >= size - 4) continue;
    const h = mountainBowlHeight(d, theme.peakHeight);
    const model =
      theme.propPool[Math.floor(rng() * theme.propPool.length)]!;
    out.push({
      id: newId(),
      kind: "prop",
      model,
      pos: { x, y: G + h + 1, z },
      yaw: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.4,
    });
  }
  return out;
}

/** Ridge pillars for cover + mountain silhouette */
function ridgePillars(
  theme: DragonIslandTheme,
  size: number,
): { x: number; z: number; r: number; height: number }[] {
  const C = size / 2;
  const R = size * 0.38;
  const pillars: { x: number; z: number; r: number; height: number }[] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2;
    pillars.push({
      x: Math.floor(C + Math.cos(a) * R),
      z: Math.floor(C + Math.sin(a) * R),
      r: 1 + (i % 2),
      height: 8 + (i % 5),
    });
  }
  return pillars;
}

/**
 * Build a playable WorldFile: mountain bowl arena + harvest + props + roost.
 * God-dragon boss is spawned by danger-room setup at roost (map.boss coords).
 */
export function buildDragonIslandWorldFile(
  aspect: BossAspectId,
  opts?: { name?: string; seed?: number },
): WorldFile {
  const theme = { ...THEMES[aspect] };
  if (opts?.seed != null) theme.seed = opts.seed;
  const size = chunkBlocks(theme.chunkIdx);
  const G = theme.ground;
  const C = Math.floor(size / 2);
  const Y = G + 1;
  const rng = mulberry32(theme.seed);

  const kit = DRAGON_BOSS_KITS[aspect];
  const roostY = Y; // flat bowl pad

  const water =
    theme.hazard === "water"
      ? {
          x: Math.floor(C * 0.15),
          z: Math.floor(size * 0.72),
          w: Math.floor(size * 0.22),
          l: Math.floor(size * 0.18),
          depth: 6,
        }
      : theme.hazard === "lava"
        ? {
            x: Math.floor(size * 0.68),
            z: Math.floor(C * 0.2),
            w: Math.floor(size * 0.18),
            l: Math.floor(size * 0.16),
            depth: 5,
          }
        : {
            x: 4,
            z: size - 16,
            w: 10,
            l: 8,
            depth: 4,
          };

  const map: MapSpec = {
    kind: "arena",
    ground: G,
    wallHeight: theme.wallHeight,
    wallThickness: 3,
    bedrockLayers: 2,
    stoneLayers: 4,
    oreLayers: 2,
    floorBlock: theme.floorBlock,
    wallBlock: theme.wallBlock,
    water,
    pillars: ridgePillars(theme, size),
    // Engine Hollow-style boss placeholder; god-dragon arena uses same x/z
    boss: {
      x: C,
      z: C,
      name: kit.label,
      scale: aspect === "terror_bringer" ? 3.2 : aspect === "namma" ? 3.0 : 2.4,
    },
    minions: [
      { x: C - 12, z: C - 8, scale: 1.2 },
      { x: C + 12, z: C - 8, scale: 1.2 },
    ],
    allies: [
      {
        x: C - 5,
        z: Math.floor(C * 0.4),
        name: "Ridge Guard",
        weapon: "Greatsword",
        skills: ["guard", "taunt"],
      },
      {
        x: C + 5,
        z: Math.floor(C * 0.4),
        name: "Spire Archer",
        weapon: "Crossbow",
        skills: ["marksman", "snipe"],
      },
    ],
  };

  const blockEdits = buildMountainBlockEdits(theme, size);
  const harvestables = scatterHarvest(theme, size, rng);
  const props = scatterProps(theme, size, rng);

  // Path markers toward roost (torches up the approach)
  for (let i = 0; i < 6; i++) {
    const t = 0.25 + i * 0.08;
    const z = Math.floor(C * (0.3 + t * 0.5));
    props.push({
      id: newId(),
      kind: "prop",
      model: "torch",
      pos: {
        x: C - 2,
        y:
          G +
          mountainBowlHeight(Math.abs(z - C) / (size * 0.48), theme.peakHeight) +
          1,
        z,
      },
      yaw: 0,
      scale: 1,
    });
  }

  const roost: Vec3 = { x: C, y: roostY, z: C };
  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    blockEdits,
    harvestables,
    props,
    npcs: [],
    spawn: { x: C, y: roostY + 1, z: Math.floor(C * 0.32) },
  };
  // Sector deploy + danger-room roost (freeform on custom via cast — SSOT for pins)
  (scene as SceneDoc & { custom: Record<string, unknown> }).custom = {
    ...(scene.custom ?? {}),
    dragonIsland: {
      aspectId: aspect,
      sectorId: theme.sectorId,
      mapTemplateId: dragonMapTemplateId(aspect),
      seed: theme.seed,
      roost,
      peakHeight: theme.peakHeight,
      fightType: aspect === "namma" ? "water" : "sky",
      kitLabel: kit.label,
    },
  };

  const world: WorldFileParams = {
    seed: theme.seed,
    chunkIdx: theme.chunkIdx,
    tod: theme.tod,
  };

  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: opts?.name ?? theme.name,
    createdAt: Date.now(),
    world,
    scene,
  };
}

/** Roost world position for god-dragon spawn (after island load). */
export function dragonRoostFromWorldFile(file: WorldFile): Vec3 {
  const custom = file.scene.custom as
    | { dragonIsland?: { roost?: Vec3 } }
    | null
    | undefined;
  if (custom?.dragonIsland?.roost) return custom.dragonIsland.roost;
  const boss = file.scene.map?.kind === "arena" ? file.scene.map.boss : null;
  const G =
    file.scene.map?.kind === "arena" ? file.scene.map.ground + 1 : 49;
  if (boss) return { x: boss.x, y: G, z: boss.z };
  return file.scene.spawn ?? { x: 64, y: 49, z: 64 };
}

/** Sector pin metadata for GrudgeBuilder / open-world deploy. */
export const DRAGON_ISLAND_SECTOR_META = listDragonIslandThemes().map((t) => ({
  sectorId: t.sectorId,
  aspectId: t.aspectId,
  name: t.name,
  blurb: t.blurb,
  seed: t.seed,
  mapTemplateId: `dragon-${t.aspectId.replace(/_/g, "-")}`,
  fightType: t.aspectId === "namma" ? ("water" as const) : ("sky" as const),
  kitLabel: DRAGON_BOSS_KITS[t.aspectId].label,
}));

export function dragonMapTemplateId(aspect: BossAspectId): string {
  return `dragon-${aspect.replace(/_/g, "-")}`;
}

export function parseDragonIslandQuery(
  hash = typeof location !== "undefined" ? location.hash : "",
  search = typeof location !== "undefined" ? location.search : "",
): BossAspectId | null {
  const q = new URLSearchParams(search.replace(/^\?/, ""));
  const hi = hash.indexOf("?");
  if (hi >= 0) {
    const hq = new URLSearchParams(hash.slice(hi + 1));
    hq.forEach((v, k) => {
      if (!q.has(k)) q.set(k, v);
    });
  }
  const raw = (q.get("island") || q.get("dragonIsland") || "").toLowerCase();
  if (!raw) return null;
  const id = raw.replace(/^dragon-/, "").replace(/-/g, "_");
  if (id in THEMES) return id as BossAspectId;
  return null;
}
