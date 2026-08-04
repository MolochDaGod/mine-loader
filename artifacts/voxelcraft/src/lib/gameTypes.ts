import type { EngineConfig } from "./voxelEngine";
import type { SceneDoc } from "./editorTypes";
import type { Bindings } from "./keybindings";

/** The four armor slots; equipping a piece in each contributes to defense. */
export type ArmorSlot = "helmet" | "chest" | "legs" | "boots";

/** Cosmetic wearable slots — purely visual (no defense): a hat on the head and
 *  a back attachment (cape). */
export type CosmeticSlot = "hat" | "back";

/** Broad category used by the crafting bench + UI grouping. */
export type ItemKind =
  | "weapon"
  | "armor"
  | "trap"
  | "tool"
  | "ammo"
  | "block"
  | "food"
  | "material"
  | "cosmetic";

/** Trap behavior baked onto a placeable trap item. Read by the engine when the
 *  player places the trap in Play mode; pure data so it's unit-testable. */
export interface TrapSpec {
  type: "spike" | "fire" | "snare" | "bomb" | "cannon";
  /** damage dealt per trigger (or per burn tick for fire) */
  damage: number;
  /** xz radius of effect (world units) */
  radius: number;
  /** seconds a foe is rooted (snare only) */
  snare?: number;
  /** seconds the trap burns + deals DoT (fire only) */
  burn?: number;
  /** one-shot: the trap detonates and is consumed on trigger (bomb only) */
  explode?: boolean;
}

/** The consumable a ranged weapon fires: crossbows use bolts, bows use arrows.
 *  Each kind is a real stackable inventory item — no passive regeneration. */
export type AmmoKind = "bolt" | "arrow";

export interface InventoryItem {
  id: string;
  name: string;
  emoji: string;
  count: number;
  /** modelLibrary key (TOOLS) for a 3D icon + held view-model; falls back to
   *  the emoji when absent or when WebGL is unavailable */
  model?: string;
  /** Optional 2D icon URL (image of the asset / pack PNG). Prefer over emoji. */
  iconUrl?: string;
  /** ranged weapon (bow/crossbow): drives the precise crosshair, fires
   *  projectiles on left-click, and consumes ammo instead of swinging melee */
  ranged?: boolean;
  /** ranged weapon: which consumable it fires ("bolt" for crossbows, "arrow"
   *  for bows). Defaults to "bolt" when absent so legacy saves keep working. */
  ammo?: AmmoKind;
  /**
   * Seeker-bomb gun (projectilebomb.glb): barrel seeker taps + 1s charged beams.
   * Still counts as ranged for ADS / ammo HUD when ammo is set.
   */
  gun?: boolean;
  /** magic weapon (staff/wand): holding it enables the spell bar (fireball,
   *  blizzard, heal, barrier, push) powered by mana */
  magic?: boolean;
  /** broad category (for the crafting bench / loadout UI) */
  kind?: ItemKind;
  /** material tier (wood/stone/iron/gold/diamond/leather) for display + sort */
  tier?: string;
  /** melee/ranged damage for a weapon — the engine reads this for the held item
   *  instead of string-matching the model key */
  damage?: number;
  /** armor: which slot this piece occupies when equipped */
  armorSlot?: ArmorSlot;
  /** armor: defense points contributed while equipped (reduces incoming damage) */
  defense?: number;
  /** cosmetic: which visual slot this wearable occupies when equipped (`model`
   *  is the PROPS key rendered on the avatar; no gameplay effect) */
  cosmeticSlot?: CosmeticSlot;
  /** trap: placeable charge behavior (engine reads it on placement) */
  trap?: TrapSpec;
}

export interface QuestEntry {
  id: string;
  npcId: string;
  title: string;
  accepted: boolean;
  completed: boolean;
  /** Custom-mission link (scene.custom.missions): objective progress tracked
   *  automatically from engine events. Absent on classic NPC/trigger quests. */
  missionId?: string;
  progress?: number;
  goal?: number;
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
  /** equipped armor by slot — reduces Play-mode damage; optional for back-compat */
  equipment?: Partial<Record<ArmorSlot, InventoryItem>>;
  /** equipped cosmetics by slot — purely visual; optional for back-compat */
  cosmetics?: Partial<Record<CosmeticSlot, InventoryItem>>;
  /** grid-crafting recipe ids the player has learned (experimented into or found
   *  as blueprints); drives the recipe book ??? gating. Optional for back-compat. */
  discovered?: string[];
  /** player's remapped Play-mode controls (action → input token); optional for
   *  back-compat — missing actions fall back to the default scheme. */
  keybindings?: Bindings;
  /**
   * Harvest profession bag (mining, woodcutting, …). Gates nodes + scales loot.
   * See `lib/harvest/professions.ts`. Optional for back-compat.
   */
  professions?: import("./harvest/professions").ProfessionBag;
  /**
   * Harvest world snapshot (nodes, respawn timers). Optional — when absent the
   * session seeds a default field on enter-play.
   */
  harvestWorld?: import("./harvest/world").HarvestWorldSnapshot;
  savedAt: number;
}

export interface AccountState {
  /** Display name shown in-game. */
  username: string;
  /** True for the local-only "Play offline" path (no Grudge identity). */
  guest: boolean;
  /** Grudge user id — the stable identity; absent for offline guests. */
  id?: string;
  /** Human-facing GRUDGE-… identifier (informational). */
  grudgeId?: string | null;
  /** Grudge session bearer token; sent to our API to identify the player. */
  sessionToken?: string;
  /**
   * Active fleet character UUID (Builder Postgres SSOT).
   * Shared with Open via grudge.open.selectedCharacterId — not Realms-local only.
   */
  characterId?: string | null;
  /** localStorage save key. Defaults to `username` for offline accounts; for
   *  Grudge accounts it's keyed by the stable user id so the save follows the
   *  player even if they rename their display name. */
  saveKey?: string;
}
