import type { AccountState, GameSave, PlayerState, WorldState } from "./gameTypes";
import { STARTING_INVENTORY } from "./items";
import { emptyScene } from "./editorTypes";
import { DEFAULT_CROSSHAIR } from "./crosshairs";
import { DEFAULT_BINDINGS } from "./keybindings";

const ACCOUNT_KEY = "voxelrealms.account";
const SAVE_PREFIX = "voxelrealms.save.";
const CURRENT_WORLD_KEY = "voxelrealms.currentWorld";

/** The lobby world the player last chose to enter (drives the realtime join). */
export interface CurrentWorld {
  id: string;
  name: string;
  isPublic: boolean;
  /** Server world seed/size — lets the pre-game setup map preview the ACTUAL
   *  shared terrain. Optional: older stored blobs won't have them. */
  seed?: number;
  chunkIdx?: number;
}

export function loadCurrentWorld(): CurrentWorld | null {
  try {
    const raw = localStorage.getItem(CURRENT_WORLD_KEY);
    return raw ? (JSON.parse(raw) as CurrentWorld) : null;
  } catch {
    return null;
  }
}

export function writeCurrentWorld(world: CurrentWorld | null) {
  if (world) localStorage.setItem(CURRENT_WORLD_KEY, JSON.stringify(world));
  else localStorage.removeItem(CURRENT_WORLD_KEY);
}

export function loadAccount(): AccountState | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as AccountState) : null;
  } catch {
    return null;
  }
}

export function saveAccount(account: AccountState) {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
}

export function clearAccount() {
  localStorage.removeItem(ACCOUNT_KEY);
}

/** Remove all device solo saves (not roster / auth). */
export function clearAllDeviceSaves(): number {
  let n = 0;
  try {
    const doomed: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(SAVE_PREFIX)) doomed.push(k);
    }
    for (const k of doomed) {
      localStorage.removeItem(k);
      n++;
    }
    localStorage.removeItem(CURRENT_WORLD_KEY);
  } catch {
    /* private mode */
  }
  return n;
}

function saveKey(username: string) {
  return SAVE_PREFIX + username.toLowerCase();
}

export function loadSave(username: string): GameSave | null {
  try {
    const raw = localStorage.getItem(saveKey(username));
    return raw ? (JSON.parse(raw) as GameSave) : null;
  } catch {
    return null;
  }
}

export function writeSave(username: string, save: GameSave) {
  localStorage.setItem(saveKey(username), JSON.stringify(save));
}

/**
 * Load/write a save by an explicit storage id (verbatim, not lowercased). Used
 * for Grudge accounts whose save is keyed by the stable user id (`grudge:<id>`)
 * so a case-sensitive id never collides under lowercasing.
 */
export function loadSaveByKey(id: string): GameSave | null {
  try {
    const raw = localStorage.getItem(SAVE_PREFIX + id);
    return raw ? (JSON.parse(raw) as GameSave) : null;
  } catch {
    return null;
  }
}

export function writeSaveByKey(id: string, save: GameSave) {
  localStorage.setItem(SAVE_PREFIX + id, JSON.stringify(save));
}

export function defaultPlayer(name: string): PlayerState {
  return {
    name,
    level: 1,
    xp: 35,
    xpToNext: 100,
    health: 20,
    maxHealth: 20,
    hunger: 20,
    maxHunger: 20,
    pos: { x: 64, y: 64, z: 64 },
  };
}

export function defaultWorld(): WorldState {
  return {
    name: "Puter World",
    seed: 9043158,
    // idx 5 = 256 blocks = 16×16 Minecraft chunks (playable seed window).
    // idx 7 (1024) is exploration-only and felt like a "miniaturized planet".
    chunkIdx: 5,
    tod: 6,
    weather: "Clear",
    biome: "Plains",
    dayCount: 1,
  };
}

export function newGameSave(name: string): GameSave {
  return {
    player: defaultPlayer(name),
    world: defaultWorld(),
    inventory: STARTING_INVENTORY.map((i) => ({ ...i })),
    quests: [],
    engineConfig: {},
    scene: emptyScene(),
    crosshair: { ...DEFAULT_CROSSHAIR },
    equipment: {},
    cosmetics: {},
    discovered: [],
    keybindings: { ...DEFAULT_BINDINGS },
    professions: {},
    harvestWorld: undefined,
    savedAt: Date.now(),
  };
}
