/**
 * Fallen Kings Horn — Codex relic for the survival realm loop.
 *
 * Loop:
 *  1. Find horn (chest / boss / rare drop).
 *  2. Use once (one-time inventory consume) → places a permanent portal +
 *     teleports everyone in AOE into the boss arena.
 *  3. Defeat boss + open chest → return through portal; portal links to a NEW
 *     land chunk (biome / enemies). New chunk has exactly one horn to find.
 *  4. Die in boss arena → return home; portal stays boss-bound (retry).
 *
 * Pure data + pure functions (unit-testable, no engine/React).
 */

import type { InventoryItem } from "./gameTypes";
import type { SceneDoc, Vec3 } from "./editorTypes";
import type { WorldFile } from "./worldShare";
import { WORLD_FILE_FORMAT } from "./worldShare";
import { emptyScene } from "./editorTypes";

export const FALLEN_KINGS_HORN_ID = "fallen_kings_horn" as const;
export const FALLEN_KINGS_HORN_MODEL = "the_fallen_kings_horn" as const;
export const FALLEN_KINGS_PORTAL_AOE = 8; // world units
export const FALLEN_KINGS_PROGRESS_KEY = "ml:fallen-kings:v1";

/** Codex / inventory item — one-time use portal key. */
export const FALLEN_KINGS_HORN_ITEM: InventoryItem = {
  id: FALLEN_KINGS_HORN_ID,
  name: "Fallen Kings Horn",
  emoji: "📯",
  count: 1,
  model: FALLEN_KINGS_HORN_MODEL,
  kind: "material",
  tier: "legendary",
};

export type PortalStatus = "boss_pending" | "realm_linked";

export interface RealmPortal {
  id: string;
  /** Realm index where the portal sits (0 = origin survival world). */
  realmIndex: number;
  pos: Vec3;
  status: PortalStatus;
  /** When status is realm_linked, destination realm index. */
  linkedRealm?: number;
  /** Seed used for the linked realm (stable). */
  linkedSeed?: number;
  /** chunkIdx ladder for linked realm size. */
  linkedChunkIdx?: number;
  createdAt: number;
}

export interface ActiveBossRun {
  portalId: string;
  fromRealm: number;
  returnPos: Vec3;
  returnSeed: number;
  returnChunkIdx: number;
  returnTod: number;
  /** Serialized scene of home world for restore. */
  returnScene: SceneDoc;
  startedAt: number;
  /** True once the Fallen King is slain — chest loot then seals the link. */
  bossSlain?: boolean;
}

export interface FallenKingsProgress {
  /** Highest realm unlocked (0 = starter land). */
  realmIndex: number;
  portals: RealmPortal[];
  activeRun: ActiveBossRun | null;
  /** Horns ever found (stats). */
  hornsFound: number;
  bossesSlain: number;
}

export function defaultProgress(): FallenKingsProgress {
  return {
    realmIndex: 0,
    portals: [],
    activeRun: null,
    hornsFound: 0,
    bossesSlain: 0,
  };
}

export function loadProgress(): FallenKingsProgress {
  if (typeof localStorage === "undefined") return defaultProgress();
  try {
    const raw = localStorage.getItem(FALLEN_KINGS_PROGRESS_KEY);
    if (!raw) return defaultProgress();
    return { ...defaultProgress(), ...JSON.parse(raw) } as FallenKingsProgress;
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(p: FallenKingsProgress) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(FALLEN_KINGS_PROGRESS_KEY, JSON.stringify(p));
}

export function isFallenKingsHorn(id: string | null | undefined): boolean {
  return id === FALLEN_KINGS_HORN_ID;
}

/** Players (or solo avatar) within AOE of the horn blast. */
export function entitiesInAoe(
  center: Vec3,
  radius: number,
  entities: { id: string; pos: Vec3 }[],
): string[] {
  const r2 = radius * radius;
  return entities
    .filter((e) => {
      const dx = e.pos.x - center.x;
      const dy = e.pos.y - center.y;
      const dz = e.pos.z - center.z;
      return dx * dx + dy * dy + dz * dz <= r2;
    })
    .map((e) => e.id);
}

function nextPortalId(): string {
  return `fk_portal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Use the horn in the open world: consume item, place permanent portal,
 * open active boss run. Returns updated progress + portal id.
 */
export function activateHorn(opts: {
  progress: FallenKingsProgress;
  pos: Vec3;
  realmIndex: number;
  returnSeed: number;
  returnChunkIdx: number;
  returnTod: number;
  returnScene: SceneDoc;
}): { progress: FallenKingsProgress; portal: RealmPortal } {
  const portal: RealmPortal = {
    id: nextPortalId(),
    realmIndex: opts.realmIndex,
    pos: { ...opts.pos },
    status: "boss_pending",
    createdAt: Date.now(),
  };
  const activeRun: ActiveBossRun = {
    portalId: portal.id,
    fromRealm: opts.realmIndex,
    returnPos: { ...opts.pos },
    returnSeed: opts.returnSeed,
    returnChunkIdx: opts.returnChunkIdx,
    returnTod: opts.returnTod,
    returnScene: opts.returnScene,
    startedAt: Date.now(),
  };
  const progress: FallenKingsProgress = {
    ...opts.progress,
    portals: [...opts.progress.portals, portal],
    activeRun,
  };
  return { progress, portal };
}

/**
 * Boss slain + chest opened → link portal to a new realm chunk and clear run.
 */
export function completeBossRun(
  progress: FallenKingsProgress,
): {
  progress: FallenKingsProgress;
  newRealmIndex: number;
  linkedSeed: number;
  linkedChunkIdx: number;
} | null {
  const run = progress.activeRun;
  if (!run) return null;
  const newRealmIndex = progress.realmIndex + 1;
  // Deterministic seed from portal id + realm so reloads stay stable
  let h = 2166136261;
  const key = `${run.portalId}:${newRealmIndex}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const linkedSeed = h >>> 0;
  // Grow world slightly each realm (cap chunkIdx ladder at 6 = 512)
  const linkedChunkIdx = Math.min(6, Math.max(3, run.returnChunkIdx + 1));

  const portals = progress.portals.map((p) =>
    p.id === run.portalId
      ? {
          ...p,
          status: "realm_linked" as const,
          linkedRealm: newRealmIndex,
          linkedSeed,
          linkedChunkIdx,
        }
      : p,
  );

  return {
    progress: {
      ...progress,
      realmIndex: newRealmIndex,
      portals,
      activeRun: null,
      bossesSlain: progress.bossesSlain + 1,
    },
    newRealmIndex,
    linkedSeed,
    linkedChunkIdx,
  };
}

/** Death or abandon — return home, portal stays boss_pending. */
export function failBossRun(progress: FallenKingsProgress): FallenKingsProgress {
  if (!progress.activeRun) return progress;
  return { ...progress, activeRun: null };
}

/** Mark boss slain on the active run (chest loot then seals the portal). */
export function markBossSlain(progress: FallenKingsProgress): FallenKingsProgress {
  if (!progress.activeRun) return progress;
  return {
    ...progress,
    activeRun: { ...progress.activeRun, bossSlain: true },
  };
}

/** Biome label for a realm index (cycles). */
export const REALM_BIOMES = [
  "plains",
  "forest",
  "desert",
  "tundra",
  "swamp",
  "volcanic",
  "crystal",
  "shadow",
] as const;

export function biomeForRealm(realmIndex: number): string {
  return REALM_BIOMES[realmIndex % REALM_BIOMES.length]!;
}

/**
 * Build the Fallen King boss arena WorldFile.
 * Reuses hollow-arena style map but named for the horn loop.
 */
export function buildFallenKingBossArena(seed = 9001): WorldFile {
  const G = 48;
  const C = 48;
  const Y = G + 1;
  const pillars = [
    { x: 32, z: 32 },
    { x: 64, z: 32 },
    { x: 32, z: 64 },
    { x: 64, z: 64 },
    { x: C, z: 28 },
    { x: C, z: 68 },
  ];
  const map = {
    kind: "arena" as const,
    ground: G,
    wallHeight: 18,
    wallThickness: 3,
    bedrockLayers: 1,
    stoneLayers: 2,
    oreLayers: 1,
    floorBlock: "brickGrey",
    wallBlock: "brickGrey",
    pillars,
    boss: { x: C, z: C, name: "The Fallen King", scale: 2.8 },
    minions: [
      { x: 36, z: 40 },
      { x: 60, z: 40 },
      { x: 48, z: 60 },
    ],
    allies: [
      {
        x: C - 6,
        z: 16,
        name: "Bastion",
        weapon: "Greatsword",
        skills: ["guard", "taunt", "shield"],
      },
      {
        x: C + 6,
        z: 16,
        name: "Sable",
        weapon: "Crossbow",
        skills: ["marksman", "snipe"],
      },
    ],
  };
  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    npcs: [],
    props: [
      {
        id: "fk_chest_reward",
        kind: "prop",
        model: "loot_coin_purse",
        pos: { x: C, y: Y, z: C + 10 },
        yaw: 0,
        scale: 1.2,
      },
    ],
    spawn: { x: C, y: Y, z: 14 },
  };
  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: "Fallen King Arena",
    createdAt: Date.now(),
    world: { seed, chunkIdx: 3, tod: 20 },
    scene,
  };
}

/**
 * Build a new land chunk for the unlocked realm.
 * Places a return portal at spawn that links back to the home portal, and
 * guarantees exactly one horn loot opportunity (chest near spawn).
 */
export function buildRealmChunk(opts: {
  realmIndex: number;
  seed: number;
  chunkIdx: number;
  returnPortalPos?: Vec3;
}): WorldFile {
  const biome = biomeForRealm(opts.realmIndex);
  const G = 48;
  const Y = G + 1;
  const map = {
    kind: "arena" as const,
    ground: G,
    wallHeight: 12,
    wallThickness: 2,
    bedrockLayers: 1,
    stoneLayers: 3,
    oreLayers: 2,
    floorBlock: biome === "volcanic" ? "deep" : "grass",
    wallBlock: "stone",
    water:
      biome === "swamp" || biome === "plains"
        ? { x: 70, z: 40, w: 20, l: 16, depth: 12 }
        : undefined,
  };
  const portalPos = opts.returnPortalPos ?? { x: 24, y: Y, z: 24 };
  const scene: SceneDoc = {
    ...emptyScene(),
    map,
    npcs: [],
    props: [
      {
        id: `fk_return_portal_r${opts.realmIndex}`,
        kind: "prop",
        model: FALLEN_KINGS_HORN_MODEL,
        pos: portalPos,
        yaw: 0,
        scale: 1.5,
      },
      {
        id: `fk_horn_chest_r${opts.realmIndex}`,
        kind: "prop",
        model: "loot_coin_purse",
        pos: { x: portalPos.x + 8, y: Y, z: portalPos.z + 4 },
        yaw: 0,
        scale: 1,
      },
    ],
    spawn: { x: portalPos.x + 3, y: Y, z: portalPos.z + 3 },
    custom: { foes: [], bosses: [], missions: [], movement: [] },
  };
  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: `Realm ${opts.realmIndex} · ${biome}`,
    createdAt: Date.now(),
    world: {
      seed: opts.seed,
      chunkIdx: opts.chunkIdx,
      tod: 10,
    },
    scene,
  };
}

/** Chance (0..1) a chest yields the horn; dungeon chests are higher. */
export function hornChestChance(dungeon: boolean, realmIndex: number): number {
  // First realms more generous so the loop is learnable.
  const base = dungeon ? 0.22 : 0.08;
  return Math.min(0.45, base + realmIndex * 0.02);
}

/** Chance a slain boss drops the horn (in open world / dungeon, not arena run). */
export function hornBossDropChance(isArenaBoss: boolean): number {
  return isArenaBoss ? 0 : 0.18;
}

/** Mark a horn found for stats. */
export function recordHornFound(progress: FallenKingsProgress): FallenKingsProgress {
  return { ...progress, hornsFound: progress.hornsFound + 1 };
}
