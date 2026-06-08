import type { EngineConfig } from "./voxelEngine";
import type { SceneDoc } from "./editorTypes";

export interface InventoryItem {
  id: string;
  name: string;
  emoji: string;
  count: number;
  /** modelLibrary key (TOOLS) for a 3D icon + held view-model; falls back to
   *  the emoji when absent or when WebGL is unavailable */
  model?: string;
  /** ranged weapon (bow/crossbow): drives the precise crosshair, fires
   *  projectiles on left-click, and consumes ammo instead of swinging melee */
  ranged?: boolean;
}

export interface QuestEntry {
  id: string;
  npcId: string;
  title: string;
  accepted: boolean;
  completed: boolean;
}

export interface PlayerState {
  name: string;
  level: number;
  xp: number;
  xpToNext: number;
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  pos: { x: number; y: number; z: number };
}

export interface WorldState {
  name: string;
  seed: number;
  chunkIdx: number;
  tod: number;
  weather: string;
  biome: string;
  dayCount: number;
}

export interface CrosshairPref {
  color: string;
  style: string;
}

export interface GameSave {
  player: PlayerState;
  world: WorldState;
  inventory: InventoryItem[];
  quests: QuestEntry[];
  engineConfig: Partial<EngineConfig>;
  scene?: SceneDoc;
  /** chosen Play-mode crosshair (color + base style); optional for back-compat */
  crosshair?: CrosshairPref;
  savedAt: number;
}

export interface AccountState {
  username: string;
  guest: boolean;
}
