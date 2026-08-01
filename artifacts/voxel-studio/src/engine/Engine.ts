import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";

import { ChunkWorld } from "./core/ChunkWorld";
import { UndoHistory } from "./edit/UndoHistory";
import { loadRemovedScenery, addRemovedScenery, loadWorldSeed } from "@/lib/storage";
import { NavField } from "./nav/NavField";
import { NavPathfinder } from "./nav/NavPathfinder";
import { colorOf, BOUND_Y, BOUND_XZ } from "./core/constants";
import { RemotePlayers, type RemoteState } from "./net/RemotePlayers";
import type { Cell } from "@workspace/net-protocol";
import { createDefaultRegistry } from "./blocks/BlockRegistry";
import { createDefaultGenerators, mulberry32 } from "./generators/GeneratorRegistry";
import { createDefaultEffects, EffectsSystem } from "./effects/EffectsSystem";
import { ItemEffects, type TriggerContext } from "./effects/ItemEffects";
import type { EffectEvent, EffectTrigger } from "@workspace/items";
import { registerSpells, SpellLibrary } from "./effects/SpellLibrary";
import {
  defaultSkillBar,
  digitCodeToSlot,
  skillDamageType,
  skillMeta,
  SKILL_BAR_SIZE,
  type SkillMeta,
} from "./effects/skillBook";
import { CombatSystem, type WeaponDef } from "./combat/CombatSystem";
import type { DamageType } from "./combat/stats";
import {
  CHARGE_SHOT,
  ELEMENTS,
  GRENADE,
  SUPER,
  chargeFraction,
  chargedShotSpec,
  weaponElement,
  type Element,
} from "./combat/abilities";
import { ARSENAL } from "./combat/weapons";
import { MeleeSystem } from "./combat/MeleeSystem";
import { TargetingSystem } from "./combat/TargetingSystem";
import { PhysicsWorld } from "./physics/PhysicsWorld";
import { CreatureSystem } from "./creatures/CreatureSystem";
import { DirectorSystem, type Directive, type DirectorStatus } from "./director/DirectorSystem";
import { createDefaultCreatures } from "./creatures/CreatureRegistry";
import { NpcSystem } from "./npc/NpcSystem";
import { AudioSystem } from "./audio/AudioSystem";
import { createDefaultNpcs, type NpcPersona } from "./npc/NpcRegistry";
import { ToolRegistry, type ToolHit } from "./tools/ToolRegistry";
import { applyAiActions, type AiAction } from "./ai/actions";
import { hexToInt } from "./palette";
import { CameraManager } from "./camera/CameraManager";
import type { SerializedKeyframe } from "./camera/rigs/CinematicRig";
import type { CameraRigId, RigContext } from "./camera/types";
import { AssetManager } from "./assets/AssetManager";
import { EntityModels } from "./assets/EntityModels";
import {
  requiredModelUrls,
  namedModelUrl,
  equipModelUrl,
  sceneryUrl,
  assertCatalogResolves,
  type ModelName,
} from "./assets/modelCatalog";
import { buildVoxelHelmet, type HelmetMesh } from "./assets/Headgear";
import {
  AnimationSystem,
  type AnimatedCharacter,
  type ClipOverrides,
  type AttachTransform,
} from "./animation/AnimationSystem";
import { type LimbBoneMap } from "./animation/retarget";
import { InstancedRenderer } from "./render/InstancedRenderer";
import { SkyDome } from "./sky/SkyDome";
import { BoatSystem } from "./water/BoatSystem";
import { MountSystem } from "./mount/MountSystem";
import { WagonSystem } from "./wagon/WagonSystem";
import { TrainSystem } from "./train/TrainSystem";
import { ViewModelSystem } from "./viewmodel/ViewModelSystem";
import { SpawnDirector } from "./modes/SpawnDirector";
import { GameModeSystem } from "./modes/GameModeSystem";
import { createDefaultModes } from "./modes/defaults";
import {
  emptyModeStatus,
  type ModeDef,
  type ModeInfo,
  type ModePhase,
  type ModeStatus,
} from "./modes/types";
import { StrategySystem } from "./strategy/StrategySystem";
import type { StrategyUiState } from "./strategy/types";
import { RpgSystem } from "./rpg/RpgSystem";
import { LiquidSystem } from "./liquids/LiquidSystem";
import type { RpgEventSink } from "./rpg/events";
import { buildStarterRealm, type RealmAnchors } from "./worldgen/StarterRealm";
import { TERRAIN } from "./worldgen/Terrain";
import { buildBattlefield } from "./worldgen/Arenas";
import {
  buildRemap,
  defaultBindings,
  sanitizeBindings,
  type KeyBindings,
} from "./input/keybindings";

export type { AiAction } from "./ai/actions";
export type { CameraRigId } from "./camera/types";
export type { ModeStatus, ModeInfo } from "./modes/types";
export type Tool = "add" | "remove" | "paint" | "fill" | "box" | "pick";
export type Mode = "edit" | "play" | "strategy";

/** Parameters for a one-off effect preview (mirrors the editor's working set). */
export type EffectPreviewConfig = {
  effect: string;
  color: string;
  scale?: number;
  count?: number;
  text?: string;
  crit?: boolean;
};

/** Movement keys that widen hip-fire spread (used to react the crosshair). */
const MOVE_KEYS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

/** Outbound hook the multiplayer transport implements to ship local changes. */
export interface NetBridge {
  emitCells(cells: Cell[]): void;
  emitClear(): void;
}

/** True when a keyboard event targets a text-entry element (chat inputs etc). */
function isEditableTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable;
}

export interface EngineState {
  mode: Mode;
  blockCount: number;
  fps: number;
  health: number;
  score: number;
  ammo: number;
  /** Active-weapon HUD snapshot (FPS play mode). */
  weapon: {
    name: string;
    index: number;
    mag: number;
    reserve: number;
    magSize: number;
    reloading: boolean;
    aiming: boolean;
    automatic: boolean;
    /** True for melee weapons (swung in an arc; no ammo/hitscan). */
    melee: boolean;
    /** Melee stamina as a 0..1 fraction (drives swings + dodge). */
    stamina: number;
  };
  /** Play-mode stance: "combat" (weapons fire) or "harvest" (LMB mines). */
  stance: "combat" | "harvest";
  /** All weapons in the loadout (drives the weapon switcher UI). */
  arsenal: { name: string; mag: number; reserve: number }[];
  /** Current crosshair spread, 0..1 (drives the dynamic crosshair gap). */
  spread: number;
  /** Increments on each connecting shot (drives the HUD hitmarker pulse). */
  hitTick: number;
  targets: number;
  creatures: number;
  /** Current focus / lock-on target (play-mode HUD plate; null = none). */
  target: { name: string; hp01: number; dist: number; hard: boolean } | null;
  pointerLocked: boolean;
  cameraRig: CameraRigId;
  /** Editor undo/clipboard snapshot (drives toolbar buttons + hotkey hints). */
  edit: { canUndo: boolean; canRedo: boolean; hasSelection: boolean; hasClipboard: boolean };
  drawCalls: number;
  triangles: number;
  entities: number;
  entitiesVisible: number;
  gameMode: ModeStatus;
  /** RTS/MOBA UI snapshot (selection count + drag rect); inert outside strategy. */
  strategy: StrategyUiState;
  /** The closest talkable NPC in play mode (drives the "Press E" prompt). */
  nearbyNpc: { uid: number; name: string; role: string } | null;
  /** The NPC the player is currently talking to (drives the chat panel). */
  activeNpc: NpcPersona | null;
  /** True when the NPC currently being talked to is a recruited companion. */
  activeNpcAlly: boolean;
  /** Companion roster: how many followers are recruited and the slot cap. */
  followers: { count: number; cap: number };
  /** True while the player is riding the steed (play-mode sub-state). */
  mounted: boolean;
  /** Steam-train sub-state: riding it, board availability, station names. */
  train: { riding: boolean; canBoard: boolean; stop: string | null; next: string | null };
  /** Harbor-boat sub-state: sailing one, and whether one is close enough to board. */
  boat: { riding: boolean; canBoard: boolean };
  /** Storage-wagon sub-state: towing it, and whether it's close enough to
   *  hitch / open (drives the "Press E" prompt + the storage panel). */
  wagon: { hitched: boolean; near: boolean };
  /** Orchestrator snapshot: world-event escalation, last beat, AI vs offline. */
  director: DirectorStatus;
  /** Player mana pool (skill-bar casts spend it; regenerates in play). */
  mana: number;
  manaMax: number;
  /** The 12-slot MMO skill bar (null = empty slot). `readyAt` is a Date.now()
   *  ms timestamp so the HUD can animate cooldown sweeps with its own rAF. */
  skills: ({
    spell: string;
    label: string;
    category: string;
    color: string;
    manaCost: number;
    cooldown: number;
    readyAt: number;
  } | null)[];
  /** Destiny-style ability kit snapshot (grenade / super / charged shot). */
  shooter: {
    /** Element carried by the equipped weapon (colors grenade/super/charge). */
    element: Element;
    /** CSS accent color for the element (HUD tinting). */
    elementCss: string;
    /** Date.now() ms when the grenade is ready (<= now = ready). */
    grenadeReadyAt: number;
    /** Grenade cooldown length in ms (drives the radial sweep). */
    grenadeCooldownMs: number;
    /** Super energy 0..superMax; full = ready to unleash. */
    super: number;
    superMax: number;
    /** Charged-shot fraction 0..1 while the trigger is held (0 = idle). */
    charge: number;
  };
}

/** Screen-center in NDC — harvest mining raycasts from the crosshair. */
const CENTER_POINTER = new THREE.Vector2(0, 0);

const PLAYER_HALF = 0.3;
const PLAYER_HEIGHT = 1.7;
const PLAYER_EYE = 1.5;
const GRAVITY = 26;
/** Mana regenerated per second in play mode (full pool back in ~14s). */
const MANA_REGEN_PER_SEC = 7;
const MOVE_SPEED = 6.5;
// Squared horizontal speed above which the avatar plays its `run` clip (below it
// and while still moving it plays `walk`). ~70% of MOVE_SPEED, squared.
const PLAYER_RUN_SPEED_SQ = (MOVE_SPEED * 0.7) ** 2;
const JUMP_SPEED = 9;
/** Max fall speed (voxels/s) while gliding with Space held (Destiny glide). */
const GLIDE_SINK_SPEED = 2.5;
// Dodge-roll: a short i-frame horizontal dash spent from melee stamina. The dash
// is injected into the movement wish for DODGE_MS at DODGE_SPEED voxels/s.
const DODGE_MS = 260;
const DODGE_SPEED = 11;
// Swimming: while the player capsule overlaps water voxels gravity is weak,
// sinking is clamped, Space paddles upward, and horizontal speed is reduced
// (drag). All bounded so the player can never sink/launch out of control.
const SWIM_GRAVITY = 6;
const SWIM_SINK_CLAMP = 2.2;
const SWIM_UP_SPEED = 4.5;
const WATER_MOVE_FACTOR = 0.6;

// Rapier capsule dims derived from the player box. A Rapier capsule's
// halfHeight excludes the two hemispherical caps, so total height works out to
// 2*halfHeight + 2*radius = PLAYER_HEIGHT. The eye camera sits a fixed offset
// above the capsule's center.
const CAP_RADIUS = PLAYER_HALF;
const CAP_HALF = (PLAYER_HEIGHT - 2 * CAP_RADIUS) / 2;

// Day/night colour endpoints + reusable scratch colours (mutated per frame by
// setTimeOfDay so the cycle allocates nothing).
const NOON_SUN = new THREE.Color("#fff2d6");
const NIGHT_SUN = new THREE.Color("#2a3a6b");
// Sky endpoints now match the SkyDome's horizon band so distance fog blends
// terrain seamlessly into the procedural sky (the old flat #0e1320 background
// read as "staring into darkness" everywhere).
const NOON_SKY = SkyDome.dayHorizon();
const NIGHT_SKY = SkyDome.nightHorizon();
// World-space direction toward the sun (matches the directional light's
// position) — drives the SkyDome's sun disc/halo placement.
const SUN_DIR = new THREE.Vector3(40, 70, 28).normalize();
const DAY_SUN = new THREE.Color();
const DAY_SKY = new THREE.Color();
const EYE_FROM_CENTER = PLAYER_EYE - PLAYER_HEIGHT / 2;

// Order the in-game camera cycles through (V key / view toggle).
const PLAY_CAMERAS: CameraRigId[] = ["firstPerson", "thirdPerson", "strategic"];

// --- Player character (third-person rigged avatar) -------------------------
// Clip overrides for the gun-carrying player rig. Rifle clips give a consistent
// two-handed read for every firearm (the rig only ships rifle/pistol packs).
const PLAYER_GUN_CLIPS: ClipOverrides = {
  idle: ["rifle_idle"],
  walk: ["rifle_run_forward"],
  run: ["rifle_run_forward"],
  attack: ["rifle_idle_aiming"],
  die: ["rifle_death_from_front_headshot"],
};
// 8-way directional strafe locomotion for the rifle aim pack, indexed by the
// movement direction RELATIVE to the avatar's facing (aim) heading, in 45°
// sectors starting at 0 = straight forward and increasing clockwise (to the
// player's right). The driver faces the body to the camera/aim heading and
// picks one of these so strafing reads as a real side-step instead of sliding a
// forward run sideways. Rigs without these clips fall back to idle/walk/run.
const PLAYER_RIFLE_DIR_CLIPS = [
  "rifle_run_forward", // 0  — forward
  "rifle_run_forward_right", // 1  — forward-right
  "rifle_run_right", // 2  — right
  "rifle_run_backward_right", // 3  — back-right
  "rifle_run_backward", // 4  — backward
  "rifle_run_backward_left", // 5  — back-left
  "rifle_run_left", // 6  — left
  "rifle_run_forward_left", // 7  — forward-left
] as const;
// Placement of the held gun on the right-hand bone. `fitWorldSize` sizes the gun
// to a real WORLD length (in voxels) regardless of how much the rig was scaled by
// fitHeight — the player_box rig is ~89x, so a fixed local scale blew the gun up
// ~89x and buried the third-person camera. `pos` is in WORLD voxels (a small nudge
// into the palm).
// This default only serves the toon-shooter FALLBACK guns (barrel along -X);
// voxel-arsenal guns (barrel along +Z) carry their own attach from weapons.ts.
// Orientation verified headlessly by scripts/src/audit-weapon-pose.mjs (hand
// bone: +Y = fingers/forward, +X = thumb/up in every hold clip), so euler
// z=-90° maps barrel(-X) → fingers and gun-top(+Y) → thumb.
const PLAYER_GUN_ATTACH: AttachTransform = {
  pos: { x: 0.0, y: 0.0, z: 0.06 },
  euler: { x: 0, y: 0, z: -Math.PI / 2 },
  fitWorldSize: 0.6,
};
// Placement of the gold voxel helmet on the head bone. `fitWorldSize` sizes the
// helm to a real WORLD width regardless of the rig's fitHeight scale; `pos`
// nudges it up onto the crown. Tuned by eye (no WebGL screenshots available) —
// adjust here if the helm sits too low/high or clips the face.
const PLAYER_HELMET_ATTACH: AttachTransform = {
  pos: { x: 0, y: 0.16, z: 0.02 },
  fitWorldSize: 0.52,
};
// Placement of the GLB hats (crown/top hat/wizard hat) on the head bone. They
// sit ON the crown rather than enclosing the skull, so they ride a touch
// higher than the helm. Same eye-tuning caveat as above.
const PLAYER_HAT_ATTACH: AttachTransform = {
  pos: { x: 0, y: 0.24, z: 0.0 },
  fitWorldSize: 0.46,
};

/** What the player can wear on their head: the procedural gold voxel helm or
 *  one of the GLB hats from the equip-model catalog. */
export type PlayerHeadgear = "helmet" | "hatCrown" | "hatTophat" | "hatWizard";
// Placement of the equippable wings on the upper-spine bone. `fitWorldSize`
// spans the wings a real WORLD width regardless of rig scale; `pos.z` pushes
// them off the back and the π yaw turns their front face rearward. Tuned by
// eye (no WebGL screenshots available) — adjust here if they sit wrong.
const PLAYER_WINGS_ATTACH: AttachTransform = {
  pos: { x: 0, y: 0.05, z: -0.12 },
  euler: { x: 0, y: Math.PI, z: 0 },
  fitWorldSize: 1.5,
};
// Clip overrides for the baked Meshy "King of Pirates" rig (melee pirate — ships
// only idle/walk/run/attack clips; hit/die gracefully fall back to idle).
const PIRATE_CLIPS: ClipOverrides = {
  idle: ["idle"],
  walk: ["walk"],
  run: ["run"],
  attack: ["attack"],
};
// --- Pistol animation retarget (donor TPS rig) -----------------------------
// A self-contained Blockbench/Minecraft-style "third-person shooter" pistol rig
// supplies the pistol stance/walk/fire animations. It is NODE-animated (not
// skinned), so its clips are retargeted onto each player rig's bones at load via
// `animation/retarget.ts`, appended under the "pistol_" prefix, then selected
// (below) when a Pistol is the equipped weapon. Donor clip names: draw, walk,
// drawnidle, fire, drawaim, drawaimidle, fireaim, idle → "pistol_<name>".
const PISTOL_DONOR_URL = `${import.meta.env.BASE_URL}assets/character/anim/pistol_tps.glb`;
// Logical-state → retargeted-clip overrides used while a Pistol is equipped.
// Single forward locomotion (the donor has no directional strafe set), so the
// driver also disables the rifle 8-way strafe when this set is active.
const PISTOL_CLIPS: ClipOverrides = {
  idle: ["pistol_drawnidle", "pistol_idle"],
  walk: ["pistol_walk"],
  run: ["pistol_walk"],
  attack: ["pistol_fireaim", "pistol_fire"],
};
// Donor-node → host-bone map per rig (Mixamo prefixes bones `mixamorig:`, Meshy
// does not). Retargeting resolves names tolerantly, so these need only match.
const PISTOL_BONES_MIXAMO: LimbBoneMap = {
  head: "mixamorig:Head",
  spine: "mixamorig:Spine",
  rightArm: "mixamorig:RightArm",
  leftArm: "mixamorig:LeftArm",
  rightLeg: "mixamorig:RightUpLeg",
  leftLeg: "mixamorig:LeftUpLeg",
};
const PISTOL_BONES_MESHY: LimbBoneMap = {
  head: "Head",
  spine: "Spine01",
  rightArm: "RightArm",
  leftArm: "LeftArm",
  rightLeg: "RightUpLeg",
  leftLeg: "LeftUpLeg",
};
// Selectable player characters. Each rig has its OWN hand-bone name (Mixamo
// prefixes bones `mixamorig:`, Meshy does not) and clip vocabulary, so the picker
// must swap all three together. `fitWorldSize` in PLAYER_GUN_ATTACH keeps the held
// gun a real world size regardless of each rig's fitHeight scale factor.
export type PlayerCharacterId = "box" | "pirate";
interface PlayerCharacterDef {
  id: PlayerCharacterId;
  label: string;
  model: ModelName;
  clips: ClipOverrides;
  handBone: string;
  /** Bone the helmet/headgear parents to (Mixamo prefixes `mixamorig:`). */
  headBone: string;
  /** Upper-spine bone the back item (wings) parents to. */
  backBone: string;
  /** When true the rig ships the full 8-way directional strafe set
   *  (PLAYER_RIFLE_DIR_CLIPS): the avatar faces the camera/aim heading and the
   *  driver selects a strafe clip from the movement direction. When false/absent
   *  the avatar turns to face its movement direction and plays idle/walk/run. */
  directional?: boolean;
  /** Base yaw (radians) so the rig's natural forward axis matches the engine's
   *  +Z-forward facing convention. The box/NPC rigs are +Z-forward (0); the
   *  Meshy "King of Pirates" rig faces the opposite axis, so it (and its held
   *  gun, which is parented under the rig) renders backward without a π flip. */
  yawOffset?: number;
  /** Donor-node → host-bone map for retargeting the pistol animation set onto
   *  this rig. When set, the donor clips are retargeted at load and selected
   *  while a Pistol is equipped (see PISTOL_CLIPS). */
  pistolBoneMap?: LimbBoneMap;
}
const PLAYER_CHARACTERS: Record<PlayerCharacterId, PlayerCharacterDef> = {
  box: {
    id: "box",
    label: "Recruit",
    model: "playerBox",
    clips: PLAYER_GUN_CLIPS,
    handBone: "mixamorig:RightHand",
    headBone: "mixamorig:Head",
    backBone: "mixamorig:Spine2",
    directional: true,
    yawOffset: 0,
    pistolBoneMap: PISTOL_BONES_MIXAMO,
  },
  pirate: {
    id: "pirate",
    label: "King of Pirates",
    model: "playerPirate",
    clips: PIRATE_CLIPS,
    handBone: "RightHand",
    headBone: "Head",
    backBone: "Spine02",
    // The pirate rig is +Z-forward like the engine convention (toe bones sit at
    // +Z of the feet, RightFoot on -X), so no yaw flip — a π offset here makes
    // Racalvin walk with his back leading ("moonwalking").
    yawOffset: 0,
    pistolBoneMap: PISTOL_BONES_MESHY,
  },
};
export const PLAYER_CHARACTER_OPTIONS: { id: PlayerCharacterId; label: string }[] =
  Object.values(PLAYER_CHARACTERS).map((c) => ({ id: c.id, label: c.label }));
// How long a one-shot player animation (attack/hit) holds before the locomotion
// driver resumes. Bounded — a single timer, never a queue.
const PLAYER_ATTACK_LOCK_MS = 260;
const PLAYER_HIT_LOCK_MS = 320;

/** Map a weapon's display name to its hand-mesh gltf URL (BASE_URL-prefixed). */
function gunModelUrlFor(name: string): string {
  const FILE: Record<string, string> = {
    Pistol: "Pistol",
    SMG: "SMG",
    Rifle: "AK",
    Shotgun: "Shotgun",
    Sniper: "Sniper",
  };
  const file = FILE[name] ?? "AK";
  return `${import.meta.env.BASE_URL}assets/weapon/toon-shooter/${file}.gltf`;
}

/** Resolve the in-hand model URL for a weapon: its lazy equip GLB (voxel
 *  arsenal) when it declares a `model`, else the toon-shooter gun by name. */
function weaponModelUrlFor(w: WeaponDef): string {
  if (w.model) {
    const u = equipModelUrl(w.model);
    if (u) return u;
  }
  return gunModelUrlFor(w.name);
}

// ---------------------------------------------------------------------------
// Engine — the orchestrator. It owns rendering, the camera system, input and
// the game loop, and composes the modular subsystems (chunk world + block/
// generator/tool/effect registries + combat + physics). Editing and play-mode
// physics operate on the chunked world; only dirty chunks are re-meshed.
// ---------------------------------------------------------------------------
export class Engine {
  // registries & subsystems --------------------------------------------------
  private readonly registry = createDefaultRegistry();
  readonly world = new ChunkWorld(this.registry);
  // Height-aware navmesh shared by ground agents (NPCs): walkable ground-floor
  // surfaces with a 2-block step limit, water excluded, roofs excluded.
  private readonly navField = new NavField(this.world);
  private readonly nav = new NavPathfinder(this.navField);
  private readonly generators = createDefaultGenerators();
  private readonly tools = new ToolRegistry();
  private readonly creatureRegistry = createDefaultCreatures();
  private readonly modeRegistry = createDefaultModes();
  private spawnDirector!: SpawnDirector;
  private modeSystem!: GameModeSystem;
  private effects!: EffectsSystem;
  /** The one bounded trigger processor every combat/tool/item VFX flows through
   *  (composition root). Subsystems take it injected — they never name effects
   *  inline. */
  private itemEffects!: ItemEffects;
  private spells!: SpellLibrary;
  private combat!: CombatSystem;
  private physics: PhysicsWorld | null = null;
  /** Model URLs preloaded at boot (loading-screen progress reads these). */
  private bootModelUrls: string[] = [];
  /** Resolves once the boot-time model preload + physics init have settled. */
  readonly ready: Promise<void>;
  readonly assets = new AssetManager();
  /** Shared GLB model layer for creatures, RTS units, and remote avatars. */
  readonly entityModels = new EntityModels(this.assets);
  private animation!: AnimationSystem;
  private instanced!: InstancedRenderer;
  /** Harbor rowboats: moored at their berths until boarded in play mode. */
  private boats: BoatSystem[] = [];
  /** The boat currently being sailed (play-mode vehicle, like the steed/train). */
  private activeBoat: BoatSystem | null = null;
  private ridingBoat = false;
  /** Nearest boardable moored boat (drives the "Press E" prompt). */
  private boatNearby: BoatSystem | null = null;
  /** The towable storage wagon parked by the market (null until realm build). */
  private wagon: WagonSystem | null = null;
  /** True while the player stands close enough to hitch / open the wagon. */
  private wagonNearby = false;
  private mount!: MountSystem;
  /** True while the player is riding the steed (a sub-state of play mode). */
  private mounted = false;
  /** The scheduled town steam train circling the Hearthmere rail loop. */
  private train: TrainSystem | null = null;
  /** True while the player is riding the train (a sub-state of play mode). */
  private ridingTrain = false;
  /** Last pushed "can board" flag — drives the Press-E prompt transitions. */
  private trainNearby = false;
  /** First-person held-item overlay (the gun you see in your hands). */
  private viewModel!: ViewModelSystem;
  /** Camera yaw/pitch last frame — used to derive viewmodel look-sway. */
  private vmPrevYaw = 0;
  private vmPrevPitch = 0;
  private vmPrevValid = false;
  /** Eased aim factor (0 hip → 1 ADS) driving the viewmodel pose blend. */
  private vmAds = 0;
  private creatures!: CreatureSystem;
  private director!: DirectorSystem;
  private strategy!: StrategySystem;
  private readonly npcRegistry = createDefaultNpcs();
  private npcs!: NpcSystem;
  private audio!: AudioSystem;
  private rpg!: RpgSystem;
  private rpgSink: RpgEventSink | null = null;
  private liquids!: LiquidSystem;

  // per-mode terrain ---------------------------------------------------------
  /** Anchor points from the starter realm, kept so entities can be re-seeded
   *  after a bespoke battlefield is swapped back out for the sandbox island. */
  private realmAnchors!: RealmAnchors;
  /** Serialized sandbox voxels saved while a bespoke battlefield is active. */
  private modeTerrainSnapshot: string | null = null;
  /** Player spawn override for the active battlefield (null = island default). */
  private modeSpawn: { x: number; z: number } | null = null;
  /** True once a game mode has altered the realm (built a battlefield or cleared
   *  its entities), so the sandbox needs restoring on exit. Free-roam play and
   *  the boat toggle never set this, so user-spawned entities are preserved. */
  private modeAlteredRealm = false;
  /** Static GLB scenery (low-poly trees) scattered across the sandbox island.
   *  Loaded once; hidden while a battlefield is active, shown on return. */
  private readonly sceneryGroup = new THREE.Group();
  private sceneryLoaded = false;
  /** Top-level scenery prop → its persistent anchor key (`kind@x,z`). Only
   *  props registered here are click-removable (the train never is). */
  private readonly sceneryEntries = new Map<THREE.Object3D, string>();

  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cameras: CameraManager;
  private clock = new THREE.Clock();
  private raf = 0;

  private mode: Mode = "edit";
  tool: Tool = "add";
  color = "#5fa24b";
  brush = 1;

  private ground: THREE.Mesh;
  private resizeObserver?: ResizeObserver;
  private hover: THREE.LineSegments;
  private boxPreview!: THREE.LineSegments;

  // Day/night: refs + base values so modes can drive the lighting (survival)
  // and the engine can restore a neutral "noon" when no mode is steering it.
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private sky!: SkyDome;
  private ambient!: THREE.AmbientLight;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hasPointer = false;
  private boxStart: THREE.Vector3 | null = null;
  private boxMode: "fill" | "delete" | "select" = "fill";

  // Editor undo/redo + clipboard --------------------------------------------
  /** Transactional edit history (Ctrl+Z / Ctrl+Y). One tx per user gesture. */
  private history = new UndoHistory();
  /** Current cell-selection bounds (inclusive), made with Ctrl+drag. */
  private selection: { min: THREE.Vector3; max: THREE.Vector3 } | null = null;
  /** Persistent wireframe showing the active selection. */
  private selectionBox!: THREE.LineSegments;
  /** Copied cells relative to the selection's min corner (non-air only). */
  private clipboard: { cells: [number, number, number, number][]; sx: number; sz: number } | null =
    null;
  // Click-vs-drag editing: a plain LEFT/RIGHT drag moves the camera (orbit/pan)
  // so the user can navigate the world freely; only a press+release that barely
  // moved counts as an edit click, so panning never accidentally builds/mines/
  // paints. These remember the press for that test.
  private downButton = -1;
  private downX = 0;
  private downY = 0;
  private lastCursor = "";

  // "Click to preview here": when armed in edit mode, an edit click plays the
  // stored effect config at the clicked world point (via previewEffect) instead
  // of running the active tool. Right-click cancels. The config is kept in sync
  // by the editor so tweaks preview immediately at the next click.
  private fxPreviewConfig: EffectPreviewConfig | null = null;

  // play physics ------------------------------------------------------------
  /** Player capsule CENTER — single source of truth shared by physics + rigs. */
  private playerPos = new THREE.Vector3();
  private velocity = new THREE.Vector3();
  private onGround = false;
  private keys = new Set<string>();
  /** physical KeyboardEvent.code -> canonical code (the engine reacts on canonical). */
  private keyRemap = buildRemap(defaultBindings());
  private health = 100;
  private score = 0;

  // MMO skill bar -------------------------------------------------------------
  /** Player mana pool spent by skill-bar casts; regenerates in play mode. */
  private mana = 100;
  private readonly manaMax = 100;
  /** Spell id (or null) per skill-bar slot; built from the spell library. */
  private skillBar: (string | null)[] = [];
  /** Per-spell cooldown gate: spell id -> Date.now() ms when it's ready again. */
  private skillReadyAt = new Map<string, number>();
  /** Lobbed casts in flight: the spell lands (VFX + weapon-deployed damage)
   *  at `target` when now >= at. */
  private pendingCasts: {
    spell: string;
    target: THREE.Vector3;
    at: number;
    damage: number;
    aoe: number;
    color?: number;
    dtype: DamageType;
  }[] = [];
  /** Mana as last pushed to React (integer) — push again only when it moves. */
  private lastPushedMana = 100;

  // Destiny-style ability kit ------------------------------------------------
  /** Air jumps remaining (refilled on landing; 1 = double jump available). */
  private airJumps = 1;
  /** performance.now() ms when the current trigger-hold began (charged shot);
   *  null when not holding a chargeable (semi-auto ranged) weapon. */
  private chargeStart: number | null = null;
  /** Charge fraction 0..1 as last pushed to the HUD (percent granularity). */
  private lastPushedCharge = 0;
  /** ms timestamp of the last charge glow particle (throttles the VFX). */
  private lastChargeGlow = 0;
  /** Date.now() ms when the grenade ability is off cooldown again. */
  private grenadeReadyAt = 0;
  /** Super energy 0..SUPER.max, charged by hits/kills + a slow trickle. */
  private superEnergy = 0;
  /** Super energy as last pushed to React (integer). */
  private lastPushedSuper = 0;

  // FPS arsenal -------------------------------------------------------------
  private arsenal: WeaponDef[] = ARSENAL;
  private weaponIdx = 0;
  private lastWeaponIdx = 0;
  /** Rounds currently in each weapon's magazine (parallel to `arsenal`). */
  private mag: number[] = [];
  /** Spare rounds carried for each weapon (parallel to `arsenal`). */
  private reserve: number[] = [];
  private reloading = false;
  private reloadEndsAt = 0;
  /** Aiming down sights (right mouse). */
  private aiming = false;
  /** ADS toggle vs hold (from settings). */
  private adsToggle = false;
  /** Auto-reload when the magazine runs dry (from settings). */
  private autoReload = true;
  /** Trigger held — drives automatic fire in the loop. */
  private firing = false;
  /** Play-mode stance: combat = weapons on LMB; harvest = LMB mines blocks. */
  private stance: "combat" | "harvest" = "combat";
  /** LMB held while in harvest stance — drives repeated mining in the loop. */
  private harvesting = false;
  /** Seconds until the next held-LMB harvest swing may land. */
  private harvestCooldown = 0;
  /** Hip/base camera FOV in play (from settings). */
  private baseFov = 72;
  /** Current (animated) FOV, eased toward base/ADS each frame. */
  private fovCurrent = 72;
  /** Increments on every shot that connects (drives the HUD hitmarker). */
  private hitTick = 0;

  // Player character (third-person rigged avatar) ---------------------------
  /** Which selectable character the player avatar uses (rig + clips + hand bone). */
  private playerCharacterId: PlayerCharacterId = "box";
  /** The rigged player avatar, created lazily on entering play (null otherwise). */
  private playerChar: AnimatedCharacter | null = null;
  /** performance.now() until which a one-shot anim (attack/hit/die) holds. */
  private playerAnimLockUntil = 0;
  /** True once the player has died this run (latches the death pose). */
  private playerDead = false;
  /** True while the retargeted pistol clip set is the avatar's active locomotion
   *  set (Pistol equipped) — also suppresses the rifle 8-way strafe driver. */
  private pistolAnimActive = false;
  /** The gun-mesh URL currently attached to the rig's hand (avoids re-attach). */
  private playerWeaponUrl: string | null = null;
  /** The attached gun-mesh clone (owned by AssetManager — released, not disposed). */
  private playerWeaponMesh: THREE.Object3D | null = null;
  /** Guards against overlapping async gun loads while switching weapons fast. */
  private playerWeaponLoading = false;
  /** Desired headgear state (driven by the equipment UI) + the built helmet. */
  private headgear: PlayerHeadgear | null = null;
  private playerHatMesh: THREE.Object3D | null = null;
  private headgearLoading = false;
  // --- Melee combat + dodge -------------------------------------------------
  private readonly melee = new MeleeSystem();
  // Focus / soft-lock / hard-lock targeting (play mode). The reticle is a
  // billboarded ring in the 3D scene (no per-frame React cost); the HUD plate
  // is pushed through EngineState only when the target signature changes.
  private readonly targeting = new TargetingSystem();
  private targetReticle: THREE.Mesh | null = null;
  private lastTargetSig = "";
  /** Active dodge dash: dodgeUntil is a perf timestamp (ms); dodgeDir is the
   *  unit XZ direction. While now < dodgeUntil the player dashes + is invuln. */
  private dodgeUntil = 0;
  private dodgeDir = new THREE.Vector3();
  // --- Paladin armour overlay (cosmetic; follows body pos+yaw, not limbs) ---
  private armorEquipped = false;
  private armorMesh: THREE.Object3D | null = null;
  private armorLoading = false;
  private playerHelmet: HelmetMesh | null = null;
  private helmetAttached = false;
  // --- Equippable back item (wings) — skinned GLB parented to the spine ----
  /** Desired back-item state (driven by the equipment UI's "back" slot). */
  private backItemOn = false;
  private wingsAttached = false;
  /** SkeletonUtils clone of the wings GLB (shares cached geometry — never disposed here). */
  private playerWings: THREE.Object3D | null = null;
  private wingsLoading = false;
  /** Private mixer looping the wings' own flap clip (the rig's AnimationSystem
   *  only drives the avatar; attachments animate themselves). */
  private wingsMixer: THREE.AnimationMixer | null = null;

  // NPC conversation state --------------------------------------------------
  /** runtime uid of the closest talkable NPC, or null. */
  private nearbyNpcUid: number | null = null;
  /** runtime uid of the NPC currently being talked to, or null. */
  private activeNpcUid: number | null = null;
  /** While true, game input (movement/shoot/hotkeys) is suppressed for chat. */
  private inConversation = false;
  /** Interaction reach (world units) for engaging an NPC. */
  private static readonly NPC_TALK_RANGE = 3.2;

  private fpsAcc = 0;
  private fpsFrames = 0;
  private fpsValue = 0;

  // perf readout + stress scene -------------------------------------------
  private frameId = 0;
  private drawCalls = 0;
  private triangles = 0;
  private stress: { handle: number; base: THREE.Vector3; phase: number; spin: number }[] = [];
  private stressRegistered = false;
  private stressMat: THREE.MeshStandardMaterial | null = null;
  // Stress geo/material are caller-owned (InstancedRenderer only owns its
  // instance buffers), so the Engine disposes them on teardown.
  private stressGeos: THREE.BufferGeometry[] = [];
  // Scratch reused by the stress animation (no per-frame allocation).
  private tmpVec = new THREE.Vector3();
  // Per-frame / per-shot scratch (reused; no allocation in the hot loop).
  private readonly _playerWorld = new THREE.Vector3();
  private readonly _shotOrigin = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();

  // multiplayer -------------------------------------------------------------
  private remotePlayers: RemotePlayers | null = null;
  private net: NetBridge | null = null;

  private onState: (s: EngineState) => void;
  private disposed = false;

  constructor(container: HTMLElement, onState: (s: EngineState) => void) {
    this.container = container;
    this.onState = onState;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";

    // Background stays as a colour (visible only in the sliver the sky dome
    // can't cover); fog blends terrain into the dome's horizon band. The far
    // range is generous so the lobby flyover (radius ~120) and mountain vistas
    // aren't swallowed by haze.
    this.scene.background = SkyDome.dayHorizon();
    this.scene.fog = new THREE.Fog(SkyDome.dayHorizon(), 110, 380);
    this.sky = new SkyDome(this.scene);

    // Camera system: one shared render camera driven by swappable rigs.
    this.cameras = new CameraManager(
      this.renderer.domElement,
      w / h,
      { eyeOffset: EYE_FROM_CENTER },
      () => this.pushState(),
    );

    // lighting (refs retained so the day/night cycle can modulate them)
    const hemi = new THREE.HemisphereLight("#bcd4ff", "#2a2118", 0.9);
    this.scene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight("#fff2d6", 1.15);
    sun.position.set(40, 70, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 220;
    const s = 90;
    sun.shadow.camera.left = -s;
    sun.shadow.camera.right = s;
    sun.shadow.camera.top = s;
    sun.shadow.camera.bottom = -s;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.sun = sun;
    this.ambient = new THREE.AmbientLight("#404a5e", 0.5);
    this.scene.add(this.ambient);

    // Picking plane at y=0. Deliberately NOT added to the scene: a detached mesh
    // is never rendered but is still hit by raycasts (see picking below), so empty
    // ground clicks still place blocks at y=0 WITHOUT drawing a giant flat second
    // "land" beyond the island. The old visible ground plane + editor grid were
    // pre-island scaffolding that read as a fake second terrain when zoomed out.
    const groundGeo = new THREE.PlaneGeometry(400, 400);
    this.ground = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial());
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.frustumCulled = false;
    this.ground.updateMatrixWorld(true);

    this.scene.add(this.world.group);
    this.sceneryGroup.name = "scenery";
    this.scene.add(this.sceneryGroup);

    // effects + combat + creatures live in the scene
    this.effects = createDefaultEffects(this.scene);
    // The single bounded trigger processor: maps declarative item/weapon/tool
    // EffectTriggers to effect spawns. Constructed once here (composition root)
    // and injected into every subsystem that spawns VFX.
    this.itemEffects = new ItemEffects(this.effects);
    // Register the named spell-VFX library on the same effects system so spells
    // spawn (and obey the concurrent-effect cap) like any other effect.
    this.spells = registerSpells(this.effects);
    // Skeletal-animation layer: a sibling subsystem the Engine ticks once per
    // frame; combat/creatures ask it to create + drive skinned characters.
    this.animation = new AnimationSystem(this.assets);
    this.combat = new CombatSystem(this.scene, this.effects, undefined, this.animation, this.itemEffects);
    this.resetArsenal();
    this.instanced = new InstancedRenderer(this.scene);
    // Combat/event SFX player: composed here and handed to subsystems that
    // resolve hits or raise alarms. Bounded (voice cap + per-category throttle +
    // distance falloff) and, like every subsystem, never imports the Engine.
    this.audio = new AudioSystem();
    this.creatures = new CreatureSystem(
      this.scene,
      this.effects,
      this.world,
      this.creatureRegistry,
      this.entityModels,
      this.animation,
      this.audio,
    );
    // Orchestrator: owns the faction matrix + threat tables and picks foes for
    // every aggressive entity. Deterministic core; an AI directive layer plugs
    // in later. Subsystems never import Engine, so the Engine feeds it the
    // player + combatants each frame.
    this.director = new DirectorSystem();
    this.strategy = new StrategySystem(this.scene, this.effects, this.world, this.entityModels);
    this.npcs = new NpcSystem(this.scene, this.world, this.npcRegistry, this.nav, this.effects, this.animation, this.audio);
    // Orchestrator beat hooks: the director's high-level beats (deterministic or
    // AI-driven) reach the world only through these injected handlers, so the
    // DirectorSystem itself never imports the Engine. Spawns ride the existing
    // creature/NPC paths (faction-tagged), placed around the player/village.
    this.director.setHooks({
      raid: (strength, faction) => {
        const cx = this.playerPos.x;
        const cz = this.playerPos.z;
        const kind = faction === "boss" ? "brute" : strength >= 3 ? "stalker" : "swarmling";
        const count = Math.min(8, strength * 2 + 1);
        this.creatures.spawnMany(kind, count, cx, cz, 22);
        this.pushState();
      },
      spawnMerchant: () => {
        const a = Math.random() * Math.PI * 2;
        this.spawnNpc("merchant", this.playerPos.x + Math.cos(a) * 6, this.playerPos.z + Math.sin(a) * 6);
      },
      reinforce: (count) => {
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = 4 + Math.random() * 3;
          this.spawnNpc("guard", this.playerPos.x + Math.cos(a) * r, this.playerPos.z + Math.sin(a) * r);
        }
      },
    });
    // One bounded edit path: every voxel edit (tools/brush/generators/AI) drops
    // the navmesh's cached height for that column and, when multiplayer is on,
    // relays the cell. Bulk loads/clears call navField.clear() directly.
    this.world.onEdit = (x, y, z, value, prev) => this.handleWorldEdit(x, y, z, value, prev);
    this.rpg = new RpgSystem(this.scene, this.world, this.effects);
    // Material-driven flowing liquids (water/lava). Seeded only from edits, so
    // the starter ocean stays inert until disturbed.
    this.liquids = new LiquidSystem(this.world, this.world.registry);

    // game-mode layer: a spawn/wave director on top of the creatures, driven by
    // a generic lifecycle state machine. Modes are registered, not hardcoded.
    this.spawnDirector = new SpawnDirector(this.creatures);
    this.modeSystem = new GameModeSystem({
      registry: this.modeRegistry,
      spawner: this.spawnDirector,
      creatures: this.creatures,
      combat: this.combat,
      effects: this.effects,
      strategy: this.strategy,
      rpg: this.rpg,
      spawnNpc: (defId, x, z) => {
        this.spawnNpc(defId, x, z);
      },
      clearNpcs: () => this.clearNpcs(),
      centerCamera: (x, z) => this.cameras.centerStrategic(x, z),
      playerPos: () => (this.mode === "play" ? this.playerPos.clone() : null),
      getScore: () => this.score,
      addScore: (n) => {
        this.score += n;
      },
      getHealth: () => this.health,
      damagePlayer: (n) => this.damagePlayer(n),
      setTimeOfDay: (t) => this.setTimeOfDay(t),
      onChange: () => this.pushState(),
      onPhaseChange: (phase) => this.onModePhase(phase),
    });

    this.mount = new MountSystem(this.scene);

    // first-person held-item overlay (rendered after the world, depth cleared)
    this.viewModel = new ViewModelSystem(this.assets, w / h);

    // hover wireframe
    const hgeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.001, 1.001, 1.001));
    const hmat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    this.hover = new THREE.LineSegments(hgeo, hmat);
    this.hover.visible = false;
    this.scene.add(this.hover);

    // box-sweep preview: a unit wireframe scaled to span the dragged region
    // (green while filling, red while erasing).
    const pmat = new THREE.LineBasicMaterial({ color: 0x66ff88, transparent: true, opacity: 0.9 });
    this.boxPreview = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), pmat);
    this.boxPreview.visible = false;
    this.scene.add(this.boxPreview);
    // Persistent Ctrl+drag selection wireframe (survives until Esc / new drag).
    this.selectionBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x66aaff }),
    );
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);

    this.bind();
    // Fail LOUDLY at boot if any catalog id (model/scenery/equip) has no manifest
    // entry, so a typo/renamed/unbaked asset surfaces as one clear error instead
    // of a silent magenta fallback box at some later moment.
    assertCatalogResolves();
    // Kick off GLB model loading. Entities spawn immediately and lazily swap in
    // their models once loaded (placeholder geometry / hit proxy until then), so
    // there's no need to block the first frame on the network. The loading
    // screen watches `ready`/`bootProgress()` instead of blocking anything.
    this.bootModelUrls = requiredModelUrls();
    const modelsReady = this.entityModels.preload(this.bootModelUrls);
    this.seedWorld();
    this.world.flush();
    this.loop();
    this.ready = Promise.allSettled([modelsReady, this.initPhysics()]).then(() => undefined);
  }

  /** Boot preload progress for the loading screen (models finished / total). */
  bootProgress(): { done: number; total: number } {
    let done = 0;
    for (const u of this.bootModelUrls) if (this.entityModels.isLoaded(u)) done++;
    return { done, total: this.bootModelUrls.length };
  }

  // ---------------------------------------------------------------- lifecycle
  private bind() {
    const el = this.renderer.domElement;
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("pointercancel", this.onPointerCancel);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    el.addEventListener("pointerleave", this.onPointerLeave);
    el.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);

    // Best-practice viewport sizing: drive aspect/size off the actual container
    // element via a ResizeObserver, not just the window. Inside a fixed-size
    // iframe the window never fires `resize`, so a wrong/zero initial layout size
    // would otherwise leave the camera aspect permanently stretched.
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.container);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    // Tear down remote avatars before the scene-wide dispose traversal so their
    // (shared) geometry isn't disposed out from under a future Engine instance.
    this.world.onEdit = null;
    this.net = null;
    this.remotePlayers?.dispose();
    this.remotePlayers = null;
    // Detach the collider sync before the world is torn down, then free Rapier.
    this.world.meshObserver = null;
    this.physics?.dispose();
    this.physics = null;
    const el = this.renderer.domElement;
    el.removeEventListener("pointermove", this.onPointerMove);
    el.removeEventListener("pointerdown", this.onPointerDown);
    el.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("pointercancel", this.onPointerCancel);
    el.removeEventListener("wheel", this.onWheel);
    el.removeEventListener("pointerleave", this.onPointerLeave);
    el.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;

    if (this.targetReticle) {
      this.scene.remove(this.targetReticle);
      this.targetReticle.geometry.dispose();
      (this.targetReticle.material as THREE.Material).dispose();
      this.targetReticle = null;
    }
    for (const b of this.boats) b.dispose();
    this.boats.length = 0;
    this.activeBoat = null;
    this.wagon?.dispose(this.scene);
    this.wagon = null;
    this.mount.dispose();
    this.train?.dispose();
    this.train = null;
    this.viewModel.dispose();
    this.npcs.dispose();
    this.audio.dispose();
    this.rpg.dispose();
    this.liquids.dispose();
    this.creatures.dispose();
    this.strategy.dispose();
    this.combat.dispose();
    this.disposePlayerCharacter(); // release held gun + remove avatar before mixers stop
    this.animation.dispose(); // stop mixers before assets frees shared GPU
    this.effects.dispose();
    this.instanced.dispose();
    this.sky.dispose();
    // Free model-layer resources (tinted materials + merged geos) before the
    // AssetManager frees the shared source geometry/materials they reference.
    this.entityModels.dispose();
    this.assets.dispose();
    for (const g of this.stressGeos) g.dispose();
    this.stressGeos.length = 0;
    this.stressMat?.dispose();
    this.stressMat = null;
    this.scene.traverse((obj) => {
      const mesh = obj as Partial<THREE.Mesh> & {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
      };
      mesh.geometry?.dispose?.();
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material?.dispose?.();
    });
    // The picking plane is intentionally outside the scene graph, so the traversal
    // above misses it — dispose it explicitly.
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    this.world.dispose();
    this.cameras.dispose();
    this.renderer.dispose();
    if (el.parentElement) el.parentElement.removeChild(el);
  }

  private onResize = () => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.cameras.resize(w / h);
    this.renderer.setSize(w, h);
    this.viewModel.setAspect(w / h);
  };

  // ---------------------------------------------------------------- seed
  private seedWorld() {
    // "Hearthmere": a complete, gameplay-scaled medieval island built entirely
    // from real editable voxels (terrain, ocean, river + bridge, forests, farm,
    // a stone keep, and a timber village around a central plaza). Deterministic
    // so the starter scene is identical every load. Voxel geometry lives in the
    // bounded StarterRealm worldgen module; the engine only spawns the entities
    // it returns anchor points for.
    // Suppress the per-voxel edit dispatcher during the bulk build so the whole
    // ocean isn't seeded into the liquid sim (it must stay inert until disturbed).
    this.world.suppressEdits = true;
    this.realmAnchors = buildStarterRealm(this.world, loadWorldSeed());
    this.world.suppressEdits = false;
    this.navField.clear();
    this.liquids.clear();
    this.spawnRealmEntities();
    void this.loadScenery();
    // The scheduled steam train lives in the scenery group so battlefield
    // modes hide it with the rest of the island dressing.
    this.train = new TrainSystem(this.sceneryGroup, this.assets, this.realmAnchors.train);
    // Moor the harbor rowboats by the south-shore docks (E to board in play).
    this.moorBoats();
    // Park the towable storage wagon at the market row's south end.
    this.placeWagon();
  }

  /** Create (once) and park the storage wagon beside the frontier stalls. */
  private placeWagon() {
    if (!this.wagon) {
      this.wagon = new WagonSystem(this.scene);
      // Swap the parametric fallback cart for the frontier wagon GLB when it
      // arrives (fire-and-forget; on a failed load the fallback stays).
      const url = sceneryUrl("frontierWagon");
      if (url) {
        void this.assets
          .loadModel(url)
          .then((m) => this.wagon?.attachModel(m))
          .catch(() => undefined);
      }
    }
    this.wagon.unhitch();
    this.wagon.place(8.5, 24.5, this.mountGround, Math.PI / 2);
  }

  /**
   * Instantiate the realm's static GLB scenery (low-poly trees) from the saved
   * anchors. Runs once: each anchor gets an independent clone (sharing geometry/
   * material via the AssetManager), normalized to a target world height, scaled,
   * positioned on its surface foot, and yaw-rotated. Async + fire-and-forget so
   * the bulk world build never blocks on model decode.
   */
  private async loadScenery(): Promise<void> {
    if (this.sceneryLoaded) return;
    const realm = this.realmAnchors;
    if (!realm) return;
    this.sceneryLoaded = true;
    // Skip props the player deleted in an earlier session — anchors regenerate
    // deterministically every load, so removals persist as a key list.
    const removed = new Set(loadRemovedScenery());
    const box = new THREE.Box3();
    for (const a of realm.scenery) {
      const url = sceneryUrl(a.kind);
      if (!url) continue;
      const key = `${a.kind}@${a.x},${a.z}`;
      if (removed.has(key)) continue;
      const model = await this.assets.loadModel(url);
      // Normalize the model's native height to a target world size (trees fall
      // back to the legacy 7*scale; smithy props/weapons set `a.height`), apply
      // the yaw, then ground its BOTTOM at a.y and center it horizontally on
      // (a.x, a.z) — robust to models that aren't authored feet-at-origin.
      box.setFromObject(model);
      const nativeH = Math.max(0.001, box.max.y - box.min.y);
      const targetH = a.height ?? 7 * a.scale;
      model.scale.setScalar(targetH / nativeH);
      model.rotation.y = a.yaw;
      model.updateMatrixWorld(true);
      box.setFromObject(model);
      const cx = (box.min.x + box.max.x) / 2;
      const cz = (box.min.z + box.max.z) / 2;
      model.position.set(a.x - cx, a.y - box.min.y, a.z - cz);
      model.traverse((o) => {
        o.castShadow = false;
        o.receiveShadow = false;
      });
      this.sceneryGroup.add(model);
      this.sceneryEntries.set(model, key);
    }
  }

  /** Raycast the removable scenery props under the pointer. Returns the
   *  registered top-level prop (never the train) and its hit distance. */
  private pickSceneryProp(): { root: THREE.Object3D; distance: number } | null {
    if (this.sceneryEntries.size === 0 || !this.sceneryGroup.visible) return null;
    this.raycaster.setFromCamera(this.pointer, this.cameras.camera);
    const hits = this.raycaster.intersectObjects([...this.sceneryEntries.keys()], true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        if (this.sceneryEntries.has(o)) return { root: o, distance: h.distance };
        o = o.parent;
      }
    }
    return null;
  }

  /** Delete a scenery prop and remember the removal across reloads. Geometry/
   *  materials are shared through the AssetManager cache — detach, don't dispose. */
  private removeSceneryProp(root: THREE.Object3D) {
    const key = this.sceneryEntries.get(root);
    if (key === undefined) return;
    this.sceneryEntries.delete(root);
    this.sceneryGroup.remove(root);
    addRemovedScenery(key);
  }

  /** Spawn the starter realm's wildlife + townsfolk from the saved anchors.
   *  Re-runnable so the living island can be restored after a battlefield. */
  private spawnRealmEntities() {
    const realm = this.realmAnchors;
    if (!realm) return;

    // Wildlife and roaming foes scattered across the realm.
    for (const c of realm.critters)
      this.creatures.spawnMany("critter", c.count, c.x, c.z, c.spread);
    for (const b of realm.birds) this.creatures.spawnMany("bird", b.count, b.x, b.z, b.spread);
    for (const f of realm.skyflocks) this.creatures.spawnMany(f.kind, f.count, f.x, f.z, f.spread);
    for (const s of realm.stalkers) this.creatures.spawn("stalker", s.x, s.z);
    for (const d of realm.dinos) this.creatures.spawn(d.kind, d.x, d.z);
    // Ocean life — the CreatureSystem scatters these around the ocean ring.
    for (const s of realm.seaLife) this.creatures.spawnMany(s.kind, s.count);

    // Townsfolk: a guide on the plaza, a merchant, the elder by the keep, and a
    // guard at the gate (all talkable in Play mode).
    this.npcs.spawn("guide", realm.npcs.guide.x, realm.npcs.guide.z);
    this.npcs.spawn("merchant", realm.npcs.merchant.x, realm.npcs.merchant.z);
    this.npcs.spawn("elder", realm.npcs.elder.x, realm.npcs.elder.z);
    this.npcs.spawn("guard", realm.npcs.guard.x, realm.npcs.guard.z);
    // New-town roles: innkeeper at the inn, trainer at the training yard gate,
    // stationmaster on the Hearthmere Central platform, apothecary at the shop.
    this.npcs.spawn("innkeeper", realm.npcs.innkeeper.x, realm.npcs.innkeeper.z);
    this.npcs.spawn("trainer", realm.npcs.trainer.x, realm.npcs.trainer.z);
    this.npcs.spawn(
      "stationmaster",
      realm.npcs.stationmaster.x,
      realm.npcs.stationmaster.z,
    );
    this.npcs.spawn("apothecary", realm.npcs.apothecary.x, realm.npcs.apothecary.z);
    // Frontier market vendors working the wooden stalls on the south lane.
    this.npcs.spawn("trapper", realm.npcs.trapper.x, realm.npcs.trapper.z);
    this.npcs.spawn("apiarist", realm.npcs.apiarist.x, realm.npcs.apiarist.z);
    // The blacksmith works inside his smithy workshop east of the plaza.
    this.npcs.spawn("smith", realm.npcs.smith.x, realm.npcs.smith.z);
    // The Court Wizard holds council in the Castle Ward courtyard, north of
    // the rail loop.
    this.npcs.spawn("wizard", realm.npcs.wizard.x, realm.npcs.wizard.z);
  }

  // ----------------------------------------------------------- mode terrain
  /**
   * Prepare the world for a mode: if the mode declares a bespoke battlefield,
   * snapshot the sandbox island (once), clear the world + NPCs, and build the
   * arena. If it declares none (e.g. RPG), restore the sandbox island voxels and
   * re-seed its living entities so the mode runs on the real world (its quest
   * NPCs survive `modeSystem.start`, which clears only creatures). Run BEFORE the
   * player is placed.
   */
  private prepareTerrainFor(def: ModeDef) {
    this.modeAlteredRealm = true;
    this.navField.clear(); // terrain is about to be swapped wholesale
    this.liquids.clear(); // drop any in-flight flow tied to the old terrain
    // Hide the island's GLB scenery on a bespoke battlefield; keep it on world
    // modes (e.g. RPG) that run on the restored sandbox island.
    this.sceneryGroup.visible = !def.terrain;
    this.wagon?.setVisible(!def.terrain); // the wagon parks out with the scenery
    if (def.terrain) {
      // Save the living sandbox the first time we leave it for a battlefield.
      if (this.modeTerrainSnapshot === null) this.modeTerrainSnapshot = this.world.serialize();
      this.npcs.clear();
      this.history.clear(); // terrain swapped wholesale — old deltas are moot
      this.world.suppressEdits = true;
      this.world.clear();
      const res = buildBattlefield(def.terrain, this.world);
      this.world.suppressEdits = false;
      this.world.rebuildAll();
      this.modeSpawn = res.playerSpawn;
    } else {
      this.restoreSandboxVoxels();
      this.reseedRealm();
    }
  }

  /** Swap the sandbox island voxels back in if a battlefield is active. */
  private restoreSandboxVoxels() {
    this.modeSpawn = null;
    if (this.modeTerrainSnapshot === null) return;
    this.history.clear(); // world replaced wholesale — old deltas are moot
    this.world.suppressEdits = true;
    this.world.load(this.modeTerrainSnapshot); // clears + rebuilds
    this.world.suppressEdits = false;
    this.navField.clear(); // terrain replaced wholesale; drop battlefield heights
    this.liquids.clear();
    this.modeTerrainSnapshot = null;
  }

  /** Reset the living island: clear all entities and re-seed from the anchors. */
  private reseedRealm() {
    this.npcs.clear();
    this.creatures.clear();
    this.director.reset();
    this.spawnRealmEntities();
  }

  // ---------------------------------------------------------------- pointer
  private updatePointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.hasPointer = true;
  }

  private onContextMenu = (e: Event) => {
    e.preventDefault();
  };

  private onPointerMove = (e: PointerEvent) => {
    // Always track the pointer: edit hover uses it, and the strategic camera
    // needs it for screen-edge panning.
    this.updatePointer(e);
    // Live-update the strategy drag-box and push the rect so the overlay tracks
    // the cursor smoothly (only while actually dragging).
    if (this.mode === "strategy" && this.strategy.isActive) {
      this.strategy.updateDrag(this.pointer);
      if (this.strategy.selectRect()) this.pushState();
    }
  };

  private onPointerLeave = () => {
    this.hasPointer = false;
    this.downButton = -1; // a press that left the canvas is no longer a click
  };

  private onPointerCancel = () => {
    this.resetEditDrag();
  };

  private onWheel = (e: WheelEvent) => {
    // In play mode the wheel cycles weapons; the orbit/edit cameras keep their
    // own wheel-zoom (handled by CameraManager on the same element).
    if (this.mode !== "play" || !this.cameras.isPointerLocked) return;
    e.preventDefault();
    const n = this.arsenal.length;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.switchWeapon((this.weaponIdx + dir + n) % n);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.mode === "play") {
      // Don't shoot/aim while a conversation overlay is open.
      if (this.inConversation) return;
      if (e.button === 0) {
        if (this.stance === "harvest") {
          // Harvest stance: LMB mines the block under the crosshair (held =
          // repeated swings in the loop); weapons never fire in this stance.
          this.harvesting = true;
          this.harvestMineOnce();
        } else if (this.weapon.melee) {
          this.meleeAttack(); // melee weapons swing in an arc (no hitscan)
        } else {
          this.firing = true; // held: the loop re-fires automatic weapons
          this.shoot();
          // Semi-auto weapons: keep holding past a threshold to charge a
          // fusion-style empowered shot, released on pointerup.
          if (!this.weapon.automatic) this.chargeStart = performance.now();
        }
      } else if (e.button === 2) {
        // Right mouse: aim down sights (hold, or toggle per settings).
        this.aiming = this.adsToggle ? !this.aiming : true;
        this.pushState();
      }
      return;
    }
    if (this.mode === "strategy") {
      this.updatePointer(e);
      if (e.button === 0) {
        // Left: begin a selection (click or drag-box); Shift adds to selection.
        this.strategy.beginDrag(this.pointer.clone(), e.shiftKey);
      } else if (e.button === 2) {
        // Right: command selected units to a ground point / target.
        const g = this.cameras.screenToGround(this.pointer);
        if (g) this.strategy.command(g);
      }
      return;
    }
    if (this.mode !== "edit") return; // boat mode: camera only, no editing
    // While the free-fly camera is active clicks never edit — an unlocked
    // click simply re-engages mouse-look (Esc releases pointer lock).
    if (this.cameras.activeId === "fly") {
      this.cameras.requestPointerLock();
      return;
    }
    if (e.button === 1) return; // middle button = orbit (handled by OrbitControls)
    if (e.button !== 0 && e.button !== 2) return;
    this.updatePointer(e);
    // Shift+drag sweeps a box region (fill on left, erase on right). The orbit
    // rig frees LEFT/RIGHT while Shift is held so the sweep doesn't move the
    // camera too; pointer capture keeps the release on-canvas.
    if (e.shiftKey) {
      const hit = this.pickVoxel();
      if (!hit) return;
      this.boxMode = e.button === 2 ? "delete" : "fill";
      this.boxStart = (this.boxMode === "delete" ? hit.remove : hit.place).clone();
      this.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }
    // Ctrl+drag sweeps a SELECTION box (no edit) for Ctrl+C/X copy & cut. The
    // orbit rig frees LEFT while Ctrl is held (same as Shift) so the sweep
    // doesn't also move the camera.
    if ((e.ctrlKey || e.metaKey) && e.button === 0) {
      const hit = this.pickVoxel();
      if (!hit) return;
      this.boxMode = "select";
      this.boxStart = hit.remove.clone();
      this.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }
    // No modifier: a drag moves the camera (LEFT orbit / RIGHT pan, owned by
    // OrbitControls). We only remember the press here; a release that barely
    // moved is a *click* and applies an edit (see onPointerUp), so navigating
    // around the world never accidentally builds/mines/paints.
    this.downButton = e.button;
    this.downX = e.clientX;
    this.downY = e.clientY;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.mode === "play") {
      if (e.button === 0) {
        this.firing = false;
        this.harvesting = false;
        this.releaseChargedShot();
      } else if (e.button === 2 && !this.adsToggle) {
        this.aiming = false;
        this.pushState();
      }
      return;
    }
    if (this.mode === "strategy") {
      if (e.button === 0) {
        this.updatePointer(e);
        this.strategy.endDrag(this.pointer, this.cameras.camera);
        this.pushState();
      }
      return;
    }
    if (this.mode !== "edit") return;
    // Finalize a Shift+drag box sweep (or a Ctrl+drag selection).
    if (this.boxStart) {
      const hit = this.pickVoxel();
      if (hit) {
        if (this.boxMode === "select") {
          const b = hit.remove;
          this.setSelection(this.boxStart, b);
        } else {
          const c2 = this.boxMode === "delete" ? hit.remove : hit.place;
          this.history.begin();
          this.generators.run(this.boxMode === "delete" ? "removebox" : "box", this.world, {
            x: this.boxStart.x,
            y: this.boxStart.y,
            z: this.boxStart.z,
            x2: c2.x,
            y2: c2.y,
            z2: c2.z,
            color: hexToInt(this.color),
          });
          this.history.commit();
          this.world.flush();
        }
        this.pushState();
      }
      this.resetEditDrag();
      return;
    }
    // Click-to-edit: apply only when THIS button's press barely moved — a drag
    // was a camera move (orbit/pan), not an edit.
    if (e.button !== this.downButton) return;
    this.downButton = -1;
    const dx = e.clientX - this.downX;
    const dy = e.clientY - this.downY;
    if (dx * dx + dy * dy > 25) return; // moved > ~5px ⇒ it was a camera drag
    this.updatePointer(e);
    const hit = this.pickVoxel();
    // Mine tool (or right-click erase) also deletes decorative scenery props:
    // when a prop is closer to the camera than the voxel hit, remove the prop
    // instead of editing the voxels behind it. Persisted across reloads.
    if (!this.fxPreviewConfig && (e.button === 2 || this.tool === "remove")) {
      const prop = this.pickSceneryProp();
      if (
        prop &&
        (!hit || prop.distance < this.raycaster.ray.origin.distanceTo(hit.point))
      ) {
        this.removeSceneryProp(prop.root);
        this.pushState();
        return;
      }
    }
    if (!hit) return;
    // "Click to preview here": when armed, a left click plays the stored effect
    // at the picked world point and a right click cancels — neither edits voxels.
    if (this.fxPreviewConfig) {
      if (e.button === 2) {
        this.fxPreviewConfig = null;
        this.pushState();
      } else {
        this.previewEffect(this.fxPreviewConfig, hit.point.clone());
      }
      return;
    }
    this.history.begin();
    if (e.button === 2) {
      this.applyToolAt(hit, "remove"); // right-click = quick single-voxel erase
    } else if (this.tool === "box") {
      this.applyToolAt(hit, "add"); // box needs a Shift-drag; a plain click places one
    } else {
      this.applyToolAt(hit); // left-click runs the active palette tool
    }
    this.history.commit();
    this.pushState();
  };

  // ---------------------------------------------------------------- picking
  private pickVoxel():
    | (ToolHit & { normal: THREE.Vector3; point: THREE.Vector3 })
    | null {
    this.raycaster.setFromCamera(this.pointer, this.cameras.camera);
    const objs: THREE.Object3D[] = [...this.world.pickables, this.ground];
    const hits = this.raycaster.intersectObjects(objs, false);
    if (hits.length === 0) return null;
    const hit = hits[0];
    const n = (hit.face?.normal ?? new THREE.Vector3(0, 1, 0)).clone();
    const p = hit.point.clone().add(n.clone().multiplyScalar(-0.5));
    const remove = new THREE.Vector3(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
    const place = remove.clone().add(n);
    if (hit.object === this.ground) {
      place.set(Math.floor(hit.point.x), 0, Math.floor(hit.point.z));
      remove.copy(place);
    }
    // Raw surface intersection point — used by "click to preview here" so the
    // effect plays exactly where the user clicked, not snapped to a voxel cell.
    return { place, remove, normal: n, point: hit.point.clone() };
  }

  /** Clear any in-flight edit interaction (box sweep / pending click). */
  private resetEditDrag() {
    this.boxStart = null;
    this.boxPreview.visible = false;
    this.downButton = -1;
  }

  // ------------------------------------------- undo / redo / clipboard (edit)
  /** Max cells scanned by a copy/cut (keeps giant selections bounded). */
  private static readonly MAX_SELECTION_VOLUME = 512_000;

  /** Undo the most recent edit gesture (click, sweep, paste, AI batch). */
  undoEdit(): boolean {
    if (this.mode !== "edit") return false;
    const ok = this.history.undo((x, y, z, v) => this.world.setValue(x, y, z, v));
    if (ok) {
      this.world.flush();
      this.pushState();
    }
    return ok;
  }

  /** Re-apply the most recently undone edit gesture. */
  redoEdit(): boolean {
    if (this.mode !== "edit") return false;
    const ok = this.history.redo((x, y, z, v) => this.world.setValue(x, y, z, v));
    if (ok) {
      this.world.flush();
      this.pushState();
    }
    return ok;
  }

  /** Set + show the Ctrl+drag selection from two corner cells (any order). */
  private setSelection(a: THREE.Vector3, b: THREE.Vector3) {
    const min = new THREE.Vector3(
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.min(a.z, b.z),
    );
    const max = new THREE.Vector3(
      Math.max(a.x, b.x),
      Math.max(a.y, b.y),
      Math.max(a.z, b.z),
    );
    this.selection = { min, max };
    this.selectionBox.scale.set(max.x - min.x + 1, max.y - min.y + 1, max.z - min.z + 1);
    this.selectionBox.position.set(
      (min.x + max.x) / 2 + 0.5,
      (min.y + max.y) / 2 + 0.5,
      (min.z + max.z) / 2 + 0.5,
    );
    this.selectionBox.visible = true;
  }

  /** Drop the active selection (Esc). */
  clearEditSelection(): void {
    this.selection = null;
    this.selectionBox.visible = false;
    this.pushState();
  }

  /** Copy the selected region's cells to the internal clipboard (Ctrl+C). */
  copySelection(): boolean {
    if (this.mode !== "edit" || !this.selection) return false;
    const { min, max } = this.selection;
    const vol = (max.x - min.x + 1) * (max.y - min.y + 1) * (max.z - min.z + 1);
    if (vol > Engine.MAX_SELECTION_VOLUME) return false;
    const cells: [number, number, number, number][] = [];
    for (let x = min.x; x <= max.x; x++) {
      for (let y = min.y; y <= max.y; y++) {
        for (let z = min.z; z <= max.z; z++) {
          const v = this.world.get(x, y, z);
          if (v !== 0) cells.push([x - min.x, y - min.y, z - min.z, v]);
        }
      }
    }
    this.clipboard = { cells, sx: max.x - min.x + 1, sz: max.z - min.z + 1 };
    this.pushState();
    return true;
  }

  /** Copy then delete the selected region as ONE undoable step (Ctrl+X). */
  cutSelection(): boolean {
    if (!this.copySelection() || !this.selection) return false;
    const { min, max } = this.selection;
    this.history.begin();
    for (let x = min.x; x <= max.x; x++) {
      for (let y = min.y; y <= max.y; y++) {
        for (let z = min.z; z <= max.z; z++) this.world.remove(x, y, z);
      }
    }
    this.history.commit();
    this.world.flush();
    this.clearEditSelection();
    return true;
  }

  /** Stamp the clipboard at the hovered cell, centered on XZ (Ctrl+V). */
  pasteClipboard(): boolean {
    if (this.mode !== "edit" || !this.clipboard || this.clipboard.cells.length === 0)
      return false;
    if (!this.hasPointer) return false;
    const hit = this.pickVoxel();
    if (!hit) return false;
    const ox = hit.place.x - Math.floor(this.clipboard.sx / 2);
    const oy = hit.place.y;
    const oz = hit.place.z - Math.floor(this.clipboard.sz / 2);
    this.history.begin();
    for (const [dx, dy, dz, v] of this.clipboard.cells) {
      const x = ox + dx;
      const z = oz + dz;
      if (Math.abs(x) > BOUND_XZ || Math.abs(z) > BOUND_XZ) continue;
      this.world.setValue(x, oy + dy, z, v);
    }
    this.history.commit();
    this.world.flush();
    this.pushState();
    return true;
  }

  private applyToolAt(hit: ToolHit, toolId: Tool = this.tool) {
    const tool = this.tools.get(toolId);
    if (!tool) return;
    tool.apply(this.world, hit, {
      color: this.color,
      brush: this.brush,
      effects: this.effects,
      itemEffects: this.itemEffects,
      onPickColor: (hex) => {
        this.color = hex;
        this.pushState();
      },
      // Route mined-block drops into the inventory via the existing pickup path
      // (React's useRpg grants pickups with giveItem unconditionally).
      onHarvest: (itemId, qty) => {
        this.rpgSink?.({ type: "pickup", itemId, qty });
      },
    });
    this.world.flush();
  }

  // ---------------------------------------------------------------- AI actions
  applyActions(actions: AiAction[]): number {
    this.history.begin(); // one undo step per AI op batch
    const applied = applyAiActions(actions, {
      world: this.world,
      generators: this.generators,
      effects: this.effects,
      spells: this.spells,
      combat: this.combat,
      creatures: this.creatures,
      npcs: this.npcs,
      camera: this.cameras,
      defaultColor: this.color,
      // World-flow beats route through the director (which clamps + narrates).
      // Directives only fire while orchestration is on; the AI turning the
      // world "on" is an explicit user-facing toggle, so auto-enable here.
      applyDirective: (d) => {
        this.director.setOrchestrating(true);
        this.applyDirectorDirectives([d]);
      },
    });
    this.history.commit();
    this.pushState();
    return applied;
  }

  /**
   * Single sink for every voxel edit. Drops the navmesh's cached height for the
   * edited column so NPC pathing reflects new/removed blocks, and relays the
   * cell to peers when multiplayer is active.
   */
  private handleWorldEdit(x: number, y: number, z: number, value: number, prev: number): void {
    // Feed the undo history — self-gating: records only while a user-gesture
    // transaction is open and never while the history itself is replaying.
    this.history.record(x, y, z, prev, value);
    this.navField.invalidate(x, z);
    if (this.net) this.net.emitCells([[x, y, z, value === 0 ? -1 : colorOf(value)]]);
    // Seed the liquid sim from genuine edits only — its OWN flow writes set
    // `applying` so they relay to nav/net here but never re-seed (which loops).
    if (!this.liquids.applying) this.liquids.onExternalEdit(x, y, z, value);
  }

  // ---------------------------------------------------------------- networking
  /** Turn on multiplayer: relay local voxel edits and render avatars. */
  enableNetworking(bridge: NetBridge): void {
    this.net = bridge;
    if (!this.remotePlayers) this.remotePlayers = new RemotePlayers(this.scene, this.entityModels);
  }

  /** Turn off multiplayer and tear down remote avatars. */
  disableNetworking(): void {
    this.net = null;
    this.remotePlayers?.dispose();
    this.remotePlayers = null;
  }

  /** Local transform broadcast to peers (where this player is/looks). */
  getSelfTransform(): RemoteState {
    const cam = this.cameras.camera;
    const pos = new THREE.Vector3();
    if (this.mode === "play") {
      cam.getWorldPosition(pos);
    } else {
      pos.copy(this.cameras.orbit.controls.target);
    }
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const yaw = Math.atan2(dir.x, dir.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    return { p: [pos.x, pos.y, pos.z], r: [yaw, pitch], m: this.mode };
  }

  /** Whole world as a flat cell list (used to seed a fresh shared session). */
  exportCells(): Cell[] {
    const cells: Cell[] = [];
    this.world.forEach((x, y, z, rgb) => cells.push([x, y, z, rgb]));
    return cells;
  }

  /** Apply incremental remote edits (suppresses re-emit to avoid echo loops). */
  applyNetCells(cells: Cell[]): void {
    // Remote edits change the base state under the local undo stack; replaying
    // old deltas could clobber another player's work. Undo is local-only, so
    // invalidate it. (The server never echoes our own edits back, so this only
    // fires on genuinely remote changes.)
    this.history.clear();
    this.world.suppressEdits = true;
    for (const [x, y, z, v] of cells) {
      if (v < 0) this.world.remove(x, y, z);
      else this.world.setColor(x, y, z, v);
      // suppressEdits skips the onEdit dispatcher, so drop the nav cache for
      // each remotely-edited column ourselves or NPC pathing goes stale.
      this.navField.invalidate(x, z);
    }
    this.world.suppressEdits = false;
    this.world.flush();
    this.pushState();
  }

  /** Replace the local world with the server's authoritative snapshot. */
  applyNetSnapshot(cells: Cell[]): void {
    this.history.clear(); // world replaced wholesale — old deltas are moot
    this.world.suppressEdits = true;
    this.world.clear();
    this.navField.clear();
    for (const [x, y, z, v] of cells) {
      if (v >= 0) this.world.setColor(x, y, z, v);
    }
    this.world.suppressEdits = false;
    this.world.rebuildAll();
    this.liquids.clear();
    // Re-moor the harbor boats against the authoritative terrain (the host's
    // shoreline may differ from what this client seeded locally).
    this.moorBoats();
    this.pushState();
  }

  applyNetClear(): void {
    this.history.clear();
    this.world.suppressEdits = true;
    this.world.clear();
    this.navField.clear();
    this.world.suppressEdits = false;
    this.liquids.clear();
    this.pushState();
  }

  netUpsertPlayer(id: string, name: string, color: string): void {
    this.remotePlayers?.upsert(id, name, color);
  }
  netSetTransform(id: string, state: RemoteState): void {
    this.remotePlayers?.setTransform(id, state);
  }
  netRemovePlayer(id: string): void {
    this.remotePlayers?.remove(id);
  }
  netClearPlayers(): void {
    this.remotePlayers?.clear();
  }

  // ---------------------------------------------------------------- spells
  /** Names of every spell in the VFX library (for UI / hotbars). */
  spellNames(): string[] {
    return this.spells.names();
  }

  /**
   * Cast a named spell VFX. In play mode it fires along the camera aim and
   * lands at the first world/entity hit (reusing the physics raycast); in
   * edit/boat mode it plays at the current view focus so spells can be
   * previewed. Returns false for an unknown spell.
   */
  castSpell(name: string, scale = 1): boolean {
    if (!this.spells.has(name)) return false;
    const point =
      this.mode === "play" ? this.aimPoint() : this.viewFocusPoint();
    return this.effects.spawn(name, { position: point, scale });
  }

  /** Cast a named spell at an explicit world position (used by AI ops). */
  castSpellAt(name: string, x: number, y: number, z: number, scale = 1): boolean {
    if (!this.spells.has(name)) return false;
    return this.effects.spawn(name, {
      position: new THREE.Vector3(x, y, z),
      scale,
    });
  }

  // ---------------------------------------------------------------- skill bar
  /** The 12-slot skill bar (spell id or null per slot), built lazily from the
   *  spell library so late-registered spells still appear. */
  private ensureSkillBar(): (string | null)[] {
    if (this.skillBar.length !== SKILL_BAR_SIZE) {
      this.skillBar = defaultSkillBar(this.spells.names());
    }
    return this.skillBar;
  }

  /** Metadata for the skill in a slot (null when the slot is empty). */
  private slotSkill(slot: number): SkillMeta | null {
    const bar = this.ensureSkillBar();
    const spell = slot >= 0 && slot < bar.length ? bar[slot] : null;
    return spell ? skillMeta(spell) : null;
  }

  /**
   * Cast the skill in a bar slot (play mode only). Gates on cooldown + mana,
   * then fires the spell as a RANGED cast: a fire-tinged muzzle burst at the
   * gun muzzle (or hand), a streak toward the aim point, and the spell VFX
   * landing there — lobbed spells after a distance-scaled flight, bolts
   * instantly. Self skills (heals) play on the player and apply their heal.
   * Returns true when the cast fired.
   */
  castSkillSlot(slot: number): boolean {
    if (this.mode !== "play") return false;
    const skill = this.slotSkill(slot);
    if (!skill || !this.spells.has(skill.spell)) return false;
    const now = Date.now();
    if ((this.skillReadyAt.get(skill.spell) ?? 0) > now) return false;
    if (this.mana < skill.manaCost) return false;

    // Origin: gun muzzle tip when the first-person viewmodel shows a weapon,
    // else a hand-height point just right/below the eye (third person, melee).
    const origin = this.muzzleOrHandWorld();

    this.mana = Math.max(0, this.mana - skill.manaCost);
    this.skillReadyAt.set(skill.spell, now + skill.cooldown * 1000);

    // Fire-aura muzzle burst: the cast visibly leaves the weapon/hand.
    const auraColor = hexToInt(skill.color) ?? 0xff6a2a;
    this.effects.spawn("muzzle", { position: origin, color: auraColor });
    this.effects.spawn("flash", { position: origin, color: auraColor, scale: 0.7 });
    this.effects.spawn("burst", { position: origin, color: auraColor, scale: 0.5, count: 14 });

    if (skill.delivery === "self") {
      const at = this.playerPos.clone();
      this.effects.spawn(skill.spell, { position: at });
      if (skill.selfHeal && skill.selfHeal > 0) this.healPlayer(skill.selfHeal);
    } else {
      const target = this.aimPoint();
      const dtype = skillDamageType(skill.category);
      // Weapon-deployed: snapshot the equipped weapon's contribution NOW so a
      // weapon switch while a lob is in flight can't change what it deals.
      const castDamage =
        skill.damage > 0 ? skill.damage + Math.round(this.weapon.damage * 0.5) : 0;
      // Streak from muzzle to target so the projectile reads as fired.
      this.effects.spawn("tracer", { from: origin, to: target, color: auraColor });
      if (skill.delivery === "bolt") {
        this.effects.spawn(skill.spell, { position: target });
        this.applySkillDamage(target, castDamage, skill.aoe, auraColor, dtype, skill.spell);
      } else {
        // Lob: land after a distance-scaled flight (grenade feel, capped).
        const dist = origin.distanceTo(target);
        const flightMs = Math.min(900, 120 + dist * 22);
        this.pendingCasts.push({
          spell: skill.spell,
          target,
          at: now + flightMs,
          damage: castDamage,
          aoe: skill.aoe,
          color: auraColor,
          dtype,
        });
      }
    }
    this.pushState();
    return true;
  }

  /**
   * Resolve a landed skill cast as a real weapon-deployed attack: full damage
   * + AoE against creatures/NPCs/targets at the impact point via
   * `CombatSystem.skillImpact` (which layers the equipped weapon's power on
   * top). Scores kills exactly like gunfire so the HUD stays truthful.
   */
  private applySkillDamage(
    at: THREE.Vector3,
    damage: number,
    aoe: number,
    color: number | undefined,
    dtype: DamageType,
    source: string,
  ): void {
    // Damage is play-scoped: never resolve outside play or after death (the
    // lobbed-cast queue is also flushed on those transitions in updateSkills).
    if (this.mode !== "play" || this.playerDead) return;
    if (damage <= 0) return;
    const res = this.combat.skillImpact(
      at,
      { damage, aoe, color, type: dtype, source },
      this.creatures.hittables(),
    );
    if (res.hit) this.hitTick++;
    if (res.killed) this.score += 100;
    this.gainSuper(res.hit, res.killed);
  }

  // Destiny-style ability kit -----------------------------------------------

  /** World point casts/abilities visibly fire FROM: the first-person gun
   *  muzzle when the viewmodel shows one, else a hand-height point just
   *  right/below the eye (third person, melee, unarmed). */
  private muzzleOrHandWorld(): THREE.Vector3 {
    const cam = this.cameras.camera;
    const muzzleLocal = new THREE.Vector3();
    return this.viewModel.getMuzzleLocal(muzzleLocal)
      ? cam.localToWorld(muzzleLocal)
      : cam.localToWorld(new THREE.Vector3(0.25, -0.22, -0.6));
  }

  /** Element carried by the equipped weapon (colors every ability effect). */
  private get element() {
    return ELEMENTS[weaponElement(this.weapon.name)];
  }

  /** Award super energy for connecting hits/kills (capped at the max). */
  private gainSuper(hit: boolean, killed: boolean): void {
    if (!hit && !killed) return;
    const gain = (hit ? SUPER.gainPerHit : 0) + (killed ? SUPER.gainPerKill : 0);
    this.superEnergy = Math.min(SUPER.max, this.superEnergy + gain);
  }

  /** T: lob an elemental grenade on a flat cooldown (no mana). */
  private throwGrenade(): void {
    if (this.mode !== "play" || this.playerDead || !this.cameras.isPointerLocked) return;
    if (this.mounted || this.ridingTrain || this.ridingBoat || this.inConversation) return;
    const now = Date.now();
    if (now < this.grenadeReadyAt) return;
    this.grenadeReadyAt = now + GRENADE.cooldownMs;
    const el = this.element;
    const origin = this.muzzleOrHandWorld();
    const target = this.aimPoint();
    this.effects.spawn("burst", { position: origin, color: el.color, scale: 0.5, count: 12 });
    this.effects.spawn("tracer", { from: origin, to: target, color: el.color });
    const dist = origin.distanceTo(target);
    const flightMs = Math.min(
      GRENADE.flightMsCap,
      GRENADE.flightMsBase + dist * GRENADE.flightMsPerVoxel,
    );
    this.pendingCasts.push({
      spell: el.grenadeSpell,
      target,
      at: now + flightMs,
      damage: GRENADE.damage,
      aoe: GRENADE.aoe,
      color: el.color,
      dtype: el.dtype,
    });
    this.pushState();
  }

  /** Y: unleash the super — a screen-clearing elemental nova around the player. */
  private castSuper(): void {
    if (this.mode !== "play" || this.playerDead || !this.cameras.isPointerLocked) return;
    if (this.mounted || this.ridingTrain || this.ridingBoat || this.inConversation) return;
    if (this.superEnergy < SUPER.max) return;
    this.superEnergy = 0;
    const el = this.element;
    const at = this.playerPos.clone();
    at.y -= PLAYER_EYE * 0.5;
    this.effects.spawn(el.superSpell, { position: at });
    this.effects.spawn("explode", { position: at, color: el.color, scale: SUPER.aoe * 0.6 });
    this.applySkillDamage(at, SUPER.damage, SUPER.aoe, el.color, el.dtype, el.superSpell);
    this.pushState();
  }

  /** Release the held trigger: fire the charged (fusion) shot if charged. */
  private releaseChargedShot(): void {
    if (this.chargeStart === null) return;
    const heldMs = performance.now() - this.chargeStart;
    this.chargeStart = null;
    const frac = chargeFraction(heldMs);
    this.pushChargeState(0);
    if (frac <= 0) return; // a tap = the normal shot already fired on press
    if (this.mode !== "play" || this.playerDead || !this.cameras.isPointerLocked) return;
    if (this.weapon.melee || this.reloading) return;
    // A charged release burns extra ammo; not enough left = fizzle (no shot).
    if ((this.mag[this.weaponIdx] ?? 0) < CHARGE_SHOT.ammoCost) return;
    this.mag[this.weaponIdx] -= CHARGE_SHOT.ammoCost;
    const el = this.element;
    const origin = this.muzzleOrHandWorld();
    const target = this.aimPoint();
    const spec = chargedShotSpec(this.weapon.damage, frac);
    // Fat elemental beam + muzzle flash so the empowered shot reads instantly.
    this.effects.spawn("muzzle", { position: origin, color: el.color, scale: 1 + frac });
    this.effects.spawn("tracer", { from: origin, to: target, color: el.color });
    this.effects.spawn("flash", { position: target, color: el.color, scale: 0.8 + frac });
    this.applySkillDamage(target, spec.damage, spec.aoe, el.color, el.dtype, "charged_shot");
    if (this.autoReload && this.mag[this.weaponIdx] <= 0) this.startReload();
    this.pushState();
  }

  /** Drop any in-progress trigger charge (weapon switch, reload, lock loss,
   *  mode change) so a stale hold can never release as a charged shot. */
  private cancelCharge(): void {
    if (this.chargeStart === null && this.lastPushedCharge === 0) return;
    this.chargeStart = null;
    this.pushChargeState(0);
  }

  /** Advance the trigger-hold charge: HUD fraction + a muzzle glow heartbeat. */
  private updateChargeShot(): void {
    if (this.chargeStart === null) return;
    if (
      this.mode !== "play" ||
      this.playerDead ||
      this.weapon.melee ||
      this.weapon.automatic ||
      !this.cameras.isPointerLocked
    ) {
      this.cancelCharge();
      return;
    }
    const now = performance.now();
    const frac = chargeFraction(now - this.chargeStart);
    this.pushChargeState(frac);
    if (frac > 0 && now - this.lastChargeGlow > 110) {
      this.lastChargeGlow = now;
      const origin = this.muzzleOrHandWorld();
      this.effects.spawn("burst", {
        position: origin,
        color: this.element.color,
        scale: 0.25 + frac * 0.6,
        count: 4 + Math.round(frac * 10),
      });
    }
  }

  /** Push charge to the HUD at percent granularity (not every frame). */
  private pushChargeState(frac: number): void {
    const pct = Math.round(frac * 100);
    if (pct !== this.lastPushedCharge) {
      this.lastPushedCharge = pct;
      this.pushState();
    }
  }

  /** Advance mana regen + land any in-flight lobbed casts (play loop).
   *  In-flight lobs are strictly play-scoped: leaving play (or dying) drops
   *  them so no cast can land damage in edit/strategy or after death. */
  private updateSkills(dt: number): void {
    if (this.mode !== "play" || this.playerDead) this.pendingCasts.length = 0;
    if (this.pendingCasts.length > 0) {
      const now = Date.now();
      for (let i = this.pendingCasts.length - 1; i >= 0; i--) {
        const p = this.pendingCasts[i];
        if (now >= p.at) {
          this.effects.spawn(p.spell, { position: p.target });
          this.applySkillDamage(p.target, p.damage, p.aoe, p.color, p.dtype, p.spell);
          this.pendingCasts.splice(i, 1);
        }
      }
    }
    if (this.mode !== "play") return;
    if (this.mana < this.manaMax) {
      this.mana = Math.min(this.manaMax, this.mana + MANA_REGEN_PER_SEC * dt);
    }
    // Super energy trickles up slowly even out of combat (Destiny-style).
    if (this.superEnergy < SUPER.max && !this.playerDead) {
      this.superEnergy = Math.min(SUPER.max, this.superEnergy + SUPER.tricklePerSec * dt);
    }
    // Push at integer granularity so the mana orb / super meter fill smoothly
    // without spamming React with a state object every frame.
    const whole = Math.floor(this.mana);
    const superWhole = Math.floor(this.superEnergy);
    if (whole !== this.lastPushedMana || superWhole !== this.lastPushedSuper) {
      this.lastPushedMana = whole;
      this.lastPushedSuper = superWhole;
      this.pushState();
    }
  }

  /** Snapshot of the skill bar for the React HUD (cooldowns as readyAt ms so
   *  the HUD can animate sweeps with its own rAF between state pushes). */
  private skillSnapshot(): EngineState["skills"] {
    const bar = this.ensureSkillBar();
    return bar.map((spell) => {
      if (!spell) return null;
      const m = skillMeta(spell);
      return {
        spell: m.spell,
        label: m.label,
        category: m.category,
        color: m.color,
        manaCost: m.manaCost,
        cooldown: m.cooldown,
        readyAt: this.skillReadyAt.get(m.spell) ?? 0,
      };
    });
  }

  // ---------------------------------------------------------------- effects
  /**
   * Fire a declarative trigger list through the one bounded ItemEffects
   * processor (the same path combat/tools use). Exposed so item-use / game-flow
   * callers (React, future #118) can spawn an item's VFX without naming effects
   * inline or reaching past the processor. `position` defaults to the aim point
   * in play mode, else the view focus.
   */
  fireItemTriggers(
    triggers: EffectTrigger[] | undefined,
    event: EffectEvent,
    ctx: TriggerContext = {},
  ): void {
    const position =
      ctx.position ?? (this.mode === "play" ? this.aimPoint() : this.viewFocusPoint());
    this.itemEffects.fire(triggers, event, { ...ctx, position });
  }

  /**
   * Spawn a one-off effect from an editor/preset config for live preview. Plays
   * at the aim point in play mode, else the view focus, so authoring an effect
   * looks identical to how combat/AI fire it. Goes through the SAME
   * `effects.spawn` path as every other effect — no parallel rendering. Returns
   * false for an unknown effect name.
   */
  previewEffect(cfg: EffectPreviewConfig, at?: THREE.Vector3): boolean {
    const name = (cfg.effect || "").toLowerCase();
    if (!this.effects.has(name)) return false;
    const point =
      at ?? (this.mode === "play" ? this.aimPoint() : this.viewFocusPoint());
    return this.effects.spawn(name, {
      position: point,
      color: hexToInt(cfg.color),
      scale: cfg.scale,
      count: cfg.count,
      text: cfg.text || undefined,
      crit: cfg.crit,
    });
  }

  /**
   * Arm/disarm "click to preview here". While armed in edit mode, an edit click
   * plays `cfg` at the clicked world point through `previewEffect` (the SAME
   * shared EffectsSystem path) instead of running the active tool. Passing a
   * config while already armed just updates it, so slider tweaks preview at the
   * next click. Pass `null` to disarm.
   */
  setEffectPreviewPlacement(cfg: EffectPreviewConfig | null): void {
    this.fxPreviewConfig = cfg;
  }

  /** Whether "click to preview here" is currently armed. */
  isEffectPreviewArmed(): boolean {
    return this.fxPreviewConfig !== null;
  }

  /** Impact point along the play-mode camera aim (physics ray, else ahead). */
  private aimPoint(): THREE.Vector3 {
    const cam = this.cameras.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const range = 80;
    const wr = this.physics?.castRay(origin, dir, range);
    if (wr) return wr.point.clone().add(dir.clone().multiplyScalar(-0.3));
    return origin.clone().add(dir.clone().multiplyScalar(14));
  }

  /** A point roughly at the centre of the current orbit view. */
  private viewFocusPoint(): THREE.Vector3 {
    const t = this.cameras.orbit.controls.target;
    return new THREE.Vector3(t.x, t.y + 1, t.z);
  }

  // ---------------------------------------------------------------- modes
  setMode(mode: Mode) {
    if (mode === this.mode) return;
    const prev = this.mode;
    this.mode = mode;
    this.hover.visible = false;
    this.resetEditDrag(); // never carry a pending click / box sweep across modes
    // The selection is an edit-mode gadget; drop it when leaving the editor.
    if (mode !== "edit" && this.selection) {
      this.selection = null;
      this.selectionBox.visible = false;
    }
    // Re-sync the orbit buttons to the no-modifier default on entering edit, in
    // case Shift was held/released while we were in another mode.
    if (mode === "edit") this.cameras.orbit.setNavModifiers(false);

    // Leaving play tears down any active game mode (clears its spawns + state)
    // and restores the neutral daytime lighting a mode may have changed.
    if (prev === "play" && mode !== "play") {
      this.modeSystem?.stop();
      this.resetEnvironment();
      this.disposePlayerCharacter();
      this.clearTargeting();
    }

    // Leaving strategy tears down the active strategy mode + simulation.
    if (prev === "strategy" && mode !== "strategy") {
      this.modeSystem?.stop();
      this.strategy.end();
    }

    // Leaving play: close any open conversation, clear NPC proximity, and put
    // away the steed (its capsule handoff is moot once play ends).
    if (mode !== "play") {
      if (this.inConversation) this.endNpcConversation();
      this.nearbyNpcUid = null;
      if (this.mounted) {
        this.mount.setActive(false);
        this.mounted = false;
      }
      this.ridingTrain = false; // leaving play always steps off the train
      this.trainNearby = false;
      // Leaving play steps off any boat: it stays moored wherever it was left.
      if (this.ridingBoat) {
        this.activeBoat?.setActive(false);
        this.activeBoat = null;
        this.ridingBoat = false;
      }
      this.boatNearby = null;
    }

    // Returning to the sandbox (editor) swaps any active battlefield back out
    // for the saved island and brings its townsfolk/wildlife back. Runs AFTER
    // modeSystem.stop() above (which clears the mode's spawns), so the
    // re-seeded entities survive. Mode-driven transitions (-> play/strategy)
    // build their terrain in startMode instead, so they never hit this.
    if (mode === "edit" && this.modeAlteredRealm) {
      this.restoreSandboxVoxels();
      this.reseedRealm();
      this.sceneryGroup.visible = true; // island scenery is back in view
      this.wagon?.setVisible(true);
      this.modeAlteredRealm = false;
    }

    if (mode === "play") {
      this.health = 100;
      this.mana = this.manaMax;
      this.lastPushedMana = this.manaMax;
      this.skillReadyAt.clear();
      this.pendingCasts.length = 0;
      // Round-scoped shooter kit: fresh super meter, grenade off cooldown,
      // double jump refilled, no stale trigger charge.
      this.superEnergy = 0;
      this.lastPushedSuper = 0;
      this.grenadeReadyAt = 0;
      this.airJumps = 1;
      this.cancelCharge();
      this.resetArsenal();
      this.velocity.set(0, 0, 0);
      const eye = this.findSpawn();
      this.playerPos.set(eye.x, eye.y - EYE_FROM_CENTER, eye.z);
      // Start in third-person so the player can see their character animate
      // (first-person hides the body). Press V to cycle to first-person.
      this.cameras.setRig("thirdPerson");
      this.spawnPhysicsPlayer();
      // Lock within the originating user gesture (the Play click).
      this.cameras.requestPointerLock();
    } else if (mode === "strategy") {
      // Top-down RTS/MOBA view: no player body, no pointer lock (setRig releases
      // it since the strategic rig doesn't want lock); pointer drives selection.
      this.cameras.stopCinematic();
      this.physics?.removePlayer();
      this.cameras.setRig("strategic");
      this.strategy.begin();
    } else {
      this.cameras.stopCinematic();
      this.cameras.setRig("orbit");
      this.physics?.removePlayer();
    }
    this.pushState();
  }

  requestLock() {
    if (this.mode === "play") this.cameras.requestPointerLock();
    void this.audio.resume(); // the click that locks also unblocks audio
  }

  /** Toggle the editor free-fly camera (orbit ↔ fly). Edit mode only. */
  toggleFlyCamera() {
    if (this.mode !== "edit") return;
    const id = this.cameras.activeId;
    if (id === "fly") {
      this.cameras.setRig("orbit");
    } else if (id === "orbit") {
      // setRig engages pointer lock; calling from the Y keydown / button click
      // keeps it inside the originating user gesture.
      this.cameras.setRig("fly");
    }
    this.pushState();
  }

  /** Cycle the in-game camera view (first → third → strategic). */
  cycleCamera() {
    if (this.mode !== "play") return;
    const i = PLAY_CAMERAS.indexOf(this.cameras.activeId);
    const next = PLAY_CAMERAS[(i + 1) % PLAY_CAMERAS.length];
    this.cameras.setRig(next);
    this.pushState();
  }

  /** Set the in-game camera view directly. */
  setCameraView(id: CameraRigId) {
    if (this.mode !== "play" || !PLAY_CAMERAS.includes(id)) return;
    this.cameras.setRig(id);
    this.pushState();
  }

  // ---------------------------------------------------------------- boats
  /**
   * Moor the harbor rowboats in open water beside the south-shore docks. Scans
   * the live voxel world (works for both the starter realm and saved worlds):
   * walks south along the harbor axis until the terrain drops below the
   * waterline, then berths each boat at the first genuinely submerged column
   * near its dock. Boats with no water nearby stay hidden.
   */
  private moorBoats() {
    // The boats float on the top face of the voxel sea (block tops sit at
    // cell + 1, matching the player's standing convention).
    const seaTop = TERRAIN.sea + 1;
    if (this.boats.length === 0) {
      this.boats = [new BoatSystem(this.scene, seaTop), new BoatSystem(this.scene, seaTop)];
    }
    const maxY = Math.ceil(BOUND_Y);
    // Locate the south shore the same way the world builder does: walk south
    // along x=8 until the terrain drops below the waterline.
    let shoreZ = -1;
    for (let z = 120; z <= 205; z++) {
      if (this.world.columnTop(8, z, maxY) <= TERRAIN.sea) {
        shoreZ = z - 1;
        break;
      }
    }
    // Candidate berths flank the harbor docks (large dock at x≈8, pier/platform
    // at x≈-2). Each scans further out to sea until the column is truly
    // underwater (seabed at least 2 below the sea surface).
    const berths: { x: number; z0: number; heading: number }[] = [
      { x: 13, z0: shoreZ + 4, heading: -Math.PI / 2 }, // beside the large dock
      { x: -7, z0: shoreZ + 6, heading: -Math.PI / 2 }, // beside the swim platform
    ];
    for (let i = 0; i < this.boats.length; i++) {
      const boat = this.boats[i];
      const b = berths[i];
      let placed = false;
      if (shoreZ >= 0 && b) {
        for (let z = b.z0; z <= b.z0 + 24; z++) {
          if (this.world.surfaceTop(b.x, z, maxY) + 2 <= TERRAIN.sea) {
            boat.moor(b.x + 0.5, z + 2.5, b.heading);
            placed = true;
            break;
          }
        }
      }
      if (!placed) boat.hide();
    }
  }

  /** Board the nearest moored boat (play-mode vehicle, mirrors the train). */
  private boardBoat(boat: BoatSystem) {
    if (this.mode !== "play" || this.ridingBoat || this.mounted || this.ridingTrain) return;
    this.physics?.removePlayer(); // capsule handoff out
    this.activeBoat = boat;
    this.ridingBoat = true;
    this.boatNearby = null;
    boat.setActive(true);
    // Reuse the orbit rig as a follow cam parked behind + above the boat.
    this.cameras.setRig("orbit", { instant: true });
    const controls = this.cameras.orbit.controls;
    controls.target.copy(boat.position);
    this.cameras.camera.position.set(boat.position.x, boat.position.y + 6, boat.position.z + 13);
    controls.update();
    this.pushState();
  }

  /** Step off the boat onto the nearest dry ground; it stays moored here. */
  private exitBoatRide() {
    if (!this.ridingBoat) return;
    const boat = this.activeBoat;
    this.ridingBoat = false;
    this.activeBoat = null;
    if (boat) {
      boat.setActive(false); // remains visible + boardable where it was left
      const bx = Math.round(boat.position.x);
      const bz = Math.round(boat.position.z);
      const dry = this.world.nearestDry(bx, bz, 24);
      const gy = this.mountGround(dry.x, dry.z);
      this.playerPos.set(dry.x, gy + PLAYER_HEIGHT / 2, dry.z);
    }
    this.velocity.set(0, 0, 0);
    this.cameras.setRig("thirdPerson");
    this.spawnPhysicsPlayer();
    this.cameras.requestPointerLock();
    this.pushState();
  }

  /** Sailing: drive the boat, slave the player to it, follow with the cam. */
  private updateBoatRide(dt: number) {
    const boat = this.activeBoat;
    if (!boat) return;
    boat.update(dt, this.keys);
    this.playerPos.set(boat.position.x, boat.position.y + PLAYER_HEIGHT / 2, boat.position.z);
    this.velocity.set(0, 0, 0);
    const target = boat.position;
    const controls = this.cameras.orbit.controls;
    const t = controls.target;
    const cam = this.cameras.camera;
    cam.position.x += target.x - t.x;
    cam.position.y += target.y - t.y;
    cam.position.z += target.z - t.z;
    t.copy(target);
    controls.update();
  }

  // ------------------------------------------------------------------- mounts
  /** Ground-top world Y at a cell (top face of the highest dry voxel). */
  private mountGround = (x: number, z: number): number =>
    this.world.surfaceTop(x, z, Math.ceil(BOUND_Y)) + 1;

  /** Toggle riding the steed (only meaningful in play mode). */
  toggleMount(): boolean {
    if (this.mode !== "play") return this.mounted;
    return this.mounted ? this.dismount() : this.mountUp();
  }

  /** Suspend the player capsule and start riding a steed spawned alongside. */
  private mountUp(): boolean {
    if (this.mode !== "play" || this.mounted) return this.mounted;
    // Spawn the steed on dry ground next to the player.
    const px = Math.round(this.playerPos.x);
    const pz = Math.round(this.playerPos.z);
    const dry = this.world.nearestDry(px + 2, pz, 8);
    const gy = this.mountGround(dry.x, dry.z);
    const spawn = new THREE.Vector3(dry.x, gy, dry.z);

    this.physics?.removePlayer(); // capsule handoff out
    this.mount.setActive(true, spawn, this.mountGround);
    this.mounted = true;

    // Reuse the orbit rig as a follow cam parked behind + above the steed
    // (mirrors boat mode; releases pointer lock).
    this.cameras.stopCinematic();
    this.cameras.setRig("orbit", { instant: true });
    const controls = this.cameras.orbit.controls;
    const anchor = this.mount.riderAnchor();
    controls.target.copy(anchor);
    this.cameras.camera.position.set(anchor.x, anchor.y + 4, anchor.z + 9);
    controls.update();
    this.pushState();
    return true;
  }

  /** Dismount: restore the player capsule on dry ground beside the steed. */
  private dismount(): boolean {
    if (!this.mounted) return false;
    const mp = this.mount.position;
    const dry = this.world.nearestDry(Math.round(mp.x), Math.round(mp.z), 8);
    const gy = this.mountGround(dry.x, dry.z);
    // Place the capsule centre so its feet rest on the ground top.
    this.playerPos.set(dry.x, gy + PLAYER_HEIGHT / 2, dry.z);
    this.velocity.set(0, 0, 0);
    this.onGround = true;

    this.mount.setActive(false);
    this.mounted = false;

    // Restore the play follow rig + capsule. setRig("thirdPerson") is invoked
    // from a user gesture (key/button) so the pointer-lock request is allowed.
    this.cameras.setRig("thirdPerson");
    this.spawnPhysicsPlayer();
    this.cameras.requestPointerLock();
    this.pushState();
    return true;
  }

  /** Drive the steed + trail it with the orbit follow cam (mirrors updateBoat).
   *  The rider (player avatar) is slaved to the saddle so it rides along. */
  private updateMount(dt: number) {
    this.mount.update(dt, this.keys, this.mountGround);
    const anchor = this.mount.riderAnchor();
    // Slave the player position to the saddle so the third-person avatar +
    // any followers/AI that track the player read a sensible point.
    this.playerPos.copy(anchor).add(new THREE.Vector3(0, PLAYER_HEIGHT / 2, 0));
    this.velocity.set(0, 0, 0);

    const controls = this.cameras.orbit.controls;
    const t = controls.target;
    const cam = this.cameras.camera;
    cam.position.x += anchor.x - t.x;
    cam.position.y += anchor.y - t.y;
    cam.position.z += anchor.z - t.z;
    t.copy(anchor);
    controls.update();
  }

  // ------------------------------------------------------------------- train
  /** Play-mode "use" key (E): step off/onto the train or a boat, else talk. */
  private useKey() {
    if (this.ridingTrain) {
      this.exitTrain();
      return;
    }
    if (this.ridingBoat) {
      this.exitBoatRide();
      return;
    }
    if (!this.mounted && this.train?.canBoard(this.playerPos)) {
      this.boardTrain();
      return;
    }
    if (!this.mounted && this.boatNearby) {
      this.boardBoat(this.boatNearby);
      return;
    }
    // Wagon: E drops the tow anywhere; near a parked wagon it hitches up.
    if (this.wagon?.hitched) {
      this.wagon.unhitch();
      this.pushState();
      return;
    }
    if (!this.mounted && this.wagon && this.wagonNearby) {
      this.wagon.hitch();
      this.pushState();
      return;
    }
    this.talkToNearestNpc();
  }

  /** Suspend the player capsule and climb aboard the parked train. */
  private boardTrain(): boolean {
    if (this.mode !== "play" || this.ridingTrain || !this.train) return false;
    this.physics?.removePlayer(); // capsule handoff out (mirrors mountUp)
    this.ridingTrain = true;
    this.trainNearby = false;

    // Reuse the orbit rig as a follow cam parked behind + above the cab.
    this.cameras.stopCinematic();
    this.cameras.setRig("orbit", { instant: true });
    const controls = this.cameras.orbit.controls;
    const anchor = this.train.riderAnchor();
    controls.target.copy(anchor);
    this.cameras.camera.position.set(anchor.x, anchor.y + 5, anchor.z + 11);
    controls.update();
    this.pushState();
    return true;
  }

  /** Step off the train onto dry ground beside it (mirrors dismount). */
  private exitTrain(): boolean {
    if (!this.ridingTrain) return false;
    this.ridingTrain = false;
    if (this.train) {
      const tp = this.train.position;
      const dry = this.world.nearestDry(Math.round(tp.x), Math.round(tp.z), 10);
      const gy = this.mountGround(dry.x, dry.z);
      this.playerPos.set(dry.x, gy + PLAYER_HEIGHT / 2, dry.z);
    }
    this.velocity.set(0, 0, 0);
    this.onGround = true;

    // Restore the play follow rig + capsule (user-gesture context: the E key).
    this.cameras.setRig("thirdPerson");
    this.spawnPhysicsPlayer();
    this.cameras.requestPointerLock();
    this.pushState();
    return true;
  }

  /** Slave the player + orbit follow cam to the moving cab (mirrors updateMount). */
  private updateTrainRide() {
    if (!this.train) return;
    const anchor = this.train.riderAnchor();
    this.playerPos.copy(anchor).add(new THREE.Vector3(0, PLAYER_HEIGHT / 2, 0));
    this.velocity.set(0, 0, 0);

    const controls = this.cameras.orbit.controls;
    const t = controls.target;
    const cam = this.cameras.camera;
    cam.position.x += anchor.x - t.x;
    cam.position.y += anchor.y - t.y;
    cam.position.z += anchor.z - t.z;
    t.copy(anchor);
    controls.update();
  }

  private findSpawn(): THREE.Vector3 {
    // Bespoke battlefields dictate their own spawn; otherwise land on the plaza.
    const sx = this.modeSpawn?.x ?? 0;
    const sz = this.modeSpawn?.z ?? 0;
    const top = this.world.columnTop(sx, sz, 64);
    return new THREE.Vector3(sx + 0.5, (top < 0 ? 0 : top + 1) + PLAYER_EYE, sz + 0.5);
  }

  private shoot() {
    if (this.weapon.melee) return; // melee weapons swing (see meleeAttack)
    if (!this.cameras.isPointerLocked || this.reloading) return;
    if (this.mag[this.weaponIdx] <= 0) {
      if (this.autoReload) this.startReload();
      return;
    }
    const worldRay = this.physics
      ? (o: THREE.Vector3, d: THREE.Vector3, far: number) => this.physics!.castRay(o, d, far)
      : undefined;
    // Bullets leave the gun's muzzle tip (first-person viewmodel) when shown;
    // localToWorld maps the muzzle from camera-local space to a world point.
    const muzzleLocal = new THREE.Vector3();
    const muzzle = this.viewModel.getMuzzleLocal(muzzleLocal)
      ? this.cameras.camera.localToWorld(muzzleLocal)
      : undefined;
    // Third-person fires from the player's eye-line (not the boom camera that
    // floats behind/above the avatar), so a wall between the player and target
    // blocks the shot — no shooting around corners. Aim direction stays
    // camera-forward, so the centre crosshair remains truthful.
    const origin =
      this.cameras.activeId === "thirdPerson"
        ? this._shotOrigin.set(
            this.playerPos.x,
            this.playerPos.y + EYE_FROM_CENTER,
            this.playerPos.z,
          )
        : undefined;
    const result = this.combat.shoot(
      this.cameras.camera,
      this.world,
      this.creatures.hittables(),
      worldRay,
      { spreadRad: this.currentSpreadRad(), muzzle, origin },
    );
    if (!result.fired) return;
    this.mag[this.weaponIdx]--;
    const w = this.weapon;
    this.cameras.look.addRecoil(
      w.recoilPitch ?? 0,
      (Math.random() * 2 - 1) * (w.recoilYaw ?? 0),
      w.recoilRecover,
    );
    if (result.hit) this.hitTick++;
    if (result.killed) this.score += 100;
    this.gainSuper(result.hit, result.killed);
    if (this.mag[this.weaponIdx] <= 0 && this.autoReload) this.startReload();
    this.playerAttack();
    this.viewModel.onFire(); // kick the first-person held-item back/up
    this.pushState();
  }

  /** Begin a melee swing (or buffer the next combo step). Plays the attack clip;
   *  the first-person feedback is the directional swing animation driven by the
   *  MeleeSystem swing state (no viewmodel recoil kick — it would fight the
   *  windup pull-back). The actual arc hit lands later when the MeleeSystem
   *  opens the active window (resolved in the play loop). */
  private meleeAttack(): void {
    if (!this.cameras.isPointerLocked) return;
    if (this.melee.requestAttack()) {
      // Pass the swing direction so the avatar plays a matching directional
      // attack variant when the rig has one (viewmodel already sweeps this way).
      this.playerAttack(this.melee.swingState()?.dir);
    }
  }

  /** Dodge-roll: a short i-frame dash in the input direction (or a backstep when
   *  standing still), spent from melee stamina. The dash is applied by
   *  applyDodgeToWish inside the movers; i-frames are read in the play loop. */
  private tryDodge(): void {
    if (this.mode !== "play" || !this.cameras.isPointerLocked) return;
    if (performance.now() < this.dodgeUntil) return; // already mid-dodge
    if (!this.melee.requestDodge()) return; // not enough stamina
    const f = this.cameras.camera.getWorldDirection(new THREE.Vector3());
    f.y = 0;
    if (f.lengthSq() < 1e-6) f.set(0, 0, 1);
    f.normalize();
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const dir = new THREE.Vector3();
    if (this.keys.has("KeyW")) dir.add(f);
    if (this.keys.has("KeyS")) dir.sub(f);
    if (this.keys.has("KeyD")) dir.add(r);
    if (this.keys.has("KeyA")) dir.sub(r);
    if (dir.lengthSq() < 1e-6) dir.copy(f).multiplyScalar(-1); // backstep
    dir.y = 0;
    dir.normalize();
    this.dodgeDir.copy(dir);
    this.dodgeUntil = performance.now() + DODGE_MS;
    this.viewModel.onFire();
    this.pushState();
  }

  /** Inject the active dodge dash into a movement wish vector. Called by BOTH
   *  the physics mover (stepPlayer) and the pre-physics fallback. */
  private applyDodgeToWish(wish: THREE.Vector3): void {
    if (performance.now() >= this.dodgeUntil) return;
    wish.x += this.dodgeDir.x * DODGE_SPEED;
    wish.z += this.dodgeDir.z * DODGE_SPEED;
  }

  // ------------------------------------------------------------- FPS arsenal
  private get weapon(): WeaponDef {
    return this.arsenal[this.weaponIdx];
  }

  /** Reset the loadout to full magazines + reserves and select the first weapon. */
  private resetArsenal(): void {
    this.mag = this.arsenal.map((w) => w.magazine ?? 30);
    this.reserve = this.arsenal.map((w) => w.reserve ?? 0);
    this.weaponIdx = 0;
    this.lastWeaponIdx = 0;
    this.reloading = false;
    this.aiming = false;
    this.firing = false;
    this.stance = "combat";
    this.harvesting = false;
    this.fovCurrent = this.baseFov;
    this.combat.setWeapon(this.weapon);
    this.cameras.look.setRecoilRecover(this.weapon.recoilRecover);
    this.melee.setProfile(this.weapon.melee ?? null);
    // Keep the avatar's locomotion clip set in sync — resetArsenal can run while
    // the avatar is live (e.g. restartMode mid-play), so a stale pistol/default
    // set would otherwise persist until the next manual weapon switch.
    this.applyPlayerWeaponAnimSet();
  }

  /** Normalized horizontal movement factor (0 stopped … 1 at full run),
   *  derived from the ACTUAL velocity rather than key state — so spread doesn't
   *  bloom when you press into a wall and stay put, and it eases in/out with the
   *  real ramp of acceleration/deceleration. */
  private moveFactor(): number {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    return THREE.MathUtils.clamp(speed / MOVE_SPEED, 0, 1);
  }

  /** Current bullet-spread cone half-angle (radians) for the active weapon. */
  private currentSpreadRad(): number {
    const w = this.weapon;
    // Movement bloom scales with real speed, not a binary key check.
    let deg = (w.spreadDeg ?? 0) + (w.moveSpreadDeg ?? 0) * this.moveFactor();
    if (this.aiming) deg *= w.adsSpreadMul ?? 0.3;
    return THREE.MathUtils.degToRad(deg);
  }

  /** Begin a timed reload (no-op if full, no reserve, or already reloading). */
  private startReload(): void {
    if (this.mode !== "play" || this.reloading) return;
    const w = this.weapon;
    const cap = w.magazine ?? 30;
    if (this.mag[this.weaponIdx] >= cap) return;
    if (this.reserve[this.weaponIdx] <= 0) return;
    this.reloading = true;
    this.reloadEndsAt = performance.now() + (w.reloadMs ?? 1200);
    this.cancelCharge(); // reloading drops any half-held fusion charge
    this.pushState();
  }

  /** Complete a reload once its timer elapses (called each play frame). */
  private updateReload(): void {
    if (!this.reloading) return;
    if (performance.now() < this.reloadEndsAt) return;
    const i = this.weaponIdx;
    const cap = this.weapon.magazine ?? 30;
    const need = cap - this.mag[i];
    const take = Math.min(need, this.reserve[i]);
    this.mag[i] += take;
    this.reserve[i] -= take;
    this.reloading = false;
    this.pushState();
  }

  /** Switch to weapon `idx` (clamped), cancelling reload/aim/fire. */
  private switchWeapon(idx: number): void {
    if (this.mode !== "play") return;
    if (idx < 0 || idx >= this.arsenal.length || idx === this.weaponIdx) return;
    this.lastWeaponIdx = this.weaponIdx;
    this.weaponIdx = idx;
    this.reloading = false;
    this.aiming = false;
    this.firing = false;
    this.cancelCharge(); // a charge never transfers to the next weapon
    this.combat.setWeapon(this.weapon);
    this.cameras.look.setRecoilRecover(this.weapon.recoilRecover);
    this.melee.setProfile(this.weapon.melee ?? null);
    // Swap the avatar's held weapon mesh + locomotion clip set to match.
    this.applyPlayerWeaponAnimSet();
    this.ensurePlayerWeapon();
    this.pushState();
  }

  /** Toggle play-mode stance between combat (weapons) and harvest (mining). */
  private toggleStance(): void {
    if (this.mode !== "play") return;
    this.stance = this.stance === "combat" ? "harvest" : "combat";
    // Leaving either stance cancels its held-trigger action cleanly.
    this.firing = false;
    this.harvesting = false;
    this.aiming = false;
    this.pushState();
  }

  /** Reach (blocks) of a harvest-stance mining swing. */
  private static readonly HARVEST_REACH = 6;
  /** Seconds between held-LMB harvest swings. */
  private static readonly HARVEST_SWING_S = 0.28;

  /**
   * Harvest stance: mine the single block under the crosshair (center-screen
   * ray, short reach). Reuses the Mine tool so drops route into the inventory
   * through the same `onHarvest` → rpg pickup path as edit-mode mining.
   */
  private harvestMineOnce(): void {
    this.harvestCooldown = Engine.HARVEST_SWING_S;
    this.raycaster.setFromCamera(CENTER_POINTER, this.cameras.camera);
    const hits = this.raycaster.intersectObjects([...this.world.pickables], false);
    const hit = hits[0];
    if (!hit || hit.distance > Engine.HARVEST_REACH) return;
    const n = (hit.face?.normal ?? new THREE.Vector3(0, 1, 0)).clone();
    const p = hit.point.clone().add(n.clone().multiplyScalar(-0.5));
    const remove = new THREE.Vector3(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
    const tool = this.tools.get("remove");
    if (!tool) return;
    tool.apply(
      this.world,
      { place: remove.clone().add(n), remove, normal: n },
      {
        color: this.color,
        brush: 1, // harvest always mines a single block regardless of edit brush
        effects: this.effects,
        itemEffects: this.itemEffects,
        onPickColor: () => {},
        onHarvest: (itemId, qty) => this.rpgSink?.({ type: "pickup", itemId, qty }),
      },
    );
    this.world.flush();
    this.pushState();
  }

  // --- FPS option setters (driven from the settings menu via Studio) ---
  setLookSensitivity(scale: number): void {
    this.cameras.look.sensScale = Math.max(0.05, scale);
  }
  setAdsSensitivity(mul: number): void {
    this.cameras.look.adsSensMul = THREE.MathUtils.clamp(mul, 0.05, 1.5);
  }
  setInvertY(on: boolean): void {
    this.cameras.look.invertY = on;
  }
  setBaseFov(fov: number): void {
    this.baseFov = THREE.MathUtils.clamp(fov, 50, 110);
  }
  setAdsToggle(on: boolean): void {
    this.adsToggle = on;
    if (!on) this.aiming = false;
  }
  setAutoReload(on: boolean): void {
    this.autoReload = on;
  }
  // --- Over-the-shoulder third-person tuning (driven from settings/hotkey) ---
  setThirdPersonDistance(units: number): void {
    this.cameras.thirdPerson.setDistance(units);
  }
  setThirdPersonShoulder(offset: number): void {
    this.cameras.thirdPerson.setShoulder(offset);
  }
  setThirdPersonShoulderSide(left: boolean): void {
    this.cameras.thirdPerson.setShoulderSide(left);
  }
  setThirdPersonSwapSeconds(seconds: number): void {
    this.cameras.thirdPerson.setSwapSeconds(seconds);
  }
  /** Manually trigger a reload (e.g. from a HUD button). */
  reloadWeapon(): void {
    this.startReload();
  }
  /** Select a weapon by index (e.g. from the HUD weapon switcher). */
  selectWeapon(idx: number): void {
    this.switchWeapon(idx);
  }

  // ------------------------------------------------- focus / lock-on targeting
  /** Toggle a hard lock on the currently focused enemy (KeyF / HUD button). */
  toggleLockOn(): void {
    if (this.mode !== "play") return;
    this.targeting.toggleLock();
    this.pushState();
  }

  /** Lazily build the billboarded focus ring shown over the current target. */
  private ensureTargetReticle(): THREE.Mesh {
    if (!this.targetReticle) {
      const g = new THREE.RingGeometry(0.5, 0.62, 24);
      const m = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.35,
        depthTest: false,
        side: THREE.DoubleSide,
      });
      this.targetReticle = new THREE.Mesh(g, m);
      this.targetReticle.renderOrder = 999;
      this.targetReticle.visible = false;
      this.scene.add(this.targetReticle);
    }
    return this.targetReticle;
  }

  /** Per-play-frame targeting: re-evaluate focus, steer the camera while hard-
   *  locked, place the focus ring, and push a HUD update when the target plate
   *  actually changes. Guns are NOT aim-assisted — only the melee strike arc
   *  and the explicit hard lock use the focus (see the strike resolution). */
  private updateTargeting(dt: number): void {
    const origin = this.cameras.camera.getWorldPosition(this._targetOrigin);
    const forward = this.cameras.camera.getWorldDirection(this._targetForward);
    this.targeting.update(origin, forward, this.creatures.targetables());
    const snap = this.targeting.current();

    // Hard lock: magnetize the look toward the target (blended, not seized).
    if (snap?.hard && this.cameras.isPointerLocked) {
      const dir = snap.aimPoint.clone().sub(origin);
      this.cameras.look.steerTowards(dir, dt);
    }

    // Focus ring in the 3D scene (billboard, distance-scaled).
    const ring = this.ensureTargetReticle();
    if (snap) {
      ring.visible = true;
      ring.position.copy(snap.aimPoint);
      ring.quaternion.copy(this.cameras.camera.quaternion);
      const s = THREE.MathUtils.clamp(snap.dist * 0.06, 0.7, 2.2);
      ring.scale.setScalar(s);
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.color.setHex(snap.hard ? 0xff5544 : 0xffffff);
      mat.opacity = snap.hard ? 0.9 : 0.35;
    } else {
      ring.visible = false;
    }

    // HUD plate: only push React state when the visible signature changes.
    const sig = snap
      ? `${snap.name}|${snap.hard ? 1 : 0}|${Math.round(snap.hp01 * 20)}`
      : "";
    if (sig !== this.lastTargetSig) {
      this.lastTargetSig = sig;
      this.pushState();
    }
  }

  /** Drop all targeting state + hide the ring (mode exits, respawns). */
  private clearTargeting(): void {
    this.targeting.clear();
    this.lastTargetSig = "";
    if (this.targetReticle) this.targetReticle.visible = false;
  }

  private readonly _targetOrigin = new THREE.Vector3();
  private readonly _targetForward = new THREE.Vector3();

  // ----------------------------------------------- player character (avatar)
  /** Create the rigged player avatar lazily on entering play (idempotent). */
  private ensurePlayerCharacter(): void {
    if (this.playerChar) return;
    const def = PLAYER_CHARACTERS[this.playerCharacterId];
    const url = namedModelUrl(def.model);
    if (!url) return; // asset unavailable — play continues without an avatar
    this.playerChar = this.animation.create({
      url,
      fitHeight: PLAYER_HEIGHT,
      yawOffset: def.yawOffset ?? 0,
      clips: def.clips,
      retarget: def.pistolBoneMap
        ? { url: PISTOL_DONOR_URL, boneByLimb: def.pistolBoneMap, prefix: "pistol_" }
        : undefined,
    });
    this.scene.add(this.playerChar.group);
    this.playerDead = false;
    this.playerAnimLockUntil = 0;
    this.playerWeaponUrl = null;
    this.playerChar.play("idle");
    this.applyPlayerWeaponAnimSet();
    this.ensurePlayerWeapon();
  }

  /** Select the avatar's locomotion clip set for the equipped weapon: the
   *  retargeted pistol set while a Pistol is held (if this rig has a bone map),
   *  otherwise the rig's default (rifle/melee) set. Also toggles the directional
   *  strafe driver, since the pistol set is single-direction. Safe before the
   *  rig loads — setClips applies once it's ready. */
  private applyPlayerWeaponAnimSet(): void {
    const char = this.playerChar;
    if (!char) return;
    const def = PLAYER_CHARACTERS[this.playerCharacterId];
    const usePistol = this.weapon.name === "Pistol" && def.pistolBoneMap !== undefined;
    if (usePistol === this.pistolAnimActive && char.ready) return;
    this.pistolAnimActive = usePistol;
    char.setClips(usePistol ? PISTOL_CLIPS : def.clips);
  }

  /** Attach the current weapon's hand mesh to the rig's right-hand bone. The
   *  clone is owned by AssetManager (released, never disposed). Retries naturally
   *  on later frames because attach() no-ops until the bone/model is ready. */
  private ensurePlayerWeapon(): void {
    const char = this.playerChar;
    if (!char || this.playerWeaponLoading) return;
    const url = weaponModelUrlFor(this.weapon);
    if (url === this.playerWeaponUrl) return;
    this.playerWeaponLoading = true;
    void this.assets
      .loadModel(url)
      .then((mesh) => {
        // Bail if play ended or the weapon changed again mid-load.
        if (this.playerChar !== char || weaponModelUrlFor(this.weapon) !== url) {
          this.assets.release(mesh);
          return;
        }
        // attach() no-ops (returns false) until the rig + hand bone are loaded.
        // Only commit the mesh on success, leaving playerWeaponUrl null so the
        // per-frame retry in updatePlayerCharacter tries again — otherwise the
        // player can end up holding nothing despite a successful model load.
        const handBone = PLAYER_CHARACTERS[this.playerCharacterId].handBone;
        const attach = this.weapon.attach ?? PLAYER_GUN_ATTACH;
        if (!char.attach(mesh, handBone, attach)) {
          this.assets.release(mesh);
          return;
        }
        if (this.playerWeaponMesh) this.assets.release(this.playerWeaponMesh);
        this.playerWeaponMesh = mesh;
        this.playerWeaponUrl = url;
      })
      .catch(() => {
        /* missing gun mesh is non-fatal — the rig just holds nothing */
      })
      .finally(() => {
        this.playerWeaponLoading = false;
      });
  }

  /** Select the player's headgear (driven by the equipment UI's head slot).
   *  `"helmet"` is the procedural gold voxel helm; the hat kinds are lazy-loaded
   *  GLBs from the equip-model catalog. The per-frame retry in
   *  updatePlayerCharacter handles attaching once the rig is ready. */
  setHeadgear(kind: PlayerHeadgear | null): void {
    if (this.headgear === kind) return;
    this.headgear = kind;
    this.detachPlayerHeadgear();
  }

  /** Attach the selected headgear to the head bone. No-ops (and retries next
   *  frame) until the rig + head bone are loaded; GLB hats also no-op while
   *  their model is in flight. */
  private ensurePlayerHeadgear(): void {
    const char = this.playerChar;
    if (!char) return;
    const kind = this.headgear;
    if (!kind) {
      if (this.helmetAttached) this.detachPlayerHeadgear();
      return;
    }
    if (this.helmetAttached || this.headgearLoading) return;
    const headBone = PLAYER_CHARACTERS[this.playerCharacterId].headBone;
    if (kind === "helmet") {
      if (!this.playerHelmet) this.playerHelmet = buildVoxelHelmet();
      if (char.attach(this.playerHelmet.object, headBone, PLAYER_HELMET_ATTACH)) {
        this.helmetAttached = true;
      }
      return;
    }
    // GLB hat: load (AssetManager caches, so retries are cheap) then attach.
    // Only commit on a successful attach — a failed attach (rig not ready yet)
    // releases the clone and retries next frame, mirroring ensurePlayerWeapon.
    const url = equipModelUrl(kind);
    if (!url) return;
    this.headgearLoading = true;
    void this.assets
      .loadModel(url)
      .then((mesh) => {
        if (this.playerChar !== char || this.headgear !== kind || this.helmetAttached) {
          this.assets.release(mesh);
          return;
        }
        if (char.attach(mesh, headBone, PLAYER_HAT_ATTACH)) {
          this.playerHatMesh = mesh;
          this.helmetAttached = true;
        } else {
          this.assets.release(mesh);
        }
      })
      .catch(() => {
        /* missing hat mesh is non-fatal — the head just stays bare */
      })
      .finally(() => {
        this.headgearLoading = false;
      });
  }

  /** Remove + dispose/release the headgear (change / char swap / teardown). */
  private detachPlayerHeadgear(): void {
    if (this.playerChar && this.helmetAttached) {
      const headBone = PLAYER_CHARACTERS[this.playerCharacterId].headBone;
      this.playerChar.detachAttachment(headBone);
    }
    this.helmetAttached = false;
    if (this.playerHelmet) {
      this.playerHelmet.dispose();
      this.playerHelmet = null;
    }
    if (this.playerHatMesh) {
      this.assets.release(this.playerHatMesh);
      this.playerHatMesh = null;
    }
  }

  /** Toggle the player's back item (wings; driven by the equipment UI's "back"
   *  slot). The skinned GLB is lazy-loaded, skeleton-cloned, and attached to
   *  the rig's upper-spine bone; its own flap clip loops on a private mixer. */
  setBackItem(on: boolean): void {
    this.backItemOn = on;
    if (!on) this.detachPlayerWings();
  }

  /** Lazy-load + attach the wings. No-ops until the avatar exists; retried each
   *  frame from updatePlayerCharacter (mirrors the helmet's retry pattern). */
  private ensurePlayerWings(): void {
    const char = this.playerChar;
    if (!char) return;
    if (!this.backItemOn) {
      if (this.wingsAttached) this.detachPlayerWings();
      return;
    }
    if (this.wingsAttached || this.wingsLoading) return;
    if (!this.playerWings) {
      const url = equipModelUrl("wings");
      if (!url) return;
      this.wingsLoading = true;
      void this.assets
        .loadGltf(url)
        .then(({ scene, animations }) => {
          if (this.disposed || !this.backItemOn || this.playerWings) return;
          // The wings GLB is SKINNED (flap bones) and loadGltf returns the
          // shared cached source — skeleton-clone it, never parent it directly.
          const inst = skeletonClone(scene);
          this.playerWings = inst;
          if (animations.length > 0) {
            this.wingsMixer = new THREE.AnimationMixer(inst);
            const clip =
              animations.find((c) => /stand|idle/i.test(c.name)) ?? animations[0];
            this.wingsMixer.clipAction(clip).play();
          }
        })
        .catch(() => {
          /* missing wings GLB is non-fatal — the back just stays bare */
        })
        .finally(() => {
          this.wingsLoading = false;
        });
      return;
    }
    const backBone = PLAYER_CHARACTERS[this.playerCharacterId].backBone;
    if (char.attach(this.playerWings, backBone, PLAYER_WINGS_ATTACH)) {
      this.wingsAttached = true;
    }
  }

  /** Remove the wings (toggle off / character swap / teardown). The instance is
   *  a SkeletonUtils clone sharing AssetManager's cached geometry + materials —
   *  detach and drop the reference, never dispose. */
  private detachPlayerWings(): void {
    if (this.playerChar && this.wingsAttached) {
      const backBone = PLAYER_CHARACTERS[this.playerCharacterId].backBone;
      this.playerChar.detachAttachment(backBone);
    }
    this.wingsAttached = false;
    if (this.wingsMixer) {
      this.wingsMixer.stopAllAction();
      this.wingsMixer = null;
    }
    this.playerWings = null;
  }

  /** Toggle the Paladin armour overlay on the avatar (equipment UI / AI op).
   *  The armour is a lazy ~26MB GLB attached to the avatar's ROOT group, so it
   *  follows the body's position + facing but NOT individual limbs — it is a
   *  cosmetic over-suit, not a re-skin of the rig (a documented limitation). */
  setArmorEquipped(on: boolean): void {
    this.armorEquipped = on;
    if (on) this.ensureArmor();
    else this.detachArmor();
  }
  isArmorEquipped(): boolean {
    return this.armorEquipped;
  }

  /** Lazy-load + attach the Paladin armour to the avatar root. No-ops until the
   *  avatar exists; retried each frame from updatePlayerCharacter. The clone is
   *  owned by AssetManager (released on detach, never disposed here). */
  private ensureArmor(): void {
    if (!this.armorEquipped || this.armorMesh || this.armorLoading) return;
    if (!this.playerChar) return;
    const url = equipModelUrl("paladinArmor");
    if (!url) return;
    this.armorLoading = true;
    void this.assets
      .loadModel(url)
      .then((mesh) => {
        const c = this.playerChar;
        if (!this.armorEquipped || this.armorMesh || !c) {
          this.assets.release(mesh);
          return;
        }
        // Scale to the player's height, feet at the group origin, centered XZ so
        // the suit sits on the avatar regardless of the GLB's source transform.
        const box = new THREE.Box3().setFromObject(mesh);
        const size = box.getSize(new THREE.Vector3());
        mesh.scale.setScalar(PLAYER_HEIGHT / Math.max(0.001, size.y));
        const fit = new THREE.Box3().setFromObject(mesh);
        const center = fit.getCenter(new THREE.Vector3());
        mesh.position.x -= center.x;
        mesh.position.z -= center.z;
        mesh.position.y -= fit.min.y;
        c.group.add(mesh);
        this.armorMesh = mesh;
      })
      .catch(() => {
        /* missing armour GLB is non-fatal — the avatar just wears nothing */
      })
      .finally(() => {
        this.armorLoading = false;
      });
  }

  /** Detach + release the armour overlay (toggle off / avatar teardown). */
  private detachArmor(): void {
    if (this.armorMesh) {
      this.armorMesh.removeFromParent();
      this.assets.release(this.armorMesh);
      this.armorMesh = null;
    }
  }

  /** Drive the avatar each play frame: place at the player's feet, face the
   *  camera heading, hide in first person, and pick a bounded anim state. */
  private updatePlayerCharacter(): void {
    this.ensurePlayerCharacter();
    const char = this.playerChar;
    if (!char) return;

    // Hidden in first person (the camera sits inside the head); shown otherwise.
    char.group.visible = this.cameras.activeId !== "firstPerson";

    // Feet sit half the capsule height below the shared capsule CENTER.
    char.group.position.set(
      this.playerPos.x,
      this.playerPos.y - PLAYER_HEIGHT / 2,
      this.playerPos.z,
    );
    const speedSq = this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z;
    const moving = speedSq > 0.5;
    // The retargeted pistol set is single-direction, so suppress the rifle
    // 8-way strafe driver while it is active.
    const directional =
      (PLAYER_CHARACTERS[this.playerCharacterId].directional ?? false) &&
      !this.pistolAnimActive;
    // Facing. NOTE: the per-rig yawOffset is already baked into the model root by
    // AnimationSystem, so the group yaw is the pure WORLD heading (adding
    // yawOffset here would double-apply it).
    //  - Directional rigs (full 8-way strafe set): face the camera/aim heading so
    //    the directional clips encode the actual strafe — a proper shooter read.
    //  - Other rigs (single forward-run clip): turn to face the MOVEMENT direction
    //    when moving so the forward run never slides sideways; idle/first-person
    //    fall back to the camera heading.
    if (directional || !moving || this.cameras.activeId !== "thirdPerson") {
      this.cameras.camera.getWorldDirection(this.tmpVec);
      char.group.rotation.y = Math.atan2(this.tmpVec.x, this.tmpVec.z);
    } else {
      const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
      char.group.rotation.y = this.lerpAngle(char.group.rotation.y, targetYaw, 0.25);
    }

    // Retry deferred attaches (model/bone may not have been ready yet).
    if (this.playerWeaponUrl === null) this.ensurePlayerWeapon();
    this.ensurePlayerHeadgear();
    this.ensurePlayerWings();
    this.ensureArmor();

    if (!char.ready) return;
    // Bounded driver: death latches > one-shot lock holds > locomotion.
    if (this.playerDead) return;
    if (this.health <= 0) {
      this.playerDead = true;
      this.playerAnimLockUntil = 0;
      char.play("die", { loop: false, clampWhenFinished: true });
      return;
    }
    if (performance.now() < this.playerAnimLockUntil) return;
    if (directional) {
      if (!moving) {
        char.play("idle");
        return;
      }
      // Pick an 8-way strafe clip from the movement direction RELATIVE to the
      // avatar's aim (camera) facing. forward = aim heading, right = forward × up
      // (-fz, +fx). atan2(right, forward) → 45° sectors clockwise from forward.
      this.cameras.camera.getWorldDirection(this.tmpVec);
      const flen = Math.hypot(this.tmpVec.x, this.tmpVec.z) || 1;
      const nfx = this.tmpVec.x / flen;
      const nfz = this.tmpVec.z / flen;
      const fwd = this.velocity.x * nfx + this.velocity.z * nfz;
      const rgt = this.velocity.z * nfx - this.velocity.x * nfz;
      const sector = Math.atan2(rgt, fwd) / (Math.PI / 4);
      const idx = ((Math.round(sector) % 8) + 8) % 8;
      // playClip is a no-op (returns 0) if the clip is absent — fall back to run.
      if (char.playClip(PLAYER_RIFLE_DIR_CLIPS[idx]) <= 0) char.play("run");
      return;
    }
    // Non-directional rigs: a true speed-driven 1D blend across idle/walk/run
    // (weighted simultaneous clips) so walk↔run is a continuum rather than a
    // threshold flip, and the stride playback rate tracks ground speed so the
    // feet stop sliding. `walkSpeed` = half the single MOVE_SPEED, `runSpeed` =
    // full MOVE_SPEED.
    const speed = Math.sqrt(speedSq);
    if (char.blendLocomotion(speed, MOVE_SPEED * 0.5, MOVE_SPEED)) return;
    // Fallback for rigs lacking a walk+run pair: discrete state + a bounded
    // playback-rate match (still no foot-slide on the single available clip).
    if (!moving) {
      char.play("idle");
      return;
    }
    const fast = speedSq > PLAYER_RUN_SPEED_SQ;
    if (!fast && char.has("walk")) {
      char.play("walk");
      char.setTimeScale(THREE.MathUtils.clamp(speed / (MOVE_SPEED * 0.5), 0.6, 1.5));
    } else {
      char.play("run");
      char.setTimeScale(THREE.MathUtils.clamp(speed / MOVE_SPEED, 0.7, 1.4));
    }
  }

  /** Shortest-arc angle lerp (radians) for smooth avatar turning. */
  private lerpAngle(a: number, b: number, t: number): number {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  /** Signed smallest angular difference b-a, wrapped to [-π, π]. */
  private shortestAngle(a: number, b: number): number {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /** Play a one-shot attack pose (from shoot()); bounded single lock timer.
   *  When the melee swing direction is known, a directional variant clip
   *  (`attack_left` / `attack_right` / `attack_overhead` / `attack_thrust`) is
   *  preferred so the third-person avatar swings the way the hit arc sweeps;
   *  rigs without variants fall back to the generic attack clip. */
  private playerAttack(dir?: string): void {
    const char = this.playerChar;
    if (!char || this.playerDead || !char.ready) return;
    if (performance.now() < this.playerAnimLockUntil) return;
    // playClip returns 0 when the clip is absent — fall back to the state clip.
    if (!dir || char.playClip(`attack_${dir}`, { loop: false, fade: 0.08 }) <= 0) {
      char.play("attack", { loop: false, fade: 0.08 });
    }
    this.playerAnimLockUntil = performance.now() + PLAYER_ATTACK_LOCK_MS;
  }

  /** Play a one-shot hit reaction (from player damage); same bounded lock. */
  private playerHit(): void {
    const char = this.playerChar;
    if (!char || this.playerDead || !char.ready) return;
    if (performance.now() < this.playerAnimLockUntil) return;
    if (!char.has("hit")) return; // rig lacks a hit clip — skip (no fallback churn)
    char.play("hit", { loop: false, fade: 0.08 });
    this.playerAnimLockUntil = performance.now() + PLAYER_HIT_LOCK_MS;
  }

  /** Tear down the avatar + its held weapon (mode exit / engine dispose). */
  private disposePlayerCharacter(): void {
    if (this.playerWeaponMesh) {
      this.assets.release(this.playerWeaponMesh);
      this.playerWeaponMesh = null;
    }
    this.playerWeaponUrl = null;
    this.detachPlayerHeadgear();
    this.detachPlayerWings();
    this.detachArmor();
    if (this.playerChar) {
      this.scene.remove(this.playerChar.group);
      this.animation.remove(this.playerChar);
      this.playerChar = null;
    }
    this.playerDead = false;
    this.playerAnimLockUntil = 0;
    this.pistolAnimActive = false;
  }

  /** The currently selected player character id. */
  getPlayerCharacter(): PlayerCharacterId {
    return this.playerCharacterId;
  }

  /** Switch the player avatar's rig/clips/hand-bone. If an avatar is currently
   *  live (play mode), it is disposed and recreated immediately with the new rig
   *  (the held weapon re-attaches via ensurePlayerWeapon); otherwise the choice
   *  is applied the next time play begins. No-op if already selected. */
  setPlayerCharacter(id: PlayerCharacterId): void {
    if (id === this.playerCharacterId) return;
    if (!(id in PLAYER_CHARACTERS)) return;
    this.playerCharacterId = id;
    const wasLive = this.playerChar !== null;
    if (wasLive) {
      this.disposePlayerCharacter();
      this.ensurePlayerCharacter();
    }
  }

  // ---------------------------------------------------------------- physics
  /** AABB test around a capsule CENTER (used only before Rapier finishes booting). */
  private collidesCenter(center: THREE.Vector3): boolean {
    const minX = Math.floor(center.x - PLAYER_HALF);
    const maxX = Math.floor(center.x + PLAYER_HALF);
    const minY = Math.floor(center.y - PLAYER_HEIGHT / 2);
    const maxY = Math.floor(center.y + PLAYER_HEIGHT / 2);
    const minZ = Math.floor(center.z - PLAYER_HALF);
    const maxZ = Math.floor(center.z + PLAYER_HALF);
    for (let x = minX; x <= maxX; x++)
      for (let y = minY; y <= maxY; y++)
        for (let z = minZ; z <= maxZ; z++)
          if (this.world.isSolid(x, y, z)) return true;
    return false;
  }

  /**
   * Sample the player's capsule AABB for liquid voxels. Returns whether the
   * capsule overlaps water/lava and the worst hazard dps it touches. The AABB is
   * tiny (≤ ~12 voxels) so this is cheap to call each frame.
   */
  private liquidAtPlayer(): { water: boolean; lava: boolean; hazardDps: number } {
    const center = this.playerPos;
    const minX = Math.floor(center.x - PLAYER_HALF);
    const maxX = Math.floor(center.x + PLAYER_HALF);
    const minY = Math.floor(center.y - PLAYER_HEIGHT / 2);
    const maxY = Math.floor(center.y + PLAYER_HEIGHT / 2);
    const minZ = Math.floor(center.z - PLAYER_HALF);
    const maxZ = Math.floor(center.z + PLAYER_HALF);
    let water = false;
    let lava = false;
    let hazardDps = 0;
    const reg = this.world.registry;
    for (let x = minX; x <= maxX; x++)
      for (let y = minY; y <= maxY; y++)
        for (let z = minZ; z <= maxZ; z++) {
          const v = this.world.get(x, y, z);
          if (v === 0) continue;
          const k = reg.liquidKind(v);
          if (k === "water") water = true;
          else if (k === "lava") lava = true;
          const h = reg.hazardDps(v);
          if (h > hazardDps) hazardDps = h;
        }
    return { water, lava, hazardDps };
  }

  /** Fallback AABB walk on the capsule center while physics boots (follow rigs only). */
  private updatePlayerFallback(dt: number) {
    const forward = new THREE.Vector3();
    this.cameras.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    const wish = new THREE.Vector3();
    if (this.keys.has("KeyW")) wish.add(forward);
    if (this.keys.has("KeyS")) wish.sub(forward);
    if (this.keys.has("KeyD")) wish.add(right);
    if (this.keys.has("KeyA")) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(MOVE_SPEED);

    if (this.liquidAtPlayer().water) {
      // Buoyant swim: weak gravity, clamped sink, Space paddles up, slower swim.
      this.velocity.y -= SWIM_GRAVITY * dt;
      if (this.keys.has("Space")) this.velocity.y = SWIM_UP_SPEED;
      this.velocity.y = Math.max(-SWIM_SINK_CLAMP, Math.min(this.velocity.y, SWIM_UP_SPEED));
      wish.multiplyScalar(WATER_MOVE_FACTOR);
    } else {
      // Destiny-style glide: holding Space while falling (after the jumps are
      // spent) floats the descent — weak gravity + a clamped sink speed.
      const gliding =
        !this.onGround && this.velocity.y < 0 && this.keys.has("Space") && this.airJumps <= 0;
      this.velocity.y -= (gliding ? GRAVITY * 0.18 : GRAVITY) * dt;
      if (gliding) this.velocity.y = Math.max(this.velocity.y, -GLIDE_SINK_SPEED);
      if (this.keys.has("Space") && this.onGround) {
        this.velocity.y = JUMP_SPEED;
        this.onGround = false;
      }
    }

    // Mirror horizontal movement into the shared velocity so the third-person
    // avatar's locomotion driver AND the first-person viewmodel bob both read a
    // real speed — they sample velocity.x/z, which gravity/jump alone never set.
    this.applyDodgeToWish(wish); // dodge-roll dash overlays the normal wish
    this.velocity.x = wish.x;
    this.velocity.z = wish.z;

    const move = new THREE.Vector3(wish.x * dt, this.velocity.y * dt, wish.z * dt);
    const pos = this.playerPos;

    pos.x += move.x;
    if (this.collidesCenter(pos)) pos.x -= move.x;

    pos.z += move.z;
    if (this.collidesCenter(pos)) pos.z -= move.z;

    this.onGround = false;
    pos.y += move.y;
    if (this.collidesCenter(pos)) {
      pos.y -= move.y;
      if (this.velocity.y < 0) {
        this.onGround = true;
        this.airJumps = 1; // landing refills the double jump (fallback path)
      }
      this.velocity.y = 0;
    }

    if (pos.y < -30) {
      const eye = this.findSpawn();
      pos.set(eye.x, eye.y - EYE_FROM_CENTER, eye.z);
      this.velocity.set(0, 0, 0);
      this.health = Math.max(0, this.health - 15);
    }
  }

  // ------------------------------------------------------------ rapier physics
  /** Boot Rapier (async WASM), wire chunk colliders, and take over collision. */
  private async initPhysics() {
    let physics: PhysicsWorld;
    try {
      // Rapier is Y-up: downward gravity must be negative. (The kinematic
      // player integrates its own gravity; world gravity drives dynamic bodies.)
      physics = await PhysicsWorld.create(-GRAVITY);
    } catch (err) {
      console.error("VoxelForge: failed to start physics", err);
      return;
    }
    if (this.disposed) {
      physics.dispose();
      return;
    }
    this.physics = physics;
    // Keep one static collider per chunk in lockstep with re-meshing.
    this.world.meshObserver = {
      onMesh: (key, positions, indices) => this.physics?.setChunkCollider(key, positions, indices),
      onRemove: (key) => this.physics?.removeChunkCollider(key),
    };
    // Build colliders for everything already in the world (seed + any import).
    this.world.rebuildAll();
    // If the user is already playing, give them a physics body now.
    if (this.mode === "play") this.spawnPhysicsPlayer();
  }

  private spawnPhysicsPlayer() {
    if (!this.physics) return;
    this.physics.spawnPlayer(this.playerPos.clone(), CAP_HALF, CAP_RADIUS);
  }

  /** One fixed solver step of player movement (driven by the accumulator). */
  private stepPlayer(dt: number) {
    if (!this.physics) return;

    const forward = new THREE.Vector3();
    this.cameras.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    const wish = new THREE.Vector3();
    if (this.keys.has("KeyW")) wish.add(forward);
    if (this.keys.has("KeyS")) wish.sub(forward);
    if (this.keys.has("KeyD")) wish.add(right);
    if (this.keys.has("KeyA")) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(MOVE_SPEED);

    if (this.liquidAtPlayer().water) {
      // Buoyant swim: weak gravity, clamped sink, Space paddles up, slower swim.
      this.velocity.y -= SWIM_GRAVITY * dt;
      if (this.keys.has("Space")) this.velocity.y = SWIM_UP_SPEED;
      this.velocity.y = Math.max(-SWIM_SINK_CLAMP, Math.min(this.velocity.y, SWIM_UP_SPEED));
      wish.multiplyScalar(WATER_MOVE_FACTOR);
    } else {
      // Destiny-style glide: holding Space while falling (after the jumps are
      // spent) floats the descent — weak gravity + a clamped sink speed.
      const gliding =
        !this.onGround && this.velocity.y < 0 && this.keys.has("Space") && this.airJumps <= 0;
      this.velocity.y -= (gliding ? GRAVITY * 0.18 : GRAVITY) * dt;
      if (gliding) this.velocity.y = Math.max(this.velocity.y, -GLIDE_SINK_SPEED);
      if (this.keys.has("Space") && this.onGround) {
        this.velocity.y = JUMP_SPEED;
        this.onGround = false;
      }
    }

    // Mirror horizontal movement into the shared velocity so the third-person
    // avatar's locomotion driver AND the first-person viewmodel bob both read a
    // real speed — they sample velocity.x/z, which gravity/jump alone never set.
    this.applyDodgeToWish(wish); // dodge-roll dash overlays the normal wish
    this.velocity.x = wish.x;
    this.velocity.z = wish.z;

    const desired = new THREE.Vector3(wish.x * dt, this.velocity.y * dt, wish.z * dt);
    const res = this.physics.movePlayer(desired);
    this.onGround = res.grounded;
    if (res.grounded) this.airJumps = 1; // landing refills the double jump
    if (res.grounded && this.velocity.y < 0) this.velocity.y = 0;
  }

  private checkRespawn() {
    const center = this.physics?.playerCenter();
    if (!center || center.y > -30) return;
    const eye = this.findSpawn();
    this.physics?.teleportPlayer(new THREE.Vector3(eye.x, eye.y - EYE_FROM_CENTER, eye.z));
    this.velocity.set(0, 0, 0);
    this.health = Math.max(0, this.health - 15);
    this.pushState();
  }

  /** Throw a dynamic physics cube from the camera (play-mode "G"): a simple,
   *  visible proof that dynamic bodies collide and rest on the voxel world. */
  private throwCube() {
    if (!this.physics || this.mode !== "play") return;
    const cam = this.cameras.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const start = origin.clone().add(dir.clone().multiplyScalar(1.2));
    const geo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const mat = new THREE.MeshStandardMaterial({ color: "#e8b04b", roughness: 0.55, metalness: 0.1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.physics.spawnDynamicBox(start, new THREE.Vector3(0.25, 0.25, 0.25), mesh, {
      restitution: 0.25,
      impulse: dir.clone().multiplyScalar(14),
    });
  }

  // ---------------------------------------------------------------- cinematic
  /** User keyframes stashed while the lobby intro flyover borrows the rig. */
  private introKeyframeStash: SerializedKeyframe[] | null = null;

  /**
   * Lobby backdrop: a slow, looping cinematic tour of the world's landmarks —
   * sweep in over the south harbor, glide low across the town plaza and its
   * villagers, pass the smithy district and rail loop, take in the north-west
   * mountain vista and forests, then swing back out over the ocean. Borrows
   * the cinematic rig — the user's own keyframes are stashed and restored
   * when the flyover ends.
   *
   * Every keyframe's altitude is derived from the terrain actually sampled
   * along its adjacent path segments (the rig lerps positions between
   * keyframes), so low passes hug the ground without ever clipping hills,
   * roofs, or the mountains.
   */
  startIntroFlyover() {
    if (this.mode !== "edit") return;
    if (this.introKeyframeStash === null) {
      this.introKeyframeStash = this.cameras.exportKeyframes();
    }
    this.cameras.clearKeyframes();

    const maxY = Math.ceil(BOUND_Y);
    const top = (x: number, z: number) => this.world.surfaceTop(Math.round(x), Math.round(z), maxY);
    // Terrain max in a small footprint around a point (catches roofs/ridges
    // just off the exact sample column).
    const topNear = (x: number, z: number): number => {
      let h = 0;
      for (let dx = -6; dx <= 6; dx += 6)
        for (let dz = -6; dz <= 6; dz += 6) h = Math.max(h, top(x + dx, z + dz));
      return h;
    };
    // Terrain max sampled along the straight XZ segment between two stops.
    const segMax = (ax: number, az: number, bx: number, bz: number): number => {
      const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
      let h = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        h = Math.max(h, top(ax + (bx - ax) * t, az + (bz - az) * t));
      }
      return h;
    };

    // Locate the south-shore harbor the same way the world builder does: walk
    // south along x=8 until the terrain drops below the waterline.
    let shoreZ = 150;
    for (let z = 120; z <= 205; z++) {
      if (top(8, z) <= TERRAIN.sea) {
        shoreZ = z - 1;
        break;
      }
    }
    const g0 = TERRAIN.ground; // plaza elevation

    // Tour stops: position (x,z), what to look at, minimum clearance above the
    // sampled terrain, and lens. Ordered as one closed loop.
    const stops: {
      x: number;
      z: number;
      look: [number, number, number];
      up: number;
      fov: number;
    }[] = [
      // Every stop stays well inside the generated island (the terrain rim is
      // at radius ~206) and every look target sits BELOW the camera so the
      // frame is always dominated by world, never sky.
      // 1. Over the south shore looking down at the harbor docks and sea.
      { x: 30, z: shoreZ - 20, look: [8, TERRAIN.sea + 1, shoreZ + 2], up: 16, fov: 52 },
      // 2. Swing inland — coast behind, town fields ahead.
      { x: 34, z: 130, look: [0, g0, 40], up: 14, fov: 54 },
      // 3. Climb the south fields toward town.
      { x: 36, z: 48, look: [0, g0 + 4, 0], up: 12, fov: 52 },
      // 4. Close pass east of the plaza — villagers, shops, streets.
      { x: 42, z: -4, look: [0, g0 + 3, 0], up: 12, fov: 48 },
      // 5. North of town, looking back across the smithy district and rail loop.
      { x: 10, z: -50, look: [14, g0 + 4, 4], up: 14, fov: 52 },
      // 6. North-west vista: raised high, looking DOWN at the mountain's
      //    mid-slope so the snow-capped peak fills the top of the frame
      //    (aiming at the summit from low altitude pointed the camera at sky).
      { x: -48, z: -30, look: [-100, g0 + 14, -88], up: 30, fov: 55 },
      // 7. Western woods, swinging back toward town.
      { x: -58, z: 40, look: [0, g0 + 6, 0], up: 14, fov: 54 },
    ];

    // Altitude per stop: its own local terrain + clearance, raised further if
    // either adjacent segment crosses higher ground (positions lerp between
    // keyframes, so covering the segments guarantees no terrain clipping).
    const n = stops.length;
    const ys = stops.map((s, i) => {
      const prev = stops[(i - 1 + n) % n];
      const next = stops[(i + 1) % n];
      const local = topNear(s.x, s.z) + s.up;
      const seg = Math.max(segMax(prev.x, prev.z, s.x, s.z), segMax(s.x, s.z, next.x, next.z)) + 9;
      return Math.max(local, seg, TERRAIN.sea + 8);
    });

    // Closing keyframe repeats the first so the loop wraps seamlessly.
    for (let i = 0; i <= n; i++) {
      const s = stops[i % n];
      this.cameras.addKeyframeLookAt(s.x, ys[i % n], s.z, ...s.look, s.fov);
    }
    this.cameras.playCinematic(95, { loop: true });
  }

  /**
   * End the lobby flyover: restore the user's stashed keyframes and hand the
   * camera back to the editor orbit rig with a slow cinematic blend (no cut).
   */
  stopIntroFlyover(blendSeconds = 1.6) {
    const wasFlying = this.introKeyframeStash !== null;
    if (!wasFlying) return;
    this.cameras.stopCinematic({ blendSeconds });
    this.cameras.clearKeyframes();
    this.cameras.loadKeyframes(this.introKeyframeStash ?? []);
    this.introKeyframeStash = null;
  }

  addCameraKeyframe() {
    this.cameras.addKeyframe();
  }
  clearKeyframes() {
    this.cameras.clearKeyframes();
  }
  exportKeyframes(): SerializedKeyframe[] {
    return this.cameras.exportKeyframes();
  }
  loadKeyframes(data: SerializedKeyframe[]) {
    this.cameras.loadKeyframes(data);
  }
  get keyframeCount() {
    return this.cameras.keyframeCount;
  }
  playAnimation(duration: number) {
    if (this.mode !== "edit") return;
    this.cameras.playCinematic(duration);
  }
  stopAnimation() {
    this.cameras.stopCinematic();
  }

  // ---------------------------------------------------------------- stress
  // A self-contained benchmark: thousands of animated props rendered through
  // the InstancedRenderer (few draw calls), proving the frustum/distance cull +
  // LOD + throttle path. Their spin animation only ticks at the cadence the
  // renderer's throttle band allows, so off-screen/far props cost almost nothing.
  private ensureStressKind() {
    if (this.stressRegistered) return;
    this.stressRegistered = true;
    // Two LOD tiers sharing one material: detailed octahedron up close, a cheap
    // tetra far away. Geometry/material are shared across every instance.
    const near = new THREE.OctahedronGeometry(0.6, 1);
    const far = new THREE.TetrahedronGeometry(0.7, 0);
    this.stressGeos.push(near, far);
    const mat = new THREE.MeshStandardMaterial({
      color: "#7cd6ff",
      emissive: "#10324a",
      roughness: 0.35,
      metalness: 0.2,
    });
    this.stressMat = mat;
    this.instanced.registerKind({
      id: "stress",
      castShadow: false,
      cullDistance: 140,
      tiers: [
        { geometry: near, material: mat, maxDistance: 45 },
        { geometry: far, material: mat, maxDistance: Infinity },
      ],
    });
    // Exercise the AssetManager texture cache + sRGB + disposal with a small
    // procedurally generated emissive map (data URL — no hosted asset needed).
    void this.assets.loadTexture(this.makeNoiseDataUrl()).then((tex) => {
      if (this.stressMat && !this.disposed) {
        this.stressMat.emissiveMap = tex;
        this.stressMat.needsUpdate = true;
      }
    });
  }

  spawnStressScene(count = 2000): void {
    this.ensureStressKind();
    const spread = 120;
    for (let i = 0; i < count; i++) {
      const base = new THREE.Vector3(
        (Math.random() - 0.5) * spread,
        2 + Math.random() * 24,
        (Math.random() - 0.5) * spread,
      );
      const handle = this.instanced.add("stress", {
        position: base,
        scale: 0.6 + Math.random() * 0.9,
        color: new THREE.Color().setHSL(0.5 + Math.random() * 0.15, 0.7, 0.6),
      });
      this.stress.push({ handle, base, phase: Math.random() * 6.28, spin: 0 });
    }
    this.pushState();
  }

  clearStressScene(): void {
    for (const s of this.stress) this.instanced.remove(s.handle);
    this.stress.length = 0;
    this.instanced.clearInstances();
    this.pushState();
  }

  get stressCount(): number {
    return this.stress.length;
  }

  /** Tiny procedural texture (data URL) used to exercise the asset loader. */
  private makeNoiseDataUrl(): string {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = 40 + Math.floor(Math.random() * 60);
        ctx.fillStyle = `rgb(${v},${v + 30},${v + 60})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return canvas.toDataURL("image/png");
  }

  private updateStress(dt: number) {
    if (this.stress.length === 0) return;
    for (const s of this.stress) {
      // Throttled: far / off-screen props skip frames entirely.
      if (!this.instanced.shouldTick(s.handle, this.frameId)) continue;
      s.spin += dt * (1 + this.instanced.band(s.handle));
      s.phase += dt;
      this.tmpVec.set(s.base.x, s.base.y + Math.sin(s.phase) * 0.6, s.base.z);
      this.tmpEuler.set(s.spin * 0.6, s.spin, 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.instanced.setTransform(s.handle, this.tmpVec, this.tmpQuat);
    }
  }

  // ---------------------------------------------------------------- loop
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());

    this.frameId++;
    if (this.world.needsRebuild()) this.world.flush();
    this.audio.setListener(this.cameras.camera.position);
    this.effects.update(dt);
    this.updateSkills(dt);
    this.updateChargeShot();
    this.updateStress(dt);
    this.combat.update(dt);
    this.animation.update(dt);
    // Advance the wings' private flap mixer (attachment animates itself).
    if (this.wingsAttached) this.wingsMixer?.update(dt);
    // Advance flowing liquids (water/lava). Re-mesh only when a cell changed.
    if (this.liquids.tick(dt)) this.world.flush();
    // Animate the unified translucent water surface (shared wave clock).
    this.world.updateLiquid(dt);
    // The town steam train runs its schedule whenever the island is in view
    // (edit + play); battlefield modes hide the scenery group and pause it.
    if (this.train && this.sceneryGroup.visible) {
      this.train.update(dt);
      const near =
        this.mode === "play" &&
        !this.ridingTrain &&
        !this.mounted &&
        this.train.canBoard(this.playerPos);
      if (near !== this.trainNearby) {
        this.trainNearby = near;
        this.pushState(); // prompt appears/disappears as the train arrives/leaves
      }
    }
    // Harbor boats: idle bobbing is skipped (moored boats sit still); track
    // whether one is close enough to board so the "Press E" prompt can show.
    {
      let nearBoat: BoatSystem | null = null;
      if (
        this.mode === "play" &&
        !this.ridingBoat &&
        !this.ridingTrain &&
        !this.mounted &&
        this.sceneryGroup.visible
      ) {
        for (const b of this.boats) {
          if (!b.mesh.visible) continue;
          const dx = b.position.x - this.playerPos.x;
          const dz = b.position.z - this.playerPos.z;
          if (dx * dx + dz * dz <= 3.5 * 3.5) {
            nearBoat = b;
            break;
          }
        }
      }
      if (nearBoat !== this.boatNearby) {
        this.boatNearby = nearBoat;
        this.pushState(); // prompt appears/disappears as the player approaches
      }
    }
    // Storage wagon: tow physics + the hitch/open proximity prompt.
    if (this.wagon) {
      if (this.mode === "play") this.wagon.update(dt, this.playerPos, this.mountGround);
      const nearWagon =
        this.mode === "play" &&
        !this.ridingBoat &&
        !this.ridingTrain &&
        !this.mounted &&
        this.wagon.nearby(this.playerPos);
      if (nearWagon !== this.wagonNearby) {
        this.wagonNearby = nearWagon;
        this.pushState(); // prompt appears/disappears as the player approaches
      }
    }

    const ctx: RigContext = {
      dt,
      keys: this.keys,
      target: this.mode === "play" ? this.playerPos : null,
      pointer: this.pointer,
      pointerInside: this.hasPointer,
      raycast: this.physics ? (o, d, m) => this.physics!.castRay(o, d, m) : null,
    };

    if (this.mode === "play") {
      // FPS per-frame: finish reloads, recover recoil, mirror the aim flag, and
      // auto-fire while the trigger is held on automatic weapons.
      this.updateReload();
      this.cameras.look.updateRecoil(dt);
      this.cameras.look.aiming = this.aiming;
      if (this.firing && this.cameras.isPointerLocked && (this.weapon.automatic ?? false)) {
        this.shoot();
      }
      // Harvest stance: held LMB keeps mining at a fixed swing rate.
      this.harvestCooldown = Math.max(0, this.harvestCooldown - dt);
      if (
        this.harvesting &&
        this.stance === "harvest" &&
        this.cameras.isPointerLocked &&
        this.harvestCooldown <= 0
      ) {
        this.harvestMineOnce();
      }
      // Melee: advance the swing FSM (also regenerates stamina) every frame; when
      // the active window opens it returns a strike to resolve as an arc hit.
      const strike = this.melee.update(dt * 1000);
      if (strike && this.cameras.isPointerLocked) {
        const origin = this.cameras.camera.getWorldPosition(new THREE.Vector3());
        let forward = this.cameras.camera.getWorldDirection(new THREE.Vector3());
        // Soft-lock melee assist: when a focused target is inside the strike's
        // effective reach and roughly in front, swing toward it instead of the
        // raw camera forward. Melee only — hitscan guns keep "shoot where you
        // aim" with zero magnetism.
        const focus = this.targeting.current();
        if (focus) {
          const to = focus.aimPoint.clone().sub(origin);
          const toDist = to.length();
          if (toDist > 1e-3 && toDist <= strike.reach * 1.35) {
            const flatTo = new THREE.Vector3(to.x, 0, to.z).normalize();
            const flatFwd = new THREE.Vector3(forward.x, 0, forward.z).normalize();
            if (flatTo.dot(flatFwd) > 0.2) forward = to.divideScalar(toDist);
          }
        }
        const res = this.combat.meleeStrike(origin, forward, this.creatures.hittables(), {
          reach: strike.reach,
          arcRad: strike.arcRad,
          damageMul: strike.damageMul,
          knockback: strike.knockback,
          color: this.weapon.tintHex ?? this.weapon.impactColor,
          dir: strike.dir,
        });
        if (res.hit) this.hitTick++;
        if (res.killed) this.score += 100;
        this.gainSuper(res.hit, res.killed);
        this.pushState();
      }
      if (this.ridingTrain) {
        // Aboard the train: the schedule drives it; slave the player + follow
        // cam to the cab (capsule physics are suspended, world sim still ticks).
        this.updateTrainRide();
      } else if (this.ridingBoat) {
        // Sailing: the boat drives itself + the follow cam (capsule physics are
        // suspended); the rest of the play sim below still ticks the world.
        this.updateBoatRide(dt);
      } else if (this.mounted) {
        // Riding: the steed drives itself + the follow cam (capsule physics are
        // suspended); the rest of the play sim below still ticks the world.
        this.updateMount(dt);
      } else if (this.physics?.hasPlayer) {
        // Only drive the player when a follow rig is active; in strategic view
        // the body is left in place but world physics keeps stepping.
        this.physics.step(dt, (fixed) => {
          if (this.cameras.isFollowActive) this.stepPlayer(fixed);
        });
        const c = this.physics.playerCenter();
        if (c) this.playerPos.copy(c);
        this.checkRespawn();
      } else if (this.cameras.isFollowActive) {
        this.updatePlayerFallback(dt);
      }
      if (!this.mounted && !this.ridingTrain && !this.ridingBoat) this.cameras.update(ctx);
      // ADS zoom: ease the camera FOV toward the aim/base target (first-person
      // only; third-person/strategic keep their own rig fov).
      if (this.cameras.activeId === "firstPerson") {
        const targetFov = this.aiming ? this.weapon.adsFov ?? this.baseFov : this.baseFov;
        this.fovCurrent += (targetFov - this.fovCurrent) * (1 - Math.exp(-dt * 12));
        this.cameras.applyFov(this.fovCurrent);
        // Scope-relative aim speed: fold the live zoom ratio into ADS sensitivity
        // so a tighter zoom slows the look proportionally.
        this.cameras.look.aimZoomRatio = this.fovCurrent / this.baseFov;
      } else {
        this.cameras.look.aimZoomRatio = 1;
      }
      this.physics?.syncDynamics();
      // creature AI runs against the live player position while locked.
      const playerPos = this.cameras.isPointerLocked
        ? this.cameras.camera.getWorldPosition(this._playerWorld)
        : null;
      // Orchestrator frame: decay threat, register the player + every creature
      // as combatants, then let the director pick foes inside creatures.update.
      this.director.beginFrame(dt);
      this.director.setPlayer(playerPos);
      this.creatures.collectCombatants(this.director);
      this.npcs.collectCombatants(this.director);
      this.creatures.update(dt, this.cameras.camera, playerPos, this.director);
      // Focus/lock-on: re-evaluate against the freshly ticked creatures.
      this.updateTargeting(dt);
      const dmg = this.creatures.takePlayerDamage();
      // Route through damagePlayer so contact damage also fires the hit one-shot.
      // Dodge i-frames: ignore contact damage during the dash window.
      if (dmg > 0 && performance.now() >= this.dodgeUntil) this.damagePlayer(dmg);
      // Material hazard: standing in lava drains health through the same HUD path
      // (damagePlayer is play-mode gated and clamps), scaled by the block's dps.
      const hazard = this.liquidAtPlayer();
      if (hazard.lava) this.damagePlayer(hazard.hazardDps * dt);
      // Advance the active game mode (no-op when idle/ended). Runs after damage
      // so health-based win/lose rules see this frame's hits.
      this.modeSystem.update(dt);
      // RPG spatial layer: roll loot from this frame's creature deaths, animate
      // gems + chests and detect walk-over pickups. The resulting events are
      // flushed below (outside the play gate) so queued events still reach React
      // even on the frame that leaves play. No-ops when idle.
      this.rpg.onEnemyDeaths(this.creatures.takeDeaths());
      this.rpg.update(dt, this.playerPos);
      // NPCs roam, and the talking one (if any) faces the player.
      this.npcs.update(dt, this.playerPos, this.director);
      this.updateNpcProximity();
      // Orchestrator beats: the deterministic world-event scheduler only runs in
      // free play (no bounded game mode owns the spawns); modes have their own
      // SpawnDirector. Runs offline; the AI layer just augments via applyDirectives.
      if (this.modeSystem.status().phase === "idle") {
        this.director.tickDirector(dt, this.creatures.count);
      }
      // Third-person rigged avatar: place/orient + drive its animation state.
      this.updatePlayerCharacter();
    } else if (this.mode === "strategy") {
      // Top-down RTS/MOBA tick: camera pan/zoom, the strategy sim, then the
      // active mode's rules (production/AI/win-lose).
      this.cameras.update(ctx);
      this.strategy.update(dt, this.cameras.camera);
      this.modeSystem.update(dt);
      this.hover.visible = false;
    } else {
      this.cameras.update(ctx);
      if (this.cameras.activeId === "orbit") this.updateHover();
      else this.hover.visible = false;
      // creatures roam in edit mode too (no player to chase/flee). The director
      // still runs so creature-vs-creature hostility holds; player is absent.
      this.director.beginFrame(dt);
      this.director.setPlayer(null);
      this.creatures.collectCombatants(this.director);
      this.npcs.collectCombatants(this.director);
      this.creatures.update(dt, this.cameras.camera, null, this.director);
      this.npcs.update(dt, null, this.director);
    }

    // Flush queued RPG events to React every frame regardless of mode, so the
    // `end` event queued during mode teardown (which happens on the same action
    // that leaves play) still reaches the progression layer and clears it.
    if (this.rpgSink) {
      for (const ev of this.rpg.takeEvents()) this.rpgSink(ev);
    }

    // First-person held-item viewmodel: visible only in first-person play. Drive
    // its motion (bob/sway/ADS) then render it as an overlay after the world.
    const fpView = this.mode === "play" && this.cameras.activeId === "firstPerson";
    this.viewModel.setVisible(fpView);
    if (fpView) {
      // Melee weapons get the two-handed guard hold + directional swing anim;
      // both setters are idempotent/cheap so per-frame calls are fine.
      this.viewModel.setMeleeMode(this.melee.isMelee);
      this.viewModel.setSlashColor(this.weapon.tintHex ?? this.weapon.impactColor);
      this.viewModel.setWeaponUrl(weaponModelUrlFor(this.weapon));
      // Look-delta from the camera heading drives sway.
      this.cameras.camera.getWorldDirection(this.tmpVec);
      const yaw = Math.atan2(this.tmpVec.x, this.tmpVec.z);
      const pitch = Math.asin(THREE.MathUtils.clamp(this.tmpVec.y, -1, 1));
      let lookDX = 0;
      let lookDY = 0;
      if (this.vmPrevValid) {
        lookDX = this.shortestAngle(this.vmPrevYaw, yaw);
        lookDY = pitch - this.vmPrevPitch;
      }
      this.vmPrevYaw = yaw;
      this.vmPrevPitch = pitch;
      this.vmPrevValid = true;
      // Ease the aim factor (matches the camera's FOV ease feel).
      const adsTarget = this.aiming ? 1 : 0;
      this.vmAds += (adsTarget - this.vmAds) * (1 - Math.exp(-dt * 12));
      const speed = Math.hypot(this.velocity.x, this.velocity.z);
      this.viewModel.update({
        dt,
        speed,
        grounded: this.physics?.hasPlayer ? this.onGround : true,
        ads: this.vmAds,
        lookDX,
        lookDY,
        swing: this.melee.swingState(),
      });
    } else {
      this.vmPrevValid = false;
    }

    this.instanced.update(this.cameras.camera);
    this.remotePlayers?.update(dt);
    this.renderer.render(this.scene, this.cameras.camera);
    this.viewModel.render(this.renderer);
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;

    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc >= 0.5) {
      this.fpsValue = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      this.pushState();
    }
  };

  private updateHover() {
    this.updateCursor();
    // While sweeping a box region, show the spanning wireframe instead of the
    // single-cell cursor.
    if (this.boxStart) {
      const hit = this.pickVoxel();
      if (hit) {
        const a = this.boxStart;
        const b = this.boxMode === "fill" ? hit.place : hit.remove;
        const minx = Math.min(a.x, b.x);
        const maxx = Math.max(a.x, b.x);
        const miny = Math.min(a.y, b.y);
        const maxy = Math.max(a.y, b.y);
        const minz = Math.min(a.z, b.z);
        const maxz = Math.max(a.z, b.z);
        this.boxPreview.scale.set(maxx - minx + 1, maxy - miny + 1, maxz - minz + 1);
        this.boxPreview.position.set(
          (minx + maxx) / 2 + 0.5,
          (miny + maxy) / 2 + 0.5,
          (minz + maxz) / 2 + 0.5,
        );
        (this.boxPreview.material as THREE.LineBasicMaterial).color.setHex(
          this.boxMode === "delete" ? 0xff6666 : this.boxMode === "select" ? 0x66aaff : 0x66ff88,
        );
        this.boxPreview.visible = true;
      }
      this.hover.visible = false;
      return;
    }
    this.boxPreview.visible = false;
    if (!this.hasPointer || this.tool === "pick") {
      this.hover.visible = false;
      return;
    }
    const hit = this.pickVoxel();
    if (!hit) {
      this.hover.visible = false;
      return;
    }
    const c = this.tool === "add" || this.tool === "box" ? hit.place : hit.remove;
    this.hover.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5);
    this.hover.visible = true;
  }

  /** Per-tool / per-mode CSS cursor on the canvas (written only on change). */
  private updateCursor() {
    let want = "default";
    if (this.mode === "play") want = "none";
    else if (this.mode === "edit") {
      want =
        this.tool === "remove"
          ? "cell"
          : this.tool === "pick"
            ? "copy"
            : "crosshair";
    }
    if (want !== this.lastCursor) {
      this.lastCursor = want;
      this.renderer.domElement.style.cursor = want;
    }
  }

  // ---------------------------------------------------------------- keys
  private onKeyDown = (e: KeyboardEvent) => {
    // While a conversation is open the chat overlay owns the keyboard, so game
    // input (movement + hotkeys) must not leak through from window keydowns.
    if (this.inConversation) return;
    // Never steal keydowns from text fields (chat panels, rename inputs) — the
    // matching keyup still runs below so a key held across a focus change can't
    // strand itself in the pressed set.
    if (isEditableTarget(e.target)) return;
    // Standard editor shortcuts. These react on PHYSICAL codes (Ctrl+Z is
    // muscle memory, not a rebindable game action) and consume the event so
    // the browser's own undo/history shortcuts never fire.
    if (this.mode === "edit" && (e.ctrlKey || e.metaKey)) {
      let handled = true;
      if (e.code === "KeyZ" && e.shiftKey) this.redoEdit();
      else if (e.code === "KeyZ") this.undoEdit();
      else if (e.code === "KeyY") this.redoEdit();
      else if (e.code === "KeyC") this.copySelection();
      else if (e.code === "KeyX") this.cutSelection();
      else if (e.code === "KeyV") this.pasteClipboard();
      else handled = false;
      if (handled) {
        e.preventDefault();
        return;
      }
    }
    if (this.mode === "edit" && e.code === "Escape" && this.selection) {
      this.clearEditSelection();
    }
    // Translate the PHYSICAL key the player pressed into the CANONICAL code the
    // rest of the engine reacts on (identity unless the player rebound it). All
    // logic below — including the mode-branched dispatch — stays code-keyed.
    const code = this.keyRemap.get(e.code) ?? e.code;
    // Movement keys change the dynamic spread; push state on the first press of
    // a movement key (OS key-repeat re-fires keydown, so guard on the set) so
    // the crosshair reacts immediately instead of waiting for the FPS tick.
    const wasDown = this.keys.has(code);
    this.keys.add(code);
    if (this.mode === "play" && !wasDown && MOVE_KEYS.has(code)) this.pushState();
    // Keep the orbit camera's button map in sync with Shift/Ctrl so navigation
    // and the edit gestures (Shift = box sweep, Ctrl = selection) don't collide.
    if (this.mode === "edit")
      this.cameras.orbit.setNavModifiers(e.shiftKey || e.ctrlKey || e.metaKey);
    if (this.mode === "play" && code === "KeyR") this.startReload();
    if (
      this.mode === "play" &&
      !wasDown &&
      (code === "ShiftLeft" || code === "ShiftRight")
    ) {
      this.tryDodge();
    }
    if (this.mode === "edit" && code === "KeyY" && !wasDown) this.toggleFlyCamera();
    if (this.mode === "play" && code === "KeyQ" && !wasDown) this.toggleStance();
    if (this.mode === "play" && code === "KeyX") this.switchWeapon(this.lastWeaponIdx);
    if (this.mode === "play" && code === "KeyF" && !wasDown) this.toggleLockOn();
    if (this.mode === "play" && code === "KeyG") this.throwCube();
    if (this.mode === "play" && code === "KeyV") this.cycleCamera();
    if (this.mode === "play" && code === "KeyE" && !wasDown) this.useKey();
    if (this.mode === "play" && code === "KeyT" && !wasDown) this.throwGrenade();
    if (this.mode === "play" && code === "KeyY" && !wasDown) this.castSuper();
    // Double jump: a fresh Space press while airborne spends the air jump.
    if (
      this.mode === "play" &&
      code === "Space" &&
      !wasDown &&
      !this.onGround &&
      this.airJumps > 0 &&
      !this.liquidAtPlayer().water &&
      !this.mounted &&
      !this.ridingTrain &&
      !this.ridingBoat
    ) {
      this.airJumps--;
      this.velocity.y = JUMP_SPEED * 0.95;
      const feet = this.playerPos.clone();
      feet.y -= PLAYER_EYE * 0.8;
      const el = ELEMENTS[weaponElement(this.weapon.name)];
      this.effects.spawn("burst", { position: feet, color: el.color, scale: 0.7, count: 18 });
    }
    // Play-mode MMO skill bar: the full digit row (1..9, 0, -, =) casts the
    // matching skill-bar slot. Weapons switch via wheel / X / the HUD instead.
    if (this.mode === "play" && !wasDown) {
      const slot = digitCodeToSlot(code);
      if (slot !== null) this.castSkillSlot(slot);
    }
    // Strategy hotkeys 1..6 trigger the Nth action-bar button (train/ability).
    if (this.mode === "strategy") {
      const m = /^Digit([1-6])$/.exec(code);
      if (m) {
        const a = this.modeSystem.status().actions[parseInt(m[1], 10) - 1];
        if (a && a.enabled) this.modeSystem.enqueueAction(a.id);
      }
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    const code = this.keyRemap.get(e.code) ?? e.code;
    const had = this.keys.has(code);
    this.keys.delete(code);
    if (this.mode === "play" && had && MOVE_KEYS.has(code)) this.pushState();
    if (this.mode === "edit")
      this.cameras.orbit.setNavModifiers(e.shiftKey || e.ctrlKey || e.metaKey);
  };

  /**
   * Apply a (possibly partial / loaded) keybinding map. Rebuilds the
   * physical->canonical remap and drops any held keys so a rebind can't strand
   * a key in the pressed set. Safe to call any time from the UI.
   */
  setKeyBindings(bindings: Partial<KeyBindings>) {
    this.keyRemap = buildRemap(sanitizeBindings(bindings));
    this.keys.clear();
  }

  // ---------------------------------------------------------------- state out
  private pushState() {
    const nearPersona =
      this.nearbyNpcUid !== null ? this.npcs.persona(this.nearbyNpcUid) : null;
    const nearbyNpc =
      nearPersona && this.nearbyNpcUid !== null
        ? { uid: this.nearbyNpcUid, name: nearPersona.name, role: nearPersona.role }
        : null;
    const activeNpc =
      this.activeNpcUid !== null ? this.npcs.persona(this.activeNpcUid) : null;
    this.onState({
      mode: this.mode,
      blockCount: this.world.count,
      fps: this.fpsValue,
      health: this.health,
      score: this.score,
      ammo: this.mag[this.weaponIdx] ?? 0,
      weapon: {
        name: this.weapon.name,
        index: this.weaponIdx,
        mag: this.mag[this.weaponIdx] ?? 0,
        reserve: this.reserve[this.weaponIdx] ?? 0,
        magSize: this.weapon.magazine ?? 30,
        reloading: this.reloading,
        aiming: this.aiming,
        automatic: this.weapon.automatic ?? false,
        melee: !!this.weapon.melee,
        stamina: this.melee.stamina01,
      },
      stance: this.stance,
      arsenal: this.arsenal.map((w, i) => ({
        name: w.name,
        mag: this.mag[i] ?? 0,
        reserve: this.reserve[i] ?? 0,
      })),
      spread: Math.min(1, this.currentSpreadRad() / THREE.MathUtils.degToRad(10)),
      hitTick: this.hitTick,
      targets: this.combat.count,
      creatures: this.creatures.count,
      target: (() => {
        const t = this.targeting.current();
        return t ? { name: t.name, hp01: t.hp01, dist: t.dist, hard: t.hard } : null;
      })(),
      pointerLocked: this.cameras.isPointerLocked,
      cameraRig: this.cameras.activeId,
      edit: {
        canUndo: this.history.canUndo,
        canRedo: this.history.canRedo,
        hasSelection: this.selection !== null,
        hasClipboard: this.clipboard !== null && this.clipboard.cells.length > 0,
      },
      drawCalls: this.drawCalls,
      triangles: this.triangles,
      entities: this.instanced.getStats().total,
      entitiesVisible: this.instanced.getStats().visible,
      gameMode: this.modeSystem ? this.modeSystem.status() : emptyModeStatus(),
      strategy: {
        active: this.mode === "strategy",
        selected: this.strategy ? this.strategy.selectedCount() : 0,
        selRect: this.mode === "strategy" ? this.strategy.selectRect() : null,
      },
      nearbyNpc,
      activeNpc,
      activeNpcAlly: this.activeNpcUid !== null && this.npcs.isAlly(this.activeNpcUid),
      followers: { count: this.npcs.followerCount(), cap: this.npcs.followerCap },
      mounted: this.mounted,
      train: {
        riding: this.ridingTrain,
        canBoard: this.trainNearby,
        stop: this.train?.currentStop()?.name ?? null,
        next: this.train?.nextStop()?.name ?? null,
      },
      boat: { riding: this.ridingBoat, canBoard: this.boatNearby !== null },
      shooter: {
        element: this.element.id,
        elementCss: this.element.css,
        grenadeReadyAt: this.grenadeReadyAt,
        grenadeCooldownMs: GRENADE.cooldownMs,
        super: Math.floor(this.superEnergy),
        superMax: SUPER.max,
        charge: this.lastPushedCharge / 100,
      },
      wagon: { hitched: this.wagon?.hitched ?? false, near: this.wagonNearby },
      director: this.director.status(),
      mana: Math.floor(this.mana),
      manaMax: this.manaMax,
      skills: this.skillSnapshot(),
    });
  }

  // ---------------------------------------------------------- orchestrator
  /** Toggle world orchestration (the deterministic beat scheduler). */
  setDirectorActive(on: boolean): void {
    this.director.setOrchestrating(on);
    this.pushState();
  }

  /** Apply a validated AI directive list to the orchestrator. The director
   *  clamps each beat to its bounded vocabulary before running. Returns how
   *  many beats actually fired (0 when orchestration is off). */
  applyDirectorDirectives(list: Directive[]): number {
    const ran = this.director.applyDirectives(list);
    if (ran > 0) this.pushState();
    return ran;
  }

  /** Recruit the NPC currently being talked to as a companion (follower cap
   *  applies). Returns true on success. */
  recruitActiveNpc(): boolean {
    if (this.activeNpcUid === null) return false;
    const ok = this.npcs.recruit(this.activeNpcUid);
    if (ok) this.pushState();
    return ok;
  }

  /** Dismiss the NPC currently being talked to back to its home faction. */
  dismissActiveNpc(): boolean {
    if (this.activeNpcUid === null) return false;
    const ok = this.npcs.dismiss(this.activeNpcUid);
    if (ok) this.pushState();
    return ok;
  }

  // ---------------------------------------------------------------- game modes
  /** Registered modes for the selection UI. */
  listModes(): ModeInfo[] {
    return this.modeSystem.info();
  }

  /** Enter the right play-state for a registered mode and start it (difficulty 0..1). */
  startMode(id: string, difficulty = 0.5): void {
    const def = this.modeRegistry.get(id);
    // Build the mode's battlefield (or restore the island) BEFORE placing the
    // player, so first/third-person spawns land on the new terrain.
    if (def) this.prepareTerrainFor(def);
    const target: Mode = def?.view === "strategy" ? "strategy" : "play";
    if (this.mode !== target) {
      this.setMode(target);
    } else if (target === "play") {
      // Already in play (switching modes without exiting): re-place the player
      // on the freshly built terrain since setMode won't run.
      const eye = this.findSpawn();
      const center = new THREE.Vector3(eye.x, eye.y - EYE_FROM_CENTER, eye.z);
      this.playerPos.copy(center);
      this.physics?.teleportPlayer(center);
    }
    // Apply the mode's preferred camera rig (e.g. third-person for RPG). setMode
    // defaults play to first-person, so this runs after it to win.
    if (def?.camera && target === "play") this.cameras.setRig(def.camera);
    this.modeSystem.start(id, difficulty);
    this.pushState();
  }

  /** Forward a strategy action-bar / hotkey trigger to the active strategy mode. */
  strategyAction(id: string): void {
    if (this.mode !== "strategy") return;
    this.modeSystem.enqueueAction(id);
  }

  /** Restart the active mode, resetting the player even after a win/loss. */
  restartMode(): void {
    if (this.mode === "strategy") {
      // Strategy modes rebuild their board in setup() (via strategy.begin());
      // just re-run the mode lifecycle, no player to reset.
      this.modeSystem.restart();
      this.pushState();
      return;
    }
    if (this.mode !== "play") {
      this.setMode("play");
    } else {
      this.health = 100;
      this.superEnergy = 0;
      this.lastPushedSuper = 0;
      this.grenadeReadyAt = 0;
      this.airJumps = 1;
      this.cancelCharge();
      this.resetArsenal();
      this.velocity.set(0, 0, 0);
      const eye = this.findSpawn();
      const center = new THREE.Vector3(eye.x, eye.y - EYE_FROM_CENTER, eye.z);
      this.playerPos.copy(center);
      this.physics?.teleportPlayer(center);
      this.cameras.requestPointerLock();
    }
    this.modeSystem.restart();
    this.pushState();
  }

  /** Stop the active mode without leaving play. */
  stopMode(): void {
    this.modeSystem.stop();
    // Strategy modes own a live simulation that must be torn down explicitly so
    // units/structures don't keep ticking if we stay in strategy view.
    if (this.mode === "strategy") this.strategy.end();
    this.resetEnvironment();
    this.pushState();
  }

  /** Release pointer lock so the end-of-round screen is clickable. */
  private onModePhase(phase: ModePhase) {
    if (phase === "won" || phase === "lost") {
      // The end screen should always be readable, so restore daylight even if a
      // survival run ended at night.
      this.resetEnvironment();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    this.pushState();
  }

  // --------------------------------------------------------- day/night + hazard
  /** Deal `n` damage to the player. Only meaningful in play mode. */
  private damagePlayer(n: number): void {
    if (this.mode !== "play") return;
    if (!Number.isFinite(n) || n <= 0) return;
    this.health = Math.max(0, this.health - n);
    this.playerHit();
  }

  /**
   * Restore `n` health to the player, clamped to the 100 max. Public so the
   * React item-use bridge can apply consumable healing; only meaningful in play
   * mode (health is fixed in edit/cinematic). Mirrors damagePlayer's guards.
   */
  healPlayer(n: number): void {
    if (this.mode !== "play") return;
    if (!Number.isFinite(n) || n <= 0) return;
    this.health = Math.min(100, this.health + n);
  }

  /**
   * Drive the scene lighting from a time-of-day in [0,1] (0/1 = midnight, 0.5 =
   * noon). A registered mode (e.g. survival) calls this each frame; the engine
   * restores noon via resetEnvironment() whenever no mode is steering it.
   */
  private setTimeOfDay(t: number): void {
    const tt = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0.5;
    const d = Math.max(0, Math.sin(tt * Math.PI)); // 0 at midnight -> 1 at noon
    this.sun.intensity = 0.06 + d * (1.15 - 0.06);
    this.hemi.intensity = 0.18 + d * (0.9 - 0.18);
    this.ambient.intensity = 0.16 + d * (0.5 - 0.16);
    DAY_SUN.lerpColors(NIGHT_SUN, NOON_SUN, d);
    this.sun.color.copy(DAY_SUN);
    DAY_SKY.lerpColors(NIGHT_SKY, NOON_SKY, d);
    (this.scene.background as THREE.Color).copy(DAY_SKY);
    this.scene.fog?.color.copy(DAY_SKY);
    this.sky.setDay(d, SUN_DIR);
  }

  /** Restore the neutral daytime lighting (used between/after modes). */
  private resetEnvironment(): void {
    this.setTimeOfDay(0.5);
  }

  // ---------------------------------------------------------------- creatures
  /** Spawn `count` creatures of `kind` scattered around the world origin. */
  spawnCreatures(kind: string, count = 1): number {
    const made = this.creatures.spawnMany(kind, count, 0, 0, kind === "stalker" ? 18 : 12);
    this.pushState();
    return made;
  }
  clearCreatures() {
    this.creatures.clear();
    this.director.reset();
    this.pushState();
  }

  // ---------------------------------------------------------------- npcs
  /** Spawn a talkable NPC of `defId` (optionally at world x,z; else near origin). */
  spawnNpc(defId: string, x?: number, z?: number): number | null {
    let px: number;
    let pz: number;
    if (x !== undefined && z !== undefined) {
      px = x;
      pz = z;
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 4;
      px = Math.cos(a) * r;
      pz = Math.sin(a) * r;
    }
    const uid = this.npcs.spawn(defId, px, pz);
    this.pushState();
    return uid;
  }

  /** Register the sink the RPG layer pushes loot/kill/quest events to (or null). */
  setRpgEventSink(sink: RpgEventSink | null): void {
    this.rpgSink = sink;
  }

  clearNpcs() {
    if (this.inConversation) this.endNpcConversation();
    this.npcs.clear();
    this.nearbyNpcUid = null;
    this.pushState();
  }

  get npcCount(): number {
    return this.npcs.count;
  }

  /** Track the closest talkable NPC so the UI can prompt "Press E to talk". */
  private updateNpcProximity() {
    if (this.inConversation) return;
    const contact = this.npcs.nearest(this.playerPos, Engine.NPC_TALK_RANGE);
    const uid = contact?.uid ?? null;
    if (uid !== this.nearbyNpcUid) {
      this.nearbyNpcUid = uid;
      this.pushState();
    }
  }

  /** Engage the nearest NPC (play-mode "E"): pause it, face the player, open chat. */
  talkToNearestNpc() {
    if (this.mode !== "play" || this.inConversation) return;
    const contact = this.npcs.nearest(this.playerPos, Engine.NPC_TALK_RANGE);
    if (!contact) return;
    this.activeNpcUid = contact.uid;
    this.inConversation = true;
    this.npcs.setTalking(contact.uid, true);
    this.keys.clear(); // drop any held movement keys
    this.cameras.exitPointerLock(); // free the cursor for the chat overlay
    this.pushState();
  }

  /** Close the active conversation and let the NPC resume wandering. */
  endNpcConversation() {
    if (!this.inConversation) return;
    if (this.activeNpcUid !== null) this.npcs.setTalking(this.activeNpcUid, false);
    this.activeNpcUid = null;
    this.inConversation = false;
    this.pushState();
  }

  // ---------------------------------------------------------------- persistence
  clearWorld() {
    this.history.clear();
    this.world.clear();
    this.navField.clear();
    this.liquids.clear();
    this.net?.emitClear();
    this.pushState();
  }
  exportWorld(): string {
    return this.world.serialize();
  }
  importWorld(json: string) {
    // load() writes through the world cell-by-cell; suppress the dispatcher so a
    // saved ocean isn't seeded into the liquid sim, then reset flow state.
    this.history.clear();
    this.world.suppressEdits = true;
    this.world.load(json);
    this.world.suppressEdits = false;
    this.navField.clear();
    this.liquids.clear();
    // Re-moor the harbor boats against the freshly loaded terrain (a saved
    // world's shoreline may differ from the seed the constructor moored on).
    this.moorBoats();
    this.pushState();
  }
  worldSummary(): string {
    return this.world.summary();
  }
}
