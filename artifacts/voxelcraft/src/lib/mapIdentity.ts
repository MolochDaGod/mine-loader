/**
 * Per-map visual + combat identity — ensures lobby cards produce distinct
 * arenas even when some shell art was historically duplicated.
 *
 * Shell keys prefer world-fleet sector_0N_* / event_* GLBs (unique on disk).
 */

export type MapFloor =
  | "grass"
  | "sand"
  | "stone"
  | "snow"
  | "dirt"
  | "brickGrey";

export interface MapIdentity {
  /** Unique fleet shell catalog key */
  shellModel: string;
  floor: MapFloor;
  wall: MapFloor | "stone" | "brickGrey" | "deep";
  wallHeight: number;
  wallThickness: number;
  waterOffset: { x: number; z: number; w: number; l: number; depth: number };
  grass: boolean;
  withRaft: boolean;
  harvestRich: boolean;
  /** 0–1 interior height-noise amplitude (blocks) */
  relief: number;
  /** Hostile patrol/attack NPCs */
  hostiles: number;
  tod: number;
  landmarkModel?: string;
  blurbTag: string;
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

/** Canonical unique shell per ocean sector (baked world-fleet files). */
export const SECTOR_SHELL_BY_INDEX: Record<number, string> = {
  1: "sector_01_home_reef",
  2: "sector_02_tropical",
  3: "sector_03_lowpoly",
  4: "sector_04_docks",
  5: "sector_05_terrain",
  6: "sector_06_beach",
  7: "sector_07_village",
  8: "sector_08_skycastle",
  9: "sector_09_castle_town",
};

/** Distinct identities for event / reward / instance cards. */
export const EVENT_SHELL: Record<string, string> = {
  "event-beach-skirmish": "sector_06_beach",
  "event-sky-fort": "sector_08_skycastle",
  "event-pirate-tavern": "sector_07_village",
  "event-elven-grove": "sector_03_lowpoly",
  "event-dark-elf": "sector_03_lowpoly",
  "event-turtle": "sector_01_home_reef",
  "event-arena3": "arena3",
  "reward-tropical": "sector_02_tropical",
  "instance-dungeon": "sector_03_lowpoly",
  "lobby-hub": "lobby_hub_island",
};

/**
 * Build a seed-unique arena identity. Same seed ⇒ same layout; different
 * seeds/shells ⇒ different water, relief, hostiles, lighting.
 */
export function mapIdentityFor(
  seed: number,
  shellModel: string,
  base?: Partial<MapIdentity>,
): MapIdentity {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const C = 64;
  const w = 28 + Math.floor(rng() * 28);
  const l = 24 + Math.floor(rng() * 28);
  const wx = Math.floor(8 + rng() * (C - w - 8));
  const wz = Math.floor(8 + rng() * (C - l - 8));
  const floors: MapFloor[] = ["grass", "sand", "stone", "dirt"];
  const floor =
    base?.floor ??
    floors[Math.floor(rng() * floors.length)]!;
  const wall =
    base?.wall ??
    (floor === "sand" ? "stone" : floor === "stone" ? "brickGrey" : "stone");

  return {
    shellModel,
    floor,
    wall,
    wallHeight: base?.wallHeight ?? (6 + Math.floor(rng() * 8)),
    wallThickness: base?.wallThickness ?? (1 + Math.floor(rng() * 2)),
    waterOffset: base?.waterOffset ?? {
      x: wx,
      z: wz,
      w,
      l,
      depth: 12 + Math.floor(rng() * 12),
    },
    grass: base?.grass ?? (floor === "grass" || floor === "dirt"),
    withRaft: base?.withRaft ?? (floor === "sand" || rng() > 0.45),
    harvestRich: base?.harvestRich ?? rng() > 0.35,
    relief: base?.relief ?? 0.35 + rng() * 1.4,
    // Non-lobby islands: always at least 1 hostile so combat/pathfind demos fire
    hostiles:
      base?.hostiles !== undefined
        ? base.hostiles
        : 1 + Math.floor(rng() * 2),
    tod: base?.tod ?? 6 + Math.floor(rng() * 12),
    landmarkModel: base?.landmarkModel,
    blurbTag: base?.blurbTag ?? shellModel,
  };
}

/** Sector index 1–9 → identity (unique shell always). */
export function sectorMapIdentity(index: number): MapIdentity {
  const shell = SECTOR_SHELL_BY_INDEX[index] ?? "sector_03_lowpoly";
  const seed = 50000 + index * 97;
  const beach = index === 1 || index === 2 || index === 6;
  const stone = index === 5 || index === 8;
  return mapIdentityFor(seed, shell, {
    floor: beach ? "sand" : stone ? "stone" : "grass",
    wall: stone ? "stone" : "brickGrey",
    withRaft: index <= 4,
    harvestRich: index === 2 || index === 8 || index === 4,
    // Min 1–2 hostiles on every playable sector (lobby is separate card)
    hostiles: index === 6 || index === 8 || index === 9 ? 2 : 1,
    grass: !stone && index !== 6,
    blurbTag: shell,
    landmarkModel:
      index === 7
        ? "viking_fisherman_house"
        : index === 9
          ? "shallowstead_pirate_tavern"
          : undefined,
    relief: index === 5 ? 1.8 : index === 8 ? 1.2 : 0.6,
  });
}
