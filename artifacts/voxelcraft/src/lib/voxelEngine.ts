import * as THREE from "three";
import {
  createBossTelegraph,
  createGameRenderer,
  focusDirectionalShadow,
  type BossTelegraph,
} from "./renderPipeline";
import { CHARACTERS, PROPS, ANIMALS, CREATURES, TOOLS, ASSET_BASE, findModelDef, getTemplate, instantiate, type ModelDef } from "./modelLibrary";
import {
  buildVoxelPlayBody,
  tickVoxelPlayLimbs,
  buildGrudgeExplorerTemplate,
} from "./grudgeExplorerRig";
// findModelDef re-exported from modelLibrary / asset-catalog
import { CharacterAnimator } from "./characterAnimator";
import {
  loadoutToStats,
  roleLabel,
  type AllyRole,
  type AllyLoadout,
} from "./allyRoles";
import {
  rollChestLoot,
  rollBlockDrops,
  blockMineHits,
  reduceDamageByDefense,
  type LootStack,
} from "./items";
import type { TrapSpec } from "./gameTypes";
import {
  HarvestWorld,
  getHarvestSession,
  BLOCK_TO_HARVEST,
  getHarvestDef,
  DebrisPool,
  debrisPaletteForFx,
  debrisKindForFx,
  rockDebrisPickMesh,
  solveTwoBone,
  quatFromYToDir,
  slerpQuat,
  ikWeightEnvelope,
  findNamedBone,
  ARM_BONE_CANDIDATES,
  type ProfessionBag,
  type HarvestSwingResult,
  type HarvestAnimIntent,
  type IkHandHint,
  type HarvestActorState,
  type HarvestCursorIntent,
  tickPlayerHarvest,
  tickAllyHarvest,
  cycleHarvestLock,
  HARVEST_SOFT_LOCK_RANGE,
  emptyHarvestActor,
  kenneyCursorCss,
} from "./harvest";
import {
  BLOCK_CATALOG,
  CATALOG_ATLAS_COLS,
  CATALOG_TILE,
} from "./blockCatalogData";
import { blockMeta } from "./blockCatalogMeta";
import { aggressionScale, filterLootStacks } from "./worldContent";
import {
  resolveRoster,
  rosterForVillage,
  fillerVillagerCount,
  VILLAGER_MODEL_TINTS,
  isTvsVillagerModel,
  type VillagerEntry,
} from "./villagers";
import { getInnStaff, isInnStaffNpcId } from "./innStaff";
import { getNpc } from "./npcs";
import {
  DEFAULT_BINDINGS,
  GAME_ACTIONS,
  type Bindings,
  type GameAction,
} from "./keybindings";
import {
  MotionDash,
  comboMotionProfile,
  parseDangerRoomQuery,
  GodDragonArena,
  type BossAspectId,
} from "./dangerRoom";
import type { FleetCharacter } from "./fleetCharacters";
import {
  resolvePlayerAvatar,
  defaultHeldForStyle,
  guestExplorerCharacter,
  type PlayerAvatarPlan,
} from "./playerAvatarResolve";
import { resolvePlayerLocomotion } from "./playerLocomotion";
import { foeBrainFromLoadout, foeClipPack } from "./foeBrains";
import {
  skillBySlot,
  skillForHotbar,
  type WeaponSkillDef,
  type WeaponStyle as SkillWeaponStyle,
} from "./weaponSkills";
import {
  deployBenderEffect,
  effectIdForWeaponSkill,
} from "./benderSpellVfx";
import { tvsFoeBrain } from "./tvsRegistry";
import {
  preloadProductionAssets,
  RACE_COMBAT_TINT,
  productionEnvSummary,
} from "./productionAssets";
import {
  generateLoreSkyKeys,
  getLoreSkyProfile,
  loreSkyForMapTemplate,
  type SkyKey,
} from "./loreSky";
import {
  deployGroundHumanoid,
  diagnoseCharacterLook,
  placeFeetOnTerrain,
  reGroundAfterAnimSample,
} from "./animGrounding";
import {
  isFlyerKey,
  flyerWorldY,
  locomotionClassFor,
  usesFlight,
  usesFeetOnTerrain,
} from "./locomotionClass";
import { stepFlyer, type FlyerState } from "./flightLocomotion";
import {
  cloneScene,
  newId,
  type ArenaSpec,
  type ColliderObject,
  type DungeonSpec,
  type EditorTool,
  type MapSpec,
  type NpcObject,
  type PathObject,
  type PropObject,
  type SceneDoc,
  type SceneObject,
  type TriggerObject,
  type Vec3,
} from "./editorTypes";
import {
  WorldPhysics,
  wantPhysicsDebug,
  looksLikeBuilding,
  VOXEL_CCT,
} from "./physics";
import {
  resolveDungeon,
  dungeonColumn,
  dungeonContent,
  type ResolvedDungeon,
  type DungeonSpike,
} from "./dungeonBuilder";
import { computeFluidFills } from "./fluidFlow";
import {
  createDenseGrassField,
  type GrassFieldHandle,
} from "./islandGrass";
import {
  isRideableWatercraft,
  raftHasModule,
  getRaftTier,
} from "./raftUpgrade";
import { resolveWatercraftStats } from "./shipCatalogBridge";
import { CannonVfxSystem, createCannonballMesh } from "./cannonVfx";
import {
  OceanWaterPolish,
  wantsOceanPolish,
} from "./oceanWaterPolish";
import {
  isMultiMapPack,
  isRealmShellModel,
  stripRealmShellProps,
} from "./realmShellLaw";
import {
  createEnemyBoatState,
  stepEnemyBoat,
  damageEnemyBoat,
  type EnemyBoatState,
} from "./enemyWatercraft";
import {
  actionsForTarget,
  kindFromPropModel,
  labelForTarget,
  seatAnimIntent,
  type InteractMenuPayload,
  type InteractTarget,
  type WorkbenchJobInstance,
  startJob,
  tickJobs,
  jobFamilyFromAction,
  getJobDef,
  deckForWatercraft,
  type DeckSurface,
  buildChestOnDeck,
  placeOnDeck,
  orderAutoHarvest,
  orderAutoProfession,
  pickNearestUnit,
  getOrder,
  allyUnitId,
  type UnitOrder,
  resolveInteractE,
  pickInteractECandidate,
  type InteractECandidate,
  type InteractEKind,
} from "./interact";
import { buildNavGrid, findPath, type NavGrid } from "./dungeonNav";
import {
  DEFAULT_MOVEMENT,
  resolveFoeStats,
  resolveMovement,
  type CustomContent,
  type MovementTuning,
} from "./customContent";
import {
  SEEKER_HOMING,
  SEEKER_SPEED,
  SEEKER_DMG,
  SEEKER_PUSH,
  SEEKER_LIFE,
  SEEKER_MESH_SCALE,
  BEAM_CHARGE_DUR,
  BEAM_RANGE,
  BEAM_RADIUS,
  BEAM_DMG,
  BEAM_PUSH,
  BEAM_FLASH,
  GUN_SEEKER_CD,
  MAX_AIR_JUMPS,
  seekVelocity,
  chargeProgress,
  chargeOrbRadius,
  isPushBlocked,
  beamColorForCharacter,
  BLOCK_ITEM_ABSORB_RANGE,
  canAirJump,
} from "./gunCombat";
import {
  loadProjectileBombTemplate,
  cloneSeekerMesh,
  tickSeekerMesh,
} from "./projectileBombVfx";
import {
  makeBlockDrops,
  stepBlockDrops,
  capBlockDrops,
  type BlockItemDrop,
} from "./blockItemDrops";
import {
  footprintRect,
  planSitePrep,
  rectFromCenter,
  type CellRect,
  type HeightSampler,
  type SitePlan,
} from "./sitePrep";
import {
  ARMOR_PIECES,
  ARMOR_SLOTS,
  COSMETIC_SLOTS,
  HAND_GRIP,
  emptyEquipmentSummary,
  eqDebugEnabled,
  equipmentKey,
  findBone,
  normalizeEquipmentSummary,
  resolveCosmeticAttach,
  resolveHandGrip,
  styleWeaponKey,
  tierTint,
  type AttachPoint,
  type EquipmentSummary,
} from "./characterEquipment";
import {
  OCEAN_MIN_CHUNK,
  oceanHeight,
  pickWorldSites,
  planSiteStamp,
  type SiteCell,
  type WorldSite,
} from "./worldSites";
import {
  assembleWorldFromMcChunks,
  MC_CHUNK_SIZE,
  NOISE_REF,
  chunksAlong,
  prioritizeTiles,
  criticalTileCount,
  suggestStreamRadiusTiles,
  streamLoadUnload,
  useColumnStream,
  enumerateMeshTiles,
} from "./chunkWorld";
import { MC_FP_VIEW, GUN_FP_VIEW, resolveGunViewmodel } from "./mcClonePatterns";

/* ---- first-person play-mode player capsule ----
 * Tuned from dgreenheck/minecraft-threejs-clone Player (height 1.75, r 0.5)
 * + Grudge SI human yardstick — see mcClonePatterns.MC_FP_VIEW. */
const PLAYER_R = MC_FP_VIEW.radiusM;
const PLAYER_H = MC_FP_VIEW.heightM;
const PLAYER_EYE = MC_FP_VIEW.heightM * 0.88;
/** Rapier CCT handle id — WorldPhysics.createPlayerController, not a second controller. */
const PLAYER_CCT_ID = "local";

/* ---- souls-style melee combat tuning (Play mode) ---- */
const STAMINA_MAX = 100;
const STAMINA_REGEN = 26; // per second
const ATTACK_COST = 20;
const DODGE_COST = 28;
const ATTACK_DUR = 0.42; // swing length (seconds)
const ATTACK_HIT_AT = 0.18; // when in the swing the blow lands
const ATTACK_CD = 0.12; // small gap after a swing before the next
const ATTACK_REACH = 3.0; // melee range (world units)
// Vertical engagement band: foe distance is measured horizontally (X/Z), so a
// foe can only see/chase/hit the player when their Y levels are within this many
// blocks. Without it, Y-pinned underground foes (which use distance-only
// awareness) would aggro and strike the player UP THROUGH the floor from deep
// below, draining health for no visible reason.
const FOE_VERT_RANGE = 5;
const MINE_REACH = MC_FP_VIEW.blockReach; // MC clone ray=3; production dig reach
const ATTACK_ARC = 0.45; // dot() threshold — how wide the swing cone is
/* ---- third-person camera + ranged aiming (Play mode) ---- */
const CAM_SHOULDER = 0.7; // lateral over-the-shoulder camera offset (third-person)
const BASE_FOV = MC_FP_VIEW.fovThird; // third-person / default
const FPS_FOV = MC_FP_VIEW.fov; // first-person (clone 70° → 72°)
const ADS_FOV = 38; // zoomed FOV while aiming a ranged shot
// Underground realm: the world extends below y=0 into a cave/lava/dungeon band.
const WORLD_FLOOR = -52; // solid bedrock bottom (never carved away)
const UNDER_TOP = -14; // top of the underground realm band
const UNDER_BOT = -50; // bottom of the underground realm band
const LAVA_LEVEL = -44; // carved deep cells at or below this fill with lava
const RANGED_DMG = 16; // projectile hit damage
const RANGED_COST = 14; // stamina per ranged shot
const RANGED_CD = 0.45; // gap between ranged shots (seconds)
const PROJ_SPEED = 48; // projectile travel speed (units/sec)
const RECOIL_DUR = 0.22; // first-person crossbow draw/recoil kick length (s)
const EQUIP_DUR = 0.26; // first-person equip dip length when the held item changes (s)
const BOLT_PICKUP_RANGE = 1.7; // walk within this of a spent bolt to recover it
/* ---- held consumables & throwables (resolved by heldItemState) ---- */
const CONSUME_DUR = 1.0; // eat/drink raise-to-face length; effect lands at the end (s)
const THROW_CD = 0.7; // min seconds between throws
const THROW_SPEED = 17; // thrown-item launch speed (lobbed; gravity arcs it)
/* ---- bows (arrow ammo) ---- */
const ARROW_SPEED = 34; // arrow launch speed (slower than bolts; gravity arcs the shot)
const ARROW_GRAVITY = 22; // downward acceleration on arrows in flight (units/s²)
/* ---- mage spells (Play mode; require a held magic weapon + mana) ---- */
const MANA_MAX = 100;
const MANA_REGEN = 7; // mana regenerated per second
const SPELL_DEFS = {
  fireball: { cost: 25, cd: 3.0 },
  blizzard: { cost: 35, cd: 9.0 },
  heal: { cost: 30, cd: 6.0 },
  barrier: { cost: 30, cd: 12.0 },
  push: { cost: 18, cd: 4.0 },
} as const;
const FIREBALL_DMG = 24; // direct-hit + epicenter explosion damage
const FIREBALL_RADIUS = 3.2; // explosion blast radius
const FIREBALL_SPEED = 30;
const BLIZZARD_RADIUS = 4.5; // frozen-ground zone radius
const BLIZZARD_DUR = 6; // zone lifetime (seconds)
const BLIZZARD_DPS = 4; // damage per second to foes chilling inside
const BLIZZARD_SLOW = 0.45; // foe speed multiplier while chilled
const BLIZZARD_MAX_RANGE = 26; // furthest the zone can be placed from the caster
const HEAL_AMOUNT = 8;
const BARRIER_ABSORB = 20; // damage soaked before the shield shatters
const BARRIER_DUR = 10; // barrier lifetime (seconds)
const PUSH_RADIUS = 6; // force-push reach
const PUSH_FORCE = 16; // knockback velocity imparted
const PUSH_DMG = 4;
/** The castable spell ids (the keys of SPELL_DEFS). */
export type SpellId = keyof typeof SPELL_DEFS;
// cone geometry points +Y by default — arrows rotate from this axis onto their
// velocity so the tip leads the arc
const UP_AXIS = new THREE.Vector3(0, 1, 0);
const SPELL_IDS = Object.keys(SPELL_DEFS) as SpellId[];
const BOLT_DROP_LIFE = 45; // seconds a recoverable bolt lingers before vanishing
const BOLT_DROP_MAX = 48; // cap on simultaneous recoverable bolts on the ground
const CHEST_OPEN_RANGE = 2.6; // walk within this of a chest to open it (Play mode)
const FORGE_USE_RANGE = 3.2; // walk within this of a forge/anvil to use it (Play mode)
const CANNON_USE_RANGE = 3.4; // walk within this of a cannon to fire (Play mode / E)
const CANNON_CD = 1.65; // seconds between cannon shots
const CANNON_DMG = 48; // heavy ball damage
const CANNON_PROJ_SPEED = 36; // slower, heavier projectile
// Parachute (Play mode): deploy with P while falling, glide down slowly.
// Parachute descent/drift rates live in the movement tuning (Creator presets
// can override them); only the glide cap stays fixed.
const PARACHUTE_GLIDE_MAX = 7.5; // cap on horizontal glide speed while steering (u/s)
const PARACHUTE_OFFSET = 2.6; // canopy height above the player's feet
const PARACHUTE_MIN_AIRTIME = 0.3; // must be airborne this long before it can open (s)
const PARRY_WINDOW = 0.34; // F: window during which a hit is parried
const PARRY_CD = 0.55;
const DODGE_DUR = 0.4; // Q: roll length
const DODGE_IFRAMES = 0.32; // invulnerable window inside the roll
const DODGE_CD = 0.7;
const DODGE_SPEED = 13; // roll velocity
/* ---- dungeon grid pathfinding (Play mode) ---- */
// Max A* path recomputes a combatant group may run per frame, so a big room of
// foes can't tank the frame rate all re-pathing on the same tick.
const NAV_BUDGET_PER_FRAME = 3;
// Minimum seconds between one combatant's path recomputes (throttle per agent).
const NAV_RECOMPUTE_CD = 0.5;

/** Snapshot of play-mode combat state, pushed to React via onCombat. */
export interface CombatBossInfo {
  name: string;
  hp: number;
  maxHp: number;
  stage: number;
  /** Max enrage stages (usually 3). */
  maxStage: number;
  /** 0..1 ground-slam telegraph progress; 0 when not slamming. */
  slamTelegraph: number;
  /** True while boss is winding up a ground slam — dodge the ring. */
  slamIncoming: boolean;
  /** Short readable tip for the HUD. */
  hint: string | null;
}
/** A friendly ally in the player's team, surfaced to the party HUD widget. */
export interface CombatAllyInfo {
  name: string;
  role: AllyRole;
  hp: number;
  maxHp: number;
  dead: boolean;
  /** 1-based party slot for F1–F3 quick keys. */
  slot: number;
  /** Bound quick-key label (e.g. F1). */
  quickKey: string;
  /** Active defensive state for HUD flash. */
  guarding?: boolean;
  dodging?: boolean;
}
export interface CombatState {
  active: boolean;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  parryReady: boolean;
  parryActive: boolean;
  dodgeReady: boolean;
  attacking: boolean;
  hurt: boolean;
  dead: boolean;
  /** Seconds until auto-respawn while dead (0 if alive). */
  respawnIn: number;
  boss: CombatBossInfo | null;
  /** current camera view (drives a small HUD hint) */
  thirdPerson: boolean;
  /** a foe is inside the melee cone — turns the crosshair "hot" */
  aiming: boolean;
  /** lock-on is engaged */
  lockOn: boolean;
  /** name of the locked target (null when not locked) */
  lockName: string | null;
  /** ranged aim mode (ADS) is held — drives the precise crosshair + zoom UI */
  ads: boolean;
  /** a ranged weapon (crossbow) is equipped — shows the ammo/cooldown HUD */
  ranged: boolean;
  /** bolts the player is carrying (drawn from the real inventory) */
  ammo: number;
  /** arrows the player is carrying (bow ammo pool; `ammo` stays the bolt pool) */
  arrows: number;
  /** which ammo pool the held ranged weapon draws from */
  ammoKind: "bolt" | "arrow";
  /** ranged weapon can fire right now (off cooldown + has a bolt) */
  rangedReady: boolean;
  /** a magic weapon (staff/wand) is held — shows the spell bar */
  magic: boolean;
  /** current mana (spells spend it; regenerates over time) */
  mana: number;
  maxMana: number;
  /** remaining barrier absorb (0 = no barrier up) */
  barrier: number;
  /** per-spell bar state: remaining cooldown + castable right now */
  spells: Record<SpellId, { ready: boolean; cd: number }>;
  /** equipped armor defense points (mitigates incoming damage on the HUD) */
  defense: number;
  /** the player's team of friendly allies (empty when fighting solo) */
  allies: CombatAllyInfo[];
  /** Boss encounter has started (allies free to engage). */
  bossFightActive: boolean;
  /** Gun charge 0..1 while holding fire on a seeker gun. */
  gunCharge: number;
  /** Held weapon is the seeker bomb gun. */
  gun: boolean;
  /** Hold-T block active (bindings.block; E is interact) */
  blocking: boolean;
  /** Z sheath — weapons hidden */
  sheathed: boolean;
  /** harvest | combat HUD mode (Hold Q) */
  hudMode: "harvest" | "combat";
  /** Ally focus index for heals (0 = self) */
  allyFocus: number;
  /** Harvest-mode actor (soft-lock + Kenney cursor). */
  harvestPhase?: string;
  harvestLockName?: string | null;
  harvestCursor?: HarvestCursorIntent;
}

type FoeState =
  | "idle"
  | "chase"
  | "windup"
  | "strike"
  | "recover"
  | "stagger"
  | "dead";

/** Per-combatant dungeon path-follow state. Holds the world-space waypoints A*
 *  produced (cell centers from the agent toward its goal), how far along it has
 *  walked, the goal grid cell the path was computed for (so we recompute when
 *  the target crosses into a new cell), and a recompute throttle timer. */
interface NavState {
  path: { x: number; z: number }[];
  idx: number;
  goalGX: number;
  goalGZ: number;
  cooldown: number;
}

/** Index↔name map for compact co-op foe snapshots (FoeSnapshot.st). */
const FOE_STATES: FoeState[] = [
  "idle",
  "chase",
  "windup",
  "strike",
  "recover",
  "stagger",
  "dead",
];

/** Runtime combat agent built on enterPlay from procedural patrols + authored
 *  enemy/boss NPCs. References an existing holder/node (never owns geometry). */
interface Foe {
  holder: THREE.Object3D;
  authored: boolean; // authored node (rebuilt on exit) vs procedural patrol
  isBoss: boolean;
  name: string;
  homeX: number;
  homeZ: number;
  baseScale: number;
  hp: number;
  maxHp: number;
  stagger: number;
  staggerMax: number;
  state: FoeState;
  stateT: number;
  attackCd: number;
  dir: number;
  hitDone: boolean;
  stage: number;
  flashT: number;
  // hit-reaction: a damage-scaled scale "punch" (hitT counts down, hitMag sizes
  // it) plus a knockback velocity (kbX/kbZ) applied + decayed each frame.
  hitT: number;
  hitMag: number;
  kbX: number;
  kbZ: number;
  // blizzard chill: while > 0 the foe moves at BLIZZARD_SLOW speed (optional so
  // existing foe constructors don't all need touching; absent = not chilled)
  slowT?: number;
  deadT: number;
  aggro: number;
  reach: number;
  speed: number;
  dmg: number;
  windup: number;
  aoe: boolean;
  aoeRadius: number;
  // awareness: last position the foe actually saw the player at, plus a memory
  // timer it keeps pursuing for after losing line of sight.
  lastSeenX: number;
  lastSeenZ: number;
  alert: number;
  // skeletal animation (animated box_hero foes only; undefined for static
  // authored meshes, which fall back to transform-only lean/topple)
  animator?: CharacterAnimator;
  style: AttackStyle;
  // underground foes are pinned to a fixed cavern-floor Y instead of snapping to
  // the (far-above) terrain surface; they also use distance-only awareness.
  groundY?: number;
  // Creator link: the custom foe def this foe was built from (mission kill
  // tracking keys off it), its authored loot table, and how far it may enrage
  // (1 = never, 2 = at 50% HP, 3 = again at 25% HP).
  customId?: string | null;
  lootTable?: LootStack[];
  maxStage: number;
  // dungeon grid path-follow state (lazily created; only used in dungeons).
  nav?: NavState;
}

/* =====================================================
   CONSTANTS & DEFAULTS
===================================================== */
export const CHUNK_SIZES = [16, 32, 64, 96, 128, 256, 512, 1024];
/** Minecraft-style generation unit (re-export for UI). */
export { MC_CHUNK_SIZE, MESH_TILE_SIZE, chunksAlong, NOISE_REF } from "./chunkWorld";
/** Mesh tile = MC multiple (32 = 2×16) — see chunkWorld/constants. */
const TILE = 32;
/** Cap concurrent skinned Mixamo combat bodies (perf / three.js best practice). */
const MAX_SKINNED_FOES = 12;
/** Day cycle: real seconds for one full 24h (play mode). ~12 min day. */
const DAY_CYCLE_SECONDS = 720;
/** Shell LOD distance bands (metres / blocks). */
const SHELL_LOD_NEAR = 48;
const SHELL_LOD_FAR = 110;
// How far the camera can see. Geometry past the fog wall is faded out and the
// near-clip + frustum culling stop it from being drawn, so big worlds only pay
// rendering cost for what's actually around the player.
const VIEW_DIST = 256;
const FOG_NEAR = VIEW_DIST * 0.45;
const FOG_FAR = VIEW_DIST;
const CAMERA_FAR = VIEW_DIST + 40;
// The baked "box_hero" Mixamo mesh faces -Z by default; the engine's facing
// math (rotation.y = -dir + PI/2) assumes +Z-forward, so its inner model gets a
// half-turn correction. Tuned visually.
const HUMANOID_FACE_YAW = Math.PI;
// per-role base tints for the (otherwise flat-gray) animated humanoid
type HumanoidRole = "villager" | "zombie" | "hero" | "boss" | "explorer";

/** Transform + held-item snapshot of a player, shared over the co-op network.
 *  Defined here (not imported from coop.ts) so the engine module graph never
 *  pulls in the networking layer (keeps the headless test build clean). */
export interface RemotePlayerState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  held: string | null;
  inWater: boolean;
  dead: boolean;
  /** true only while that peer is in Play mode (has a body in the world). */
  embodied: boolean;
  /** Party tag. Players sharing a non-empty party are friendly (no PvP damage);
   *  empty/null = no party = open to PvP. Mirrors coop's PeerTransform.party. */
  party: string | null;
  /** Visual equipment summary (armor tiers + cosmetic model keys). Untrusted
   *  network data — clamp-normalized before it touches the renderer. Typed
   *  loosely (wire shape) so both co-op and shared-world transports fit;
   *  optional for back-compat with older peers. */
  eq?: {
    armor?: Record<string, string | undefined>;
    cosmetics?: Record<string, string | undefined>;
  } | null;
}

/** Persistent block edit shared over the co-op network. */
export interface RemoteBlockEdit {
  x: number;
  y: number;
  z: number;
  type: string | null;
}

/** Host-authority snapshot of one foe, broadcast to peers each tick. Indexed by
 *  `i` — the foe's position in the (deterministic, shared-world) foes array, so
 *  the same index resolves to the same entity on every client. Defined here (not
 *  imported from coop.ts) so the engine module graph stays networking-free. */
export interface FoeSnapshot {
  i: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  hp: number;
  /** FoeState code — see FOE_STATES. */
  st: number;
  /** boss stage. */
  stg: number;
  /** isBoss. */
  bz: boolean;
}

/** A transient play-mode action broadcast for visuals (and host-side damage via
 *  the separate hit report). melee → swing clip; shoot → bow clip + visual bolt. */
export type CoopAction =
  | { kind: "melee" }
  | {
      kind: "shoot";
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
    }
  | {
      kind: "spell";
      spell: SpellId;
      // origin (caster/zone position) + direction (fireball flight; zeroed for
      // point/self spells)
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
    }
  | {
      // a thrown item (bomb) — origin + launch direction; visual-only for
      // everyone but the thrower (damage stays attacker/host-authoritative)
      kind: "throw";
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      explode: boolean;
    };

/** Peer→host report: the peer landed `dmg` on foe index `i`. The host (foe
 *  authority) applies the damage and re-broadcasts the resulting foe state. */
export interface CoopHit {
  i: number;
  dmg: number;
}

/** Host-side: a player a foe can target. `id` is null for our own local player
 *  and the peer's network id for a remote (co-op) player. */
interface FoeTarget {
  x: number;
  y: number;
  z: number;
  id: string | null;
  /** When set, this target is a friendly ally (not a player) — foe strikes route
   *  to damageAlly() instead of the player/peer damage paths. */
  allyRef?: Ally;
}

/** Runtime friendly combat agent ("the team"): a player-allied NPC built on
 *  enterPlay from ally patrols. Mirrors the Foe state machine but targets the
 *  nearest hostile foe and leashes to the player. References an existing holder
 *  (never owns geometry). Its role/stats come from the ally brain (allyRoles). */
interface Ally {
  holder: THREE.Object3D;
  name: string;
  role: AllyRole;
  baseScale: number;
  homeX: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  state: FoeState;
  stateT: number;
  attackCd: number;
  hitDone: boolean;
  flashT: number;
  hitT: number;
  hitMag: number;
  kbX: number;
  kbZ: number;
  deadT: number;
  // combat profile resolved from the loadout brain
  aggro: number;
  reach: number;
  speed: number;
  dmg: number;
  windup: number;
  ranged: boolean;
  heals: boolean;
  taunts: boolean;
  blocks: boolean;
  blockMitigation: number;
  dodges: boolean;
  followDist: number;
  healCd: number;
  /** Seconds remaining of active guard (mitigates hits). */
  blockT: number;
  blockCd: number;
  /** Full i-frames after a successful dodge roll. */
  dodgeInvulnT: number;
  dodgeCd: number;
  animator?: CharacterAnimator;
  style: AttackStyle;
  // dungeon grid path-follow state (lazily created; only used in dungeons).
  nav?: NavState;
}

// Distinct tint for other players' avatars so they read as "not me".
const REMOTE_TINT = 0x4aa3ff;
type AttackStyle = "unarmed" | "sword" | "magic";
const ROLE_TINT: Record<HumanoidRole, number> = {
  villager: 0x6f9e6a,
  zombie: 0x4f6b34,
  hero: 0x8c97bf,
  boss: 0x7c2230,
  /** Player / explorer beam palette (teal adventurer). */
  explorer: 0x44c9a8,
};
const ROLE_STYLE: Record<HumanoidRole, AttackStyle> = {
  villager: "unarmed",
  zombie: "unarmed",
  hero: "sword",
  boss: "magic",
  explorer: "sword",
};

export interface EngineConfig {
  chunkIdx: number;
  waterLvl: number;
  maxHeight: number;
  noiseType: "simplex" | "perlin";
  scale: number;
  oct: number;
  lac: number;
  gain: number;
  dscale: number;
  dmix: number;
  rscale: number;
  rmix: number;
  basemix: number;
  exp: number;
  snowPct: number;
  treeline: number;
  pineline: number;
  sandPct: number;
  showWater: boolean;
  wireframe: boolean;
  autoRotate: boolean;
  tSpacing: number;
  sparseDens: number;
  treeOak: number;
  treePine: number;
  treeAutumn: number;
  treeMystic: number;
  treeGolden: number;
  treeTropical: number;
  cloudH: number;
  cloudSpeed: number;
  cloudAmt: number;
  cloudSize: number;
  cloudOpa: number;
  tod: number;
}

export const DEFAULTS: EngineConfig = {
  // 256² = 16×16 MC chunks — matches docs/SEED_WORLD_CHUNKS.md playable default
  chunkIdx: 5,
  // Studio TerrainGenerator parity (voxel-engine /studio/): water ~24, max ~90,
  // snow ~62% of max, frequency = world×0.012 → scale = 0.012 * NOISE_REF.
  waterLvl: 24,
  maxHeight: 90,
  noiseType: "simplex",
  scale: 12.288,
  oct: 5,
  lac: 2.15,
  gain: 0.5,
  dscale: 3.0,
  dmix: 0.18,
  rscale: 0.35,
  rmix: 0.42,
  basemix: 0.54,
  exp: 1.35,
  snowPct: 62,
  treeline: 52,
  pineline: 41,
  sandPct: 108,
  showWater: true,
  wireframe: false,
  autoRotate: true,
  tSpacing: 4,
  sparseDens: 20,
  treeOak: 40,
  treePine: 35,
  treeAutumn: 12,
  treeMystic: 6,
  treeGolden: 6,
  treeTropical: 0,
  cloudH: 120,
  cloudSpeed: 0.3,
  cloudAmt: 5,
  cloudSize: 37,
  cloudOpa: 0.88,
  tod: 12,
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/* =====================================================
   PRNG
===================================================== */
function PRNG(seed: number): () => number {
  let s = (seed ^ 0xdeadbeef) >>> 0 || 1;
  return function () {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/* =====================================================
   PERLIN NOISE
===================================================== */
function makePerlin(seed: number): (x: number, y: number) => number {
  const rng = PRNG(seed);
  const perm = new Uint8Array(512);
  let i: number, j: number, tmp: number;
  for (i = 0; i < 256; i++) perm[i] = i;
  for (i = 255; i > 0; i--) {
    j = Math.floor(rng() * (i + 1));
    tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (i = 0; i < 256; i++) perm[i + 256] = perm[i];
  function grad(h: number, x: number, y: number) {
    h &= 3;
    const u = h < 2 ? x : y,
      v = h < 2 ? y : x;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  }
  function fade(t: number) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a: number, b: number, t: number) {
    return a + t * (b - a);
  }
  return function (x: number, y: number) {
    const xi = Math.floor(x) & 255,
      yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x),
      yf = y - Math.floor(y);
    const u = fade(xf),
      v = fade(yf);
    const aa = perm[perm[xi] + yi],
      ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi],
      bb = perm[perm[xi + 1] + yi + 1];
    return (
      lerp(
        lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
        lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u),
        v,
      ) *
        0.5 +
      0.5
    );
  };
}

/* =====================================================
   SIMPLEX NOISE
===================================================== */
function makeSimplex(seed: number): (x: number, y: number) => number {
  const rng = PRNG(seed);
  const perm = new Uint8Array(512);
  let i: number, j: number, tmp: number;
  for (i = 0; i < 256; i++) perm[i] = i;
  for (i = 255; i > 0; i--) {
    j = Math.floor(rng() * (i + 1));
    tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const F2 = 0.5 * (Math.sqrt(3) - 1),
    G2 = (3 - Math.sqrt(3)) / 6;
  const GR = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  function dot(g: number[], x: number, y: number) {
    return g[0] * x + g[1] * y;
  }
  return function (xin: number, yin: number) {
    const s = (xin + yin) * F2,
      ii = Math.floor(xin + s),
      jj = Math.floor(yin + s);
    const t = (ii + jj) * G2,
      x0 = xin - (ii - t),
      y0 = yin - (jj - t);
    let i1: number, j1: number;
    if (x0 > y0) {
      i1 = 1;
      j1 = 0;
    } else {
      i1 = 0;
      j1 = 1;
    }
    const x1 = x0 - i1 + G2,
      y1 = y0 - j1 + G2,
      x2 = x0 - 1 + 2 * G2,
      y2 = y0 - 1 + 2 * G2;
    const ia = ii & 255,
      ja = jj & 255;
    const g0 = perm[ia + perm[ja]] % 8,
      g1 = perm[ia + i1 + perm[ja + j1]] % 8,
      g2 = perm[ia + 1 + perm[ja + 1]] % 8;
    let n0 = 0,
      n1 = 0,
      n2 = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      t0 *= t0;
      n0 = t0 * t0 * dot(GR[g0], x0, y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      t1 *= t1;
      n1 = t1 * t1 * dot(GR[g1], x1, y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      t2 *= t2;
      n2 = t2 * t2 * dot(GR[g2], x2, y2);
    }
    return 70 * (n0 + n1 + n2) * 0.5 + 0.5;
  };
}

type NoiseFn = (x: number, y: number) => number;

function fbm(
  p: NoiseFn,
  x: number,
  y: number,
  oct: number,
  lac: number,
  gain: number,
): number {
  let v = 0,
    a = 0.5,
    f = 1,
    mx = 0;
  for (let i = 0; i < oct; i++) {
    v += a * p(x * f, y * f);
    mx += a;
    a *= gain;
    f *= lac;
  }
  return v / mx;
}

/* =====================================================
   WORLD OVERVIEW (pure, engine-free)
   The seed-deterministic 2D summary of a procedural world: heightmap, biome
   map, water/snow lines, and village/enemy/cavern zone placements. genWorld
   consumes this SAME function, so the pre-game setup map is guaranteed to
   match the terrain the 3D engine builds from the same seed — never let the
   two drift apart. Pure: no THREE/DOM, safe to call without booting the
   engine (the setup screen renders it straight to a 2D canvas).
===================================================== */
export interface WorldZone {
  x: number;
  z: number;
  y: number;
}

export interface WorldCavern {
  x: number;
  z: number;
  y: number;
  dungeon: boolean;
  /** carved room radius (consumed from the same PRNG stream as genWorld) */
  rad: number;
}

export interface WorldOverview {
  CHUNK: number;
  WATER: number;
  heights: Int32Array;
  /** 0 plains, 1 forest, 2 mountain, 3 beach */
  biome: Uint8Array;
  /** 0..1 mountain-belt uplift per column */
  mountMask: Float32Array;
  snowLine: number;
  treeLine: number;
  pineLine: number;
  sandLine: number;
  villages: WorldZone[];
  enemies: WorldZone[];
  caverns: WorldCavern[];
}

export function computeWorldOverview(
  seed: number,
  cfg: EngineConfig = DEFAULTS,
): WorldOverview {
  const CHUNK = CHUNK_SIZES[cfg.chunkIdx] ?? CHUNK_SIZES[DEFAULTS.chunkIdx];
  const WATER = cfg.waterLvl;
  const MAXH = cfg.maxHeight;
  const makeNoise = (s: number): NoiseFn =>
    cfg.noiseType === "simplex" ? makeSimplex(s) : makePerlin(s);

  const pBase = makeNoise(seed);
  const pDetail = makeNoise(seed + 7331);
  const pRidge = makeNoise(seed + 31337);
  const pMount = makeNoise(seed + 4242);
  const pBiome = makeNoise(seed + 909);
  // low-frequency ocean mask — only larger worlds get deep-water basins.
  // Lives in the overview (not genWorld) so the pre-game setup map and the
  // 3D terrain share the same ocean shape.
  const pOcean = makeNoise(seed + 5150);
  const hasOcean = CHUNK >= OCEAN_MIN_CHUNK;

  const snowLine = Math.round(MAXH * (cfg.snowPct / 100));
  const treeLine = Math.round(MAXH * (cfg.treeline / 100));
  const pineLine = Math.round(MAXH * (cfg.pineline / 100));
  const sandLine = Math.round(WATER * (cfg.sandPct / 100));

  // Minecraft-style 16×16 chunks: terrain is assembled from seed+chunkCoords
  // with size-independent noise (NOISE_REF), so any seed creates a coherent
  // infinite field and world size only chooses the loaded window.
  const assembled = assembleWorldFromMcChunks(CHUNK, {
    pBase,
    pDetail,
    pRidge,
    pMount,
    pBiome,
    pOcean,
    hasOcean,
    water: WATER,
    maxH: MAXH,
    snowLine,
    sandLine,
    cfg,
    noiseRef: NOISE_REF,
  });
  const heights = assembled.heights;
  const biome = assembled.biome;
  const mountMask = assembled.mountMask;

  /* ---- zones: village + enemy region centres (PRNG stream seed+70707) ---- */
  const zrng = PRNG(seed + 70707);
  const villages: WorldZone[] = [];
  const enemies: WorldZone[] = [];
  const want = (n: number) => Math.max(1, Math.round((CHUNK / 64) * n));
  const nVillages = want(1.2);
  const nEnemies = want(1.6);
  const far = (
    list: { x: number; z: number }[],
    x: number,
    z: number,
    d: number,
  ) => list.every((p) => Math.abs(p.x - x) + Math.abs(p.z - z) > d);
  const minSep = Math.max(12, CHUNK * 0.18);
  let zattempts = 0;
  while (villages.length < nVillages && zattempts < 400) {
    zattempts++;
    const x = 4 + Math.floor(zrng() * (CHUNK - 8));
    const z = 4 + Math.floor(zrng() * (CHUNK - 8));
    const idx = z * CHUNK + x;
    const h = heights[idx];
    if (h <= WATER + 1 || biome[idx] === 2 || biome[idx] === 3) continue;
    if (!far(villages, x, z, minSep)) continue;
    villages.push({ x, z, y: h });
  }
  zattempts = 0;
  while (enemies.length < nEnemies && zattempts < 400) {
    zattempts++;
    const x = 4 + Math.floor(zrng() * (CHUNK - 8));
    const z = 4 + Math.floor(zrng() * (CHUNK - 8));
    const idx = z * CHUNK + x;
    const h = heights[idx];
    if (h <= WATER) continue;
    if (!far(villages, x, z, minSep) || !far(enemies, x, z, minSep * 0.7))
      continue;
    enemies.push({ x, z, y: h });
  }

  /* ---- underground cavern/dungeon room placements (stream seed+13337).
     Selection only — genWorld does the actual carving with these values, so
     the PRNG consumption order here must mirror genWorld's exactly. ---- */
  const caverns: WorldCavern[] = [];
  const crng = PRNG(seed + 13337);
  const nCaverns = want(2);
  const centre = Math.floor(CHUNK / 2);
  let cattempts = 0;
  while (caverns.length < nCaverns && cattempts < 400) {
    cattempts++;
    const first = caverns.length === 0;
    const x = first ? centre : 6 + Math.floor(crng() * (CHUNK - 12));
    const z = first ? centre : 6 + Math.floor(crng() * (CHUNK - 12));
    if (!first && !far(caverns, x, z, Math.max(16, CHUNK * 0.2))) continue;
    const floorY = UNDER_BOT + 4 + Math.floor(crng() * 10);
    const dungeon = crng() > 0.5;
    const rad = 4 + Math.floor(crng() * 3);
    caverns.push({ x, z, y: floorY, dungeon, rad });
  }

  return {
    CHUNK,
    WATER,
    heights,
    biome,
    mountMask,
    snowLine,
    treeLine,
    pineLine,
    sandLine,
    villages,
    enemies,
    caverns,
  };
}

/* =====================================================
   TREE BUILDERS
===================================================== */
interface TreeBlock {
  dx: number;
  dy: number;
  dz: number;
  type: string;
}

function treeOak(rng: () => number, leafKey: string): TreeBlock[] {
  const blocks: TreeBlock[] = [];
  const th = 4 + Math.floor(rng() * 3),
    lr = 2 + (rng() > 0.4 ? 1 : 0);
  for (let y = 1; y <= th; y++)
    blocks.push({ dx: 0, dy: y, dz: 0, type: "log" });
  const top = th;
  for (let ly = top - 1; ly <= top + 2; ly++) {
    const r = ly >= top ? Math.max(1, lr - 1) : lr;
    for (let lx = -r; lx <= r; lx++)
      for (let lz = -r; lz <= r; lz++) {
        if (lx === 0 && lz === 0 && ly < top) continue;
        if (Math.abs(lx) + Math.abs(lz) <= r && rng() > 0.1)
          blocks.push({ dx: lx, dy: ly, dz: lz, type: "leaves:" + leafKey });
      }
  }
  return blocks;
}

function treePine(rng: () => number): TreeBlock[] {
  const blocks: TreeBlock[] = [];
  const th = 8 + Math.floor(rng() * 7);
  for (let y = 1; y <= th; y++)
    blocks.push({ dx: 0, dy: y, dz: 0, type: "pinelog" });
  blocks.push({ dx: 0, dy: th + 1, dz: 0, type: "leaves:pine" });
  for (let tier = 0; tier < Math.floor(th * 0.7); tier += 2) {
    const y = th - tier,
      r = Math.max(0, Math.floor(tier * 0.5));
    for (let lx = -r; lx <= r; lx++)
      for (let lz = -r; lz <= r; lz++) {
        if (lx === 0 && lz === 0) continue;
        if (Math.abs(lx) + Math.abs(lz) <= r + 1)
          blocks.push({ dx: lx, dy: y, dz: lz, type: "leaves:pine" });
      }
  }
  return blocks;
}

function treeTropical(rng: () => number): TreeBlock[] {
  const blocks: TreeBlock[] = [];
  const th = 7 + Math.floor(rng() * 5);
  for (let y = 1; y <= th; y++)
    blocks.push({ dx: 0, dy: y, dz: 0, type: "log" });
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (let di = 0; di < dirs.length; di++) {
    const dx = dirs[di][0],
      dz = dirs[di][1];
    for (let r = 1; r <= 4; r++) {
      const drop = Math.floor(r * 0.6);
      if (rng() > 0.15)
        blocks.push({
          dx: dx * r,
          dy: th - drop,
          dz: dz * r,
          type: "leaves:leavesTropical",
        });
    }
  }
  blocks.push({ dx: 0, dy: th + 1, dz: 0, type: "leaves:leavesTropical" });
  return blocks;
}

const TREE_BUILDERS: Record<string, (rng: () => number) => TreeBlock[]> = {
  oak: (rng) => treeOak(rng, "leavesOak"),
  pine: treePine,
  autumn: (rng) => treeOak(rng, "leavesAutumn"),
  mystic: (rng) => treeOak(rng, "leavesMystic"),
  golden: (rng) => treeOak(rng, "leavesGolden"),
  tropical: treeTropical,
};

/* =====================================================
   FACE DEFS
===================================================== */
interface FaceDef {
  d: [number, number, number];
  fi: number;
  v: number[][];
  n: [number, number, number];
}
const FACE_DEF: FaceDef[] = [
  {
    d: [1, 0, 0],
    fi: 0,
    v: [
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 0, 1],
    ],
    n: [1, 0, 0],
  },
  {
    d: [-1, 0, 0],
    fi: 1,
    v: [
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
      [0, 0, 0],
    ],
    n: [-1, 0, 0],
  },
  {
    d: [0, 1, 0],
    fi: 2,
    v: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    n: [0, 1, 0],
  },
  {
    d: [0, -1, 0],
    fi: 3,
    v: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    n: [0, -1, 0],
  },
  {
    d: [0, 0, 1],
    fi: 4,
    v: [
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
      [0, 0, 1],
    ],
    n: [0, 0, 1],
  },
  {
    d: [0, 0, -1],
    fi: 5,
    v: [
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
    n: [0, 0, -1],
  },
];
const QUAD_UV = [
  [0, 0],
  [0, 1],
  [1, 1],
  [1, 0],
];
const STONE_SCALE = 1 / 4;
function stoneUV(bx: number, by: number, bz: number, fi: number, vi: number) {
  const ov = FACE_DEF[fi].v[vi],
    wx = bx + ov[0],
    wy = by + ov[1],
    wz = bz + ov[2];
  let u: number, v: number;
  if (fi === 2 || fi === 3) {
    u = wx;
    v = wz;
  } else if (fi === 0 || fi === 1) {
    u = wz;
    v = wy;
  } else {
    u = wx;
    v = wy;
  }
  return [u * STONE_SCALE, v * STONE_SCALE];
}

function isLeafBlock(t: string) {
  return t.indexOf("leaves") !== -1;
}

/* =====================================================
   ENGINE
===================================================== */
export interface GenerateOpts {
  skipLoading?: boolean;
  /** Don't reset the orbit camera target/radius (used for undo/redo regen). */
  keepCamera?: boolean;
}

export type EngineMode = "view" | "editor" | "play";

interface PathMover {
  node: THREE.Object3D;
  path: PathObject;
  t: number;
  speed: number;
}

export type ProgressCb = (pct: number, msg: string) => void;
export type StreamCb = (pct: number) => void;

export class VoxelEngine {
  cfg: EngineConfig;
  private canvas: HTMLCanvasElement;
  private skyCanvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private TEX_SIZE = 64;
  private TEXTURES: Record<string, THREE.CanvasTexture> = {};
  private matCache: Record<string, THREE.MeshLambertMaterial> = {};
  // Pixel-art block atlas (80x80, 5x5 grid of 16px tiles) loaded once and
  // sliced into per-block face textures. Null until loaded; texturing falls
  // back to the procedural canvas textures when it isn't available.
  private blockAtlasImg: HTMLImageElement | null = null;
  private blockAtlasPromise: Promise<void> | null = null;
  // Catalog face-texture atlas (16-col grid of 64px tiles, one per sliced
  // catalog block). Loaded once; catalog blocks fall back to "stone" if absent.
  private catalogAtlasImg: HTMLImageElement | null = null;
  private catalogAtlasPromise: Promise<void> | null = null;
  private ambLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private cloudGroup: THREE.Group;
  private worldGroup: THREE.Group | null = null;
  private cloudOffset = 0;
  private cloudTex: THREE.Texture | null = null; // pixel-art block texture (lazy)
  private lastCloudTime = performance.now();
  private renderCancelToken = { id: 0 };
  private rafId = 0;
  private disposed = false;
  private contextLost = false;
  private orb = {
    theta: -0.35,
    phi: 0.8,
    radius: 130,
    target: new THREE.Vector3(32, 10, 32),
    mx: 0,
    my: 0,
    ldown: false,
    rdown: false,
    touchActive: false,
  };
  onProgress?: ProgressCb;
  onStream?: StreamCb;
  onReady?: () => void;

  // model entities/props
  private entityGroup: THREE.Group | null = null;
  private propGroup: THREE.Group | null = null;
  // Bulk static scatter (palms/rocks) is drawn via InstancedMesh batches — one
  // draw call per prop submesh instead of one per clone. Built in
  // buildInstancedProps, cleared/disposed in clearWorldModels.
  private instancedPropGroup: THREE.Group | null = null;
  // reused per-frame scratch vectors for updatePlay (avoid per-frame GC churn)
  private _sFwd = new THREE.Vector3();
  private _sRight = new THREE.Vector3();
  private _sMove = new THREE.Vector3();
  private _sEye = new THREE.Vector3();
  private _sDir = new THREE.Vector3();
  private _sCamRight = new THREE.Vector3();
  // dev-only render stats overlay (fps / draw calls / triangles)
  private statsEl: HTMLDivElement | null = null;
  private statsLast = 0;
  private statsFrames = 0;
  // Patrolling enemies (static FBX meshes — movement is transform-only). They
  // roam with a wander state machine that follows the terrain surface and turns
  // away from cliffs/water, so they no longer walk in rigid circles or clip
  // through hills.
  private patrols: {
    holder: THREE.Group;
    homeX: number;
    homeZ: number;
    roam: number;
    speed: number;
    dir: number;
    timer: number;
    // underground foes wander on a fixed cavern floor instead of snapping to
    // the (far-above) terrain surface.
    fixedY?: number;
    // combat metadata (procedural enemies become Play-mode foes)
    isBoss?: boolean;
    bossName?: string;
    baseScale?: number;
    // when set, this patrol is a friendly ALLY (built into this.allies by
    // buildAllies, skipped by buildFoes). Carries the loadout the ally brain
    // turns into a combat role.
    ally?: AllyLoadout;
  }[] = [];
  // Animated wandering wildlife (GLB animals). Ground animals: feet on terrain.
  // Flyers (owl/dragon): altitude band — flightLocomotion, never feet snap.
  private critters: {
    holder: THREE.Group;
    mixer: THREE.AnimationMixer;
    actions: Record<string, THREE.AnimationAction>;
    current: THREE.AnimationAction | null;
    modelKey: string;
    homeX: number;
    homeZ: number;
    roam: number;
    speed: number;
    dir: number;
    state: "idle" | "walk";
    timer: number;
    /** phase for flyer bob */
    phaseT: number;
    flyer: boolean;
  }[] = [];
  // Mixers for animals placed via the editor (authored NPCs); rebuilt by
  // respawnAuthored, ticked alongside critters in the render loop.
  private authoredMixers: THREE.AnimationMixer[] = [];
  // Animated humanoids (villagers + procedural enemies) built on the rigged
  // box_hero GLB. Each owns a CharacterAnimator; mixers are ticked in the render
  // loop and driven by the patrol wander (view) or combat AI (play).
  private humanoids: {
    holder: THREE.Group;
    animator: CharacterAnimator;
    role: HumanoidRole;
    style: AttackStyle;
  }[] = [];
  // holder -> animator/style lookup so buildFoes can wire a foe to its rig
  private foeAnim = new Map<THREE.Object3D, { animator: CharacterAnimator; style: AttackStyle }>();
  // World-roster villagers: holder -> roster entry (drives persona chat lookup)
  // plus the nameplate textures/materials WE created (disposed on clear).
  private rosterVillagers = new Map<THREE.Object3D, VillagerEntry>();
  private villagerLabels: {
    tex: THREE.CanvasTexture;
    mat: THREE.SpriteMaterial;
  }[] = [];
  // one cloned+tinted material per (role, source-material), reused across all
  // instances and regenerations so tinting never leaks GPU materials
  private tintCache = new Map<string, THREE.Material>();
  // Bumped on each respawnAuthored() so stale async spawns (whose getTemplate
  // resolved after a newer reset) can detect they're outdated and bail.
  private authoredToken = { id: 0 };
  private modelsToken = { id: 0 };
  // Last inputs handed to populateModels so a villager-roster edit can respawn
  // the procedural scatter (villagers included) without regenerating terrain.
  private lastPopulate: {
    result: {
      CHUNK: number;
      heights: Int32Array;
      biome: Uint8Array;
      WATER: number;
      villages: { x: number; z: number; y: number }[];
      enemies: { x: number; z: number; y: number }[];
      caverns?: { x: number; z: number; y: number; dungeon: boolean }[];
    };
    seed: number;
  } | null = null;

  // render-loop power saving
  private paused = false;
  private frameCount = 0;
  private cullPos = new THREE.Vector3();
  private tabHidden = false;
  /** GF-style fixed-step residual (seconds). */
  private simAccum = 0;
  private static readonly FIXED_DT = 1 / 60;
  private onVisibility = () => {
    this.tabHidden = document.hidden;
    // Drop sim debt when hidden so resume does not explode
    if (document.hidden) this.simAccum = 0;
  };

  /* ---------- EDITOR / PLAY STATE ---------- */
  private mode: EngineMode = "view";
  private scene_: SceneDoc | null = null;
  private editorTool: EditorTool = "select";
  private placeBlockType = "stone";
  private placeProp = "rock4";
  private placeNpcModel = "villager0";
  private selectedId: string | null = null;
  private activePathId: string | null = null;
  private lastSeed = 0;
  // editor "prepare site" toggle: when on, placing a structure prop levels a
  // terrain pad under it (fill/cut), clears vegetation, and door-faces it.
  private prepareSite = true;
  // procedural village building plans (computed in prepareVillageSites during
  // generate(), consumed by populateModels) + all cells any planned/authored
  // structure occupies so scatter props/NPCs can't spawn back inside them.
  private villagePlans: (SitePlan & { cx: number; cz: number })[][] = [];
  private siteOccupied = new Set<string>();

  // persisted world-gen state so blocks can be edited/looked up after gen
  private colMap: number[][] | null = null;
  private typeNames: string[] = [];
  private typeIdMap: Record<string, number> = Object.create(null);
  private heights: Int32Array | null = null;
  private waterLevel = 0;
  private genCHUNK = 0;
  // Pre-made "arena" map bounds (set in genArena, cleared in genWorld). When
  // active, the mining guard treats the bedrock floor + perimeter walls as
  // unbreakable. arenaBedrockTop = -Infinity means no arena is loaded.
  private arenaActive = false;
  private arenaBedrockTop = -Infinity;
  private arenaWallT = 0;
  // Unbreakable cover-column footprints (set in genArena, used by the mine guard).
  private arenaPillars: {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    top: number;
  }[] = [];
  /** Dense grass shader field (pirate island / meadow arenas). */
  private grassField: GrassFieldHandle | null = null;
  private grassFieldTime = 0;
  /** Play HUD mode from React — harvest RMB opens context menu; combat keeps ADS. */
  private playHudMode: "harvest" | "combat" = "harvest";
  /** Timed station jobs (lumber/ore/mystic/cook/craft). */
  private workbenchJobs: WorkbenchJobInstance[] = [];
  /** Deck surfaces for rafts / pads (place items + build chests). */
  private decks = new Map<string, DeckSurface>();
  // Pre-made "dungeon" map state (set in genDungeon, cleared elsewhere). When
  // active, the mining guard keeps the rock walls + bedrock unbreakable (only
  // ore/stone interiors + cracked-wall passages stay mineable), and `dungeon`
  // (the resolved grid) drives the mine guard. `dungeonSpikes` are spike-trap
  // hazards that damage the player who stands on them (DoT in updatePlay).
  private dungeonActive = false;
  private dungeon: ResolvedDungeon | null = null;
  private dungeonSpikes: DungeonSpike[] = [];
  private dungeonSpikeAcc = 0;
  // Walkable cost grid for dungeon A* pathfinding (built with the dungeon, null
  // in arenas/infinite worlds where foes/allies fall back to steering).
  private navGrid: NavGrid | null = null;
  // Per-AI-group A* recompute counter, reset at the top of each update pass and
  // capped by NAV_BUDGET_PER_FRAME so large fights don't spike the frame.
  private navComputeThisFrame = 0;
  private getBlockFn:
    | ((x: number, y: number, z: number) => string | null)
    | null = null;
  private tileMeshes = new Map<string, THREE.Group>();
  /** When true, only keep a ring of mesh tiles around the player (large windows). */
  private meshStreamActive = false;
  /** Last focus cell used for stream load/unload (throttle). */
  private streamFocusKey = "";
  /** Night-edge latch for session `survive_dusk` (fires once per dusk). */
  private nightLatch = false;
  // Mining progress for hardness-gated blocks: accumulates swings on a single
  // cell; resets when the player targets a different cell. Catalog blocks need
  // `blockMineHits()` swings before they break.
  private mineProgress: { key: string; hits: number } | null = null;
  /** Harvest world (nodes, colliders layers, respawn). Shared with React session. */
  private harvestWorld: HarvestWorld = getHarvestSession();
  private harvestProfessions: ProfessionBag = {};
  private heldToolItemId: string | null = null;
  private harvestTickAcc = 0;
  /** Player HUD Auto Harvest toggle — engine ticks swings without LMB. */
  private playerAutoHarvest = false;
  private autoHarvestCd = 0;
  private static readonly AUTO_HARVEST_INTERVAL = 0.55;
  private static readonly AUTO_HARVEST_RANGE = 4.2;
  private lastHarvestAnim: HarvestAnimIntent | null = null;
  /** Harvest HUD actor — default soft-lock + IK aim + Kenney cursor. */
  private harvestActor: HarvestActorState = emptyHarvestActor();
  private harvestLockId: string | null = null;
  private harvestHoverId: string | null = null;
  private harvestCursor: HarvestCursorIntent = "default";
  private harvestLockRing: THREE.Mesh | null = null;
  /** Active two-bone IK strike (third-person arm → hit point). */
  private harvestIk: {
    target: THREE.Vector3;
    peak: number;
    blendIn: number;
    hold: number;
    blendOut: number;
    elapsed: number;
    poleSign: 1 | -1;
    instanceId?: string;
    locationId?: string;
  } | null = null;
  /** Instanced harvest debris + pure collider sim. */
  private debrisPool = new DebrisPool({ max: 256, planeY: 0, gravity: 18, substeps: 4 });
  private debrisMesh: THREE.InstancedMesh | null = null;
  private debrisMeshFoliage: THREE.InstancedMesh | null = null;
  private debrisDummy = new THREE.Object3D();
  private debrisColors: number[] = debrisPaletteForFx("dust");
  private debrisMat: THREE.MeshStandardMaterial | null = null;

  private authoredGroup: THREE.Group | null = null; // authored props + npcs
  private gizmoGroup: THREE.Group | null = null; // colliders / triggers / paths
  private selectionBox: THREE.Object3D | null = null;
  /**
   * Rapier world physics (heightfield + authored cuboids + player CCT).
   * On-foot play uses WorldPhysics.createPlayerController (VOXEL_CCT).
   * Swim / parachute / climb / boat keep the voxel AABB path.
   */
  private worldPhysics: WorldPhysics | null = null;
  private worldPhysicsInit: Promise<void> | null = null;

  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private pointerDown = { x: 0, y: 0, t: 0, moved: false, active: false };

  // play-mode first-person controller
  private playKeys: Record<string, boolean> = Object.create(null);
  // Player-customizable Play-mode controls. `bindings` maps each action to an
  // input token; `actionByToken` is the reverse lookup (token → actions) rebuilt
  // whenever the bindings change, used by the keydown/mouse dispatchers.
  private bindings: Bindings = { ...DEFAULT_BINDINGS };
  private actionByToken: Map<string, GameAction[]> = this.buildActionByToken(
    DEFAULT_BINDINGS,
  );
  private playYaw = 0;
  private playPitch = 0;
  private playPos = new THREE.Vector3();
  private playVel = new THREE.Vector3();
  // A server-persisted transform to restore on the next enterPlay (shared
  // persistent world): consumed once so the player spawns where they left off.
  private pendingPlaySpawn: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
  } | null = null;
  private playOnGround = false;
  private playInWater = false;
  // damage-over-time accumulator while standing/swimming in lava
  private lavaDmgAcc = 0;
  // boat mounts: rowboat holders placed in the world, plus the one the player is
  // currently driving (null when on foot) and its heading/throttle.
  private boats: THREE.Object3D[] = [];
  // Placeable / deck-mounted naval cannons (cannon.glb). E fires a heavy shot.
  private cannons: {
    holder: THREE.Object3D;
    cd: number;
    recoilT: number;
    boat: THREE.Object3D | null;
  }[] = [];
  // openable world chests (villages + dungeon rooms). Walking up to one in Play
  // mode and pressing E grants loot once; `dungeon` chests roll richer loot.
  // The GLB chest carries a rigged lid-open clip — when present we play it on
  // open (mixer ticked via chestAnims); otherwise fall back to the tilt cue.
  private chests: {
    holder: THREE.Object3D;
    dungeon: boolean;
    opened: boolean;
    mixer?: THREE.AnimationMixer | null;
    open?: THREE.AnimationAction | null;
  }[] = [];
  // mixers of chests whose lid-open clip is playing (short one-shots; ticked in
  // animate, cleared whenever the chest list resets)
  private chestAnims: THREE.AnimationMixer[] = [];
  /**
   * Dungeon door leaves: hinged swing on Interact (E) only — never idle-animate.
   * `open` is the target; `amount` lerps in the play loop. Yaw base stored so
   * we can offset ±90° for open without losing wall orientation.
   */
  private dungeonDoors: {
    holder: THREE.Object3D;
    baseYaw: number;
    open: boolean;
    amount: number;
    hinge: number; // +1 or -1 swing direction
  }[] = [];
  // blacksmith forges/anvils (villages). Walking up to one in Play mode and
  // pressing E opens the React crafting/forge UI to craft RPG weapons.
  private forges: THREE.Object3D[] = [];
  // true while a blocking UI (the forge bench) is open over Play mode — pauses
  // input/sim so the player can't walk/fight blindly behind the modal.
  private playPaused = false;
  // Creator: movement tuning applied to the Play controller (resolved from the
  // scene's active movement preset on enterPlay) + reach-mission targets.
  private movement: MovementTuning = { ...DEFAULT_MOVEMENT };
  private reachTargets: {
    id: string;
    x: number;
    y: number;
    z: number;
    radius: number;
  }[] = [];
  private reachFired = new Set<string>();
  private reachAcc = 0;
  // Glowing beacons rendered at accepted, unfired reach-mission targets so the
  // player can navigate to the spot (light beam + pulsing ground ring). Keyed
  // by mission id; visible only in Play mode. Own their geometry/materials.
  private reachMarkers = new Map<
    string,
    {
      group: THREE.Group;
      ring: THREE.Mesh;
      beam: THREE.Mesh;
      radius: number;
    }
  >();
  private mountedBoat: THREE.Object3D | null = null;
  private boatHeading = 0;
  private boatSpeed = 0;
  /** Showcase-grade cannon trails/splashes (Pirates in the sea parity). */
  private cannonVfx: CannonVfxSystem | null = null;
  /** Animated ocean plane for pirate / coastal maps. */
  private oceanPolish: OceanWaterPolish | null = null;
  /** Hostile sail craft that pursue + fire deck guns. */
  private enemyBoats: EnemyBoatState[] = [];
  private worldDisplayName = "";
  // Parachute (Play mode): deploy with P while falling to glide down slowly with
  // WASD steering. The canopy is a cloned shared template (detach, never dispose);
  // `parachuteToken` guards stale async loads, `airborneT` gates deploy.
  private parachuteOpen = false;
  private parachuteMesh: THREE.Group | null = null;
  private parachuteToken = 0;
  private airborneT = 0;
  // last contextual hint pushed to React (deduped so we only emit on change)
  private lastPrompt: string | null = null;
  private pointerLocked = false;
  private lastPlayTime = 0;
  private movers: PathMover[] = [];
  private firedTriggers = new Set<string>();
  private insideTriggers = new Set<string>();
  // Editor context saved when entering Play so it can be restored on exit:
  // the orbit camera, the selected object, and whether we came from the editor.
  private playReturnOrb: {
    theta: number;
    phi: number;
    radius: number;
    target: THREE.Vector3;
  } | null = null;
  private playReturnSelection: string | null = null;
  private playReturnToEditor = false;
  // Set true when Play actually mutates authored objects (path/patrol movement
  // or a spawn trigger). Lets exit skip the authored rebuild when nothing moved.
  private playDirty = false;

  // first-person held item (tool/weapon view-model), parented to the camera
  private heldHolder: THREE.Group | null = null;
  private heldKey: string | null = null;
  /** Active hotbar index (0–8) mirrored from React for Tap-Q swap. */
  private heldSlot = 0;
  private heldToken = 0;
  private heldBob = 0;
  // optional weapon damage for the held item (set from the React inventory via
  // setHeldItem meta); when present it overrides the string-matched weaponDamage.
  private heldDamage: number | null = null;
  // held placeable trap (when the active item is a trap): its spec + the
  // inventory id + how many the player carries. Left-click places one.
  private heldTrap: TrapSpec | null = null;
  private heldTrapItemId: string | null = null;
  private heldTrapCount = 0;
  // held consumable (food/potion): what one use restores. Left-click starts a
  // short raise-to-face sip/bite; the effect applies when the timer completes.
  private heldConsume: { heal: number; mana: number } | null = null;
  // held throwable (bomb): impact damage + optional AOE detonation.
  private heldThrow: { damage: number; radius: number; explode?: boolean } | null =
    null;
  // the inventory id + count backing the held consumable/throwable — using one
  // fires onItemUsed(itemId) so React removes it from the inventory (the same
  // contract as onTrapPlaced).
  private heldUseItemId: string | null = null;
  private heldUseCount = 0;
  // held placeable block (terrain / catalog) — LMB places one cell under the
  // crosshair and consumes via onItemUsed (same contract as traps/consumables).
  private heldPlaceType: string | null = null;
  private heldPlaceItemId: string | null = null;
  private heldPlaceCount = 0;
  // seconds left in the eat/drink raise (0 = idle); effect applies at 0
  private consumeT = 0;
  // throw rate-limit countdown (seconds)
  private throwCd = 0;

  /* ---------- camera view + player avatar (Play mode) ---------- */
  // "first" = classic FPS eye camera + held view-model; "third" = orbit-behind
  // camera that shows the animated player avatar. Toggled with V.
  private camView: "first" | "third" = "third";
  private camDist = 6.2; // desired third-person follow distance
  private camDistCur = 5.2; // smoothed distance after terrain collision pull-in
  // visible Minecraft-style voxel body, shown in third-person
  private playerAvatar: THREE.Group | null = null;
  /** Throttle auto-rebuild when body is missing mid-play */
  private avatarRebuildAcc = 0;
  private playerAnimator: CharacterAnimator | null = null;
  private playerToken = 0; // guards stale async avatar builds across enter/exit

  // ---- modular visual equipment (held weapon / armor / cosmetics) ----
  // The local player's summary (mirrored from the React inventory via
  // setEquipment and broadcast in getLocalPlayerState). Per-rig attachments are
  // tracked in equipRigs so re-applies detach the old set first — attachments
  // are clones/procedural meshes on shared cached geo+materials, so they are
  // ONLY ever detached, never disposed (template-cache invariant). The caches
  // themselves are engine-lifetime and disposed in dispose().
  private localEquip: EquipmentSummary = emptyEquipmentSummary();
  private equipRigs = new WeakMap<
    THREE.Object3D,
    { objs: THREE.Object3D[]; key: string; token: number }
  >();
  private equipGeoCache = new Map<string, THREE.BoxGeometry>();
  private equipMatCache = new Map<string, THREE.MeshStandardMaterial>();

  // ---- co-op (WebRTC P2P) remote players ----
  // Latest received transform per peer (always updated synchronously from the
  // network); avatars are built lazily from these by the render tick so an async
  // template load never races a state update. Names persist across rebuilds.
  private remoteStates = new Map<string, RemotePlayerState>();
  private remoteNames = new Map<string, string>();
  private remoteTokens = new Map<string, number>();
  private remoteAvatars = new Map<
    string,
    {
      holder: THREE.Group;
      animator: CharacterAnimator | null;
      labelTex: THREE.CanvasTexture;
      labelMat: THREE.SpriteMaterial;
      cur: { x: number; y: number; z: number; yaw: number };
      token: number;
    }
  >();
  // set true while applying a remote block edit so it isn't re-broadcast (loop guard)
  private applyingRemote = false;
  // lock-on targeting: the foe currently locked, an aim flag (a foe is inside the
  // melee cone), and a ground ring marking the locked target.
  private lockTarget: Foe | null = null;
  private aimingFoe = false;
  private lockMarker: THREE.Mesh | null = null;
  // ranged aiming: ADS hold (RMB) zooms the FOV; left-click while held fires a
  // projectile toward the crosshair. Projectiles share one geo/material.
  private adsActive = false;
  private rangedCd = 0;
  // live bolt count for the equipped ranged weapon. Synced from the React
  // inventory on entering Play (setAmmo), consumed per shot, and restocked by
  // recovering spent bolts off the ground. Mirrored back to the inventory via
  // the onCombat snapshot — no passive refill.
  private playAmmo = 0;
  // live arrow count (the bow ammo pool; playAmmo stays the bolt pool). Same
  // lifecycle: seeded via setAmmo, consumed per shot, restocked from drops,
  // mirrored back through onCombat.
  private playArrows = 0;
  // true while the held item is a ranged weapon (crossbow): left-click fires a
  // projectile (instead of melee) and the HUD shows the ammo/cooldown.
  private heldRanged = false;
  // seeker bomb gun (projectilebomb.glb) — barrel seekers + charged beams.
  private heldGun = false;
  // which ammo pool the held ranged weapon draws from (bows fire arrows).
  private heldAmmo: "bolt" | "arrow" = "bolt";
  // true while the held item is a magic weapon (staff/wand): the spell bar is
  // live and the spell keybinds cast.
  private heldMagic = false;
  // gun charge (seconds held on attack); release fires beam if full.
  private gunChargeT = 0;
  private gunCharging = false;
  private gunChargeOrb: THREE.Mesh | null = null;
  private beamColor = 0x44e0ff;
  // double-jump air charges (reset on land).
  private airJumpsLeft = MAX_AIR_JUMPS;
  private jumpHeldPrev = false;
  // climb latch while against a wall face.
  private climbLatchT = 0;
  // boss fight gate: allies stay behind player until boss engages.
  private bossFightActive = false;
  // ally quick-command focus (0-based; -1 = none).
  private allyFocus = -1;
  // broken blocks → world item drops (absorb within 4 blocks).
  private blockItemDrops: BlockItemDrop[] = [];
  private blockDropMeshes: THREE.Object3D[] = [];
  private blockDropGeo: THREE.BoxGeometry | null = null;
  private blockDropMat: THREE.MeshStandardMaterial | null = null;
  private gunFxT = 0;
  /* ---- mage spells ---- */
  private playMana = MANA_MAX;
  private spellCds: Record<SpellId, number> = {
    fireball: 0,
    blizzard: 0,
    heal: 0,
    barrier: 0,
    push: 0,
  };
  // active damage-absorbing barrier: remaining absorb + lifetime + the bubble
  // mesh that follows the player (owned geo/material, disposed on clear).
  private barrierHp = 0;
  private barrierT = 0;
  private barrierMesh: THREE.Mesh | null = null;
  // active blizzard ground zones. `visual` zones (remote casters') render but
  // never damage — the caster's own client owns the DoT (peer hits relay to the
  // host through the same coopIsPeer path projectiles use).
  private blizzards: {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    t: number;
    acc: number;
    visual: boolean;
  }[] = [];
  private blizzardGeo: THREE.CylinderGeometry | null = null;
  private blizzardMat: THREE.MeshBasicMaterial | null = null;
  private fireMat: THREE.MeshBasicMaterial | null = null;
  private arrowGeo: THREE.ConeGeometry | null = null;
  private arrowMat: THREE.MeshStandardMaterial | null = null;
  // countdown that drives a small first-person draw/recoil kick on the crossbow
  // view-model after each shot (seconds).
  private heldRecoilT = 0;
  private projectiles: {
    /** sphere Mesh for bolts/arrows/fire; a cloned TNT model Group for thrown */
    mesh: THREE.Object3D;
    vel: THREE.Vector3;
    life: number;
    dmg: number;
    /** what was fired: bolts fly flat, arrows arc under gravity and drop as
     *  recoverable arrows, fireballs explode on impact, thrown items (bombs)
     *  arc and detonate/damage on impact; seeker homes; beam is a flash path */
    kind: "bolt" | "arrow" | "fire" | "thrown" | "seeker" | "beam" | "cannon";
    /** thrown-only: AOE blast radius on impact (0/absent = direct hit only) */
    aoe?: number;
    /** seeker/beam: physical knockback impulse (unless blocked) */
    push?: number;
    /** beam path color */
    color?: number;
  }[] = [];
  private projGeo: THREE.SphereGeometry | null = null;
  private projMat: THREE.MeshBasicMaterial | null = null;
  // ---- co-op combat sync ----
  // When this client is a non-host peer in a session, the host owns foe AI /
  // positions / hp / death; the local foe sim is replaced by host snapshots and
  // local hits are reported to the host instead of applied directly.
  private coopActive = false;
  private coopHost = false;
  // local player's party tag (uppercased, or null for none). Players sharing a
  // non-empty party are friendly — PvP melee/projectile/explosion damage between
  // them is suppressed. Mirrored into getLocalPlayerState so peers learn it.
  private localParty: string | null = null;
  // latest host-broadcast foe snapshots, keyed by foe index (see applyRemoteFoes).
  private remoteFoeStates = new Map<number, FoeSnapshot>();
  // visual-only bolts spawned from other players' shoot actions — no damage
  // (the shooter's own client + the host own the real hit/damage). Share the
  // projGeo/projMat (detach only, never dispose per-shot).
  private coopProjectiles: {
    mesh: THREE.Object3D;
    vel: THREE.Vector3;
    life: number;
    /** thrown items arc under gravity; a flagged one flashes on impact */
    gravity?: boolean;
    flash?: boolean;
  }[] = [];
  // recoverable bolts dropped where spent shots land; walking over one restocks
  // a bolt. Meshes share one geo/material (detach only, never dispose per-drop).
  private boltDrops: { mesh: THREE.Mesh; life: number; kind: "bolt" | "arrow" }[] = [];
  private boltGeo: THREE.ConeGeometry | null = null;
  private boltMat: THREE.MeshStandardMaterial | null = null;
  // procedural crossbow view-model (built once, reused) + its disposables.
  private crossbowVM: THREE.Group | null = null;
  private crossbowDisposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  // procedural round-bomb view-model (throwables with no catalog model) + the
  // shared geo/material its thrown projectiles reuse (detach-only per shot).
  private bombVM: THREE.Group | null = null;
  private bombDisposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  // cached TNT model template for thrown bombs (preloaded on enterPlay; falls
  // back to the procedural iron sphere until it resolves)
  private tntTmpl: Parameters<typeof instantiate>[1] | null = null;
  private bombGeo: THREE.SphereGeometry | null = null;
  private bombMat: THREE.MeshStandardMaterial | null = null;
  // first-person right arm/hand (our own procedural voxel look) that holds the
  // tool. A persistent child of heldHolder so it bobs/swings with the tool; the
  // tool lives in a separate heldToolHolder that setHeldItem swaps without ever
  // clearing the arm. Geometry/materials tracked for disposal.
  private heldArm: THREE.Group | null = null;
  private heldToolHolder: THREE.Group | null = null;
  private armDisposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  /** Complete arms+gun viewmodel (Stavich) — hides blocky arm while active. */
  private heldVmMixer: THREE.AnimationMixer | null = null;
  private heldVmActive = false;
  // brief equip dip (seconds) played whenever the held item changes — the hand
  // drops out of view and rises back with the new item.
  private heldEquipT = 0;

  /* ---------- souls-style combat (Play mode) ---------- */
  private foes: Foe[] = [];
  // friendly combat agents ("the team"); built on enterPlay from ally patrols.
  private allies: Ally[] = [];
  private playHealth = 20;
  private playMaxHealth = 20;
  private playStamina = STAMINA_MAX;
  private playAttackT = 0; // remaining swing time (>0 while swinging)
  private playAttackCd = 0;
  private playAttackHit = false; // blow already applied this swing
  private playParryT = 0; // remaining parry window
  private playParryCd = 0;
  private playDodgeT = 0; // remaining roll time
  private playDodgeCd = 0;
  private playDodgeDir = new THREE.Vector3();
  private playHurtT = 0; // hurt flash timer
  private playDead = false;
  private playRespawnT = 0;
  private combatEmitAcc = 0;
  /** Danger-room MM body lunge (peak → rebound settle) on melee swings */
  private readonly motionDash = new MotionDash();
  private comboStage = 0;
  private lastComboAt = 0;
  /** God-aspect / Namma arena (URL ?boss=) — danger-room test targets */
  private godDragonArena: GodDragonArena | null = null;
  private dangerRoomEnabled = false;
  /** Active fleet hero (Builder 4-slot / grudge6) — drives avatar + VFX */
  private fleetPlayer: FleetCharacter | null = null;
  private avatarPlan: PlayerAvatarPlan | null = null;
  /** RMB hard focus (strafe toward soft-lock) — danger-room parity */
  private focusStrafe = false;
  private rmbDownAt = 0;
  private rmbMoved = false;
  /** Canonical combat: hold-T block, E interact, Z sheath, Q hold/tap mode */
  private playBlocking = false;
  private weaponsSheathed = false;
  private qDownAt = 0;
  private qHoldTimer: ReturnType<typeof setTimeout> | null = null;
  /** Hold-Q radial is open (mode pick, not yet confirmed). */
  private modeRadialOpen = false;
  private modeRadialHover: "combat" | "harvest" | null = null;
  private static readonly Q_HOLD_MS = 220;
  private static readonly DOUBLE_TAP_MS = 260;
  private lastMoveTap = new Map<string, number>();
  private allyFocusIdx = 0;
  // equipped armor defense points; mitigates incoming damage in damagePlayer.
  // Mirrored from the React equipment loadout via setArmorDefense.
  private playArmorDef = 0;
  // boss telegraph (fill + edge + pulse) — readable ground-slam AOE
  private bossTelegraph: BossTelegraph | null = null;

  /* ---------- placeable traps (Play mode) ---------- */
  // Traps placed by the player in Play mode. Each owns a visible mesh + the
  // baked spec; spike/fire/snare re-arm after a cooldown, bombs are one-shot.
  private traps: {
    mesh: THREE.Object3D;
    spec: TrapSpec;
    x: number;
    z: number;
    y: number;
    cooldown: number; // re-arm timer (spike/fire/snare); 0 = armed
    burnT: number; // remaining fire-DoT window (fire only)
  }[] = [];
  // shared trap geo/materials by trap type (disposed on teardown, not detached).
  private trapGeo: THREE.BufferGeometry | null = null;
  private trapMats: Record<string, THREE.Material> = {};

  /* ---------- impact FX (Play-mode particles + flashes) ---------- */
  // Short-lived particle bits flung out by trap triggers and weapon hits, plus
  // expanding fade-out "flash" rings for fire/bomb blasts. Purely visual; ticked
  // every frame in animate() and cleared on Play exit / teardown. Particle meshes
  // share one tiny geometry; flash spheres share one sphere geo. Materials are
  // cached by color (opaque for bits, per-flash transparent clones for flashes).
  private fxBits: {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    grav: number;
  }[] = [];
  private fxFlashes: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    life: number;
    maxLife: number;
    from: number;
    to: number;
    op: number;
  }[] = [];
  private fxBitGeo: THREE.BufferGeometry | null = null;
  private fxFlashGeo: THREE.BufferGeometry | null = null;
  private fxBitMats = new Map<number, THREE.MeshBasicMaterial>();

  /* ---------- audio (synthesized SFX, no asset files) ---------- */
  // A lazily-created WebAudio context drives all play-mode sound effects. Sounds
  // are synthesized on the fly (oscillators + a shared noise buffer) so there are
  // no audio files to ship. Created/resumed on entering Play (a user gesture).
  private audioCtx: AudioContext | null = null;
  private audioMaster: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  // undo / redo
  private undoStack: SceneDoc[] = [];
  private redoStack: SceneDoc[] = [];

  // callbacks for the React editor UI
  onSceneChange?: (scene: SceneDoc) => void;
  onSelect?: (obj: SceneObject | null) => void;
  onTrigger?: (t: TriggerObject) => void;
  onModeChange?: (mode: EngineMode) => void;
  /** Play-mode combat snapshot (stamina/health/boss/etc), throttled. */
  onCombat?: (s: CombatState) => void;
  /** Contextual play-mode hint (e.g. "Press E to board"); null clears it. */
  onPrompt?: (text: string | null) => void;
  /** Loot rolled from mining a block — React folds it into inventory directly. */
  onLoot?: (loot: LootStack[]) => void;
  /**
   * Harvest system event (node swing / block profession resolve) — professions,
   * anim intent, location UUIDs. React updates save + VFX.
   */
  onHarvest?: (result: HarvestSwingResult) => void;
  /** An opened world chest's contents — React shows a container window to take
   *  from (instead of silent auto-loot). `dungeon` flags richer chests. */
  onOpenContainer?: (loot: LootStack[], dungeon: boolean) => void;
  /** A placeable trap was placed in Play mode — React removes one from inventory. */
  onTrapPlaced?: (itemId: string) => void;
  /** A held consumable/throwable was used (eaten/drunk/thrown) in Play mode —
   *  React removes one from the inventory (same contract as onTrapPlaced). */
  onItemUsed?: (itemId: string) => void;
  /** Player pressed E at a blacksmith forge — React opens the forge/crafting UI. */
  onOpenForge?: () => void;
  /** E while a play UI is open — React closes it and returns true. */
  onCloseUi?: () => boolean;
  /** E prompt: true when container / bench / help / settings is up. */
  onQueryUiOpen?: () => boolean;
  /** E on a vendor prop — React opens talk / shop. */
  onTalkVendor?: (id: string, label: string) => void;
  /** E on a friendly ally — React opens talk. */
  onTalkFriendly?: (id: string, label: string) => void;
  /**
   * Harvest-mode RMB context menu (uMMORPG interactable dropdown).
   * React renders InteractContextMenu; null = closed.
   */
  onInteractMenu?: (menu: InteractMenuPayload | null) => void;
  /** Hold-Q mode switch (combat ↔ harvest) — sync React PlayModeHud */
  onPlayHudModeChange?: (mode: "harvest" | "combat") => void;
  /**
   * Hold-Q radial: open while held, hover selection, confirm on release.
   * open=true starts radial; open=false with mode confirms; open=false without cancels.
   */
  onModeRadial?: (state: {
    open: boolean;
    hover: "combat" | "harvest" | null;
    confirmed?: "combat" | "harvest" | null;
  }) => void;
  /** Tap-Q weapon/tool swap — React sets held inventory slot */
  onHotbarSwap?: (slotIndex: number) => void;
  /** Timed workbench / refinery job completed — React grants loot + profession XP. */
  onWorkbenchJobDone?: (job: WorkbenchJobInstance, output: {
    itemId: string;
    name: string;
    emoji: string;
    count: number;
  }) => void;
  /** A foe died in Play mode — React advances kill-mission progress. customId
   *  is the Creator foe def id when this foe was built from one. */
  onFoeKilled?: (kill: {
    name: string;
    isBoss: boolean;
    customId: string | null;
  }) => void;
  /** The player entered a reach-mission target radius (id = mission id). */
  onReachTarget?: (id: string) => void;
  /**
   * Play-mode clock: hour 0–24 and whether currently night (tod &lt; 6 or ≥ 19).
   * Fires on auto day-cycle ticks and when night edge is crossed (survive_dusk).
   */
  onTimeOfDay?: (tod: number, isNight: boolean, nightEdge: boolean) => void;
  // Fired when the WebGL context is lost (GPU reset / driver crash / browser
  // throttling a long-lived tab). React surfaces a reload prompt — we don't try
  // to rebuild every GPU buffer in place, a clean remount is safer.
  onContextLost?: () => void;
  /** A persistent block edit was made locally (editor) — co-op relays it to peers.
   *  Suppressed while applying a remote edit so edits never echo back. */
  onBlockEdit?: (e: RemoteBlockEdit) => void;
  /** A transient (non-persisted) Play-mode block change (mining) — co-op relays
   *  it so terrain edits show for everyone without being saved to the scene. */
  onCoopTransient?: (e: RemoteBlockEdit) => void;
  /** A local Play-mode combat action (swing / shot) — co-op relays it so other
   *  players see the attack animation + a visual projectile. */
  onCoopAction?: (a: CoopAction) => void;
  /** A hit this (peer) client landed on a foe — relayed to the host, the foe
   *  authority, which applies the damage and re-broadcasts the foe state. */
  onCoopHit?: (h: CoopHit) => void;
  /** Host-only: foe `foeIdx` struck the peer `id` for `dmg` damage — relayed to
   *  that peer, which applies it to its own local player (respecting its own
   *  armor / dodge i-frames / parry). `aoe` marks an unblockable slam (only a
   *  dodge avoids it). The host stays the combat authority for foe AI. */
  onCoopPlayerHit?: (
    id: string,
    foeIdx: number,
    dmg: number,
    aoe: boolean,
  ) => void;
  /** Peer→host: this peer perfectly parried foe `foeIdx`'s blow — relayed to the
   *  host (the foe authority), which staggers that foe and re-broadcasts its
   *  state, mirroring the local player's parry-stagger. */
  onCoopPlayerParry?: (foeIdx: number) => void;
  /** A PvP hit this client landed on another player `id` (melee / projectile /
   *  explosion) — relayed to that player, who applies it to its own local
   *  player. Only fired for players NOT in our party (friendlies are skipped). */
  onCoopPvpHit?: (id: string, dmg: number) => void;

  constructor(canvas: HTMLCanvasElement, skyCanvas: HTMLCanvasElement) {
    this.cfg = { ...DEFAULTS };
    this.canvas = canvas;
    this.skyCanvas = skyCanvas;

    // Shared pipeline: ACES + sRGB, high-performance GPU, pixel-ratio cap.
    this.renderer = createGameRenderer(canvas);
    // Recover gracefully from a lost GPU context instead of silently freezing
    // on a black canvas (calling preventDefault keeps the door open for the
    // browser to restore it; React shows a reload prompt either way).
    this.canvas.addEventListener("webglcontextlost", this.onWebGLContextLost);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x87ceeb, FOG_NEAR, FOG_FAR);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, CAMERA_FAR);
    // Held first-person view-model lives as a child of the camera so it tracks
    // head movement. The camera must be in the scene graph for its children to
    // render. Hidden until Play mode.
    this.heldHolder = new THREE.Group();
    this.heldHolder.visible = false;
    // tool sits in its own sub-holder so swapping items never clears the arm
    this.heldToolHolder = new THREE.Group();
    this.heldHolder.add(this.heldToolHolder);
    // persistent first-person arm/hand (our own voxel look)
    this.heldArm = this.buildFirstPersonArm();
    this.heldHolder.add(this.heldArm);
    this.camera.add(this.heldHolder);

    this.ambLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(this.ambLight);

    this.sunLight = new THREE.DirectionalLight(0xfffde7, 1.2);
    this.sunLight.castShadow = true;
    // 1024 shadow map: fill-rate win; frustum is tightened on the player in play.
    this.sunLight.shadow.mapSize.width =
      this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.camera.left = -VIEW_DIST;
    this.sunLight.shadow.camera.right = VIEW_DIST;
    this.sunLight.shadow.camera.top = VIEW_DIST;
    this.sunLight.shadow.camera.bottom = -VIEW_DIST;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 1000;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.moonLight = new THREE.DirectionalLight(0xb8c8e8, 0.0);
    this.moonLight.castShadow = false;
    this.scene.add(this.moonLight);

    this.hemiLight = new THREE.HemisphereLight(0x8ec8f0, 0x3e6e30, 0.5);
    this.scene.add(this.hemiLight);

    this.cloudGroup = new THREE.Group();
    this.scene.add(this.cloudGroup);

    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);
    this.propGroup = new THREE.Group();
    this.scene.add(this.propGroup);
    this.instancedPropGroup = new THREE.Group();
    this.scene.add(this.instancedPropGroup);
    if (import.meta.env.DEV) {
      const el = document.createElement("div");
      el.style.cssText =
        "position:fixed;top:6px;left:6px;z-index:9999;font:11px/1.4 monospace;color:#9fe6ff;background:rgba(0,0,0,.55);padding:4px 6px;border-radius:4px;pointer-events:none;white-space:pre;";
      document.body.appendChild(el);
      this.statsEl = el;
    }

    this.authoredGroup = new THREE.Group();
    this.scene.add(this.authoredGroup);
    // Camera in the graph so the held view-model (its child) renders.
    this.scene.add(this.camera);
    this.gizmoGroup = new THREE.Group();
    this.gizmoGroup.visible = false;
    this.scene.add(this.gizmoGroup);

    // Rapier world physics (async WASM) — authored colliders + helper wires
    this.worldPhysicsInit = this.initWorldPhysics();

    this.attachControls();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    this.tabHidden = document.hidden;
    document.addEventListener("visibilitychange", this.onVisibility);
    this.resize();
    this.animate();
  }

  private makeNoise(seed: number): NoiseFn {
    return this.cfg.noiseType === "simplex"
      ? makeSimplex(seed)
      : makePerlin(seed);
  }

  /* ---------- TEXTURES ---------- */
  private makeCanv(s: number) {
    const c = document.createElement("canvas");
    c.width = c.height = s;
    return c;
  }
  private texRng(n: number) {
    let s = (n ^ 0x5f3759df) >>> 0 || 1;
    return function () {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }
  private mkTex(cv: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(cv);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    return t;
  }

  /** Load the pixel-art block atlas once (cached). Resolves even on failure so
   * generate() never blocks — texturing simply stays procedural in that case. */
  private ensureBlockAtlas(): Promise<void> {
    if (this.blockAtlasPromise) return this.blockAtlasPromise;
    this.blockAtlasPromise = new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.blockAtlasImg = img;
        resolve();
      };
      img.onerror = () => resolve();
      img.src = `${ASSET_BASE}blocks/atlas.png`;
    });
    return this.blockAtlasPromise;
  }

  /** Load the catalog face-texture atlas once (cached). Resolves even on failure
   * so generate() never blocks — catalog blocks then fall back to "stone". */
  private ensureCatalogAtlas(): Promise<void> {
    if (this.catalogAtlasPromise) return this.catalogAtlasPromise;
    this.catalogAtlasPromise = new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.catalogAtlasImg = img;
        resolve();
      };
      img.onerror = () => resolve();
      img.src = `${ASSET_BASE}blocks/catalog_atlas.png`;
    });
    return this.catalogAtlasPromise;
  }

  /** Slice a CATALOG_TILE-px tile (column `col`, row `row`) out of the catalog
   * atlas, scaled to TEX_SIZE, as a Nearest-filtered CanvasTexture. */
  private catalogTileTex(col: number, row: number) {
    const T = this.TEX_SIZE;
    const TILE = CATALOG_TILE;
    const cv = this.makeCanv(T);
    const ctx = cv.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      this.catalogAtlasImg!,
      col * TILE,
      row * TILE,
      TILE,
      TILE,
      0,
      0,
      T,
      T,
    );
    return this.mkTex(cv);
  }

  /** Slice a 16px tile (atlas column `col`, row `row`) out of the loaded atlas,
   * scaled up to TEX_SIZE, as a Nearest-filtered CanvasTexture. */
  private tileTex(col: number, row: number) {
    const T = this.TEX_SIZE;
    const TILE = 16;
    const cv = this.makeCanv(T);
    const ctx = cv.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      this.blockAtlasImg!,
      col * TILE,
      row * TILE,
      TILE,
      TILE,
      0,
      0,
      T,
      T,
    );
    return this.mkTex(cv);
  }

  private buildTextures() {
    const T = this.TEX_SIZE;
    const TEXTURES = this.TEXTURES;

    (() => {
      // Smoother meadow grass top — multi-tone clumps + soft blade streaks
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(1);
      const base = ctx.createRadialGradient(T * 0.5, T * 0.5, 2, T * 0.5, T * 0.5, T * 0.75);
      base.addColorStop(0, "#6bb845");
      base.addColorStop(0.55, "#4f9a32");
      base.addColorStop(1, "#3d7e28");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 220; i++) {
        const x = rng() * T,
          y = rng() * T,
          r = 1.5 + rng() * 4;
        ctx.fillStyle =
          "rgba(" +
          Math.floor(55 + rng() * 50) +
          "," +
          Math.floor(120 + rng() * 70) +
          "," +
          Math.floor(25 + rng() * 35) +
          "," +
          (0.25 + rng() * 0.4) +
          ")";
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * (0.6 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 120; i++) {
        ctx.strokeStyle =
          "rgba(" +
          Math.floor(90 + rng() * 80) +
          "," +
          Math.floor(160 + rng() * 60) +
          "," +
          Math.floor(40 + rng() * 40) +
          "," +
          (0.2 + rng() * 0.35) +
          ")";
        ctx.lineWidth = 0.6 + rng();
        const x = rng() * T,
          y = rng() * T;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rng() - 0.5) * 3, y - 2 - rng() * 4);
        ctx.stroke();
      }
      TEXTURES.grassTop = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(2),
        sh = Math.ceil(T * 0.22);
      // dirt body
      ctx.fillStyle = "#7a5330";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 240; i++) {
        const x = rng() * T,
          y = T * 0.2 + rng() * T * 0.8,
          v = Math.floor(95 + rng() * 55);
        ctx.fillStyle =
          "rgba(" +
          v +
          "," +
          Math.floor(v * 0.62) +
          "," +
          Math.floor(v * 0.34) +
          ",0.45)";
        ctx.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
      }
      // grass cap band with soft blend
      const grd = ctx.createLinearGradient(0, 0, 0, sh);
      grd.addColorStop(0, "#6bb845");
      grd.addColorStop(0.7, "#4f9a32");
      grd.addColorStop(1, "#3d7e28");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, T, sh);
      for (let i = 0; i < 50; i++) {
        ctx.fillStyle = "rgba(100,190,50," + (0.25 + rng() * 0.4) + ")";
        ctx.fillRect(rng() * T, rng() * sh * 0.85, 1, 1 + rng() * 3);
      }
      TEXTURES.grassSide = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(3);
      ctx.fillStyle = "#8B5E3C";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 280; i++) {
        const v = Math.floor(90 + rng() * 80);
        ctx.fillStyle =
          "rgba(" +
          Math.floor(v * (0.9 + rng() * 0.2)) +
          "," +
          Math.floor(v * (0.55 + rng() * 0.15)) +
          "," +
          Math.floor(v * (0.28 + rng() * 0.12)) +
          "," +
          (0.35 + rng() * 0.45) +
          ")";
        ctx.fillRect(
          rng() * T,
          rng() * T,
          1 + Math.floor(rng() * 3),
          1 + Math.floor(rng() * 3),
        );
      }
      TEXTURES.dirt = this.mkTex(cv);
    })();

    (() => {
      // Rockier stone — mineral flecks + crack network + cool/warm grain
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(4);
      ctx.fillStyle = "#7a7d82";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 180; i++) {
        const v = Math.floor(70 + rng() * 90);
        const warm = rng() > 0.55;
        ctx.fillStyle = warm
          ? "rgba(" + v + "," + Math.floor(v * 0.92) + "," + Math.floor(v * 0.82) + ",0.35)"
          : "rgba(" + Math.floor(v * 0.9) + "," + Math.floor(v * 0.95) + "," + v + ",0.4)";
        ctx.fillRect(
          rng() * T,
          rng() * T,
          1 + Math.floor(rng() * 3),
          1 + Math.floor(rng() * 3),
        );
      }
      for (let c = 0; c < 14; c++) {
        let x = rng() * T,
          y = rng() * T;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 8; s++) {
          x += (rng() - 0.5) * 12;
          y += (rng() - 0.5) * 12;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(40,42,46," + (0.25 + rng() * 0.4) + ")";
        ctx.lineWidth = 0.5 + rng() * 1.2;
        ctx.stroke();
      }
      // quartz / mineral flecks
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = "rgba(210,215,220," + (0.15 + rng() * 0.25) + ")";
        ctx.fillRect(rng() * T, rng() * T, 1, 1);
      }
      const t = this.mkTex(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      TEXTURES.stone = t;
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(10);
      ctx.fillStyle = "#555";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 200; i++) {
        const v = Math.floor(55 + rng() * 50);
        ctx.fillStyle =
          "rgba(" +
          v +
          "," +
          v +
          "," +
          (v - 3) +
          "," +
          (0.3 + rng() * 0.4) +
          ")";
        ctx.fillRect(
          rng() * T,
          rng() * T,
          1 + Math.floor(rng() * 2),
          1 + Math.floor(rng() * 2),
        );
      }
      const t = this.mkTex(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      TEXTURES.deepStone = t;
    })();

    (() => {
      // Beach sand — warm dunes, fine grain, soft shadow ripples
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(5);
      const g = ctx.createLinearGradient(0, 0, T, T);
      g.addColorStop(0, "#e6c99a");
      g.addColorStop(0.45, "#d4b07a");
      g.addColorStop(1, "#c49a62");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 420; i++) {
        const v = Math.floor(185 + rng() * 55);
        ctx.fillStyle =
          "rgba(" +
          v +
          "," +
          Math.floor(v * 0.84) +
          "," +
          Math.floor(v * 0.55) +
          "," +
          (0.15 + rng() * 0.35) +
          ")";
        ctx.fillRect(rng() * T, rng() * T, 1 + (rng() > 0.85 ? 1 : 0), 1);
      }
      // dune ripples
      for (let i = 0; i < 18; i++) {
        const y = rng() * T;
        ctx.strokeStyle = "rgba(160,120,70," + (0.08 + rng() * 0.12) + ")";
        ctx.lineWidth = 1 + rng() * 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x < T; x += 4) {
          ctx.lineTo(x, y + Math.sin(x * 0.2 + i) * 1.5);
        }
        ctx.stroke();
      }
      TEXTURES.sand = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(6);
      const grd = ctx.createLinearGradient(0, 0, T, T);
      grd.addColorStop(0, "#2d7dd2");
      grd.addColorStop(1, "#1a5fa0");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = "rgba(150,220,255," + (0.08 + rng() * 0.12) + ")";
        ctx.fillRect(rng() * T, rng() * T, 4 + rng() * 10, 1);
      }
      TEXTURES.water = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(7);
      ctx.fillStyle = "#6b4c2a";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < T; i += 2 + Math.floor(rng() * 3)) {
        ctx.fillStyle =
          "rgba(" +
          Math.floor(60 + rng() * 50) +
          "," +
          Math.floor(30 + rng() * 30) +
          ",10," +
          (0.2 + rng() * 0.35) +
          ")";
        ctx.fillRect(i, 0, 1, T);
      }
      TEXTURES.log = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(17);
      ctx.fillStyle = "#5a3e22";
      ctx.fillRect(0, 0, T, T);
      const cx = T / 2,
        cy = T / 2;
      for (let r = 4; r < T / 2; r += 4 + Math.floor(rng() * 3)) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle =
          "rgba(" +
          (50 + Math.floor(rng() * 40)) +
          "," +
          (25 + Math.floor(rng() * 25)) +
          ",8," +
          (0.3 + rng() * 0.4) +
          ")";
        ctx.lineWidth = 1 + rng();
        ctx.stroke();
      }
      TEXTURES.logTop = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(9);
      ctx.fillStyle = "#eef4f7";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = "rgba(200,220,240," + (0.15 + rng() * 0.25) + ")";
        ctx.fillRect(rng() * T, rng() * T, 2 + rng() * 4, 1);
      }
      TEXTURES.snow = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(20);
      ctx.fillStyle = "#1e5c18";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 200; i++) {
        const v = Math.floor(30 + rng() * 60);
        ctx.fillStyle =
          "rgba(" +
          v +
          "," +
          (v + 40) +
          "," +
          v +
          "," +
          (0.4 + rng() * 0.4) +
          ")";
        ctx.fillRect(rng() * T, rng() * T, 1, 3 + rng() * 5);
      }
      TEXTURES.pine = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(33);
      ctx.fillStyle = "#d23900";
      ctx.fillRect(0, 0, T, T);
      // glowing molten crust: bright cracks over a dark crust
      for (let i = 0; i < 90; i++) {
        const v = rng();
        ctx.fillStyle =
          v < 0.5
            ? "rgba(60,18,6," + (0.4 + rng() * 0.4) + ")"
            : "rgba(255," + Math.floor(170 + rng() * 70) + ",40," + (0.4 + rng() * 0.5) + ")";
        ctx.fillRect(rng() * T, rng() * T, 1 + rng() * 3, 1 + rng() * 3);
      }
      TEXTURES.lava = this.mkTex(cv);
    })();

    this.mkLeafTex("leavesOak", 11, [45, 158, 30]);
    this.mkLeafTex("leavesPine", 12, [30, 100, 25]);
    this.mkLeafTex("leavesAutumn", 13, [190, 55, 30]);
    this.mkLeafTex("leavesMystic", 14, [140, 50, 210]);
    this.mkLeafTex("leavesGolden", 15, [210, 170, 20]);
    this.mkLeafTex("leavesTropical", 16, [30, 170, 120]);

    // Upgrade terrain + add decorative block textures from the pixel-art atlas
    // (graceful no-op if the atlas image hasn't loaded). Tiles are addressed by
    // [column, row] in the 5x5 grid (origin top-left).
    if (this.blockAtlasImg) {
      const tile: Record<string, [number, number]> = {
        // terrain (override procedural)
        grassTop: [1, 3],
        grassSide: [3, 0],
        dirt: [2, 0],
        stone: [2, 1],
        sand: [3, 1],
        snow: [0, 4],
        snowSide: [4, 0],
        log: [0, 2],
        // decorative / editor blocks
        woodPlanks: [1, 2],
        leaves: [0, 3],
        brickRed: [3, 2],
        brickGrey: [4, 1],
        brickDark: [2, 4],
        brickYellow: [3, 1],
        ice: [1, 1],
        diamond: [1, 0],
        coal: [0, 0],
        question: [0, 1],
        exclamation: [2, 3],
        blockSquare: [2, 2],
        blockBlank: [0, 4],
      };
      for (const key of Object.keys(tile)) {
        TEXTURES[key]?.dispose();
        const [c, r] = tile[key];
        const t = this.tileTex(c, r);
        if (key === "stone") t.wrapS = t.wrapT = THREE.RepeatWrapping;
        TEXTURES[key] = t;
      }
    }

    // Catalog blocks: one face texture per sliced block, addressed by index in
    // the 16-col catalog atlas (graceful no-op if the atlas image didn't load —
    // getTexKey then falls those blocks back to "stone").
    if (this.catalogAtlasImg) {
      BLOCK_CATALOG.forEach((b, i) => {
        const col = i % CATALOG_ATLAS_COLS;
        const row = Math.floor(i / CATALOG_ATLAS_COLS);
        TEXTURES[b.id]?.dispose();
        TEXTURES[b.id] = this.catalogTileTex(col, row);
      });
    }

    Object.keys(TEXTURES).forEach((k) => {
      TEXTURES[k].magFilter = TEXTURES[k].minFilter = THREE.NearestFilter;
    });
  }

  private mkLeafTex(key: string, sn: number, base: number[]) {
    const T = this.TEX_SIZE;
    const cv = this.makeCanv(T),
      ctx = cv.getContext("2d")!,
      rng = this.texRng(sn);
    ctx.fillStyle = "rgb(" + base[0] + "," + base[1] + "," + base[2] + ")";
    ctx.fillRect(0, 0, T, T);
    for (let i = 0; i < 140; i++) {
      const r = Math.floor(base[0] * (0.6 + rng() * 0.6)),
        g = Math.floor(base[1] * (0.6 + rng() * 0.6)),
        b = Math.floor(base[2] * (0.6 + rng() * 0.6));
      ctx.fillStyle =
        "rgba(" + r + "," + g + "," + b + "," + (0.35 + rng() * 0.45) + ")";
      ctx.fillRect(rng() * T, rng() * T, 2 + rng() * 5, 2 + rng() * 5);
    }
    this.TEXTURES[key] = this.mkTex(cv);
  }

  /* ---------- MATERIALS ---------- */
  private getMat(
    texKey: string,
    opts?: { t?: boolean; o?: number; d?: boolean },
  ) {
    const k = texKey + (opts ? JSON.stringify(opts) : "");
    if (this.matCache[k]) return this.matCache[k];
    const tex = this.TEXTURES[texKey] ?? this.TEXTURES.stone ?? null;
    const m = new THREE.MeshLambertMaterial({
      map: tex ?? null,
      color: tex ? 0xffffff : 0x6a7a68,
      transparent: !!(opts && opts.t),
      opacity: opts && opts.o != null ? opts.o : 1,
      side: opts && opts.d ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: !(opts && opts.t),
      wireframe: this.cfg.wireframe,
    });
    // lava self-illuminates so it glows in the dark underground
    if (texKey === "lava") {
      m.emissive = new THREE.Color(0xff5a1e);
      m.emissiveMap = this.TEXTURES.lava ?? null;
      m.emissiveIntensity = 0.9;
    }
    this.matCache[k] = m;
    return m;
  }

  private getTexKey(type: string, fi: number): string {
    // Catalog blocks (cat:<id>) use a per-block face texture keyed by id, built
    // from catalog_atlas.png — fall back to "stone" if it didn't load.
    if (type.startsWith("cat:")) {
      const key = type.slice(4);
      return this.TEXTURES[key] ? key : "stone";
    }
    if (type.indexOf(":") !== -1) {
      return type.split(":")[1];
    }
    // Atlas-only texture keys exist only when the pixel-art atlas loaded; when
    // it didn't, fall back to the closest procedural key so terrain still
    // renders correctly and placed decorative blocks never go untextured.
    const atlas = !!this.blockAtlasImg;
    switch (type) {
      case "grass":
        return fi === 2 ? "grassTop" : fi === 3 ? "dirt" : "grassSide";
      case "dirt":
        return "dirt";
      case "stone":
        return "stone";
      case "deep":
        return "deepStone";
      case "lava":
        return "lava";
      case "sand":
        return "sand";
      case "water":
        return "water";
      case "log":
        return fi === 2 || fi === 3 ? "logTop" : "log";
      case "pinelog":
        return fi === 2 || fi === 3 ? "logTop" : "log";
      case "snow":
        return fi === 2 ? "snow" : fi === 3 ? "dirt" : atlas ? "snowSide" : "grassSide";
      // Decorative / editor blocks — uniform texture on every face.
      case "woodPlanks":
        return atlas ? "woodPlanks" : "log";
      case "leaves":
        return atlas ? "leaves" : "leavesOak";
      case "brickRed":
        return atlas ? "brickRed" : "stone";
      case "brickGrey":
        return atlas ? "brickGrey" : "stone";
      case "brickDark":
        return atlas ? "brickDark" : "deepStone";
      case "brickYellow":
        return atlas ? "brickYellow" : "sand";
      case "ice":
        return atlas ? "ice" : "water";
      case "diamond":
        return atlas ? "diamond" : "stone";
      case "coal":
        return atlas ? "coal" : "deepStone";
      case "question":
        return atlas ? "question" : "stone";
      case "exclamation":
        return atlas ? "exclamation" : "stone";
      case "blockSquare":
        return atlas ? "blockSquare" : "log";
      case "blockBlank":
        return atlas ? "blockBlank" : "stone";
      default:
        return "stone";
    }
  }

  /* ---------- WORLD GEN ---------- */
  private genWorld(seed: number) {
    // Pre-made bounded "arena" map: a finite containment box instead of the
    // infinite procedural terrain. Returns the SAME shape so the rest of the
    // generate() pipeline is unchanged.
    const premade = this.scene_?.map;
    if (premade && premade.kind === "arena") {
      this.dungeonActive = false;
      this.dungeon = null;
      this.dungeonSpikes = [];
      this.navGrid = null;
      return this.genArena(seed, premade);
    }
    if (premade && premade.kind === "dungeon") {
      this.arenaActive = false;
      this.arenaBedrockTop = -Infinity;
      this.arenaPillars = [];
      this.disposeGrassField();
      return this.genDungeon(seed, premade);
    }

    // Procedural path: make sure no stale arena/dungeon bounds linger.
    this.arenaActive = false;
    this.arenaBedrockTop = -Infinity;
    this.arenaPillars = [];
    this.disposeGrassField();
    this.dungeonActive = false;
    this.dungeon = null;
    this.dungeonSpikes = [];
    this.navGrid = null;

    const cfg = this.cfg;
    const CHUNK = CHUNK_SIZES[cfg.chunkIdx];
    const WATER = cfg.waterLvl;
    const MAXH = cfg.maxHeight;

    // Heightmap, biome map, water/snow lines and zone placements come from
    // the SAME pure overview function the pre-game setup map renders — one
    // code path, so the 2D preview and the 3D terrain can never drift apart.
    const overview = computeWorldOverview(seed, cfg);
    const heights = overview.heights;
    const biome = overview.biome;
    const snowLine = overview.snowLine;
    const treeLine = overview.treeLine;
    const pineLine = overview.pineLine;
    const sandLine = overview.sandLine;

    // cave-carving noise fields (3D-only — not part of the 2D overview)
    const pCaveA = this.makeNoise(seed + 1717);
    const pCaveB = this.makeNoise(seed + 2828);
    const pCaveC = this.makeNoise(seed + 3939);

    /* ---- 3D CAVE FIELD (pseudo-3D from 3 noise slices) ----
       Returns true where the block should be carved to air, forming
       connected tunnels (thin iso-band) plus larger caverns. */
    const caveField = (
      x: number,
      y: number,
      z: number,
      surfaceH: number,
    ): boolean => {
      const s = 0.07;
      const ys = y * 0.11;
      const n =
        (pCaveA(x * s, z * s) + pCaveB(x * s, ys) + pCaveC(z * s, ys)) / 3;
      // tunnels: a thin connected sheet through the field (wider underground so
      // the deep realm is genuinely cavernous rather than a few thin worms)
      const tunnelW = y < 0 ? 0.085 : 0.052;
      const tunnel = Math.abs(n - 0.5) < tunnelW;
      // caverns: sparse rounder pockets, biased deeper underground
      const depth = Math.min(1, (surfaceH - y) / 24);
      const cav =
        pCaveA(x * 0.045 + 50, z * 0.045 + 50) *
          pCaveB(x * 0.05, y * 0.05 + 20) >
        0.62 - depth * 0.15;
      // deep realm (y in the underground band): large open caverns from a
      // low-frequency blob field, so there's room for enemies/lava/dungeons.
      let bigCav = false;
      if (y <= UNDER_TOP) {
        const blob =
          (pCaveC(x * 0.03 + 9, z * 0.03 + 9) +
            pCaveA(x * 0.035, y * 0.04 + 70)) /
          2;
        bigCav = blob > 0.56;
      }
      return tunnel || cav || bigCav;
    };

    const fullPool: string[] = [];
    const nonPineCounts: Record<string, number> = {
      oak: cfg.treeOak,
      autumn: cfg.treeAutumn,
      mystic: cfg.treeMystic,
      golden: cfg.treeGolden,
      tropical: cfg.treeTropical,
    };
    const npKeys = Object.keys(nonPineCounts);
    for (let ti = 0; ti < npKeys.length; ti++) {
      for (let tc = 0; tc < nonPineCounts[npKeys[ti]]; tc++)
        fullPool.push(npKeys[ti]);
    }
    for (let tc = 0; tc < cfg.treePine; tc++) fullPool.push("pine");

    const srng = PRNG(seed + 1234);
    for (let i = fullPool.length - 1; i > 0; i--) {
      const j = Math.floor(srng() * (i + 1));
      const tmp = fullPool[i];
      fullPool[i] = fullPool[j];
      fullPool[j] = tmp;
    }

    const totalTrees = fullPool.length;
    const placed: { tx: number; tz: number; th: number; ttype: string }[] = [];
    const trng = PRNG(seed + 8888);
    let attempts = 0,
      poolIdx = 0;
    const sp = cfg.tSpacing;

    while (poolIdx < totalTrees && attempts < totalTrees * 10) {
      attempts++;
      const tx = 2 + Math.floor(trng() * (CHUNK - 4)),
        tz = 2 + Math.floor(trng() * (CHUNK - 4));
      const th = heights[tz * CHUNK + tx];
      if (th >= snowLine || th <= sandLine || th <= WATER || th > MAXH - 6)
        continue;

      const zone = th >= treeLine ? "sparse" : th >= pineLine ? "pine" : "all";
      let ttype: string;
      if (zone === "sparse") {
        if (trng() * 100 > cfg.sparseDens) continue;
        ttype = "pine";
      } else if (zone === "pine") {
        ttype = "pine";
      } else {
        if (poolIdx >= fullPool.length) break;
        ttype = fullPool[poolIdx];
      }

      let ok = true;
      for (let k = 0; k < placed.length; k++) {
        if (
          Math.abs(placed[k].tx - tx) < sp &&
          Math.abs(placed[k].tz - tz) < sp
        ) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      placed.push({ tx, tz, th, ttype });
      if (zone === "all") poolIdx++;
    }

    const typeNames: string[] = [];
    const typeIds: Record<string, number> = Object.create(null);
    function getTypeId(s: string) {
      if (typeIds[s] != null) return typeIds[s];
      const id = typeNames.length;
      typeNames.push(s);
      typeIds[s] = id;
      return id;
    }

    const colMap: number[][] = new Array(CHUNK * CHUNK);

    for (let z = 0; z < CHUNK; z++)
      for (let x = 0; x < CHUNK; x++) {
        const idx = z * CHUNK + x;
        const h = heights[idx];
        const isBeach = biome[idx] === 3;
        const col: number[] = [];
        for (let y = WORLD_FLOOR; y <= h; y++) {
          let type: string;
          if (y === h) {
            if (h <= sandLine || isBeach) type = "sand";
            else if (h >= snowLine) type = "snow";
            else type = "grass";
          } else if (y >= h - 3) {
            type = h <= sandLine + 1 || isBeach ? "sand" : "dirt";
          } else if (y >= h - 10) {
            type = "stone";
          } else {
            type = "deep";
          }
          // solid bedrock at the very bottom — never carved
          if (y <= WORLD_FLOOR + 1) {
            col.push(y, getTypeId("deep"));
            continue;
          }
          // carve caves/tunnels (keep a 2-block surface crust). The underground
          // band (y<0) is carved aggressively; carved cells at/below LAVA_LEVEL
          // become lava pools instead of empty air.
          if (y <= h - 2 && caveField(x, y, z, h)) {
            if (y <= LAVA_LEVEL) col.push(y, getTypeId("lava"));
            continue;
          }
          col.push(y, getTypeId(type));
        }
        if (cfg.showWater && h < WATER) {
          for (let y = h + 1; y <= WATER; y++) col.push(y, getTypeId("water"));
        }
        colMap[idx] = col;
      }

    const lrng = PRNG(seed + 555);
    for (let pi = 0; pi < placed.length; pi++) {
      const p = placed[pi];
      const builder = TREE_BUILDERS[p.ttype] || TREE_BUILDERS.oak;
      const tblocks = builder(lrng);
      for (let bi = 0; bi < tblocks.length; bi++) {
        const tb = tblocks[bi];
        const bx = p.tx + tb.dx,
          bz = p.tz + tb.dz,
          by = p.th + tb.dy;
        if (bx < 0 || bx >= CHUNK || bz < 0 || bz >= CHUNK || by < 0) continue;
        const col2 = colMap[bx + bz * CHUNK];
        let found = false;
        for (let ci = 0; ci < col2.length; ci += 2) {
          if (col2[ci] === by) {
            col2[ci + 1] = getTypeId(tb.type);
            found = true;
            break;
          }
        }
        if (!found) col2.push(by, getTypeId(tb.type));
      }
    }

    /* ---- ZONES: village + enemy region centres come from the overview ---- */
    const villages = overview.villages;
    const enemies = overview.enemies;

    /* ---- UNDERGROUND REALM: carve access shafts + big rooms, some lined as
       brick dungeons, plus a guaranteed entrance near the map centre so the
       player can always find the way down. Returns the room centres so foes
       and dungeon props can be populated there. ---- */
    const colAt = (cx: number, cz: number) =>
      cx >= 0 && cx < CHUNK && cz >= 0 && cz < CHUNK
        ? colMap[cx + cz * CHUNK]
        : null;
    const removeCell = (cx: number, cy: number, cz: number) => {
      const col = colAt(cx, cz);
      if (!col) return;
      for (let ci = 0; ci < col.length; ci += 2)
        if (col[ci] === cy) {
          col.splice(ci, 2);
          return;
        }
    };
    const setCell = (cx: number, cy: number, cz: number, t: string) => {
      if (cy <= WORLD_FLOOR) return; // never punch the bedrock floor
      const col = colAt(cx, cz);
      if (!col) return;
      const id = getTypeId(t);
      for (let ci = 0; ci < col.length; ci += 2)
        if (col[ci] === cy) {
          col[ci + 1] = id;
          return;
        }
      col.push(cy, id);
    };

    const caverns: { x: number; z: number; y: number; dungeon: boolean }[] = [];
    const carveRoom = (
      cx: number,
      cz: number,
      floorY: number,
      rad: number,
      hgt: number,
      dungeon: boolean,
    ) => {
      for (let dz = -rad; dz <= rad; dz++)
        for (let dx = -rad; dx <= rad; dx++) {
          const d = Math.hypot(dx, dz);
          if (d > rad) continue;
          const wx = cx + dx,
            wz = cz + dz;
          // hollow out the room
          for (let yy = floorY; yy <= floorY + hgt; yy++) removeCell(wx, yy, wz);
          // floor: solid (brick for dungeons, deep stone otherwise)
          setCell(wx, floorY - 1, wz, dungeon ? "stone" : "deep");
          // dungeon walls: ring the rim with brick-like stone
          if (dungeon && d > rad - 1.2)
            for (let yy = floorY; yy <= floorY + hgt; yy++)
              setCell(wx, yy, wz, "stone");
        }
    };
    const carveShaft = (sx: number, sz: number, toY: number) => {
      const top = heights[sz * CHUNK + sx];
      for (let yy = toY; yy <= top + 1; yy++)
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) removeCell(sx + dx, yy, sz + dz);
    };
    // guaranteed entrance + a few random rooms — placements (and the carved
    // room radius) come from the overview so the setup map can mark them.
    for (const cv of overview.caverns) {
      carveRoom(cv.x, cv.z, cv.y, cv.rad, 6, cv.dungeon);
      carveShaft(cv.x, cv.z, cv.y);
      caverns.push({ x: cv.x, z: cv.z, y: cv.y, dungeon: cv.dungeon });
    }

    /* ---- WORLD SITES: camps, animal dens, cave mouths, dungeon entrances.
       Pure seed-driven selection + stamp planning (worldSites.ts) so every
       multiplayer client generates the identical world; the stamps mutate
       colMap here (procedural terrain, NOT blockEdits) and the returned
       sites drive prop/foe/animal spawns in populateModels. ---- */
    const sites: WorldSite[] = [];
    const siteCells: SiteCell[] = [];
    {
      const heightAt = (x: number, z: number) =>
        x < 0 || z < 0 || x >= CHUNK || z >= CHUNK
          ? null
          : heights[z * CHUNK + x];
      const picked = pickWorldSites({
        seed,
        CHUNK,
        heights,
        biome,
        WATER,
        avoid: [...villages, ...enemies],
        // deep-carving sites keep extra distance from the carved cavern
        // rooms + centre shafts so they can never intersect them
        avoidUnderground: caverns.map((c) => ({ x: c.x, z: c.z })),
      });
      for (const s of picked) {
        const stamp = planSiteStamp(s, heightAt, WATER, seed);
        for (const c of stamp.changes) {
          if (c.x < 0 || c.x >= CHUNK || c.z < 0 || c.z >= CHUNK) continue;
          if (c.y <= WORLD_FLOOR) continue; // bedrock floor is sacred
          if (c.type == null) removeCell(c.x, c.y, c.z);
          else setCell(c.x, c.y, c.z, c.type);
        }
        // keep the heightmap in step for levelled pads so yTop() in
        // populateModels lands spawns on the pad surface
        if (stamp.padY != null)
          for (const c of stamp.padCells)
            if (c.x >= 0 && c.x < CHUNK && c.z >= 0 && c.z < CHUNK)
              heights[c.z * CHUNK + c.x] = stamp.padY;
        siteCells.push(...stamp.cells);
        sites.push({ ...s, bottom: stamp.bottom, rooms: stamp.rooms });
      }
    }

    return {
      colMap,
      typeNames,
      CHUNK,
      heights,
      biome,
      snowLine,
      treeLine,
      pineLine,
      sandLine,
      WATER,
      villages,
      enemies,
      caverns,
      sites,
      siteCells,
    };
  }

  /**
   * Generate a pre-made bounded "arena" map — a finite containment box. Every
   * column is, bottom-up: unbreakable bedrock, solid stone, a rare-ore lining,
   * then a fill that depends on the column's region:
   *  - perimeter ring → solid stone-brick wall rising `wallHeight` above the
   *    surface (so the player can never fall off the edge),
   *  - water pool footprint → stone up to the pool floor, then water to a
   *    sunken lake surface (for water animals + swimming),
   *  - everywhere else → stone + dirt + a grass cap (the play floor).
   * Authored villagers/animals/props are layered on top via the scene
   * (applyScene/respawnAuthored). Returns the SAME shape as genWorld.
   */
  private genArena(seed: number, map: ArenaSpec) {
    const CHUNK = CHUNK_SIZES[this.cfg.chunkIdx];
    const T = Math.max(1, Math.min(map.wallThickness, Math.floor(CHUNK / 2) - 1));
    const G = map.ground; // grass surface (land play floor)
    const shell = map.bedrockLayers + map.stoneLayers + map.oreLayers;

    // Sunken lake: the surface sits a couple blocks below the land rim so it
    // reads as a pool, and swim detection (heights[idx] < waterLevel) only
    // fires inside it.
    const LIP = 2;
    const waterSurf = G - LIP;
    const poolFloorTop = Math.max(WORLD_FLOOR + shell, waterSurf - map.water.depth);
    const BOTTOM = poolFloorTop - shell + 1; // bedrock bottom level
    const bedrockTop = BOTTOM + map.bedrockLayers - 1;
    const stoneTop = bedrockTop + map.stoneLayers;
    const oreTop = stoneTop + map.oreLayers; // == poolFloorTop
    const wallTop = G + map.wallHeight;

    // Expose the unbreakable bounds to the mining guard.
    this.arenaActive = true;
    this.arenaBedrockTop = bedrockTop;
    this.arenaWallT = T;

    // Texture overrides + unbreakable cover columns (pillars). Pillars give
    // melee cover + line-of-sight breaks so a team can kite a boss around them.
    const floorBlock = map.floorBlock ?? "grass";
    const wallBlock = map.wallBlock ?? "brickGrey";
    const pillars = (map.pillars ?? []).map((p) => {
      const rr = Math.max(0, p.r);
      return {
        x0: p.x - rr,
        x1: p.x + rr + 1,
        z0: p.z - rr,
        z1: p.z + rr + 1,
        top: G + Math.max(1, p.height),
      };
    });
    this.arenaPillars = pillars;

    const typeNames: string[] = [];
    const typeIds: Record<string, number> = Object.create(null);
    const tid = (s: string) => {
      if (typeIds[s] != null) return typeIds[s];
      const id = typeNames.length;
      typeNames.push(s);
      typeIds[s] = id;
      return id;
    };

    const heights = new Int32Array(CHUNK * CHUNK);
    const biome = new Uint8Array(CHUNK * CHUNK); // all plains (0)
    const colMap: number[][] = new Array(CHUNK * CHUNK);

    // Rare-ore lining: mostly coal with the occasional diamond.
    const orng = PRNG(seed + 8123);
    const oreAt = () => (orng() < 0.12 ? "diamond" : "coal");

    const wx0 = map.water.x,
      wx1 = map.water.x + map.water.w,
      wz0 = map.water.z,
      wz1 = map.water.z + map.water.l;

    for (let z = 0; z < CHUNK; z++)
      for (let x = 0; x < CHUNK; x++) {
        const idx = z * CHUNK + x;
        const isWall =
          x < T || x >= CHUNK - T || z < T || z >= CHUNK - T;
        const isPool =
          !isWall && x >= wx0 && x < wx1 && z >= wz0 && z < wz1;
        const col: number[] = [];

        // Shell shared by every column: bedrock -> stone -> ore lining.
        for (let y = BOTTOM; y <= bedrockTop; y++) col.push(y, tid("deep"));
        for (let y = bedrockTop + 1; y <= stoneTop; y++) col.push(y, tid("stone"));
        for (let y = stoneTop + 1; y <= oreTop; y++) col.push(y, tid(oreAt()));

        if (isWall) {
          for (let y = oreTop + 1; y <= wallTop; y++)
            col.push(y, tid(wallBlock));
          heights[idx] = wallTop;
        } else if (isPool) {
          for (let y = oreTop + 1; y <= poolFloorTop; y++)
            col.push(y, tid("stone"));
          for (let y = poolFloorTop + 1; y <= waterSurf; y++)
            col.push(y, tid("water"));
          heights[idx] = poolFloorTop; // top SOLID drives swim detection
        } else {
          // Seed-unique micro-relief so every arena pad is not a flat clone
          const n =
            Math.sin(x * 0.31 + seed * 0.001) *
              Math.cos(z * 0.27 - seed * 0.0007) *
              1.4 +
            Math.sin((x + z) * 0.11 + seed) * 0.6;
          const relief = Math.max(0, Math.min(3, Math.floor(n + 1.2)));
          const top = G + relief;
          for (let y = oreTop + 1; y <= top - 4; y++) col.push(y, tid("stone"));
          for (let y = Math.max(oreTop + 1, top - 3); y <= top - 1; y++)
            col.push(y, tid(floorBlock === "sand" ? "sand" : "dirt"));
          col.push(top, tid(floorBlock));
          let pTop = 0;
          for (const p of pillars)
            if (x >= p.x0 && x < p.x1 && z >= p.z0 && z < p.z1)
              pTop = Math.max(pTop, p.top);
          if (pTop > top) {
            for (let y = top + 1; y <= pTop; y++) col.push(y, tid(wallBlock));
            heights[idx] = pTop;
          } else {
            heights[idx] = top;
          }
        }
        colMap[idx] = col;
      }

    // Open-arena nav grid so foes pathfind / deploy attacks (not only dungeons)
    this.navGrid = this.buildArenaNavGrid(CHUNK, T, heights);

    // Dense grass shader field for island / meadow arenas
    this.remountGrassField(map, CHUNK, G, seed);

    return {
      colMap,
      typeNames,
      CHUNK,
      heights,
      biome,
      snowLine: G + 9999, // never snow / trees in an arena
      treeLine: G + 9999,
      pineLine: G + 9999,
      sandLine: 0,
      WATER: waterSurf, // waterLevel = sunken lake surface
      villages: [] as { x: number; z: number; y: number }[],
      enemies: [] as { x: number; z: number; y: number }[],
      caverns: [] as { x: number; z: number; y: number; dungeon: boolean }[],
    };
  }

  /**
   * Open-arena walkable grid: walls impassable, interior cost 1, steep relief
   * slightly higher. Enables updateFoes A* outside dungeons.
   */
  private buildArenaNavGrid(
    chunk: number,
    wallT: number,
    heights: Int32Array,
  ): NavGrid {
    const gw = chunk;
    const gh = chunk;
    const cost = new Array<number>(gw * gh);
    for (let z = 0; z < gh; z++) {
      for (let x = 0; x < gw; x++) {
        const i = z * gw + x;
        const wall =
          x < wallT || x >= gw - wallT || z < wallT || z >= gh - wallT;
        if (wall) {
          cost[i] = Infinity;
          continue;
        }
        const h = heights[i] ?? 0;
        const n = heights[Math.min(gw * gh - 1, i + 1)] ?? h;
        const steep = Math.abs(h - n) > 2;
        cost[i] = steep ? 3 : 1;
      }
    }
    return { gw, gh, cost };
  }

  /** Mount or clear the dense island grass field based on ArenaSpec. */
  private remountGrassField(
    map: ArenaSpec,
    chunk: number,
    groundY: number,
    seed: number,
  ) {
    this.disposeGrassField();
    if (!map.grassField) return;
    const cx = map.grassCenter?.x ?? chunk / 2;
    const cz = map.grassCenter?.z ?? chunk / 2;
    const hx = map.grassHalfExtents?.x ?? Math.max(12, chunk * 0.18);
    const hz = map.grassHalfExtents?.z ?? Math.max(12, chunk * 0.16);
    const field = createDenseGrassField({
      center: { x: cx, y: groundY + 0.02, z: cz },
      halfExtents: { x: hx, z: hz },
      count: Math.min(6000, Math.floor(hx * hz * 9)),
      height: 0.52,
      rng: PRNG(seed + 91001),
    });
    this.grassField = field;
    this.scene.add(field.group);
  }

  private disposeGrassField() {
    if (!this.grassField) return;
    this.scene.remove(this.grassField.group);
    this.grassField.dispose();
    this.grassField = null;
  }

  /**
   * Pre-made grid "dungeon" map: a fully enclosed modular dungeon (rock walls,
   * carved rooms + corridors, stepped ceilings, fluid pools, hazards) built from
   * a `DungeonSpec` by the pure `dungeonBuilder`. Returns the SAME shape as
   * genWorld so the rest of generate() is unchanged; authored scene props/npcs
   * still layer on top, while the dungeon's own kit content (chest/altar props +
   * spike hazards) is spawned imperatively in populateModels' dungeon branch.
   */
  private genDungeon(seed: number, spec: DungeonSpec) {
    const CHUNK = CHUNK_SIZES[this.cfg.chunkIdx];
    const d = resolveDungeon(spec);

    // Expose the resolved grid to the mining guard + spike DoT.
    this.dungeonActive = true;
    this.dungeon = d;
    this.dungeonSpikes = dungeonContent(d).spikes;
    // Walkable cost grid for foe/ally A* pathfinding through rooms + doorways.
    this.navGrid = buildNavGrid(d);

    const typeNames: string[] = [];
    const typeIds: Record<string, number> = Object.create(null);
    const tid = (s: string) => {
      if (typeIds[s] != null) return typeIds[s];
      const id = typeNames.length;
      typeNames.push(s);
      typeIds[s] = id;
      return id;
    };

    const heights = new Int32Array(CHUNK * CHUNK);
    const biome = new Uint8Array(CHUNK * CHUNK); // all plains (0)
    const colMap: number[][] = new Array(CHUNK * CHUNK);

    for (let z = 0; z < CHUNK; z++)
      for (let x = 0; x < CHUNK; x++) {
        const idx = z * CHUNK + x;
        const { segs, height } = dungeonColumn(d, x, z);
        const col: number[] = [];
        for (const s of segs) col.push(s.y, tid(s.block));
        colMap[idx] = col;
        heights[idx] = height;
      }

    return {
      colMap,
      typeNames,
      CHUNK,
      heights,
      biome,
      snowLine: d.capTop + 9999, // never snow / trees underground
      treeLine: d.capTop + 9999,
      pineLine: d.capTop + 9999,
      sandLine: 0,
      WATER: d.waterLevel, // water pools share one surface level
      villages: [] as { x: number; z: number; y: number }[],
      enemies: [] as { x: number; z: number; y: number }[],
      caverns: [] as { x: number; z: number; y: number; dungeon: boolean }[],
    };
  }

  private makeLookup(colMap: number[][], typeNames: string[], CHUNK: number) {
    return function getBlock(x: number, y: number, z: number): string | null {
      if (x < 0 || x >= CHUNK || z < 0 || z >= CHUNK || y < WORLD_FLOOR)
        return null;
      const col = colMap[x + z * CHUNK];
      for (let ci = 0; ci < col.length; ci += 2) {
        if (col[ci] === y) return typeNames[col[ci + 1]];
      }
      return null;
    };
  }

  private buildTileMesh(
    colMap: number[][],
    typeNames: string[],
    getBlock: (x: number, y: number, z: number) => string | null,
    CHUNK: number,
    tileX: number,
    tileZ: number,
    tileW: number,
    tileH: number,
  ) {
    interface Bucket {
      pos: number[];
      nor: number[];
      uv: number[];
      idx: number[];
      isStone: boolean;
    }
    const buckets: Record<string, Bucket> = Object.create(null);
    function bkt(k: string): Bucket {
      if (!buckets[k])
        buckets[k] = {
          pos: [],
          nor: [],
          uv: [],
          idx: [],
          isStone: k === "stone" || k === "deepStone",
        };
      return buckets[k];
    }

    for (let bz = tileZ; bz < tileZ + tileH; bz++) {
      for (let bx = tileX; bx < tileX + tileW; bx++) {
        const col = colMap[bx + bz * CHUNK];
        for (let ci = 0; ci < col.length; ci += 2) {
          const by = col[ci];
          const type = typeNames[col[ci + 1]];
          const isW = type === "water",
            isL = isLeafBlock(type);

          for (let fi = 0; fi < 6; fi++) {
            const fd = FACE_DEF[fi];
            const nb = getBlock(bx + fd.d[0], by + fd.d[1], bz + fd.d[2]);
            if (nb) {
              if (isW) {
                if (nb === "water") continue;
                if (fi !== 2) continue;
              } else if (isL) {
                if (isLeafBlock(nb)) continue;
              } else {
                if (!isLeafBlock(nb) && nb !== "water") continue;
              }
            }

            let tk = this.getTexKey(type, fi);
            if (!this.TEXTURES[tk]) tk = "stone";
            const b = bkt(tk),
              base = b.pos.length / 3;
            for (let vi = 0; vi < 4; vi++) {
              const ov = fd.v[vi];
              b.pos.push(bx + ov[0], by + ov[1], bz + ov[2]);
              b.nor.push(fd.n[0], fd.n[1], fd.n[2]);
              const uv = b.isStone ? stoneUV(bx, by, bz, fi, vi) : QUAD_UV[vi];
              b.uv.push(uv[0], uv[1]);
            }
            b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    const group = new THREE.Group();
    Object.keys(buckets).forEach((tk) => {
      const b = buckets[tk];
      if (!b.pos.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();
      const isLeafTk = tk.indexOf("leaves") !== -1 || tk === "pine";
      const transp = tk === "water" || isLeafTk;
      const mat = this.getMat(
        tk,
        transp
          ? { t: true, o: tk === "water" ? 0.8 : 0.87, d: true }
          : undefined,
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = tk !== "water";
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }

  /* ---------- SKY / TIME OF DAY ---------- */
  /** Active keyframes (lore profile or default SKY_KEYS). */
  private activeSkyKeys: SkyKey[] | null = null;
  private loreSkyId: string = "default";
  private loreStarBias = 1;

  /**
   * Apply a lore sky palette (market dusk, bandit ember, …).
   * Data from loreSky.ts — recipe inspired by red-reddington easy skybox,
   * still drawn via canvas drawSky + applyTOD (no second sky engine).
   */
  setLoreSkyProfile(profileId: string, seed?: number): void {
    const p = getLoreSkyProfile(profileId);
    this.loreSkyId = p.id;
    this.loreStarBias = p.starBias;
    this.activeSkyKeys = generateLoreSkyKeys(p.id, { seed });
    this.applyTOD();
  }

  /** Resolve profile from map template id and apply. */
  setLoreSkyFromMapTemplate(mapTemplateId: string, seed?: number): void {
    const p = loreSkyForMapTemplate(mapTemplateId);
    this.setLoreSkyProfile(p.id, seed);
  }

  getLoreSkyId(): string {
    return this.loreSkyId;
  }

  private SKY_KEYS: SkyKey[] = [
    {
      h: 0,
      top: 0x04040e,
      bot: 0x08091c,
      amb: 0.12,
      sun: 0.0,
      moon: 0.55,
      hs: 0x0c0e22,
      fog: 0x08091c,
      sc: 0xe8eeff,
    },
    {
      h: 4,
      top: 0x06071a,
      bot: 0x0d0e2a,
      amb: 0.12,
      sun: 0.0,
      moon: 0.5,
      hs: 0x10122a,
      fog: 0x0a0b22,
      sc: 0xe0e8ff,
    },
    {
      h: 5,
      top: 0x1a0a20,
      bot: 0x3a1a18,
      amb: 0.16,
      sun: 0.05,
      moon: 0.2,
      hs: 0x201028,
      fog: 0x2a1518,
      sc: 0xff8c40,
    },
    {
      h: 6,
      top: 0x3a1a0a,
      bot: 0xd4602a,
      amb: 0.28,
      sun: 0.55,
      moon: 0.0,
      hs: 0x402010,
      fog: 0xb04818,
      sc: 0xffcc44,
    },
    {
      h: 7,
      top: 0x6a8ab0,
      bot: 0xffa040,
      amb: 0.38,
      sun: 0.85,
      moon: 0.0,
      hs: 0x6070a0,
      fog: 0xe88030,
      sc: 0xffe060,
    },
    {
      h: 8,
      top: 0x82aad0,
      bot: 0xc8d8f0,
      amb: 0.44,
      sun: 1.05,
      moon: 0.0,
      hs: 0x78a0c8,
      fog: 0xb0cce0,
      sc: 0xfffbe0,
    },
    {
      h: 12,
      top: 0x5fa8d8,
      bot: 0xc8e8f8,
      amb: 0.48,
      sun: 1.3,
      moon: 0.0,
      hs: 0x88c0e8,
      fog: 0x87ceeb,
      sc: 0xfffbe0,
    },
    {
      h: 16,
      top: 0x5fa8d8,
      bot: 0xc8e8f8,
      amb: 0.44,
      sun: 1.15,
      moon: 0.0,
      hs: 0x80b8e0,
      fog: 0x8ac8e8,
      sc: 0xfffbe0,
    },
    {
      h: 18,
      top: 0x5a3818,
      bot: 0xf08030,
      amb: 0.3,
      sun: 0.65,
      moon: 0.0,
      hs: 0x503020,
      fog: 0xd06820,
      sc: 0xffcc44,
    },
    {
      h: 19,
      top: 0x28180a,
      bot: 0x7a2808,
      amb: 0.18,
      sun: 0.1,
      moon: 0.1,
      hs: 0x201010,
      fog: 0x4a1808,
      sc: 0xff9020,
    },
    {
      h: 20,
      top: 0x06060f,
      bot: 0x10101e,
      amb: 0.13,
      sun: 0.0,
      moon: 0.45,
      hs: 0x0a0a1a,
      fog: 0x0d0d1c,
      sc: 0xe0e8ff,
    },
    {
      h: 24,
      top: 0x04040e,
      bot: 0x08091c,
      amb: 0.12,
      sun: 0.0,
      moon: 0.55,
      hs: 0x0c0e22,
      fog: 0x08091c,
      sc: 0xe8eeff,
    },
  ];

  private lerpColor(a: number, b: number, t: number) {
    const ar = (a >> 16) & 0xff,
      ag = (a >> 8) & 0xff,
      ab = a & 0xff;
    const br = (b >> 16) & 0xff,
      bg = (b >> 8) & 0xff,
      bb = b & 0xff;
    return (
      (Math.round(ar + (br - ar) * t) << 16) |
      (Math.round(ag + (bg - ag) * t) << 8) |
      Math.round(ab + (bb - ab) * t)
    );
  }
  private hexToRGB(h: number) {
    return [(h >> 16) & 0xff, (h >> 8) & 0xff, h & 0xff];
  }
  private RGBToCSS(r: number, g: number, b: number) {
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  private sampleSky(hour: number) {
    const keys = this.activeSkyKeys ?? this.SKY_KEYS;
    let lo = keys[0]!,
      hi = keys[keys.length - 1]!;
    for (let i = 0; i < keys.length - 1; i++) {
      if (hour >= keys[i]!.h && hour <= keys[i + 1]!.h) {
        lo = keys[i]!;
        hi = keys[i + 1]!;
        break;
      }
    }
    const t = lo.h === hi.h ? 0 : (hour - lo.h) / (hi.h - lo.h);
    let starA = 0;
    if (hour < 6) starA = 0.6 + 0.3 * (1 - hour / 6);
    else if (hour < 8) starA = 0.6 * (1 - (hour - 6) / 2);
    else if (hour < 18) starA = 0;
    else if (hour < 20) starA = (0.4 * (hour - 18)) / 2;
    else starA = 0.4 + (0.5 * (hour - 20)) / 4;
    starA *= this.loreStarBias;
    return {
      top: this.lerpColor(lo.top, hi.top, t),
      bot: this.lerpColor(lo.bot, hi.bot, t),
      amb: lo.amb + (hi.amb - lo.amb) * t,
      sun: lo.sun + (hi.sun - lo.sun) * t,
      moon: lo.moon + (hi.moon - lo.moon) * t,
      hs: this.lerpColor(lo.hs, hi.hs, t),
      fog: this.lerpColor(lo.fog, hi.fog, t),
      sc: this.lerpColor(lo.sc, hi.sc, t),
      stars: Math.max(0, Math.min(1, starA)),
    };
  }

  private drawSky() {
    const sc = this.skyCanvas;
    if (!sc) return;
    const ctx = sc.getContext("2d")!;
    const W = sc.width || window.innerWidth,
      H = sc.height || window.innerHeight;
    const s = this.sampleSky(this.cfg.tod);
    const topRGB = this.hexToRGB(s.top),
      botRGB = this.hexToRGB(s.bot);
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, this.RGBToCSS(topRGB[0], topRGB[1], topRGB[2]));
    grd.addColorStop(1, this.RGBToCSS(botRGB[0], botRGB[1], botRGB[2]));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    if (s.stars > 0.01) {
      const starRng = PRNG(777);
      for (let i = 0; i < 500; i++) {
        const sx = starRng() * W,
          sy = starRng() * H * 0.72;
        const brightness = 0.5 + starRng() * 0.5;
        const sr = 0.4 + starRng() * 1.0;
        const alpha = s.stars * brightness;
        ctx.fillStyle = "rgba(220,230,255," + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sunAngle = Math.max(
      0,
      Math.min(Math.PI, ((this.cfg.tod - 6) / 12) * Math.PI),
    );
    const moonAngle = Math.max(
      0,
      Math.min(Math.PI, (((this.cfg.tod - 18 + 24) % 24) / 12) * Math.PI),
    );
    const horizY = H * 0.78;
    const arcRX2 = W * 0.42;
    const arcRY2 = H * 0.75;
    const arcPos = (angle: number) => ({
      x: W * 0.5 + arcRX2 * Math.cos(Math.PI - angle),
      y: horizY - arcRY2 * Math.sin(angle),
    });
    const sunPos = arcPos(sunAngle);
    const moonPos = arcPos(moonAngle);

    if (this.cfg.tod >= 5.5 && this.cfg.tod <= 18.5) {
      const sunCol = this.hexToRGB(s.sc);
      const grd2 = ctx.createRadialGradient(
        sunPos.x,
        sunPos.y,
        0,
        sunPos.x,
        sunPos.y,
        48,
      );
      grd2.addColorStop(
        0,
        "rgba(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ",0.85)",
      );
      grd2.addColorStop(
        0.25,
        "rgba(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ",0.25)",
      );
      grd2.addColorStop(
        1,
        "rgba(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ",0)",
      );
      ctx.fillStyle = grd2;
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle =
        "rgb(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ")";
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.cfg.tod < 6 || this.cfg.tod > 18) {
      const moonAlpha = Math.min(1, s.stars * 1.5 + 0.3);
      ctx.fillStyle = "rgba(200,215,245," + Math.min(1, moonAlpha * 0.4) + ")";
      ctx.beginPath();
      ctx.arc(moonPos.x, moonPos.y, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(215,225,248," + moonAlpha + ")";
      ctx.beginPath();
      ctx.arc(moonPos.x, moonPos.y, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  applyTOD() {
    const s = this.sampleSky(this.cfg.tod);
    const CHUNK = CHUNK_SIZES[this.cfg.chunkIdx];
    // Anchor lights on the player in play (crisper shadows + boss readability);
    // editor/overview still uses map center.
    const cx =
      this.mode === "play" ? this.playPos.x : CHUNK / 2;
    const cz =
      this.mode === "play" ? this.playPos.z : CHUNK / 2;
    const cy = this.mode === "play" ? this.playPos.y : 48;

    const sunAngle3d = Math.max(
      0,
      Math.min(Math.PI, ((this.cfg.tod - 6) / 12) * Math.PI),
    );
    const sunDist = 800;
    this.sunLight.position.set(
      cx - sunDist * Math.cos(sunAngle3d),
      Math.max(20, sunDist * Math.sin(sunAngle3d)),
      cz + sunDist * 0.15,
    );
    // Tight shadow frustum on the fight area (boss arenas + open combat).
    focusDirectionalShadow(
      this.sunLight,
      cx,
      cy,
      cz,
      this.mode === "play" ? 48 : Math.min(VIEW_DIST, 80),
    );
    this.sunLight.intensity = s.sun;
    const sc = this.hexToRGB(s.sc);
    this.sunLight.color.setRGB(sc[0] / 255, sc[1] / 255, sc[2] / 255);

    const moonAngle3d = sunAngle3d + Math.PI;
    this.moonLight.position.set(
      cx - sunDist * Math.cos(moonAngle3d),
      Math.max(20, sunDist * Math.sin(moonAngle3d)),
      cz + sunDist * 0.15,
    );
    this.moonLight.intensity = s.moon;

    this.ambLight.intensity = s.amb;

    const hs = this.hexToRGB(s.hs);
    this.hemiLight.color.setRGB(hs[0] / 255, hs[1] / 255, hs[2] / 255);
    this.hemiLight.groundColor.setHex(s.sun > 0.1 ? 0x3e6e30 : 0x1a1a30);
    this.hemiLight.intensity = Math.max(0.08, s.amb * 1.0);

    const fc = this.hexToRGB(s.fog);
    (this.scene.fog as THREE.Fog).color.setRGB(
      fc[0] / 255,
      fc[1] / 255,
      fc[2] / 255,
    );

    this.drawSky();
  }

  /* ---------- CLOUDS ---------- */
  /** Lazily build a 16×16 pixel-art cloud tile (Nearest-filtered) so every cloud
   *  block face reads as a chunky, dappled puff instead of flat white. Cached on
   *  the engine + disposed at teardown. */
  private getCloudTexture(): THREE.Texture {
    if (this.cloudTex) return this.cloudTex;
    const N = 16;
    const cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const ctx = cv.getContext("2d")!;
    const prng = PRNG(4242);
    // base fill
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, N, N);
    // soft dappled shading — a few light blue-grey pixels give the surface a
    // billowy, hand-painted Minecraft feel without breaking the white read
    const shades = ["#eef3fa", "#e3ebf6", "#f6f9ff"];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const r = prng();
        if (r < 0.22) {
          ctx.fillStyle = shades[(prng() * shades.length) | 0];
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // subtle darker speckle clusters for depth
    ctx.fillStyle = "#d6e0ef";
    for (let i = 0; i < 10; i++) {
      const x = (prng() * N) | 0;
      const y = (prng() * N) | 0;
      ctx.fillRect(x, y, 1, 1);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this.cloudTex = tex;
    return tex;
  }

  buildClouds() {
    while (this.cloudGroup.children.length) {
      const c = this.cloudGroup.children[0] as THREE.Mesh;
      c.geometry.dispose();
      if (c.material) (c.material as THREE.Material).dispose();
      this.cloudGroup.remove(c);
    }
    this.cloudOffset = 0;
    if (this.cfg.cloudAmt === 0) return;

    const prng = PRNG(999);
    const WORLD = CHUNK_SIZES[this.cfg.chunkIdx];
    const BSZ = 4;
    const BH = 4;

    for (let ci = 0; ci < this.cfg.cloudAmt; ci++) {
      const wx0 = prng() * WORLD;
      const wz0 = prng() * WORLD;
      const S = Math.max(4, this.cfg.cloudSize | 0);

      const GW = Math.ceil(S / BSZ) + 2;
      const GH = Math.ceil(S / BSZ) + 2;
      const grid = new Uint8Array(GW * GH);

      const sx = Math.floor(GW / 2),
        sz = Math.floor(GH / 2);
      grid[sx + sz * GW] = 1;
      let filled = 1;
      const target = Math.max(3, Math.floor(GW * GH * (0.28 + prng() * 0.3)));
      const frontier = [sx + sz * GW];
      let fi = 0;
      const dirs = [1, -1, GW, -GW];
      while (filled < target && fi < frontier.length) {
        const pick = fi + Math.floor(prng() * (frontier.length - fi));
        const tmp = frontier[fi];
        frontier[fi] = frontier[pick];
        frontier[pick] = tmp;
        const cur = frontier[fi++];
        const ds = dirs.slice();
        for (let di = 3; di > 0; di--) {
          const dj = Math.floor(prng() * (di + 1));
          const dt2 = ds[di];
          ds[di] = ds[dj];
          ds[dj] = dt2;
        }
        for (let di = 0; di < 4; di++) {
          const ni = cur + ds[di];
          const nx2 = ni % GW,
            nz2 = Math.floor(ni / GW);
          if (
            ni >= 0 &&
            ni < GW * GH &&
            nz2 >= 0 &&
            nz2 < GH &&
            nx2 >= 0 &&
            nx2 < GW &&
            !grid[ni]
          ) {
            const dist = Math.abs(nx2 - sx) + Math.abs(nz2 - sz);
            if (prng() < 0.85 - (dist / (GW * 0.5)) * 0.2) {
              grid[ni] = 1;
              filled++;
              frontier.push(ni);
            }
          }
        }
      }

      const positions: number[] = [],
        normals: number[] = [],
        uvs: number[] = [],
        indices: number[] = [];
      let vi = 0;

      for (let gz = 0; gz < GH; gz++) {
        for (let gx = 0; gx < GW; gx++) {
          if (!grid[gx + gz * GW]) continue;
          const lx = (gx - GW / 2) * BSZ;
          const ly = 0;
          const lz = (gz - GH / 2) * BSZ;
          const B = BSZ,
            H2 = BH;

          const quad = (
            ax: number,
            ay: number,
            az: number,
            bx: number,
            by: number,
            bz: number,
            cx3: number,
            cy3: number,
            cz3: number,
            dx2: number,
            dy2: number,
            dz2: number,
            nx3: number,
            ny3: number,
            nz3: number,
          ) => {
            positions.push(
              ax,
              ay,
              az,
              bx,
              by,
              bz,
              cx3,
              cy3,
              cz3,
              dx2,
              dy2,
              dz2,
            );
            normals.push(
              nx3,
              ny3,
              nz3,
              nx3,
              ny3,
              nz3,
              nx3,
              ny3,
              nz3,
              nx3,
              ny3,
              nz3,
            );
            // one full tile per block face → chunky pixel-art blocks
            uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
            indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
            vi += 4;
          };

          quad(
            lx,
            ly + H2,
            lz,
            lx + B,
            ly + H2,
            lz,
            lx + B,
            ly + H2,
            lz + B,
            lx,
            ly + H2,
            lz + B,
            0,
            1,
            0,
          );
          quad(
            lx,
            ly,
            lz + B,
            lx + B,
            ly,
            lz + B,
            lx + B,
            ly,
            lz,
            lx,
            ly,
            lz,
            0,
            -1,
            0,
          );
          if (!(gx + 1 < GW && grid[gx + 1 + gz * GW]))
            quad(
              lx + B,
              ly,
              lz + B,
              lx + B,
              ly,
              lz,
              lx + B,
              ly + H2,
              lz,
              lx + B,
              ly + H2,
              lz + B,
              1,
              0,
              0,
            );
          if (!(gx > 0 && grid[gx - 1 + gz * GW]))
            quad(
              lx,
              ly,
              lz,
              lx,
              ly,
              lz + B,
              lx,
              ly + H2,
              lz + B,
              lx,
              ly + H2,
              lz,
              -1,
              0,
              0,
            );
          if (!(gz > 0 && grid[gx + (gz - 1) * GW]))
            quad(
              lx + B,
              ly,
              lz,
              lx,
              ly,
              lz,
              lx,
              ly + H2,
              lz,
              lx + B,
              ly + H2,
              lz,
              0,
              0,
              -1,
            );
          if (!(gz + 1 < GH && grid[gx + (gz + 1) * GW]))
            quad(
              lx,
              ly,
              lz + B,
              lx + B,
              ly,
              lz + B,
              lx + B,
              ly + H2,
              lz + B,
              lx,
              ly + H2,
              lz + B,
              0,
              0,
              1,
            );
        }
      }

      if (positions.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3),
      );
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);

      const mat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        map: this.getCloudTexture(),
        transparent: true,
        opacity: this.cfg.cloudOpa,
        depthWrite: false,
        side: THREE.FrontSide,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wx0, this.cfg.cloudH, wz0);
      mesh.userData.startX = wx0;
      this.cloudGroup.add(mesh);
    }
  }

  updateCloudOpacity() {
    this.cloudGroup.children.forEach((m) => {
      const mesh = m as THREE.Mesh;
      if (mesh.material)
        (mesh.material as THREE.Material).opacity = this.cfg.cloudOpa;
    });
  }

  /* ---------- CONTROLS ---------- */
  private attachControls() {
    const cv = this.canvas;
    const orb = this.orb;
    cv.addEventListener("mousedown", (e) => {
      if (this.mode === "play") {
        if (this.playPaused) return;
        // route the mouse button through the binding map (attack/aim by default;
        // the firePress handlers apply their own pointerLock/playDead guards)
        const actions = this.actionByToken.get(`mouse${e.button}`);
        if (actions) for (const a of actions) this.firePress(a);
        return;
      }
      if (e.button === 0) orb.ldown = true;
      if (e.button === 2) orb.rdown = true;
      orb.mx = e.clientX;
      orb.my = e.clientY;
    });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("mousemove", this.onMouseMove);
    cv.addEventListener("pointerdown", this.onPointerDown2);
    window.addEventListener("pointerup", this.onPointerUp2);
    window.addEventListener("pointermove", this.onPointerMove2);
    cv.addEventListener(
      "wheel",
      (e) => {
        orb.radius = Math.max(
          12,
          Math.min(VIEW_DIST, orb.radius + e.deltaY * 0.18),
        );
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchstart",
      (e) => {
        orb.touchActive = true;
        this.lt = Array.from(e.touches);
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchend",
      (e) => {
        if (e.touches.length === 0) orb.touchActive = false;
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchcancel",
      (e) => {
        if (e.touches.length === 0) orb.touchActive = false;
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 1 && this.lt.length >= 1) {
          this.cfg.autoRotate = false;
          orb.theta -= (e.touches[0].clientX - this.lt[0].clientX) * 0.006;
          orb.phi = Math.max(
            0.06,
            Math.min(
              Math.PI / 2 - 0.04,
              orb.phi - (e.touches[0].clientY - this.lt[0].clientY) * 0.006,
            ),
          );
        } else if (e.touches.length === 2 && this.lt.length >= 2) {
          const d0 = Math.hypot(
            this.lt[0].clientX - this.lt[1].clientX,
            this.lt[0].clientY - this.lt[1].clientY,
          );
          const d1 = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY,
          );
          orb.radius = Math.max(
            12,
            Math.min(VIEW_DIST, orb.radius - (d1 - d0) * 0.3),
          );
        }
        this.lt = Array.from(e.touches);
      },
      { passive: true },
    );
  }
  private lt: Touch[] = [];
  private onMouseUp = (e: MouseEvent) => {
    this.orb.ldown = this.orb.rdown = false;
    // route the released mouse button through the binding map (ends ADS aim, etc.)
    if (this.mode === "play") {
      const actions = this.actionByToken.get(`mouse${e.button}`);
      if (actions) for (const a of actions) this.fireRelease(a);
    }
  };
  private onMouseMove = (e: MouseEvent) => {
    if (this.mode === "play") return;
    const orb = this.orb;
    const dx = e.clientX - orb.mx,
      dy = e.clientY - orb.my;
    orb.mx = e.clientX;
    orb.my = e.clientY;
    if (orb.ldown) {
      this.cfg.autoRotate = false;
      orb.theta -= dx * 0.005;
      orb.phi = Math.max(
        0.06,
        Math.min(Math.PI / 2 - 0.04, orb.phi - dy * 0.005),
      );
    }
    if (orb.rdown) {
      const r = new THREE.Vector3(-Math.cos(orb.theta), 0, Math.sin(orb.theta));
      orb.target.addScaledVector(r, dx * 0.14);
      orb.target.y = Math.max(-2, Math.min(200, orb.target.y - dy * 0.14));
    }
  };

  /* ---------- GENERATE ---------- */
  /* ---------- MODEL ENTITIES / PROPS ---------- */
  /** Tint a humanoid instance by role, reusing one cloned material per
   *  (role, source-material) pair (cached on the engine) so repeated
   *  regenerations don't pile up GPU materials. */
  private tintHumanoid(model: THREE.Object3D, role: string, hex: number) {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.material = mats.map((mm) => {
        const src = mm as THREE.Material;
        const key = role + ":" + src.uuid;
        let c = this.tintCache.get(key);
        if (!c) {
          c = (src as THREE.MeshStandardMaterial).clone();
          (c as THREE.MeshStandardMaterial).color = new THREE.Color(hex);
          this.tintCache.set(key, c);
        }
        return c;
      });
    });
  }

  private clearWorldModels() {
    this.modelsToken.id++;
    // Note: do NOT dispose grassField here — it is terrain overlay mounted in
    // genArena and must survive prop/NPC respawn (clearWorldModels).
    this.patrols = [];
    this.allies = [];
    // roster villager nameplates are OUR canvas textures/materials — dispose
    // them (the holders they hang on are detach-only template clones).
    for (const l of this.villagerLabels) {
      l.mat.dispose();
      l.tex.dispose();
    }
    this.villagerLabels = [];
    this.rosterVillagers.clear();
    for (const c of this.critters) c.mixer.stopAllAction();
    this.critters = [];
    for (const h of this.humanoids) h.animator.dispose();
    this.humanoids = [];
    this.foeAnim.clear();
    this.boats = [];
    this.cannons = [];
    this.chests = [];
    this.chestAnims = [];
    this.dungeonDoors = [];
    this.forges = [];
    this.mountedBoat = null;
    this.enemyBoats = [];
    this.disposeOceanPolish();
    // entityGroup.clear() below detaches the canopy too — drop our reference and
    // bump the token so any in-flight async load can't re-attach a stale mesh.
    this.parachuteOpen = false;
    this.parachuteMesh = null;
    this.parachuteToken++;
    this.airborneT = 0;
    // CRITICAL: entityGroup.clear() detaches the player mesh but used to leave
    // playerAvatar pointing at an orphan (not in scene) → third-person body
    // "invisible" forever while updatePlayerAvatar kept driving the ghost.
    if (this.playerAnimator) {
      this.playerAnimator.dispose();
      this.playerAnimator = null;
    }
    this.playerAvatar = null;
    this.playerToken++; // cancel in-flight buildPlayerAvatar
    // NOTE: instances share cached template geometry/materials — only detach,
    // never dispose, or the shared templates would be corrupted.
    this.entityGroup?.clear();
    this.propGroup?.clear();
    if (this.instancedPropGroup) {
      const kids = this.instancedPropGroup.children.slice();
      for (const c of kids) (c as THREE.InstancedMesh).dispose?.();
      this.instancedPropGroup.clear();
    }
  }

  /** Spawn an arena's boss + adds through the PROVEN animated-humanoid path
   *  (box_hero + CharacterAnimator + foeAnim + patrols), NOT spawnAuthoredNpc —
   *  that path never wires foeAnim, so authored humanoids don't animate attacks.
   *  Pushing into `patrols` lets buildFoes() turn them into staged combat foes
   *  with working attack/idle/death clips when Play mode begins. */
  private async spawnArenaCombatants(
    result: { CHUNK: number; heights: Int32Array },
    seed: number,
  ) {
    const map = this.scene_?.map;
    if (!map || map.kind !== "arena" || !map.boss) return;
    const def = CHARACTERS.find((d) => d.key === "box_hero");
    if (!def) return;
    // Guard against a world/map regen landing while the template loads — a stale
    // spawn must not inject combatants into a newer world.
    const myToken = this.modelsToken.id;
    const t = await getTemplate(def);
    if (
      this.disposed ||
      this.modelsToken.id !== myToken ||
      !this.entityGroup ||
      !t
    )
      return;
    const { CHUNK, heights } = result;
    const rng = PRNG(seed + 4242);
    const spawn = (
      cx: number,
      cz: number,
      role: HumanoidRole,
      isBoss: boolean,
      name: string,
      scale: number,
    ) => {
      const inst = instantiate(def, t);
      // Always show a body — clips optional (static pose still visible)
      const ix = Math.max(0, Math.min(CHUNK - 1, Math.round(cx)));
      const iz = Math.max(0, Math.min(CHUNK - 1, Math.round(cz)));
      const y = heights[iz * CHUNK + ix] + 1;
      const model = inst.holder.children[0];
      if (model) model.rotation.y += HUMANOID_FACE_YAW;
      this.tintHumanoid(inst.holder, role, ROLE_TINT[role]);
      inst.holder.position.set(ix + 0.5, y, iz + 0.5);
      inst.holder.scale.multiplyScalar(scale);
      inst.holder.rotation.y = rng() * Math.PI * 2;
      inst.holder.visible = true;
      this.entityGroup!.add(inst.holder);
      const style: AttackStyle = isBoss ? "magic" : "sword";
      if (inst.mixer && inst.actions) {
        const animator = this.makeGroundedAnimator(
          inst.holder,
          inst.mixer,
          inst.actions,
        );
        animator.setBase("Idle");
        this.humanoids.push({ holder: inst.holder, animator, role, style });
        this.foeAnim.set(inst.holder, { animator, style });
      }
      this.attachStyleWeapon(inst.holder, style);
      this.patrols.push({
        holder: inst.holder,
        homeX: ix + 0.5,
        homeZ: iz + 0.5,
        roam: isBoss ? 6 : 4,
        speed: isBoss ? 1.6 : 1.4,
        dir: rng() * Math.PI * 2,
        timer: 1 + rng() * 3,
        isBoss,
        bossName: name,
        baseScale: inst.holder.scale.x,
      });
    };
    // Friendly NPC allies ("the team"): prefer TVS modelCatalog key from
    // loadout.model (showcase packs); fall back to box_hero combat rig when
    // missing or unloadable. Ally brain still drives role via loadoutToStats.
    const spawnAlly = async (cx: number, cz: number, loadout: AllyLoadout) => {
      const stats = loadoutToStats(loadout);
      let allyDef = def;
      let allyT = t;
      const wantKey = (loadout.model || "").trim();
      if (wantKey && wantKey !== "box_hero") {
        const tvs = CHARACTERS.find((d) => d.key === wantKey);
        if (tvs) {
          const tt = await getTemplate(tvs);
          if (
            !this.disposed &&
            this.modelsToken.id === myToken &&
            tt
          ) {
            allyDef = tvs;
            allyT = tt;
          }
        }
      }
      if (!allyT) return;
      const inst = instantiate(allyDef, allyT);
      const ix = Math.max(0, Math.min(CHUNK - 1, Math.round(cx)));
      const iz = Math.max(0, Math.min(CHUNK - 1, Math.round(cz)));
      const y = heights[iz * CHUNK + ix] + 1;
      const model = inst.holder.children[0];
      // HUMANOID_FACE_YAW is a box_hero-rig constant; TVS GLBs are baked art-forward.
      const isTvs = allyDef.key !== "box_hero";
      if (model && !isTvs) model.rotation.y += HUMANOID_FACE_YAW;
      // Soft role tint for box_hero only — TVS keeps pack textures.
      if (!isTvs) {
        this.tintHumanoid(inst.holder, "ally_" + stats.role, stats.tint);
      }
      inst.holder.position.set(ix + 0.5, y, iz + 0.5);
      if (loadout.scale) inst.holder.scale.multiplyScalar(loadout.scale);
      inst.holder.rotation.y = rng() * Math.PI * 2;
      inst.holder.visible = true;
      this.entityGroup!.add(inst.holder);
      // AttackStyle is unarmed|sword|magic — ranged uses sword telegraph + role brain for bolts
      const style: AttackStyle = stats.role === "support" ? "magic" : "sword";
      if (inst.mixer && inst.actions) {
        const animator = this.makeGroundedAnimator(
          inst.holder,
          inst.mixer,
          inst.actions,
        );
        animator.setBase("Idle");
        this.humanoids.push({
          holder: inst.holder,
          animator,
          role: "hero",
          style,
        });
        this.foeAnim.set(inst.holder, { animator, style });
      }
      // Held weapon only when mesh has no baked prop / for combat telegraph.
      this.attachStyleWeapon(inst.holder, style);
      this.patrols.push({
        holder: inst.holder,
        homeX: ix + 0.5,
        homeZ: iz + 0.5,
        roam: 4,
        speed: 1.4,
        dir: rng() * Math.PI * 2,
        timer: 1 + rng() * 3,
        baseScale: inst.holder.scale.x,
        ally: loadout,
      });
    };

    spawn(
      map.boss.x,
      map.boss.z,
      "boss",
      true,
      map.boss.name,
      map.boss.scale ?? 2.4,
    );
    for (const m of map.minions ?? [])
      spawn(m.x, m.z, "villager", false, "Enemy", m.scale ?? 1);
    for (const a of map.allies ?? []) {
      await spawnAlly(a.x, a.z, {
        name: a.name ?? "Ally",
        weapon: a.weapon ?? "Sword",
        skills: a.skills ?? [],
        scale: a.scale,
        model: a.model,
      });
    }
  }

  /**
   * Spawn a dungeon map's KIT content: feature props (chests/altars/torches/
   * statues/pillars/spike traps) placed imperatively (authored props don't
   * register openable chests), plus enemy + boss combatants on the animated
   * box_hero path (authored NPCs don't animate attacks — see boss-arena memory).
   */
  private async spawnDungeonContent(
    result: { CHUNK: number; heights: Int32Array },
    seed: number,
  ) {
    const map = this.scene_?.map;
    if (!map || map.kind !== "dungeon") return;
    const d = this.dungeon ?? resolveDungeon(map);
    const content = dungeonContent(d);
    const { CHUNK, heights } = result;
    const clampI = (n: number) => Math.max(0, Math.min(CHUNK - 1, Math.round(n)));
    const myToken = this.modelsToken.id;

    // --- feature props (run on the same template-cache + token guard) ---
    const propKeys = Array.from(new Set(content.props.map((p) => p.model)));
    const propDefs = new Map(
      propKeys.map((k) => [k, PROPS.find((dd) => dd.key === k)] as const),
    );
    const propTmpls = await Promise.all(
      propKeys.map(async (k) => {
        const def = propDefs.get(k);
        return [k, def ? await getTemplate(def) : null] as const;
      }),
    );
    if (this.disposed || this.modelsToken.id !== myToken || !this.propGroup)
      return;
    const tmplByKey = new Map(propTmpls);
    for (const p of content.props) {
      const def = propDefs.get(p.model);
      const t = tmplByKey.get(p.model);
      if (!def || !t) continue;
      const ix = clampI(p.x);
      const iz = clampI(p.z);
      const y = heights[iz * CHUNK + ix] + 1;
      const inst = instantiate(def, t);
      inst.holder.position.set(p.x, y, p.z);
      inst.holder.rotation.y = p.yaw;
      if (p.scale !== 1) inst.holder.scale.multiplyScalar(p.scale);
      this.propGroup.add(inst.holder);
      if (p.model === "dungeon_chest" || p.model === "chest") {
        this.chests.push({
          holder: inst.holder,
          dungeon: true,
          opened: false,
          mixer: inst.mixer ?? null,
          open: Object.values(inst.actions ?? {})[0] ?? null,
        });
      } else if (p.model === "door") {
        // Wall-mounted leaf: keep matrixAutoUpdate so E can swing it open
        inst.holder.userData.dungeonDoor = true;
        this.dungeonDoors.push({
          holder: inst.holder,
          baseYaw: p.yaw,
          open: false,
          amount: 0,
          hinge: (this.dungeonDoors.length % 2 === 0) ? 1 : -1,
        });
      } else {
        // static decor: freeze the matrix (perf), like the procedural path
        inst.holder.updateWorldMatrix(true, true);
        inst.holder.matrixAutoUpdate = false;
        inst.holder.matrixWorldAutoUpdate = false;
      }
    }

    // --- combatants (animated box_hero, like the arena) ---
    const def = CHARACTERS.find((dd) => dd.key === "box_hero");
    if (!def) return;
    const t = await getTemplate(def);
    if (
      this.disposed ||
      this.modelsToken.id !== myToken ||
      !this.entityGroup ||
      !t
    )
      return;
    const rng = PRNG(seed + 5151);
    const spawnFoe = (
      cx: number,
      cz: number,
      isBoss: boolean,
      name: string,
      scale: number,
    ) => {
      const inst = instantiate(def, t);
      if (!inst.mixer || !inst.actions) return;
      const ix = clampI(cx);
      const iz = clampI(cz);
      const y = heights[iz * CHUNK + ix] + 1;
      const role: HumanoidRole = isBoss ? "boss" : "villager";
      const model = inst.holder.children[0];
      if (model) model.rotation.y += HUMANOID_FACE_YAW;
      this.tintHumanoid(inst.holder, role, ROLE_TINT[role]);
      inst.holder.position.set(ix + 0.5, y, iz + 0.5);
      inst.holder.scale.multiplyScalar(scale);
      inst.holder.rotation.y = rng() * Math.PI * 2;
      this.entityGroup!.add(inst.holder);
      const animator = this.makeGroundedAnimator(
        inst.holder,
        inst.mixer,
        inst.actions,
      );
      animator.setBase("Idle");
      const style: AttackStyle = isBoss ? "magic" : "sword";
      this.humanoids.push({ holder: inst.holder, animator, role, style });
      this.foeAnim.set(inst.holder, { animator, style });
      this.attachStyleWeapon(inst.holder, style);
      this.patrols.push({
        holder: inst.holder,
        homeX: ix + 0.5,
        homeZ: iz + 0.5,
        roam: isBoss ? 6 : 4,
        speed: isBoss ? 1.6 : 1.4,
        dir: rng() * Math.PI * 2,
        timer: 1 + rng() * 3,
        isBoss,
        bossName: name,
        baseScale: inst.holder.scale.x,
      });
    };
    if (content.boss)
      spawnFoe(
        content.boss.x,
        content.boss.z,
        true,
        content.boss.name,
        content.boss.scale ?? 2.4,
      );
    for (const e of content.enemies)
      spawnFoe(e.x, e.z, false, "Enemy", 1);
  }

  private async populateModels(
    result: {
      CHUNK: number;
      heights: Int32Array;
      biome: Uint8Array;
      WATER: number;
      villages: { x: number; z: number; y: number }[];
      enemies: { x: number; z: number; y: number }[];
      caverns?: { x: number; z: number; y: number; dungeon: boolean }[];
      sites?: WorldSite[];
    },
    seed: number,
  ) {
    const wasPlay = this.mode === "play";
    // clearWorldModels wipes entityGroup (player + foes). If we are mid-Play,
    // re-bootstrap combat bodies after spawn so characters never stay empty.
    this.clearWorldModels();
    // Arena maps are fully hand-authored — skip the procedural village/animal
    // scatter so only the scene's authored villagers + animals appear.
    if (this.scene_?.map?.kind === "arena") {
      await this.spawnArenaCombatants(result, seed);
      if (wasPlay) {
        this.ensurePlayIdentity();
        if (this.avatarPlan) this.attachLocalVoxelBody(this.avatarPlan);
        void this.bootstrapPlayCombat();
      }
      return;
    }
    // Dungeon maps: hand-authored too — spawn the kit content (chest/altar/torch
    // props + enemy/boss combatants) imperatively, then skip procedural scatter.
    if (this.scene_?.map?.kind === "dungeon") {
      await this.spawnDungeonContent(result, seed);
      if (wasPlay) {
        this.ensurePlayIdentity();
        if (this.avatarPlan) this.attachLocalVoxelBody(this.avatarPlan);
        void this.bootstrapPlayCombat();
      }
      return;
    }
    const myToken = this.modelsToken.id;
    const CHUNK = result.CHUNK;
    const { heights, biome } = result;
    const rng = PRNG(seed + 31415);

    // CRITICAL: load box_hero first with a long timeout BEFORE the bulk catalog
    // storm. Parallel getTemplate of every CHARACTERS+PROPS+ANIMALS used to
    // timeout box_hero under bandwidth pressure → zero humanoids / no player.
    const heroDef =
      CHARACTERS.find((d) => d.key === "box_hero") || findModelDef("box_hero");
    let heroT: Awaited<ReturnType<typeof getTemplate>> = null;
    if (heroDef) {
      heroT = await getTemplate(heroDef, { timeoutMs: 45_000 });
      if (!heroT) {
        // one clean retry after cache drop
        heroT = await getTemplate(heroDef, { timeoutMs: 45_000 });
      }
      if (heroT) {
        console.info("[populateModels] box_hero ready (combat kit)");
      } else {
        console.error(
          "[populateModels] box_hero FAILED — humanoids will be missing until retry",
        );
      }
    }

    let tmpl: Map<string, Awaited<ReturnType<typeof getTemplate>>>;
    try {
      // Batch loads (not one giant Promise.all) so hero/weapons are not starved
      const allDefs = [...CHARACTERS, ...PROPS, ...ANIMALS, ...CREATURES];
      tmpl = new Map();
      if (heroT && heroDef) tmpl.set("box_hero", heroT);
      const BATCH = 8;
      for (let i = 0; i < allDefs.length; i += BATCH) {
        if (this.modelsToken.id !== myToken || this.disposed) return;
        const slice = allDefs.slice(i, i + BATCH);
        const entries = await Promise.all(
          slice.map(async (d) => {
            if (d.key === "box_hero" && heroT) return [d.key, heroT] as const;
            return [d.key, await getTemplate(d)] as const;
          }),
        );
        for (const [k, v] of entries) tmpl.set(k, v);
      }
      // Re-assert hero after batch (timeout poison must not wipe it)
      if (heroT) tmpl.set("box_hero", heroT);
    } catch (err) {
      console.warn("[populateModels] template batch failed", err);
      tmpl = new Map();
      if (heroT) tmpl.set("box_hero", heroT);
    }
    if (this.modelsToken.id !== myToken || this.disposed) return;

    const defByKey = (k: string) =>
      [...CHARACTERS, ...PROPS, ...ANIMALS, ...CREATURES].find((d) => d.key === k);
    const clampI = (n: number) =>
      Math.max(0, Math.min(CHUNK - 1, Math.round(n)));
    const yTop = (x: number, z: number) =>
      heights[clampI(z) * CHUNK + clampI(x)] + 1;

    let charCount = 0;
    let propCount = 0;
    const MAX_CHARS = 130;
    const MAX_PROPS = 420;

    // Bulk repeated, non-interactive, static scatter → drawn as InstancedMesh
    // batches (one draw call per submesh) instead of one cloned Group each.
    const INSTANCED_KEYS = new Set([
      "palm",
      "rock3",
      "rock4",
      "rock10",
      "rock11",
      "rock12",
    ]);
    // Props that move/animate at runtime (boat rides, chest tilt-on-open) must
    // keep live matrix updates; everything else gets its matrix frozen.
    const MOVABLE_PROPS = new Set([
      "rowboat",
      "boat",
      "dock_boat",
      "home_raft",
      "raft",
      "upgraded_raft",
      "chest",
      "dungeon_chest",
      "cannon",
    ]);
    const instQueue = new Map<
      string,
      { x: number; z: number; y: number; yaw: number; scale: number }[]
    >();

    const spawnProp = (
      key: string,
      x: number,
      z: number,
      yaw: number,
      sJit = 0,
      forceY?: number,
      allowOnSite = false,
    ) => {
      if (propCount >= MAX_PROPS) return;
      const def = defByKey(key);
      const t = tmpl.get(key);
      if (!def || !t) return;
      const ix = clampI(x);
      const iz = clampI(z);
      if (forceY == null && heights[iz * CHUNK + ix] <= result.WATER) return;
      // never scatter surface props inside a prepared building site (the
      // planned buildings themselves pass allowOnSite)
      if (forceY == null && !allowOnSite && this.siteOccupied.has(`${ix},${iz}`))
        return;
      const y = forceY != null ? forceY : yTop(ix, iz);
      const scale = sJit ? 1 + (rng() * 2 - 1) * sJit : 1;
      // route bulk static scatter into an instanced batch instead of cloning
      if (INSTANCED_KEYS.has(key)) {
        let arr = instQueue.get(key);
        if (!arr) {
          arr = [];
          instQueue.set(key, arr);
        }
        arr.push({ x: ix + 0.5, z: iz + 0.5, y, yaw, scale });
        propCount++;
        return;
      }
      const inst = instantiate(def, t);
      inst.holder.position.set(ix + 0.5, y, iz + 0.5);
      inst.holder.rotation.y = yaw;
      if (scale !== 1) inst.holder.scale.multiplyScalar(scale);
      this.propGroup!.add(inst.holder);
      inst.holder.userData.propKey = key;
      // rowboats / rafts / boats: rideable watercraft (+ deck modules)
      if (isRideableWatercraft(key)) {
        inst.holder.userData.propKey = key;
        this.boats.push(inst.holder);
        if (
          raftHasModule(key, "cannon") ||
          key === "boat" ||
          key === "dock_boat" ||
          key === "rowboat"
        ) {
          void this.attachCannonToBoat(inst.holder, this.modelsToken.id);
        }
        if (raftHasModule(key, "chest")) {
          void this.attachChestToRaft(inst.holder, this.modelsToken.id);
        }
        if (raftHasModule(key, "sails") && key !== "upgraded_raft") {
          void this.attachSailsToRaft(inst.holder, this.modelsToken.id);
        }
      }
      if (key === "cannon") {
        this.cannons.push({ holder: inst.holder, cd: 0, recoilT: 0, boat: null });
      }
      // chests are openable loot containers in Play mode — track their holders +
      // tier so the interact code can grant loot once each.
      if (key === "chest" || key === "dungeon_chest")
        this.chests.push({
          holder: inst.holder,
          dungeon: key === "dungeon_chest",
          opened: false,
          mixer: inst.mixer ?? null,
          open: Object.values(inst.actions ?? {})[0] ?? null,
        });
      // forge + anvil are usable blacksmith stations in Play mode (press E)
      if (
        key === "forge" ||
        key === "anvil" ||
        key === "workbench" ||
        key === "workbench_advanced" ||
        key === "blast_furnace"
      )
        this.forges.push(inst.holder);
      // static props never move — freeze their matrices so the render loop stops
      // recomputing them every frame (discoverthreejs perf tip).
      if (!MOVABLE_PROPS.has(key)) {
        inst.holder.updateWorldMatrix(true, true);
        inst.holder.matrixAutoUpdate = false;
        inst.holder.matrixWorldAutoUpdate = false;
      }
      propCount++;
    };

    // Pre-game setup content gates: a world's WorldContentConfig (SceneDoc
    // .content) can turn whole spawn families off. null = everything enabled.
    const content = this.scene_?.content ?? null;

    const spawnChar = (
      key: string,
      x: number,
      z: number,
      patrol?: { radius: number; speed: number },
      forceY?: number,
      allowOnSite = false,
      rosterEntry?: VillagerEntry,
    ) => {
      if (charCount >= MAX_CHARS) return;
      // setup-screen gating: villagers vs hostile foes (zombie/hero) toggle
      // independently; covers surface zones AND underground caverns.
      if (content) {
        const hostile =
          key === "zombie" ||
          key === "hero" ||
          key.startsWith("bandit_");
        if (hostile && !content.enemies) return;
        if (!hostile && !content.villagers) return;
      }
      // All in-world humanoids use the rigged, animated box_hero mesh (the
      // requested key only selects the role tint + attack style) — EXCEPT
      // roster villagers whose variant is a TVS pack character: those are
      // self-animated, self-textured GLBs, so spawn the real model untinted.
      // Bandits Free: real mesh even without author clips (static metarig pose).
      const banditDef =
        key.startsWith("bandit_") ? defByKey(key) : undefined;
      const banditT = banditDef ? tmpl.get(banditDef.key) : undefined;
      const tvsDef =
        rosterEntry && isTvsVillagerModel(rosterEntry.model)
          ? defByKey(rosterEntry.model)
          : undefined;
      const tvsT = tvsDef ? tmpl.get(tvsDef.key) : undefined;
      const useBandit = !!(banditDef && banditT);
      const useTvs = !useBandit && !!(tvsDef && tvsT && tvsT.animations.length > 0);
      const def = useBandit ? banditDef : useTvs ? tvsDef : defByKey("box_hero");
      const t = useBandit ? banditT : useTvs ? tvsT : tmpl.get("box_hero");
      if (!def || !t) return;
      const ix = clampI(x);
      const iz = clampI(z);
      // surface characters skip water; underground characters (forceY set) live
      // on a cavern floor far below the surface, so the water test doesn't apply.
      if (forceY == null && heights[iz * CHUNK + ix] <= result.WATER) return;
      // don't spawn villagers/foes inside a prepared building footprint
      // (world-site content — camp bandits etc. — passes allowOnSite)
      if (forceY == null && !allowOnSite && this.siteOccupied.has(`${ix},${iz}`))
        return;
      const inst = instantiate(def, t);
      // Bandits may load without a mixer (no clips); still spawn mesh.
      if (!useBandit && (!inst.mixer || !inst.actions)) return;
      const role: HumanoidRole =
        key === "zombie" || key.startsWith("bandit_")
          ? "zombie"
          : key === "hero"
            ? "hero"
            : "villager";
      const model = inst.holder.children[0];
      // HUMANOID_FACE_YAW is a box_hero-rig constant; TVS/bandit GLBs are baked
      // facing-as-authored (same convention as editor-placed NPCs).
      if (model && !useTvs && !useBandit) model.rotation.y += HUMANOID_FACE_YAW;
      // Roster villagers tint by their visual variant (distinct tint-cache key
      // per variant so cached materials never collide across tints). TVS
      // models keep their own baked textures — never material-tint them.
      if (rosterEntry) {
        if (!useTvs && !useBandit) {
          const tint =
            VILLAGER_MODEL_TINTS[rosterEntry.model] ?? ROLE_TINT[role];
          this.tintHumanoid(inst.holder, "villager:" + rosterEntry.model, tint);
        }
        const { sprite, tex, mat } = this.makeNameSprite(rosterEntry.name);
        sprite.position.set(0, 2.6, 0);
        inst.holder.add(sprite);
        this.villagerLabels.push({ tex, mat });
        this.rosterVillagers.set(inst.holder, rosterEntry);
      } else if (!useBandit) {
        this.tintHumanoid(inst.holder, role, ROLE_TINT[role]);
      }
      const y = forceY != null ? forceY : yTop(ix, iz);
      inst.holder.position.set(ix + 0.5, y, iz + 0.5);
      inst.holder.rotation.y = rng() * Math.PI * 2;
      this.entityGroup!.add(inst.holder);
      // Bandit style: thug=sword, scavenger=unarmed, poacher=magic (ranged AttackStyle;
      // foeBrains maps poacher→skirmisher/bow for reach + kite).
      let style = ROLE_STYLE[role];
      if (useBandit) {
        const kn = key.toLowerCase();
        if (kn.includes("poacher")) style = "magic";
        else if (kn.includes("scavenger")) style = "unarmed";
        else style = "sword";
      }
      if (inst.mixer && inst.actions) {
        const animator = this.makeGroundedAnimator(
          inst.holder,
          inst.mixer,
          inst.actions,
        );
        animator.setBase("Idle");
        this.humanoids.push({ holder: inst.holder, animator, role, style });
        this.foeAnim.set(inst.holder, { animator, style });
      } else if (useBandit) {
        // Static bandit mesh (no author clips) — foe brain + pathfinding still run
        this.foeAnim.set(inst.holder, {
          animator: null as unknown as CharacterAnimator,
          style,
        });
      }
      // Attach style weapons to Mixamo *and* TVS/Bip001/fuzzy hand bones.
      // TVS packs that already bake a prop into the mesh still get a held
      // weapon when style is sword/magic (harmless double-prop is better
      // than empty hands). Unarmed styles skip via styleWeaponKey(null).
      if (useBandit) {
        const wKey = key.includes("poacher")
          ? "bandit_crossbow"
          : key.includes("scavenger")
            ? "bandit_bottle"
            : "bandit_club";
        this.attachStyleWeapon(inst.holder, style, wKey);
      } else {
        this.attachStyleWeapon(inst.holder, style);
      }
      if (patrol)
        this.patrols.push({
          holder: inst.holder,
          homeX: ix + 0.5,
          homeZ: iz + 0.5,
          roam: Math.max(3, patrol.radius * 2),
          speed: 1.2 + patrol.speed * 2,
          dir: rng() * Math.PI * 2,
          timer: 1 + rng() * 3,
          fixedY: forceY,
          // Bandit camp units become staged combat foes in buildFoes
          isBoss: false,
          bossName: useBandit
            ? key
                .replace("bandit_", "Bandit ")
                .replace(/^\w/, (c) => c.toUpperCase())
            : undefined,
          baseScale: inst.holder.scale.x,
        });
      charCount++;
    };

    let animalCount = 0;
    const MAX_ANIMALS = 70;
    const spawnAnimal = (
      key: string,
      x: number,
      z: number,
      allowOnSite = false,
    ) => {
      if (animalCount >= MAX_ANIMALS || charCount >= MAX_CHARS) return;
      if (content && !content.animals) return; // setup-screen gate
      const def = defByKey(key);
      const t = tmpl.get(key);
      if (!def || !t) return;
      const ix = clampI(x);
      const iz = clampI(z);
      if (heights[iz * CHUNK + ix] <= result.WATER) return;
      if (!allowOnSite && this.siteOccupied.has(`${ix},${iz}`)) return;
      const inst = instantiate(def, t);
      if (!inst.mixer || !inst.actions) return; // not an animated model
      const y = yTop(ix, iz);
      const flyer = isFlyerKey(def.key);
      inst.holder.position.set(ix + 0.5, y, iz + 0.5);
      if (flyer) {
        // Start at cruise altitude — flying best practices (not feet on dirt)
        inst.holder.position.y = flyerWorldY(y, def.key, rng() * 10);
      }
      inst.holder.rotation.y = rng() * Math.PI * 2;
      this.entityGroup!.add(inst.holder);
      const idle =
        inst.actions["Idle"] ??
        inst.actions["Idle_Fly"] ??
        inst.actions["Fly"] ??
        Object.values(inst.actions)[0] ??
        null;
      if (idle) idle.play();
      this.critters.push({
        holder: inst.holder,
        mixer: inst.mixer,
        actions: inst.actions,
        current: idle,
        modelKey: def.key,
        homeX: ix + 0.5,
        homeZ: iz + 0.5,
        roam: flyer ? 10 + rng() * 8 : 4 + rng() * 5,
        speed: flyer ? 2.5 + rng() * 1.5 : 0.8 + rng() * 0.9,
        dir: rng() * Math.PI * 2,
        state: "idle",
        timer: 1 + rng() * 3,
        phaseT: rng() * 10,
        flyer,
      });
      animalCount++;
      charCount++;
    };

    const mountainRocks = ["rock3", "rock10", "rock11", "rock12"];

    // Effective villager roster for this world (null scene field = default cast)
    const roster = resolveRoster(this.scene_?.villagers);

    // VILLAGES — buildings, lanterns, a chest, and idle villagers
    for (let vi = 0; vi < result.villages.length; vi++) {
      const v = result.villages[vi];
      // Smart placement: buildings stand on the levelled pads carved by
      // prepareVillageSites (door-aware yaw, no scale jitter — jitter would
      // break the footprint). Falls back to the legacy random ring only when
      // no pad could be planned (e.g. village wedged against water).
      const plans = this.villagePlans[vi];
      if (plans && plans.length > 0) {
        for (const pl of plans)
          spawnProp("building", pl.cx, pl.cz, pl.yaw, 0, undefined, true);
      } else {
        const nb = 3 + Math.floor(rng() * 3);
        for (let i = 0; i < nb; i++) {
          const ang = rng() * Math.PI * 2;
          const r = 3 + rng() * 6;
          spawnProp(
            "building",
            v.x + Math.cos(ang) * r,
            v.z + Math.sin(ang) * r,
            Math.round(rng() * 4) * (Math.PI / 2),
            0.12,
          );
        }
      }
      spawnProp("lantern", v.x + 2, v.z, 0);
      spawnProp("lantern", v.x - 2, v.z + 1, 0);
      spawnProp("chest", v.x - 1, v.z + 1, rng() * Math.PI * 2);
      // blacksmith station: a forge + anvil flanked by support props. The forge
      // and anvil are the interactable "use the forge" targets (press E).
      spawnProp("forge", v.x + 4, v.z - 3, Math.PI);
      spawnProp("anvil", v.x + 5, v.z - 2, Math.PI / 2);
      spawnProp("grindstone", v.x + 6, v.z - 3, 0);
      spawnProp("blacksmith_stand", v.x + 5, v.z - 4, 0);
      spawnProp("weapon_rack", v.x + 3, v.z - 4, -Math.PI / 2);
      spawnProp("barrel_water", v.x + 6, v.z - 4, 0);
      // World-roster villagers live at their home village (index resolved
      // modulo the actual village count); unnamed filler locals top the
      // population up to the minimum so no village is a ghost town.
      const locals = rosterForVillage(roster, vi, result.villages.length);
      for (const entry of locals) {
        const ang = rng() * Math.PI * 2;
        const r = 2 + rng() * 5;
        spawnChar(
          "villager",
          v.x + Math.cos(ang) * r,
          v.z + Math.sin(ang) * r,
          undefined,
          undefined,
          false,
          entry,
        );
      }
      const fillers = fillerVillagerCount(locals.length);
      for (let i = 0; i < fillers; i++) {
        const ang = rng() * Math.PI * 2;
        const r = 2 + rng() * 5;
        spawnChar(
          "villager" + Math.floor(rng() * 6),
          v.x + Math.cos(ang) * r,
          v.z + Math.sin(ang) * r,
        );
      }
      // domestic pets + livestock wander around each village
      spawnAnimal(rng() > 0.5 ? "cat" : "dog", v.x + 2, v.z - 2);
      spawnAnimal("chicken", v.x - 2, v.z + 2);
      if (rng() > 0.4) spawnAnimal(rng() > 0.5 ? "pig" : "sheep", v.x + 3, v.z + 1);
      if (rng() > 0.6) spawnAnimal("horse", v.x - 3, v.z - 1);
    }

    // ENEMY ZONES — patrolling zombies, an occasional hero, a dungeon cluster
    let dungeons = 0;
    for (const e of result.enemies) {
      const ne = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < ne; i++) {
        const ang = rng() * Math.PI * 2;
        const r = 1 + rng() * 4;
        spawnChar("zombie", e.x + Math.cos(ang) * r, e.z + Math.sin(ang) * r, {
          radius: 2 + rng() * 3,
          speed: 0.4 + rng() * 0.5,
        });
      }
      if (rng() > 0.5) spawnChar("hero", e.x, e.z);
      if (dungeons < 2) {
        spawnProp("door_frame", e.x + 3, e.z, 0);
        spawnProp("pillar", e.x + 3, e.z - 2, 0);
        spawnProp("pillar", e.x + 3, e.z + 2, 0);
        spawnProp("knight_statue", e.x + 5, e.z, Math.PI);
        spawnProp("dungeon_chest", e.x + 4, e.z, 0);
        dungeons++;
      }
    }

    // UNDERGROUND REALM — each carved cavern gets a cluster of foes on its
    // floor; dungeon rooms also get props (pillars/statue/chest/loot). Foes are
    // pinned to the cavern floor (forceY) so they don't snap to the surface.
    for (const cv of result.caverns ?? []) {
      const floorY = cv.y; // cavern floor block top sits at y = floorY
      const nu = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < nu; i++) {
        const ang = rng() * Math.PI * 2;
        const r = 1 + rng() * 3;
        spawnChar(
          "zombie",
          cv.x + Math.cos(ang) * r,
          cv.z + Math.sin(ang) * r,
          { radius: 2 + rng() * 2, speed: 0.4 + rng() * 0.5 },
          floorY,
        );
      }
      if (cv.dungeon) {
        spawnProp("pillar", cv.x - 2, cv.z - 2, 0, 0, floorY);
        spawnProp("pillar", cv.x + 2, cv.z - 2, 0, 0, floorY);
        spawnProp("knight_statue", cv.x, cv.z + 2, Math.PI, 0, floorY);
        spawnProp("dungeon_chest", cv.x, cv.z, rng() * Math.PI * 2, 0, floorY);
      } else {
        spawnProp("chest", cv.x + 1, cv.z, rng() * Math.PI * 2, 0, floorY);
        if (rng() > 0.4) spawnProp("rock3", cv.x - 2, cv.z + 1, 0, 0.2, floorY);
      }
    }

    // WORLD SITES — camps, animal dens, cave mouths, dungeon entrances. The
    // terrain stamps (pads, tents, shelters, stairwells, rooms) were carved in
    // genWorld; here each site gets its props + inhabitants. Site cells are in
    // siteOccupied (scatter stays out), so site content passes allowOnSite.
    for (const s of result.sites ?? []) {
      if (s.kind === "camp") {
        spawnProp("campfire", s.x + 1, s.z, 0, 0, undefined, true);
        spawnProp("chest", s.x - 1, s.z + 3, rng() * Math.PI * 2, 0, undefined, true);
        spawnProp("lantern", s.x + 3, s.z - 1, 0, 0, undefined, true);
        if (s.hostile) {
          // Bandits Free PVE camp: thug / poacher / scavenger + weapon rack
          spawnProp("weapon_rack", s.x - 2, s.z - 3, Math.PI / 2, 0, undefined, true);
          const kinds = [
            "bandit_thug",
            "bandit_poacher",
            "bandit_scavenger",
          ] as const;
          const nb = 2 + Math.floor(rng() * 3); // 2–4
          for (let i = 0; i < nb; i++) {
            const ang = rng() * Math.PI * 2;
            const r = 1.5 + rng() * 2.5;
            const kind = kinds[i % kinds.length]!;
            // Fall back to zombie tint if bandit GLB not baked yet
            const key = tmpl.get(kind) ? kind : "zombie";
            spawnChar(
              key,
              s.x + Math.cos(ang) * r,
              s.z + Math.sin(ang) * r,
              { radius: 2 + rng() * 2.5, speed: 0.45 + rng() * 0.45 },
              undefined,
              true,
            );
          }
        } else {
          // traveler camp: a couple of friendly wanderers + supplies
          spawnProp("barrel_water", s.x - 2, s.z - 3, 0, 0, undefined, true);
          spawnChar("villager" + Math.floor(rng() * 6), s.x + 2, s.z + 1, undefined, undefined, true);
          spawnChar("villager" + Math.floor(rng() * 6), s.x - 1, s.z - 2, undefined, undefined, true);
          if (rng() > 0.5) spawnAnimal("dog", s.x + 3, s.z + 2, true);
        }
      } else if (s.kind === "den") {
        spawnProp("rock4", s.x + 2, s.z - 3, rng() * Math.PI * 2, 0.2, undefined, true);
        const n = s.count ?? 2;
        for (let i = 0; i < n; i++) {
          const ang = rng() * Math.PI * 2;
          const r = rng() * 2.5;
          spawnAnimal(
            s.animal ?? "wolf",
            s.x + Math.cos(ang) * r,
            s.z + Math.sin(ang) * r,
            true,
          );
        }
      } else if (s.kind === "caveMouth") {
        // marker rocks + a torch by the pit opening
        spawnProp("rock3", s.x + 4, s.z + 3, rng() * Math.PI * 2, 0.25, undefined, true);
        spawnProp("rock10", s.x - 4, s.z - 3, rng() * Math.PI * 2, 0.25, undefined, true);
        spawnProp("torch", s.x + 4, s.z - 4, 0, 0, undefined, true);
        // a lurker at the bottom chamber, pinned to its floor
        if (s.bottom && rng() > 0.4)
          spawnChar(
            "zombie",
            s.bottom.x + 1,
            s.bottom.z + 1,
            { radius: 2, speed: 0.5 },
            s.bottom.y,
          );
      } else if (s.kind === "dungeonEntrance") {
        // surface gatehouse dressing around the shaft opening
        spawnProp("door_frame", s.x, s.z - 4, 0, 0, undefined, true);
        spawnProp("pillar", s.x - 4, s.z, 0, 0, undefined, true);
        spawnProp("pillar", s.x + 4, s.z, 0, 0, undefined, true);
        spawnProp("knight_statue", s.x, s.z + 4, Math.PI, 0, undefined, true);
        spawnProp("torch", s.x - 3, s.z - 3, 0, 0, undefined, true);
        // brick rooms below: loot + tougher foes pinned to the room floor
        for (let ri = 0; ri < (s.rooms?.length ?? 0); ri++) {
          const room = s.rooms![ri];
          spawnProp("dungeon_chest", room.x + 1, room.z, rng() * Math.PI * 2, 0, room.y);
          if (ri === 0) {
            spawnProp("pillar", room.x - 2, room.z - 2, 0, 0, room.y);
            spawnProp("pillar", room.x + 2, room.z - 2, 0, 0, room.y);
            spawnProp("knight_statue", room.x, room.z + 2, Math.PI, 0, room.y);
          }
          const nf = 2 + Math.floor(rng() * 2);
          for (let i = 0; i < nf; i++) {
            const ang = rng() * Math.PI * 2;
            const r = 1 + rng() * 2;
            spawnChar(
              rng() > 0.7 ? "hero" : "zombie",
              room.x + Math.cos(ang) * r,
              room.z + Math.sin(ang) * r,
              { radius: 2 + rng() * 2, speed: 0.5 + rng() * 0.4 },
              room.y,
            );
          }
        }
      }
    }

    // BOSS — one oversized champion guards the first enemy zone. It scales an
    // existing character up (transform only, never mutating shared template
    // materials) so it reads as a distinct, dangerous foe in Play mode.
    if (result.enemies.length > 0 && (!content || content.bosses)) {
      const e = result.enemies[0];
      const def = defByKey("box_hero");
      const t = tmpl.get("box_hero");
      if (def && t && charCount < MAX_CHARS) {
        const ix = clampI(e.x);
        const iz = clampI(e.z);
        if (heights[iz * CHUNK + ix] > result.WATER) {
          const inst = instantiate(def, t);
          if (inst.mixer && inst.actions) {
            const y = yTop(ix, iz);
            const bossScale = 2.4;
            const model = inst.holder.children[0];
            if (model) model.rotation.y += HUMANOID_FACE_YAW;
            this.tintHumanoid(inst.holder, "boss", ROLE_TINT.boss);
            inst.holder.position.set(ix + 0.5, y, iz + 0.5);
            inst.holder.scale.multiplyScalar(bossScale);
            inst.holder.rotation.y = rng() * Math.PI * 2;
            this.entityGroup!.add(inst.holder);
            const animator = this.makeGroundedAnimator(
              inst.holder,
              inst.mixer,
              inst.actions,
            );
            animator.setBase("Idle");
            this.humanoids.push({
              holder: inst.holder,
              animator,
              role: "boss",
              style: "magic",
            });
            this.foeAnim.set(inst.holder, { animator, style: "magic" });
            this.attachStyleWeapon(inst.holder, "magic");
            this.patrols.push({
              holder: inst.holder,
              homeX: ix + 0.5,
              homeZ: iz + 0.5,
              roam: 6,
              speed: 1.6,
              dir: rng() * Math.PI * 2,
              timer: 1 + rng() * 3,
              isBoss: true,
              bossName: "The Hollow Knight",
              baseScale: inst.holder.scale.x,
            });
            charCount++;
          }
        }
      }
    }

    // BIOME SCATTER — palms/boats on beaches, rocks on mountains, sparse plains rocks
    const step = Math.max(2, Math.floor(CHUNK / 48));
    for (let z = 2; z < CHUNK - 2; z += step)
      for (let x = 2; x < CHUNK - 2; x += step) {
        if (propCount >= MAX_PROPS) break;
        const idx = z * CHUNK + x;
        if (heights[idx] <= result.WATER) {
          // OCEAN FLOOR — sparse seafloor rocks in the deep basins
          if (result.WATER - heights[idx] >= 5 && rng() < 0.02)
            spawnProp(
              "rock10",
              x,
              z,
              rng() * Math.PI * 2,
              0.3,
              heights[idx] + 1,
              true,
            );
          continue;
        }
        const b = biome[idx];
        const j = rng();
        if (b === 3) {
          if (j < 0.1) spawnProp("palm", x, z, rng() * Math.PI * 2, 0.18);
          else if (j < 0.16) spawnProp("rock4", x, z, rng() * Math.PI * 2, 0.3);
          else if (j < 0.185) spawnProp("rowboat", x, z, rng() * Math.PI * 2);
          else if (j < 0.205) spawnAnimal("chicken", x, z);
          // beaches/wetlands — basking crocodiles
          else if (j < 0.215) spawnAnimal("crocodile", x, z);
        } else if (b === 2) {
          if (j < 0.08)
            spawnProp(
              mountainRocks[Math.floor(rng() * mountainRocks.length)],
              x,
              z,
              rng() * Math.PI * 2,
              0.25,
            );
          else if (j < 0.095) spawnAnimal(rng() > 0.5 ? "wolf" : "horse", x, z);
          // mountains/savanna edge — rhinos roam
          else if (j < 0.105) spawnAnimal("rhino", x, z);
        } else if (b === 0) {
          if (j < 0.015) spawnProp("rock4", x, z, rng() * Math.PI * 2, 0.3);
          // plains/grassland — the main wildlife habitat (incl. fast cheetahs)
          else if (j < 0.05)
            spawnAnimal(
              ["pig", "sheep", "horse", "chicken", "chick", "cheetah", "rhino"][
                Math.floor(rng() * 7)
              ],
              x,
              z,
            );
        } else if (b === 1) {
          // forest — woodland critters (owls perch among the trees)
          if (j < 0.035)
            spawnAnimal(
              ["wolf", "raccoon", "dog", "cat", "owl"][Math.floor(rng() * 5)],
              x,
              z,
            );
        }
      }

    this.buildInstancedProps(instQueue, tmpl, defByKey, rng, myToken);
    // World scatter wiped entityGroup — restore player / foes if Play is live
    if (wasPlay) {
      this.ensurePlayIdentity();
      if (this.avatarPlan) this.attachLocalVoxelBody(this.avatarPlan);
      void this.bootstrapPlayCombat();
    }
  }

  /** Build InstancedMesh batches for the bulk static scatter collected during
   *  population. One InstancedMesh per template submesh draws every instance of
   *  that prop in a single call; per-instance color adds subtle variation (the
   *  r3f-instanced-colors technique). */
  private buildInstancedProps(
    queue: Map<
      string,
      { x: number; z: number; y: number; yaw: number; scale: number }[]
    >,
    tmpl: Map<string, Awaited<ReturnType<typeof getTemplate>>>,
    defByKey: (k: string) => ModelDef | undefined,
    rng: () => number,
    token: number,
  ) {
    if (
      this.disposed ||
      this.modelsToken.id !== token ||
      !this.instancedPropGroup
    )
      return;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    for (const [key, list] of queue) {
      if (!list.length) continue;
      const def = defByKey(key);
      const t = tmpl.get(key);
      if (!def || !t) continue;
      // a throwaway clone gives us the (shared) submesh geometries/materials and
      // each submesh's transform relative to the holder origin.
      const ref = instantiate(def, t).holder;
      ref.position.set(0, 0, 0);
      ref.rotation.set(0, 0, 0);
      ref.scale.set(1, 1, 1);
      ref.updateWorldMatrix(true, true);
      const subs: {
        geo: THREE.BufferGeometry;
        mat: THREE.Material | THREE.Material[];
        local: THREE.Matrix4;
      }[] = [];
      ref.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh)
          subs.push({
            geo: mesh.geometry,
            mat: mesh.material,
            local: mesh.matrixWorld.clone(),
          });
      });
      const veg = key === "palm";
      for (const s of subs) {
        const im = new THREE.InstancedMesh(s.geo, s.mat, list.length);
        im.castShadow = true;
        im.receiveShadow = true;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          q.setFromAxisAngle(up, it.yaw);
          pos.set(it.x, it.y, it.z);
          scl.set(it.scale, it.scale, it.scale);
          m4.compose(pos, q, scl).multiply(s.local);
          im.setMatrixAt(i, m4);
          const b = 0.82 + rng() * 0.32; // 0.82..1.14 brightness multiplier
          if (veg) col.setRGB(b * 0.9, b, b * 0.82);
          else col.setRGB(b, b, b);
          im.setColorAt(i, col);
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        // the batch sits at the origin and never moves; its bounding sphere is
        // the single submesh's, so frustum-culling the whole blob would wrongly
        // hide it — disable cull and matrix updates entirely.
        im.matrixAutoUpdate = false;
        im.matrixWorldAutoUpdate = false;
        im.frustumCulled = false;
        // remember each instance's cell so editor site-prep can zero-scale the
        // instances that fall inside a newly-prepared building footprint
        im.userData.instKey = key;
        im.userData.positions = list;
        this.instancedPropGroup.add(im);
      }
    }
  }

  async generate(seed: number, opts: GenerateOpts = {}) {
    this.renderCancelToken.id++;
    const myToken = this.renderCancelToken.id;
    const skipLoading = opts.skipLoading;

    // Pause sim updates while building; still paint frames (see animate) so the
    // canvas is not a pure black void under the load overlay.
    this.paused = true;
    this.resize();
    let readyFired = false;
    const fireReady = () => {
      if (readyFired || this.renderCancelToken.id !== myToken) return;
      readyFired = true;
      this.paused = false;
      try {
        this.onReady?.();
      } catch (err) {
        console.warn("[VoxelEngine] onReady threw", err);
      }
    };

    try {
      if (this.onProgress) this.onProgress(0, "BUILDING TEXTURES...");
      await sleep(skipLoading ? 0 : 20);
      await Promise.all([this.ensureBlockAtlas(), this.ensureCatalogAtlas()]);
      this.disposeAssets();
      this.matCache = {};
      this.buildTextures();

      if (this.onProgress) this.onProgress(15, "GENERATING WORLD...");
      await sleep(skipLoading ? 0 : 10);
      const result = this.genWorld(seed);
      const colMap = result.colMap,
        typeNames = result.typeNames,
        CHUNK = result.CHUNK;

      // Persist gen state so the editor can look up / mutate blocks after gen.
      this.lastSeed = seed;
      this.colMap = colMap;
      this.typeNames = typeNames;
      this.genCHUNK = CHUNK;
      this.heights = result.heights;
      this.waterLevel = result.WATER;
      this.typeIdMap = Object.create(null);
      for (let i = 0; i < typeNames.length; i++) this.typeIdMap[typeNames[i]] = i;
      this.tileMeshes.clear();
      // Carve levelled village building pads into the fresh terrain BEFORE the
      // authored edits + meshing (so user block edits always win over pads).
      this.prepareVillageSites(result, seed);
      // Apply authored block edits into the column map BEFORE meshing.
      this.applyBlockEdits();

      const getBlock = this.makeLookup(colMap, typeNames, CHUNK);
      this.getBlockFn = getBlock;

      if (this.worldGroup) {
        this.scene.remove(this.worldGroup);
        this.disposeGroup(this.worldGroup);
      }
      this.worldGroup = new THREE.Group();
      this.scene.add(this.worldGroup);
      this.clearWorldModels();
      // clearWorldModels() emptied entityGroup (incl. remote avatars). Drop our
      // avatar entries so the render tick rebuilds them from the kept states.
      this.clearRemoteAvatarMeshes();

      if (!opts.keepCamera) {
        this.orb.target.set(CHUNK / 2, this.cfg.waterLvl + 4, CHUNK / 2);
        // Keep the starting camera inside the view distance so big worlds aren't
        // just a wall of fog — you can still zoom/pan to explore from there.
        this.orb.radius = Math.min(CHUNK * 1.6, VIEW_DIST * 0.9);
      }

      // Mesh tiles are MC multiples (TILE=32). Stream ring for large windows.
      let tiles = enumerateMeshTiles(CHUNK, TILE);
      const focusX = this.playPos?.x ?? CHUNK / 2;
      const focusZ = this.playPos?.z ?? CHUNK / 2;
      const streamR = suggestStreamRadiusTiles(CHUNK);
      tiles = prioritizeTiles(tiles, focusX, focusZ, TILE, streamR);
      this.meshStreamActive = useColumnStream(CHUNK);
      this.streamFocusKey = "";
      const criticalN = criticalTileCount(tiles.length, CHUNK);

      if (this.onProgress) this.onProgress(40, "MESHING NEAR TILES...");
      await sleep(skipLoading ? 0 : 5);

      // Critical path: only near tiles before READY so large seeds play sooner
      for (let ti = 0; ti < criticalN; ti++) {
        if (this.renderCancelToken.id !== myToken) return;
        const t = tiles[ti]!;
        const mesh = this.buildTileMesh(
          colMap,
          typeNames,
          getBlock,
          CHUNK,
          t.tx,
          t.tz,
          t.tw,
          t.th,
        );
        this.worldGroup.add(mesh);
        this.tileMeshes.set(`${t.tx},${t.tz}`, mesh);
      }

      if (this.renderCancelToken.id !== myToken) return;
      // Critical path before READY: production assets + entities (delivery P0)
      if (this.onProgress) this.onProgress(48, "PRELOADING PRODUCTION ASSETS...");
      const envSnap = productionEnvSummary();
      console.info(
        `[Production] cdn=${envSnap.cdnBase} spa=${envSnap.spaAssets} mode=${envSnap.nodeEnv}`,
      );
      await preloadProductionAssets((p) => {
        if (this.onProgress && p.total > 0) {
          const pct = 48 + Math.floor((p.done / p.total) * 12);
          this.onProgress(pct, `ASSET ${p.key.toUpperCase()}…`);
        }
      });
      if (this.renderCancelToken.id !== myToken) return;

      this.buildClouds();
      this.applyTOD();

      this.lastPopulate = { result, seed };
      // Rapier heightfield + mesh wraps — never block READY if physics fails
      try {
        this.syncWorldPhysicsColliders();
      } catch (err) {
        console.warn(
          "[VoxelEngine] physics sync failed (world still playable)",
          err,
        );
      }
      if (this.onProgress) this.onProgress(65, "SPAWNING TERRAIN ENTITIES...");
      try {
        await this.populateModels(result, seed);
      } catch (err) {
        console.warn(
          "[VoxelEngine] populateModels failed (terrain still shown)",
          err,
        );
      }
      if (this.renderCancelToken.id !== myToken) return;
      if (this.onProgress) this.onProgress(85, "APPLYING BUILDINGS & SCENE...");
      try {
        await this.applyScene();
      } catch (err) {
        // Never freeze the load bar at 85% — props/CDN gaps are non-fatal
        console.warn("[VoxelEngine] applyScene failed (continuing)", err);
      }
      if (this.renderCancelToken.id !== myToken) return;

      if (this.onProgress) this.onProgress(100, "READY");
      await sleep(skipLoading ? 20 : 80);
      if (this.renderCancelToken.id !== myToken) return;
      // World + entities ready — resume rendering / drop React loader.
      fireReady();

      // Background stream: remaining tiles after READY.
      // Large windows use a live load/unload ring (updateMeshStream); only fill
      // the initial stream radius here so we don't mesh the whole 512–1024.
      if (tiles.length > criticalN) {
        const bgEnd = this.meshStreamActive
          ? Math.min(
              tiles.length,
              Math.max(criticalN, criticalN + streamR * streamR * 4),
            )
          : tiles.length;
        for (let ti = criticalN; ti < bgEnd; ti++) {
          if (this.renderCancelToken.id !== myToken) return;
          const t = tiles[ti]!;
          const mesh = this.buildTileMesh(
            colMap,
            typeNames,
            getBlock,
            CHUNK,
            t.tx,
            t.tz,
            t.tw,
            t.th,
          );
          this.worldGroup.add(mesh);
          this.tileMeshes.set(`${t.tx},${t.tz}`, mesh);
          const pct = Math.round(((ti + 1) / bgEnd) * 100);
          if (this.onStream) this.onStream(pct);
          await sleep(0);
        }
        if (this.onStream) this.onStream(100);
      }
    } catch (err) {
      console.error("[VoxelEngine] generate failed", err);
      if (this.onProgress) this.onProgress(100, "READY (degraded)");
      fireReady();
    } finally {
      // Never leave the loop stuck paused / loader forever.
      if (this.renderCancelToken.id === myToken) {
        this.paused = false;
        if (!readyFired && this.worldGroup) fireReady();
        this.setupOceanPolish();
        // enemy flotilla after world models exist (async populate may still run)
        queueMicrotask(() => this.seedEnemyWatercraft());
      }
    }
  }

  /** Showcase ocean plane on pirate / coastal / island-arena maps. */
  private setupOceanPolish(): void {
    this.disposeOceanPolish();
    if (!this.cfg.showWater) return;
    const map = this.scene_?.map;
    const name = this.worldDisplayName || "";
    const mapId =
      /pirate/i.test(name)
        ? "pirate-test-island"
        : /taiga|water/i.test(name)
          ? "water-taiga-village"
          : name.toLowerCase().replace(/\s+/g, "-");
    const bigWater =
      map?.kind === "arena" &&
      map.water &&
      (map.water.w ?? 0) * (map.water.l ?? 0) >= 400;
    // Island arenas always get a water layer visual (realm shell law)
    const islandArena =
      map?.kind === "arena" &&
      (this.scene_?.props ?? []).some((p) => isRealmShellModel(p.model));
    if (!wantsOceanPolish(mapId) && !bigWater && !islandArena) return;
    const polish = new OceanWaterPolish({
      size: Math.max(160, this.genCHUNK * 1.05),
      segments: 72,
      amp: 0.2,
      opacity: 0.7,
    });
    polish.setWaterLevel(this.waterLevel);
    polish.setCenter(this.genCHUNK / 2, this.genCHUNK / 2);
    this.scene.add(polish.mesh);
    this.oceanPolish = polish;
  }

  private disposeOceanPolish(): void {
    if (this.oceanPolish) {
      this.scene.remove(this.oceanPolish.mesh);
      this.oceanPolish.dispose();
      this.oceanPolish = null;
    }
  }

  /**
   * Hostile craft mid-channel / tropical dock for pirate showcase combat.
   * Marks distant dock_boat / upgraded_raft as enemy AI.
   */
  private seedEnemyWatercraft(): void {
    this.enemyBoats = [];
    if (!this.boats.length) return;
    const name = this.worldDisplayName || "";
    const map = this.scene_?.map;
    const want =
      /pirate|coast|ocean|island/i.test(name) ||
      (map?.water && (map.water.w ?? 0) * (map.water.l ?? 0) >= 2000);
    if (!want) return;
    const spawn = this.scene_?.spawn;
    const sx = spawn?.x ?? this.genCHUNK / 2;
    const sz = spawn?.z ?? this.genCHUNK / 2;
    let n = 0;
    for (const b of this.boats) {
      const key = String(b.userData?.propKey ?? "");
      if (key === "home_raft" || key === "rowboat") continue;
      const d = Math.hypot(b.position.x - sx, b.position.z - sz);
      // Far from home spawn = hostile flotilla
      if (d < 55) continue;
      if (key !== "dock_boat" && key !== "upgraded_raft" && key !== "boat")
        continue;
      b.userData.enemyCraft = true;
      // tint hull slightly red for readability
      b.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh || !m.material) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (mat && "color" in mat && (mat as THREE.MeshStandardMaterial).color) {
            (mat as THREE.MeshStandardMaterial).color.offsetHSL(0, 0.15, -0.05);
          }
        }
      });
      const id = `enemy_boat_${n++}`;
      this.enemyBoats.push(createEnemyBoatState(b, key, id));
      // ensure deck cannon
      if (!this.cannons.some((c) => c.boat === b)) {
        void this.attachCannonToBoat(b, this.modelsToken.id);
      }
      if (n >= 2) break;
    }
  }

  private updateEnemyWatercraft(dt: number, now: number): void {
    if (!this.enemyBoats.length || this.mode !== "play") return;
    const gy = this.surfaceY(
      Math.floor(this.playPos.x),
      Math.floor(this.playPos.z),
    );
    const playerOnWater =
      this.cfg.showWater && gy < this.waterLevel && !!this.mountedBoat;
    const isWaterAt = (x: number, z: number) => {
      if (x < 0 || z < 0 || x >= this.genCHUNK || z >= this.genCHUNK)
        return false;
      return this.surfaceY(x, z) < this.waterLevel;
    };
    for (const eb of this.enemyBoats) {
      if (eb.hp <= 0) continue;
      const fire = stepEnemyBoat(eb, {
        dt,
        now,
        playerX: this.playPos.x,
        playerZ: this.playPos.z,
        playerOnWater,
        waterLevel: this.waterLevel,
        isWaterAt,
        chunkSize: this.genCHUNK,
      });
      if (fire) {
        this.spawnCannonProjectile(
          fire.ox,
          fire.oy,
          fire.oz,
          fire.dx,
          fire.dy,
          fire.dz,
          fire.dmg,
        );
        // damage player if close hit path is handled by projectiles vs body
      }
    }
  }

  /* ---------- PUBLIC SETTERS ---------- */
  setConfig(partial: Partial<EngineConfig>) {
    Object.assign(this.cfg, partial);
  }
  setTimeOfDay(tod: number) {
    const prev = this.cfg.tod;
    this.cfg.tod = tod;
    this.applyTOD();
    this.emitTimeOfDay(prev, tod);
  }

  /** Night window matches Game todClock: &lt;5 or ≥19. */
  isNightHour(tod: number = this.cfg.tod): boolean {
    return tod < 5 || tod >= 19;
  }

  private emitTimeOfDay(prev: number, next: number) {
    const isNight = this.isNightHour(next);
    const wasNight = this.isNightHour(prev);
    let nightEdge = false;
    if (isNight && !wasNight && !this.nightLatch) {
      this.nightLatch = true;
      nightEdge = true;
    }
    if (!isNight) this.nightLatch = false;
    this.onTimeOfDay?.(next, isNight, nightEdge);
  }
  setAutoRotate(v: boolean) {
    this.cfg.autoRotate = v;
  }
  /** Pause/resume the render loop (e.g. while a load screen is showing). */
  setPaused(v: boolean) {
    this.paused = v;
  }

  /** Hide entities/props beyond the view distance so they aren't drawn. */
  private cullDistant() {
    const max = VIEW_DIST + TILE; // small margin past the fog wall
    const maxSq = max * max;
    const cam = this.camera.position;
    const cull = (g: THREE.Group | null) => {
      if (!g) return;
      for (let i = 0; i < g.children.length; i++) {
        const child = g.children[i];
        this.cullPos.setFromMatrixPosition(child.matrixWorld);
        const dx = this.cullPos.x - cam.x;
        const dz = this.cullPos.z - cam.z;
        child.visible = dx * dx + dz * dz <= maxSq;
      }
    };
    cull(this.entityGroup);
    cull(this.propGroup);
    this.updateShellLod();
  }

  /**
   * Distance LOD for fleet island shells (sector_, lobby_, arena prefixes).
   * Hides fine-detail child meshes beyond SHELL_LOD_NEAR; drops more at FAR.
   * Avoids paying full shell overdraw when the camera is far.
   */
  private updateShellLod() {
    if (!this.propGroup) return;
    const cam = this.camera.position;
    const shellRe =
      /^(sector_|lobby_|arena|tropical_island|pirate|low_poly|home_island|map_chunk)/i;
    const detailRe =
      /leaf|grass|detail|trim|decal|flower|twig|bush|fern|pebble|small|ornament/i;
    for (let i = 0; i < this.propGroup.children.length; i++) {
      const child = this.propGroup.children[i]!;
      const key = String(child.userData.propKey ?? "");
      if (!key || !shellRe.test(key)) continue;
      this.cullPos.setFromMatrixPosition(child.matrixWorld);
      const d = Math.hypot(this.cullPos.x - cam.x, this.cullPos.z - cam.z);
      const hideDetail = d > SHELL_LOD_NEAR;
      const hideMid = d > SHELL_LOD_FAR;
      child.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const name = (mesh.name || "").toLowerCase();
        if (hideMid) {
          // Keep only large root-ish meshes (high vertex count)
          const geo = mesh.geometry as THREE.BufferGeometry | undefined;
          const verts = geo?.attributes?.position?.count ?? 0;
          mesh.visible = verts >= 800 || o === child;
        } else if (hideDetail) {
          mesh.visible = !detailRe.test(name);
        } else {
          mesh.visible = true;
        }
      });
    }
  }

  /**
   * Live mesh-tile stream: load tiles entering the ring, dispose tiles beyond
   * unload radius. Column data stays in colMap (deterministic seed field).
   */
  private updateMeshStream() {
    if (
      !this.meshStreamActive ||
      !this.worldGroup ||
      !this.colMap ||
      !this.getBlockFn ||
      this.genCHUNK <= 0
    )
      return;
    const fx =
      this.mode === "play" && this.playPos
        ? this.playPos.x
        : this.camera.position.x;
    const fz =
      this.mode === "play" && this.playPos
        ? this.playPos.z
        : this.camera.position.z;
    const cell = `${Math.floor(fx / TILE)},${Math.floor(fz / TILE)}`;
    if (cell === this.streamFocusKey && this.frameCount % 30 !== 0) return;
    this.streamFocusKey = cell;
    const loadR = suggestStreamRadiusTiles(this.genCHUNK);
    const { load, unload } = streamLoadUnload(
      this.tileMeshes.keys(),
      fx,
      fz,
      this.genCHUNK,
      TILE,
      loadR,
      loadR + 1,
    );
    for (const key of unload) {
      const old = this.tileMeshes.get(key);
      if (!old) continue;
      this.worldGroup.remove(old);
      old.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      this.tileMeshes.delete(key);
    }
    // Budget: a few tiles per tick so stream never spikes a frame
    const budget = 2;
    for (let i = 0; i < Math.min(budget, load.length); i++) {
      const t = load[i]!;
      const mesh = this.buildTileMesh(
        this.colMap,
        this.typeNames,
        this.getBlockFn,
        this.genCHUNK,
        t.tx,
        t.tz,
        t.tw,
        t.th,
      );
      this.worldGroup.add(mesh);
      this.tileMeshes.set(`${t.tx},${t.tz}`, mesh);
    }
  }
  setWireframe(v: boolean) {
    this.cfg.wireframe = v;
    if (this.worldGroup)
      this.worldGroup.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.material)
          (mesh.material as THREE.MeshLambertMaterial).wireframe = v;
      });
  }

  resize() {
    const W = this.canvas.clientWidth || window.innerWidth;
    const H = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(W, H, false);
    this.camera.aspect = W / H;
    this.camera.updateProjectionMatrix();
    this.skyCanvas.width = W;
    this.skyCanvas.height = H;
    this.drawSky();
  }

  private onWebGLContextLost = (e: Event) => {
    e.preventDefault();
    if (this.contextLost) return;
    this.contextLost = true;
    cancelAnimationFrame(this.rafId);
    this.onContextLost?.();
  };

  /* ---------- RENDER LOOP (GF fixed-step: FleetGameRuntime pattern) ---------- */
  private animate = () => {
    if (this.disposed || this.contextLost) return;
    this.rafId = requestAnimationFrame(this.animate);

    // While loading (paused): still paint the last/current scene so the canvas
    // is never a pure black hole under the load GIF. Skip sim ticks only.
    if (this.tabHidden) return;
    if (this.paused) {
      try {
        this.renderer.render(this.scene, this.camera);
      } catch {
        /* webgl edge */
      }
      return;
    }

    this.frameCount++;
    const now = performance.now();
    const wallDt = Math.min(0.25, (now - this.lastCloudTime) / 1000);
    this.lastCloudTime = now;
    // Fixed timestep (1/60) with residual — matches @workspace/grudge-runtime FleetGameLoop
    this.simAccum += wallDt;
    const FIXED = VoxelEngine.FIXED_DT;
    if (this.simAccum < FIXED) {
      try {
        this.renderer.render(this.scene, this.camera);
      } catch {
        /* webgl edge */
      }
      return;
    }
    // One sim step per frame max (keep residual); cap spiral
    if (this.simAccum > FIXED * 4) this.simAccum = FIXED * 4;
    this.simAccum -= FIXED;
    const dt = FIXED;

    if (this.grassField) {
      this.grassFieldTime += dt;
      this.grassField.update(this.grassFieldTime);
    }

    if (this.mode === "play") {
      this.updatePlay(now);
      if (this.reachMarkers.size) this.updateReachMarkers(now);
      // Auto day cycle (~DAY_CYCLE_SECONDS real time for 24h)
      if (dt > 0 && DAY_CYCLE_SECONDS > 0) {
        const prevTod = this.cfg.tod;
        this.cfg.tod = (this.cfg.tod + (dt * 24) / DAY_CYCLE_SECONDS) % 24;
        if (this.frameCount % 45 === 0) this.applyTOD();
        // Night edge or periodic clock sync for session goals / HUD
        const crossedNight =
          this.isNightHour(this.cfg.tod) && !this.isNightHour(prevTod);
        if (crossedNight || this.frameCount % 90 === 0) {
          this.emitTimeOfDay(prevTod, this.cfg.tod);
        }
      }
    } else {
      const orb = this.orb;
      if (this.cfg.autoRotate && !orb.ldown && !orb.rdown && !orb.touchActive)
        orb.theta += 0.04 * dt;
      this.camera.position.x =
        orb.target.x + orb.radius * Math.sin(orb.phi) * Math.sin(orb.theta);
      this.camera.position.y = orb.target.y + orb.radius * Math.cos(orb.phi);
      this.camera.position.z =
        orb.target.z + orb.radius * Math.sin(orb.phi) * Math.cos(orb.theta);
      this.camera.lookAt(orb.target);
    }

    // Mesh tile load/unload ring for large seed windows
    if (this.meshStreamActive && this.frameCount % 8 === 0) {
      this.updateMeshStream();
    }

    // Distance-cull entities/props a few times a second: anything past the fog
    // wall is hidden so it costs nothing to draw or shadow. (Three.js already
    // frustum-culls off-screen meshes; this also drops things behind the fog.)
    if (this.frameCount % 6 === 0) this.cullDistant();

    // patrolling enemies wander around their home point, following the terrain
    // surface and turning away from cliffs/water (transform-only; the bundled
    // FBX meshes have no skeleton, so there is no per-bone animation).
    // In Play mode the combat foe AI (updateFoes) drives these holders instead,
    // so the idle wander is suppressed.
    if (this.patrols.length && this.mode !== "play") {
      for (let i = 0; i < this.patrols.length; i++) {
        const p = this.patrols[i];
        // don't bother repositioning a patroller that's culled out of view
        if (!p.holder.visible) continue;
        p.timer -= dt;
        if (p.timer <= 0) {
          p.dir = Math.random() * Math.PI * 2;
          p.timer = 2 + Math.random() * 4;
        }
        const nx = p.holder.position.x + Math.cos(p.dir) * p.speed * dt;
        const nz = p.holder.position.z + Math.sin(p.dir) * p.speed * dt;
        const dx = nx - p.homeX;
        const dz = nz - p.homeZ;
        if (dx * dx + dz * dz > p.roam * p.roam) {
          // strayed too far — steer back toward home
          p.dir = Math.atan2(
            p.homeZ - p.holder.position.z,
            p.homeX - p.holder.position.x,
          );
        } else if (
          p.fixedY != null ||
          this.canWalkTo(p.holder.position.x, p.holder.position.z, nx, nz)
        ) {
          // underground patrollers roam a flat cavern floor (no surface snap /
          // cliff test); surface patrollers follow the terrain + avoid edges
          p.holder.position.x = nx;
          p.holder.position.z = nz;
          placeFeetOnTerrain(
            p.holder,
            this.terrainFeetY(nx, nz, p.fixedY),
            { regroundLocal: false },
          );
        } else {
          // cliff / water / edge ahead — turn and pick a new heading next tick
          p.dir += Math.PI * (0.5 + Math.random() * 0.5);
          p.timer = Math.min(p.timer, 0.4);
        }
        // animated humanoids walk while patrolling (villagers aren't patrols, so
        // they stay on their Idle base)
        this.foeAnim.get(p.holder)?.animator.setBase(["Walk", "Run"]);
        p.holder.rotation.y = -p.dir + Math.PI / 2;
      }
    }

    // opened chests: tick their lid-open mixers (few, short one-shot clips;
    // clampWhenFinished keeps the lid open once the clip ends)
    for (const m of this.chestAnims) m.update(dt);

    // Wildlife: ground animals = feet on terrain; flyers = altitude band
    if (this.critters.length) {
      for (let i = 0; i < this.critters.length; i++) {
        const c = this.critters[i];
        if (!c.holder.visible) continue;
        c.mixer.update(dt);
        c.phaseT = (c.phaseT ?? 0) + dt;

        if (c.flyer) {
          // Flying best practices: cruise above terrain, own clips
          c.timer -= dt;
          if (c.timer <= 0) {
            if (c.state === "idle") {
              c.state = "walk";
              c.timer = 3 + Math.random() * 4;
              c.dir = Math.random() * Math.PI * 2;
              this.playCritter(c, ["Fly", "Run", "Walk", "Idle_Fly", "Idle"]);
            } else {
              c.state = "idle";
              c.timer = 2 + Math.random() * 3;
              this.playCritter(c, ["Idle_Fly", "Idle", "Glide", "Fly"]);
            }
          }
          const flyerState: FlyerState = {
            key: c.modelKey,
            homeX: c.homeX,
            homeZ: c.homeZ,
            roam: c.roam,
            speed: c.speed,
            dir: c.dir,
            phaseT: c.phaseT,
            state: c.state === "walk" ? "cruise" : "hover",
            timer: c.timer,
          };
          stepFlyer(c.holder, flyerState, dt, (x, z) =>
            this.terrainFeetY(x, z),
          );
          c.dir = flyerState.dir;
          c.timer = flyerState.timer;
          c.phaseT = flyerState.phaseT;
          continue;
        }

        // Ground animals / mounts: feet on terrain, own skeleton clips
        c.timer -= dt;
        if (c.timer <= 0) {
          if (c.state === "idle") {
            c.state = "walk";
            c.timer = 2 + Math.random() * 4;
            c.dir = Math.random() * Math.PI * 2;
            this.playCritter(c, ["Walk", "Run"]);
          } else {
            c.state = "idle";
            c.timer = 1.5 + Math.random() * 3;
            this.playCritter(c, ["Idle", "Idle_Eating", "Idle_Peck"]);
          }
        }
        if (c.state === "walk") {
          const nx = c.holder.position.x + Math.cos(c.dir) * c.speed * dt;
          const nz = c.holder.position.z + Math.sin(c.dir) * c.speed * dt;
          const dx = nx - c.homeX;
          const dz = nz - c.homeZ;
          if (dx * dx + dz * dz > c.roam * c.roam) {
            c.dir = Math.atan2(
              c.homeZ - c.holder.position.z,
              c.homeX - c.holder.position.x,
            );
          } else if (
            this.canWalkTo(c.holder.position.x, c.holder.position.z, nx, nz)
          ) {
            c.holder.position.x = nx;
            c.holder.position.z = nz;
            placeFeetOnTerrain(c.holder, this.terrainFeetY(nx, nz), {
              regroundLocal: false,
            });
          } else {
            c.dir += Math.PI * (0.5 + Math.random() * 0.5);
          }
          c.holder.rotation.y = -c.dir + Math.PI / 2;
        }
      }
    }

    // animated humanoids (villagers + procedural foes): advance their rigs. The
    // STATE is driven elsewhere (patrol wander in view, updateFoes in play); here
    // we only tick mixers, skipping anything culled out of view.
    if (this.humanoids.length) {
      for (let i = 0; i < this.humanoids.length; i++) {
        const h = this.humanoids[i];
        if (!h.holder.visible) continue;
        h.animator.update(dt);
      }
    }

    // editor-placed animals only need their mixers advanced (no wander)
    if (this.authoredMixers.length) {
      for (let i = 0; i < this.authoredMixers.length; i++) {
        this.authoredMixers[i].update(dt);
      }
    }

    // co-op: build/advance other players' avatars toward their latest transform
    this.updateRemoteAvatars(dt);
    // co-op: advance visual-only bolts from other players' shots
    this.updateCoopProjectiles(dt);

    // advance short-lived impact FX (trap bursts / weapon-hit sparks). Ticked
    // here so they finish smoothly regardless of on-foot vs. boat play.
    if (this.fxBits.length || this.fxFlashes.length) this.updateFx(dt);
    // Harvest debris (instanced + sphere colliders / ground substeps)
    this.updateHarvestDebris(dt);

    // Rapier world step + RapierHelper (60Hz fixed)
    this.worldPhysics?.update(dt);

    if (this.cfg.cloudSpeed > 0 && this.cloudGroup.children.length > 0) {
      const WORLD = CHUNK_SIZES[this.cfg.chunkIdx];
      this.cloudOffset += this.cfg.cloudSpeed * dt * 6;
      for (let ci = 0; ci < this.cloudGroup.children.length; ci++) {
        const cm = this.cloudGroup.children[ci];
        let wx = (cm.userData.startX + this.cloudOffset) % WORLD;
        if (wx < 0) wx += WORLD;
        cm.position.x = wx;
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.statsEl) {
      this.statsFrames++;
      if (now - this.statsLast >= 500) {
        const fps = Math.round(
          (this.statsFrames * 1000) / (now - this.statsLast),
        );
        const r = this.renderer.info.render;
        this.statsEl.textContent = `${fps} fps\n${r.calls} draws\n${(
          r.triangles / 1000
        ).toFixed(0)}k tris`;
        this.statsLast = now;
        this.statsFrames = 0;
      }
    }
  };

  /* =====================================================
     EDITOR / PLAY MODE
  ===================================================== */

  /** Replace the working scene (called once when the editor mounts). */
  setScene(scene: SceneDoc) {
    this.scene_ = this.sanitizeSceneForPlay(scene);
    this.undoStack = [];
    this.redoStack = [];
  }

  /** Map / world display name (drives ocean polish + enemy flotilla heuristics). */
  setWorldDisplayName(name: string) {
    this.worldDisplayName = name || "";
  }

  /**
   * Strip full-map shell GLBs from a scene before play/generate.
   * Those props are lobby thumbnails only — stacking them on the voxel pad
   * is the walk-through “maps on map” bug.
   */
  private sanitizeSceneForPlay(scene: SceneDoc): SceneDoc {
    const props = stripRealmShellProps(scene.props ?? []);
    // Drop shell-bake colliders left from older builds (no longer needed)
    const colliders = (scene.colliders ?? []).filter(
      (c) =>
        !c.id.startsWith("shellbake_") &&
        !c.id.startsWith("isl_shell_"),
    );
    if (props.length !== (scene.props?.length ?? 0)) {
      console.info(
        `[VoxelEngine] stripped ${
          (scene.props?.length ?? 0) - props.length
        } full-map shell prop(s) — realm is voxel arena only`,
      );
    }
    return { ...scene, props, colliders };
  }

  /** Replace the scene and rebuild the world (import / load). */
  async loadScene(scene: SceneDoc) {
    this.scene_ = this.sanitizeSceneForPlay(scene);
    this.undoStack = [];
    this.redoStack = [];
    this.selectedId = null;
    await this.generate(this.lastSeed, { skipLoading: true, keepCamera: true });
    this.commitScene();
  }

  /**
   * Load a complete world (procedural params + authored scene). Unlike
   * `loadScene`, this also regenerates the terrain at the world's own seed and
   * applies its time of day, so a shared world looks identical to its creator's.
   */
  async loadWorld(
    params: {
      seed: number;
      chunkIdx: number;
      tod: number;
      loreSky?: string;
    },
    scene: SceneDoc,
  ) {
    this.scene_ = this.sanitizeSceneForPlay(scene);
    this.undoStack = [];
    this.redoStack = [];
    this.selectedId = null;
    this.cfg.chunkIdx = params.chunkIdx;
    if (params.loreSky) {
      this.setLoreSkyProfile(params.loreSky, params.seed);
    }
    await this.generate(params.seed, { skipLoading: true, keepCamera: true });
    this.setTimeOfDay(params.tod);
    this.commitScene();
  }

  getScene(): SceneDoc | null {
    return this.scene_;
  }

  /** How many villages the generated world actually has (0 = not built yet). */
  getVillageCount(): number {
    return this.lastPopulate?.result.villages.length ?? 0;
  }

  /** Apply an edited villager roster to the live world: update the working
   *  scene and respawn the procedural scatter (villagers included) WITHOUT
   *  regenerating terrain. Skipped mid-Play (live foes reference procedural
   *  patrol holders); the roster then applies on the next populate. Emits the
   *  scene change so the UI persists + relays it. */
  applyVillagers(villagers: VillagerEntry[] | null): void {
    if (!this.scene_) return;
    this.scene_ = { ...this.scene_, villagers };
    this.commitScene();
    if (this.mode === "play") return;
    const lp = this.lastPopulate;
    if (!lp) return;
    void this.populateModels(lp.result, lp.seed);
    // populateModels → clearWorldModels emptied entityGroup (incl. remote
    // avatars); drop our avatar entries so the render tick rebuilds them.
    this.clearRemoteAvatarMeshes();
  }

  setEditorTool(tool: EditorTool) {
    this.editorTool = tool;
    if (tool === "path") this.activePathId = null;
  }
  setPlaceBlock(type: string) {
    this.placeBlockType = type;
  }
  setPlaceProp(model: string) {
    this.placeProp = model;
  }
  /** Editor toggle: when on, placing a structure prop levels a pad under it,
   *  clears vegetation in its footprint, and faces its door downhill. */
  setPrepareSite(on: boolean) {
    this.prepareSite = on;
  }
  getPrepareSite(): boolean {
    return this.prepareSite;
  }
  setPlaceNpc(model: string) {
    this.placeNpcModel = model;
  }
  getMode(): EngineMode {
    return this.mode;
  }

  /** Show a tool/weapon (a TOOLS model key) as a first-person held view-model,
   *  or pass null to clear it. Only visible in Play mode. Clones share cached
   *  templates — detach only, never dispose.
   *
   *  `meta` carries the held item's gameplay data straight from the React
   *  inventory: `damage` overrides the string-matched weaponDamage, and `trap`
   *  (+ trapItemId/trapCount) makes left-click place a trap instead of swinging. */
  setHeldItem(
    modelKey: string | null,
    meta?: {
      damage?: number;
      ranged?: boolean;
      gun?: boolean;
      ammo?: "bolt" | "arrow";
      magic?: boolean;
      trap?: TrapSpec | null;
      trapItemId?: string | null;
      trapCount?: number;
      /** consumable: what one use restores (left-click eats/drinks) */
      consume?: { heal: number; mana: number } | null;
      /** throwable: impact damage + optional AOE (left-click throws) */
      throwSpec?: { damage: number; radius: number; explode?: boolean } | null;
      /** inventory id + count backing a consumable/throwable stack */
      useItemId?: string | null;
      useCount?: number;
      /** placeable terrain/catalog block type + inventory stack */
      placeType?: string | null;
      placeItemId?: string | null;
      placeCount?: number;
      /** inventory item id for harvest tool family resolution */
      itemId?: string | null;
    },
  ) {
    // Always refresh the gameplay metadata (count/damage can change without the
    // model key changing — e.g. placing one trap from a stack).
    this.heldToolItemId = meta?.itemId ?? meta?.useItemId ?? meta?.placeItemId ?? modelKey;
    this.heldDamage = meta?.damage ?? null;
    this.heldTrap = meta?.trap ?? null;
    this.heldTrapItemId = meta?.trapItemId ?? null;
    this.heldTrapCount = meta?.trapCount ?? 0;
    this.heldConsume = meta?.consume ?? null;
    this.heldThrow = meta?.throwSpec ?? null;
    this.heldUseItemId = meta?.useItemId ?? null;
    this.heldUseCount = meta?.useCount ?? 0;
    this.heldPlaceType = meta?.placeType ?? null;
    this.heldPlaceItemId = meta?.placeItemId ?? null;
    this.heldPlaceCount = meta?.placeCount ?? 0;
    // The bomb now maps to the TNT catalog model via SMART_HELD_MODEL; the
    // "__bomb__" sentinel remains as the fallback for any future modelless
    // throwable (builds the procedural round-bomb view-model below).
    const visKey = modelKey ?? (this.heldThrow ? "__bomb__" : null);
    if (visKey === this.heldKey) return;
    this.heldKey = visKey;
    // an item swap mid-sip cancels the eat/drink (the effect never applied)
    this.consumeT = 0;
    // mirror the held item onto the third-person avatar's hand
    if (this.playerAvatar)
      this.applyEquipmentTo(this.playerAvatar, this.localEquip, modelKey);
    this.heldRanged = meta?.ranged ?? modelKey === "crossbow";
    this.heldGun =
      !!meta?.gun ||
      modelKey === "seeker_gun" ||
      meta?.itemId === "seeker_gun";
    this.heldAmmo = meta?.ammo === "arrow" ? "arrow" : "bolt";
    this.heldMagic = meta?.magic ?? false;
    if (!this.heldGun) {
      this.gunCharging = false;
      this.gunChargeT = 0;
      this.clearGunChargeOrb();
    } else {
      void loadProjectileBombTemplate();
    }
    // play a quick equip dip whenever the item actually changes
    this.heldEquipT = EQUIP_DUR;
    const token = ++this.heldToken;
    if (this.heldToolHolder) this.heldToolHolder.clear();
    this.clearHeldViewmodel();
    if (!visKey) return;
    if (this.heldGun) {
      const vmKey = resolveGunViewmodel(visKey, meta?.itemId ?? modelKey);
      if (vmKey) {
        void this.attachStavichViewmodel(vmKey, token);
        return;
      }
    }
    if (this.heldArm) this.heldArm.visible = true;
    // Ranged weapon has no asset file — build its view-model procedurally.
    if (visKey === "crossbow") {
      if (this.heldToolHolder)
        this.heldToolHolder.add(this.buildCrossbowViewModel());
      return;
    }
    // modelless throwable (bomb): procedural round-bomb view-model
    if (visKey === "__bomb__") {
      if (this.heldToolHolder)
        this.heldToolHolder.add(this.buildBombViewModel());
      return;
    }
    const def = findModelDef(visKey);
    if (!def) return;
    void getTemplate(def).then((tmpl) => {
      if (
        this.disposed ||
        !tmpl ||
        !this.heldToolHolder ||
        this.heldKey !== visKey
      )
        return;
      // a newer setHeldItem ran while this template was loading — bail
      if (token !== this.heldToken) return;
      const inst = instantiate(def, tmpl);
      // Each tool model is normalized to a vertical pose (handle/grip at its base,
      // y=0, x/z centred), so its holder origin sits at the grip. We anchor that
      // grip INTO the fist (the arm's hand block lives at ~(0.19,-0.18,-0.12) in
      // heldHolder space) and apply only a small per-family grip tilt + scale —
      // the big lower-right angling already comes from the rest pose on
      // heldHolder, so we must NOT re-apply it here or the tool double-rotates.
      const grip = this.heldGripFor(visKey);
      inst.holder.scale.multiplyScalar(grip.scale);
      inst.holder.rotation.set(
        THREE.MathUtils.degToRad(grip.rot[0]),
        THREE.MathUtils.degToRad(grip.rot[1]),
        THREE.MathUtils.degToRad(grip.rot[2]),
      );
      inst.holder.position.set(grip.pos[0], grip.pos[1], grip.pos[2]);
      this.heldToolHolder.clear();
      this.heldToolHolder.add(inst.holder);
    });
  }

  /** Per-family grip transform for a held tool's view-model: where in the fist
   *  its grip sits (`pos`, in heldHolder space), a small grip tilt (`rot`, deg),
   *  and a view-model `scale`. All tool models are normalized vertical with the
   *  grip at their base (origin), so `pos` anchors that base into the hand block
   *  (~0.19,-0.18,-0.12) and the tool extends up out of the fist. The rest pose
   *  on heldHolder already angles the whole assembly into the lower-right, so the
   *  tilts here are only fine adjustments (head lean/profile), never the big pose. */
  private heldGripFor(key: string): {
    pos: [number, number, number];
    rot: [number, number, number];
    scale: number;
  } {
    // Fist front in heldHolder (matches buildFirstPersonArm knuckle/fist blocks)
    const pos: [number, number, number] = [0.14, -0.16, -0.22];
    const ts = MC_FP_VIEW.toolScale;
    // swords (pixel tools + MagicaVoxel — load-time flip uprights OBJ arsenal)
    if (
      key.startsWith("sword_") ||
      key === "knight_sword" ||
      key === "saber" ||
      key === "scimitar" ||
      key === "falchion"
    )
      return { pos, rot: [-18, 8, 12], scale: 0.48 * ts };
    // short blade — bring it up bigger so it reads in the fist
    if (key === "rondel_dagger")
      return { pos: [0.14, -0.17, -0.2], rot: [-16, 6, 10], scale: 0.58 * ts };
    // axes — turn the head a touch so its profile shows
    if (key.startsWith("axe_") || key === "battle_axe")
      return { pos, rot: [-14, 18, 10], scale: 0.5 * ts };
    // premium meshopt packs often lie on +Z — pitch upright
    if (
      key === "mc_sword" ||
      key === "mc_scythe" ||
      key === "mc_spear" ||
      key === "mc_iron_spear" ||
      key === "mc_mace"
    )
      return { pos, rot: [90, 0, 8], scale: 0.46 * ts };
    if (key.startsWith("pickaxe_"))
      return { pos, rot: [-14, 12, 10], scale: 0.5 * ts };
    if (key.startsWith("shovel_"))
      return { pos, rot: [-14, 10, 10], scale: 0.52 * ts };
    // heavy two-handers — slightly smaller so they don't fill the screen
    if (key === "war_maul" || key === "flail")
      return { pos: [0.14, -0.15, -0.2], rot: [-12, 10, 10], scale: 0.42 * ts };
    // long shafts (bow/staff) — held more upright after load-time plant
    if (key === "longbow")
      return { pos: [0.12, -0.14, -0.24], rot: [4, 16, 6], scale: 0.4 * ts };
    if (key === "runed_staff")
      return { pos: [0.12, -0.14, -0.24], rot: [-6, 4, 6], scale: 0.4 * ts };
    // food in the fist — small, tipped back toward the face so it reads as edible
    if (key.startsWith("food_"))
      return { pos: [0.15, -0.16, -0.18], rot: [-8, 10, 4], scale: 0.55 * ts };
    // TNT crate held as a bomb — small cube resting in the palm
    if (key === "tnt")
      return { pos: [0.15, -0.15, -0.18], rot: [0, 18, 0], scale: 0.32 * ts };
    // potion flasks — upright little bottle pinched in the fingers
    if (key.startsWith("potion_") || key === "dungeon_potion")
      return { pos: [0.15, -0.16, -0.18], rot: [-4, 6, 4], scale: 0.5 * ts };
    // Voxel Free Sample — Y-up bake (weapons/voxel_free); match third-person grip
    if (key === "vw_sword")
      return { pos, rot: [-18, 8, 12], scale: 0.48 * ts };
    if (key === "vw_axe")
      return { pos, rot: [-14, 18, 10], scale: 0.48 * ts };
    if (key === "vw_pickaxe")
      return { pos, rot: [-14, 12, 10], scale: 0.48 * ts };
    if (key === "vw_scythe")
      return { pos, rot: [-14, 10, 10], scale: 0.44 * ts };
    // generic fallback for any other tool
    return { pos, rot: [-14, 8, 12], scale: 0.5 * ts };
  }

  private clearHeldViewmodel() {
    this.heldVmMixer = null;
    this.heldVmActive = false;
    if (this.heldArm) this.heldArm.visible = true;
  }

  /**
   * Complete arms+weapon viewmodel from the Stavich collection. Replaces the
   * blocky Steve arm while a gun is held. Falls back to the existing gun
   * view-model path if the GLB is not on disk yet.
   */
  private async attachStavichViewmodel(vmKey: string, token: number) {
    const def = findModelDef(vmKey);
    if (!def) {
      this.fallbackGunViewmodel();
      return;
    }
    const tmpl = await getTemplate(def);
    if (this.disposed || token !== this.heldToken || !this.heldToolHolder) return;
    if (!tmpl) {
      this.fallbackGunViewmodel();
      return;
    }
    const inst = instantiate(def, tmpl);
    const model = inst.holder.children[0];
    // Keep author camera origin — do not plant the mesh like a world tool.
    if (model) model.position.set(0, 0, 0);
    inst.holder.scale.setScalar(1);
    inst.holder.rotation.set(0, 0, 0);
    inst.holder.position.set(0, 0, 0);
    inst.holder.frustumCulled = false;
    this.heldToolHolder.clear();
    this.heldToolHolder.add(inst.holder);
    if (this.heldArm) this.heldArm.visible = false;
    this.heldVmActive = true;
    this.heldVmMixer = inst.mixer ?? null;
    const action =
      inst.actions &&
      (inst.actions["reload"] ||
        inst.actions["Reload"] ||
        Object.values(inst.actions)[0]);
    if (action) {
      action.reset();
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
    }
  }

  /** Seeker / gun without a loaded Stavich GLB — keep prior crossbow VM. */
  private fallbackGunViewmodel() {
    this.clearHeldViewmodel();
    if (this.heldToolHolder) this.heldToolHolder.add(this.buildCrossbowViewModel());
  }

  /**
   * Minecraft-style first-person right arm/hand viewmodel.
   *
   * Pattern (dgreenheck/minecraft-threejs-clone + classic MC FP):
   *  - Oversized blocky arm fills lower-right of FOV (not SI body scale)
   *  - Sleeve (shirt) + skin forearm + fist + thumb
   *  - Tool grip anchors near fist front via heldGripFor()
   * Geometry/materials tracked in armDisposables for teardown.
   */
  private buildFirstPersonArm(): THREE.Group {
    const g = new THREE.Group();
    // Steve-like palette (tunable later from race look / tint)
    const skin = new THREE.MeshStandardMaterial({
      color: 0xc68642,
      roughness: 0.92,
      metalness: 0,
    });
    const sleeve = new THREE.MeshStandardMaterial({
      color: 0x3b6ea5,
      roughness: 0.88,
      metalness: 0,
    });
    const cuff = new THREE.MeshStandardMaterial({
      color: 0x2a4f7a,
      roughness: 0.85,
      metalness: 0,
    });
    this.armDisposables = [skin, sleeve, cuff];
    const add = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ) => {
      this.armDisposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      g.add(m);
      return m;
    };
    // MC Steve arm is 4×12×4 px; FP viewmodel is ~2–3× body scale on screen.
    // Layout in heldHolder space: +Z toward camera, -Z into world, -Y down.
    // Upper arm / sleeve coming from bottom-right of frame
    add(new THREE.BoxGeometry(0.28, 0.28, 0.55), sleeve, 0.06, -0.22, 0.42);
    // forearm skin section
    add(new THREE.BoxGeometry(0.26, 0.26, 0.32), skin, 0.04, -0.12, 0.12);
    // cuff band at wrist
    add(new THREE.BoxGeometry(0.3, 0.3, 0.08), cuff, 0.03, -0.06, 0.0);
    // fist block (tool grip target ≈ 0.18,-0.17,-0.16 in heldHolder)
    add(new THREE.BoxGeometry(0.28, 0.26, 0.3), skin, 0.02, -0.02, -0.14);
    // knuckles strip
    add(new THREE.BoxGeometry(0.26, 0.08, 0.1), skin, 0.02, 0.08, -0.22);
    // four finger nubs (blocky MC style)
    for (let i = 0; i < 4; i++) {
      const fx = -0.08 + i * 0.07;
      add(new THREE.BoxGeometry(0.06, 0.08, 0.12), skin, fx, 0.02, -0.28);
    }
    // thumb on inner (screen-center) side
    add(
      new THREE.BoxGeometry(0.09, 0.12, 0.14),
      skin,
      -0.14,
      0.02,
      -0.12,
      0,
      0,
      THREE.MathUtils.degToRad(25),
    );
    // Local pose: lower-right, angled toward crosshair (clone rest is on heldHolder)
    g.position.set(0.12, -0.14, 0.02);
    g.rotation.set(
      THREE.MathUtils.degToRad(-8),
      THREE.MathUtils.degToRad(18),
      THREE.MathUtils.degToRad(-14),
    );
    g.name = "fp_mc_arm_r";
    g.frustumCulled = false;
    return g;
  }

  /** Build (once, then cache) the procedural crossbow first-person view-model.
   *  The stock points forward (-Z), with a bow limb + string across X and a
   *  loaded bolt on top. Geometries/materials are tracked for disposal. */
  private buildCrossbowViewModel(): THREE.Group {
    if (this.crossbowVM) return this.crossbowVM;
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x39414a, roughness: 0.5, metalness: 0.4 });
    const string = new THREE.MeshStandardMaterial({ color: 0xe8e2cf, roughness: 0.8 });
    const bolt = new THREE.MeshStandardMaterial({
      color: 0x9c6a3c,
      roughness: 0.6,
      emissive: 0x114455,
      emissiveIntensity: 0.4,
    });
    this.crossbowDisposables = [wood, metal, string, bolt];
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      this.crossbowDisposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    // stock: a tiller running forward into the screen
    add(new THREE.BoxGeometry(0.07, 0.07, 0.5), wood, 0, 0, -0.1);
    // a raised rear grip
    add(new THREE.BoxGeometry(0.06, 0.12, 0.1), wood, 0, -0.06, 0.12);
    // bow limbs near the front, splayed left/right
    const limbL = add(new THREE.BoxGeometry(0.3, 0.05, 0.05), metal, -0.13, 0.02, -0.3);
    const limbR = add(new THREE.BoxGeometry(0.3, 0.05, 0.05), metal, 0.13, 0.02, -0.3);
    limbL.rotation.set(0, THREE.MathUtils.degToRad(18), 0);
    limbR.rotation.set(0, THREE.MathUtils.degToRad(-18), 0);
    // bow string across the limb tips, pulled back to the lock
    add(new THREE.BoxGeometry(0.5, 0.012, 0.012), string, 0, 0.02, -0.16);
    // loaded bolt riding the top of the tiller
    add(new THREE.BoxGeometry(0.02, 0.02, 0.38), bolt, 0, 0.06, -0.18);
    // angle it into the lower-right of view, pointing slightly inward
    g.rotation.set(
      THREE.MathUtils.degToRad(4),
      THREE.MathUtils.degToRad(-10),
      0,
    );
    this.crossbowVM = g;
    return g;
  }

  /** Build (once, then cache) the procedural round-bomb first-person view-model
   *  for modelless throwables: a dark cast-iron sphere with a short fuse.
   *  Geometries/materials are tracked for disposal (same as the crossbow). */
  private buildBombViewModel(): THREE.Group {
    if (this.bombVM) return this.bombVM;
    const g = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({
      color: 0x23262b,
      roughness: 0.55,
      metalness: 0.3,
    });
    const fuse = new THREE.MeshStandardMaterial({
      color: 0xc9a15a,
      roughness: 0.9,
    });
    const spark = new THREE.MeshStandardMaterial({
      color: 0xffaa33,
      emissive: 0xff6600,
      emissiveIntensity: 0.9,
      roughness: 0.6,
    });
    this.bombDisposables = [iron, fuse, spark];
    const add = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
    ) => {
      this.bombDisposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    // the bomb body, resting in the fist
    add(new THREE.SphereGeometry(0.13, 12, 10), iron, 0, 0.06, 0);
    // a stubby fuse poking out the top, tipped by a glowing ember
    const f = add(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), fuse, 0.02, 0.21, 0);
    f.rotation.set(0, 0, THREE.MathUtils.degToRad(-14));
    add(new THREE.SphereGeometry(0.024, 6, 6), spark, 0.033, 0.26, 0);
    // seat it into the hand block like the other held items
    g.position.set(0.19, -0.18, -0.13);
    this.bombVM = g;
    return g;
  }

  /** Build the world mesh for a thrown bomb: a small clone of the TNT crate
   *  model when its template is loaded (detach-only on expiry — never dispose
   *  the shared template), else the procedural iron sphere. */
  private makeThrownMesh(): THREE.Object3D {
    const def = findModelDef("tnt");
    if (def && this.tntTmpl) {
      const inst = instantiate(def, this.tntTmpl);
      inst.holder.scale.multiplyScalar(0.45);
      return inst.holder;
    }
    // template not ready (or missing) — kick off the load for next time and
    // fall back to the shared sphere
    if (def && !this.tntTmpl)
      void getTemplate(def).then((t) => {
        if (!this.disposed && t) this.tntTmpl = t;
      });
    if (!this.bombGeo) this.bombGeo = new THREE.SphereGeometry(0.2, 10, 8);
    if (!this.bombMat)
      this.bombMat = new THREE.MeshStandardMaterial({
        color: 0x23262b,
        roughness: 0.55,
        metalness: 0.3,
      });
    return new THREE.Mesh(this.bombGeo, this.bombMat);
  }

  /* ---------- block type registry ---------- */
  private typeId(name: string): number {
    let id = this.typeIdMap[name];
    if (id == null) {
      id = this.typeNames.length;
      this.typeNames.push(name);
      this.typeIdMap[name] = id;
    }
    return id;
  }

  /* ---------- smart placement / site preparation ---------- */

  /** Top SOLID block Y of a column from the live column map (includes user
   *  edits and already-carved pads), or null outside the world. Negative-Y
   *  underground cells are ignored — site prep is a surface-only system. */
  private topSolidAt(x: number, z: number): number | null {
    if (
      !this.colMap ||
      x < 0 ||
      z < 0 ||
      x >= this.genCHUNK ||
      z >= this.genCHUNK
    )
      return null;
    const col = this.colMap[x + z * this.genCHUNK];
    if (!col) return null;
    let top: number | null = null;
    for (let ci = 0; ci < col.length; ci += 2) {
      const y = col[ci];
      if (y >= 0 && (top == null || y > top)) top = y;
    }
    return top;
  }

  /** Plan + carve levelled building pads for the procedural villages. Runs in
   *  generate() between genWorld and applyBlockEdits/meshing, so it mutates
   *  colMap + heights directly (NOT scene.blockEdits — those are reserved for
   *  user edits, and pads must re-derive from the seed on every regen).
   *  Also seeds `siteOccupied` with every planned/authored structure footprint
   *  so the model scatter in populateModels can't spawn inside a building. */
  private prepareVillageSites(
    result: {
      CHUNK: number;
      heights: Int32Array;
      WATER: number;
      villages: { x: number; z: number; y: number }[];
      siteCells?: SiteCell[];
    },
    seed: number,
  ) {
    this.villagePlans = [];
    this.siteOccupied.clear();
    // world sites (camps/dens/cave mouths/dungeon entrances) claimed their
    // cells during genWorld — register them first so village pads and the
    // model scatter stay out (site content itself passes allowOnSite).
    for (const c of result.siteCells ?? [])
      this.siteOccupied.add(`${c.x},${c.z}`);
    // authored structure props claim their footprints too (editor-placed
    // buildings keep their surroundings clear of respawning scatter)
    if (this.scene_) {
      for (const pr of this.scene_.props) {
        const meta = PROPS.find((d) => d.key === pr.model)?.structure;
        if (!meta) continue;
        const yawQ = ((Math.round(pr.yaw / (Math.PI / 2)) % 4) + 4) % 4;
        // props sit at their rect's TRUE centre — invert centre-based (never
        // floor onto a cell first; that shifts even footprints by one cell)
        const rect = rectFromCenter(pr.pos.x, pr.pos.z, meta.footprint, yawQ);
        for (let z = rect.z0; z <= rect.z1; z++)
          for (let x = rect.x0; x <= rect.x1; x++)
            this.siteOccupied.add(`${x},${z}`);
      }
    }
    // pre-made maps (arena/dungeon/boss) are fully hand-authored — no villages
    if (this.scene_?.map) return;
    const meta = PROPS.find((d) => d.key === "building")?.structure;
    if (!meta || !this.colMap) return;
    const { CHUNK, heights, WATER } = result;
    const heightAt: HeightSampler = (x, z) =>
      x < 0 || z < 0 || x >= CHUNK || z >= CHUNK ? null : heights[z * CHUNK + x];
    const rng = PRNG(seed + 90210);
    for (const v of result.villages) {
      const plans: (SitePlan & { cx: number; cz: number })[] = [];
      const nb = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < nb; i++) {
        for (let attempt = 0; attempt < 6; attempt++) {
          const ang = rng() * Math.PI * 2;
          const r = 7 + rng() * 7;
          const cx = Math.round(v.x + Math.cos(ang) * r);
          const cz = Math.round(v.z + Math.sin(ang) * r);
          if (cx < 1 || cz < 1 || cx >= CHUNK - 1 || cz >= CHUNK - 1) continue;
          const h0 = heightAt(cx, cz);
          if (h0 == null || h0 <= WATER) continue;
          // pads must not touch an already-claimed site (1-cell gap)
          const probe = footprintRect(cx, cz, meta.footprint, 0);
          let clash = false;
          for (let z = probe.z0 - 1; z <= probe.z1 + 1 && !clash; z++)
            for (let x = probe.x0 - 1; x <= probe.x1 + 1; x++)
              if (this.siteOccupied.has(`${x},${z}`)) {
                clash = true;
                break;
              }
          if (clash) continue;
          const plan = planSitePrep(heightAt, WATER, cx, cz, meta);
          for (const c of plan.changes) {
            if (c.x < 0 || c.x >= CHUNK || c.z < 0 || c.z >= CHUNK || c.y < 0)
              continue;
            this.mutateCell(c.x, c.y, c.z, c.type);
          }
          // keep the heightmap in step: every capped column now tops at padY,
          // so yTop() in populateModels lands spawns on the pad surface
          for (const c of plan.changes)
            if (c.type != null && c.y === plan.padY)
              heights[c.z * CHUNK + c.x] = plan.padY;
          for (const cell of plan.cells)
            this.siteOccupied.add(`${cell.x},${cell.z}`);
          plans.push({ ...plan, cx, cz });
          break;
        }
      }
      this.villagePlans.push(plans);
    }
  }

  private applyBlockEdits() {
    if (!this.scene_ || !this.colMap) return;
    const CHUNK = this.genCHUNK;
    for (const e of this.scene_.blockEdits) {
      if (e.x < 0 || e.x >= CHUNK || e.z < 0 || e.z >= CHUNK || e.y < 0)
        continue;
      this.mutateCell(e.x, e.y, e.z, e.type);
    }
  }

  private mutateCell(x: number, y: number, z: number, type: string | null) {
    if (!this.colMap) return;
    const col = this.colMap[x + z * this.genCHUNK];
    if (!col) return;
    let found = -1;
    for (let ci = 0; ci < col.length; ci += 2)
      if (col[ci] === y) {
        found = ci;
        break;
      }
    if (type === null) {
      if (found >= 0) col.splice(found, 2);
    } else {
      const id = this.typeId(type);
      if (found >= 0) col[found + 1] = id;
      else col.push(y, id);
    }
  }

  private tileOriginsForCell(x: number, z: number): [number, number][] {
    const set = new Set<string>();
    const add = (cx: number, cz: number) => {
      if (cx < 0 || cx >= this.genCHUNK || cz < 0 || cz >= this.genCHUNK) return;
      const ox = Math.floor(cx / TILE) * TILE;
      const oz = Math.floor(cz / TILE) * TILE;
      set.add(`${ox},${oz}`);
    };
    add(x, z);
    add(x + 1, z);
    add(x - 1, z);
    add(x, z + 1);
    add(x, z - 1);
    return [...set].map((s) => {
      const [a, b] = s.split(",");
      return [Number(a), Number(b)] as [number, number];
    });
  }

  private remeshTile(ox: number, oz: number) {
    if (!this.worldGroup || !this.colMap || !this.getBlockFn) return;
    const key = `${ox},${oz}`;
    const old = this.tileMeshes.get(key);
    if (old) {
      this.worldGroup.remove(old);
      // geometry-only dispose: materials are shared from matCache.
      old.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
    }
    const tw = Math.min(TILE, this.genCHUNK - ox);
    const th = Math.min(TILE, this.genCHUNK - oz);
    const mesh = this.buildTileMesh(
      this.colMap,
      this.typeNames,
      this.getBlockFn,
      this.genCHUNK,
      ox,
      oz,
      tw,
      th,
    );
    this.worldGroup.add(mesh);
    this.tileMeshes.set(key, mesh);
  }

  /* ---------- raycasting ---------- */
  private toNdc(clientX: number, clientY: number): THREE.Vector2 {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
    this.ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    return this.ndc;
  }

  private raycastTerrain(
    clientX: number,
    clientY: number,
  ): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
    if (!this.worldGroup) return null;
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    const hits = this.raycaster.intersectObjects(
      this.worldGroup.children,
      true,
    );
    for (const h of hits) {
      const mesh = h.object as THREE.Mesh;
      const mat = mesh.material as THREE.MeshLambertMaterial | undefined;
      if (mat && mat.map === this.TEXTURES.water) continue;
      if (!h.face) continue;
      return { point: h.point.clone(), normal: h.face.normal.clone() };
    }
    return null;
  }

  private raycastObjects(clientX: number, clientY: number): string | null {
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    const targets: THREE.Object3D[] = [];
    if (this.authoredGroup) targets.push(this.authoredGroup);
    if (this.gizmoGroup && this.gizmoGroup.visible)
      targets.push(this.gizmoGroup);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        if (o.userData && o.userData.editorId)
          return o.userData.editorId as string;
        o = o.parent;
      }
    }
    return null;
  }

  /* ---------- editor pointer handling ---------- */
  private onPointerDown2 = (e: PointerEvent) => {
    this.pointerDown = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      moved: false,
      active: true,
    };
  };
  private onPointerMove2 = (e: PointerEvent) => {
    if (this.mode === "play" && this.pointerLocked) {
      // Hold-Q radial: look up = combat (top), look down = harvest (bottom)
      if (this.modeRadialOpen) {
        const next: "combat" | "harvest" =
          e.movementY < -1
            ? "combat"
            : e.movementY > 1
              ? "harvest"
              : this.modeRadialHover ?? this.playHudMode;
        // also use absolute pitch as bias (look toward sky = combat)
        const byPitch: "combat" | "harvest" =
          this.playPitch > 0.15
            ? "combat"
            : this.playPitch < -0.15
              ? "harvest"
              : next;
        if (byPitch !== this.modeRadialHover) {
          this.modeRadialHover = byPitch;
          this.onModeRadial?.({ open: true, hover: byPitch });
        }
        // still allow light look while radial is open
        this.playYaw -= e.movementX * 0.0015;
        this.playPitch = Math.max(
          -1.4,
          Math.min(1.4, this.playPitch - e.movementY * 0.0015),
        );
        return;
      }
      // RMB focus vs ADS: any real look motion cancels "short click" focus toggle
      if (
        this.adsActive &&
        (Math.abs(e.movementX) > 2 || Math.abs(e.movementY) > 2)
      ) {
        this.rmbMoved = true;
      }
      // Hard focus: damp look so soft-lock can steer (danger-room strafe-lock)
      const focusDamp = this.focusStrafe ? 0.35 : 1;
      // halve look sensitivity while aiming (ADS) for precise shots
      const sens = (this.adsActive ? 0.00125 : 0.0025) * focusDamp;
      this.playYaw -= e.movementX * sens;
      this.playPitch = Math.max(
        -1.4,
        Math.min(1.4, this.playPitch - e.movementY * sens),
      );
      return;
    }
    if (this.pointerDown.active) {
      const dx = e.clientX - this.pointerDown.x;
      const dy = e.clientY - this.pointerDown.y;
      if (dx * dx + dy * dy > 16) this.pointerDown.moved = true;
    }
  };
  private onPointerUp2 = (e: PointerEvent) => {
    const wasActive = this.pointerDown.active;
    const moved = this.pointerDown.moved;
    this.pointerDown.active = false;
    if (this.mode === "play") {
      // don't re-grab pointer lock while a blocking UI (forge bench) is open
      if (this.playPaused) return;
      if (!this.pointerLocked && e.button === 0)
        this.canvas.requestPointerLock?.();
      return;
    }
    if (this.mode !== "editor" || !wasActive) return;
    if (e.button === 2) {
      if (this.editorTool === "path") this.activePathId = null;
      return;
    }
    if (e.button !== 0 || moved) return;
    this.handleEditorClick(e.clientX, e.clientY);
  };

  private handleEditorClick(clientX: number, clientY: number) {
    const tool = this.editorTool;
    if (tool === "select") {
      this.selectObject(this.raycastObjects(clientX, clientY));
      return;
    }
    if (tool === "placeBlock" || tool === "removeBlock") {
      const hit = this.raycastTerrain(clientX, clientY);
      if (!hit) return;
      if (tool === "placeBlock") {
        const c = this.cellFromHit(hit, +1);
        this.editAddBlock(c.x, c.y, c.z, this.placeBlockType);
      } else {
        const c = this.cellFromHit(hit, -1);
        this.editRemoveBlock(c.x, c.y, c.z);
      }
      return;
    }
    const hit = this.raycastTerrain(clientX, clientY);
    if (!hit) return;
    const p = hit.point;
    if (tool === "placeProp") this.addProp(this.placeProp, p);
    else if (tool === "placeNpc") this.addNpc(this.placeNpcModel, p);
    else if (tool === "collider") this.addCollider(p);
    else if (tool === "trigger") this.addTrigger(p);
    else if (tool === "path") this.addPathPoint(p);
  }

  private cellFromHit(
    hit: { point: THREE.Vector3; normal: THREE.Vector3 },
    dir: number,
  ): { x: number; y: number; z: number } {
    const p = hit.point,
      n = hit.normal;
    return {
      x: Math.floor(p.x + n.x * 0.5 * dir),
      y: Math.floor(p.y + n.y * 0.5 * dir),
      z: Math.floor(p.z + n.z * 0.5 * dir),
    };
  }

  /* ---------- block editing ---------- */
  private pushUndo() {
    if (!this.scene_) return;
    this.undoStack.push(cloneScene(this.scene_));
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  }
  private commitScene() {
    if (this.scene_ && this.onSceneChange)
      this.onSceneChange(cloneScene(this.scene_));
  }

  private setBlockEdit(
    x: number,
    y: number,
    z: number,
    type: string | null,
  ) {
    if (!this.scene_) return;
    const arr = this.scene_.blockEdits;
    const i = arr.findIndex((e) => e.x === x && e.y === y && e.z === z);
    if (i >= 0) arr[i] = { x, y, z, type };
    else arr.push({ x, y, z, type });
    // Relay to co-op peers — but not when we're replaying a peer's edit (loop guard).
    if (this.onBlockEdit && !this.applyingRemote)
      this.onBlockEdit({ x, y, z, type });
  }

  private editAddBlock(x: number, y: number, z: number, type: string) {
    if (
      !this.scene_ ||
      x < 0 ||
      x >= this.genCHUNK ||
      z < 0 ||
      z >= this.genCHUNK ||
      y < 0
    )
      return;
    this.pushUndo();
    this.setBlockEdit(x, y, z, type);
    this.mutateCell(x, y, z, type);
    for (const [ox, oz] of this.tileOriginsForCell(x, z))
      this.remeshTile(ox, oz);
    this.commitScene();
  }

  private editRemoveBlock(x: number, y: number, z: number) {
    if (!this.scene_ || !this.getBlockFn) return;
    if (this.getBlockFn(x, y, z) === null) return;
    this.pushUndo();
    this.setBlockEdit(x, y, z, null);
    this.mutateCell(x, y, z, null);
    // Flow first (may remesh neighbors); always remesh the dug cell tiles after.
    this.applyFluidFlowAfterBreak(x, y, z, { persist: true, remesh: true });
    for (const [ox, oz] of this.tileOriginsForCell(x, z))
      this.remeshTile(ox, oz);
    this.commitScene();
  }

  /**
   * Minecraft-style liquid fill after a cell becomes air: water/lava fall and
   * spread horizontally (water 4 hops, lava 3). Used by play mining + editor dig.
   * When `persist` is set, new fluid cells are written as scene.blockEdits.
   */
  private applyFluidFlowAfterBreak(
    x: number,
    y: number,
    z: number,
    opts?: { persist?: boolean; remesh?: boolean },
  ) {
    if (!this.getBlockFn || !this.colMap) return;
    const persist = !!opts?.persist;
    const remesh = opts?.remesh !== false;
    const yMax = this.dungeon?.capTop ?? Math.max(80, this.waterLevel + 8);
    const yMin = this.dungeon
      ? this.dungeon.bedrockTop + 1
      : WORLD_FLOOR + 1;
    const fills = computeFluidFills(
      (bx, by, bz) => this.getBlockFn!(bx, by, bz),
      { x, y, z },
      {
        minX: 0,
        minZ: 0,
        maxX: this.genCHUNK,
        maxZ: this.genCHUNK,
        minY: yMin,
        maxY: yMax,
      },
    );
    if (!fills.length) return;

    const dirty = new Set<string>();
    const markTile = (cx: number, cz: number) => {
      for (const [ox, oz] of this.tileOriginsForCell(cx, cz))
        dirty.add(`${ox},${oz}`);
    };
    markTile(x, z);

    for (const f of fills) {
      // Skip if something already occupies the cell (race / overlapping fills).
      if (this.getBlockFn(f.x, f.y, f.z) != null) continue;
      this.mutateCell(f.x, f.y, f.z, f.type);
      if (persist) this.setBlockEdit(f.x, f.y, f.z, f.type);
      // Swim detection uses heights < waterLevel for water columns.
      if (f.type === "water" && this.heights) {
        const idx = f.z * this.genCHUNK + f.x;
        if (this.heights[idx] >= f.y) this.heights[idx] = f.y - 1;
      }
      if (this.coopActive) this.onCoopTransient?.({ x: f.x, y: f.y, z: f.z, type: f.type });
      markTile(f.x, f.z);
    }

    if (remesh) {
      for (const key of dirty) {
        const [ox, oz] = key.split(",").map(Number) as [number, number];
        this.remeshTile(ox, oz);
      }
    }
  }

  /* ---------- object placement ---------- */
  private addProp(model: string, p: THREE.Vector3) {
    if (!this.scene_) return;
    const def =
      PROPS.find((d) => d.key === model) ?? TOOLS.find((d) => d.key === model);
    // Building-kit pieces snap to a 3-block module grid (integer Y) so floors,
    // walls and roofs tile seamlessly; yaw stays 0 and is rotated in 90° steps
    // via the selection gizmo.
    const kit = def?.dir === "kit";
    const pos = kit
      ? {
          x: Math.floor(p.x / 3) * 3 + 1.5,
          y: Math.round(p.y),
          z: Math.floor(p.z / 3) * 3 + 1.5,
        }
      : { x: p.x, y: p.y, z: p.z };
    // Structure props get automatic site preparation (levelled pad, cleared
    // vegetation, door-aware yaw) unless the toggle is off or we're on a
    // hand-authored pre-made map.
    const meta = def?.structure;
    if (meta && this.prepareSite && !this.scene_.map && this.colMap) {
      this.placeStructureWithSitePrep(model, meta, p);
      return;
    }
    this.pushUndo();
    const obj: PropObject = {
      id: newId("prop"),
      kind: "prop",
      model,
      pos,
      yaw: 0,
      scale: 1,
    };
    this.scene_.props.push(obj);
    void this.spawnAuthoredProp(obj);
    this.commitScene();
    this.selectObject(obj.id);
  }

  /** Editor smart placement: plan a levelled pad for a structure prop, apply
   *  the terraform as authored block edits (undoable + co-op relayed), clear
   *  scatter props inside the footprint, and drop the building door-facing
   *  downhill. ONE undo entry covers the terraform + the prop add together. */
  private placeStructureWithSitePrep(
    model: string,
    meta: NonNullable<ModelDef["structure"]>,
    p: THREE.Vector3,
  ) {
    if (!this.scene_ || !this.colMap) return;
    const cx = Math.floor(p.x);
    const cz = Math.floor(p.z);
    // sample the LIVE column map (includes user edits + earlier pads), not the
    // static heightmap
    const heightAt: HeightSampler = (x, z) => this.topSolidAt(x, z);
    const plan = planSitePrep(heightAt, this.waterLevel, cx, cz, meta);
    this.pushUndo();
    const tiles = new Set<string>();
    for (const c of plan.changes) {
      if (
        c.x < 0 ||
        c.x >= this.genCHUNK ||
        c.z < 0 ||
        c.z >= this.genCHUNK ||
        c.y < 0
      )
        continue;
      this.setBlockEdit(c.x, c.y, c.z, c.type);
      this.mutateCell(c.x, c.y, c.z, c.type);
      for (const [ox, oz] of this.tileOriginsForCell(c.x, c.z))
        tiles.add(`${ox},${oz}`);
    }
    // keep the static heightmap in step so later placements/site prep see the pad
    if (this.heights) {
      for (const c of plan.changes)
        if (
          c.type != null &&
          c.y === plan.padY &&
          c.x >= 0 &&
          c.x < this.genCHUNK &&
          c.z >= 0 &&
          c.z < this.genCHUNK
        )
          this.heights[c.z * this.genCHUNK + c.x] = plan.padY;
    }
    for (const t of tiles) {
      const [ox, oz] = t.split(",").map(Number);
      this.remeshTile(ox, oz);
    }
    this.clearWorldPropsInRect(plan.rect);
    // the door approach strip must be walkable too — clear any scatter
    // (trees/rocks) already standing in front of the chosen door
    if (plan.approach) this.clearWorldPropsInRect(plan.approach);
    for (const cell of plan.cells) this.siteOccupied.add(`${cell.x},${cell.z}`);
    const obj: PropObject = {
      id: newId("prop"),
      kind: "prop",
      model,
      pos: {
        x: (plan.rect.x0 + plan.rect.x1 + 1) / 2,
        y: plan.padY + 1,
        z: (plan.rect.z0 + plan.rect.z1 + 1) / 2,
      },
      yaw: plan.yaw,
      scale: 1,
    };
    this.scene_.props.push(obj);
    void this.spawnAuthoredProp(obj);
    this.commitScene();
    this.selectObject(obj.id);
  }

  /** Remove procedural scatter (trees, rocks, bushes) whose anchor cell falls
   *  inside a freshly-prepared building footprint. Cloned props are DETACHED
   *  (never disposed — they share the template cache); instanced scatter is
   *  zero-scaled in place using the per-batch position list. */
  private clearWorldPropsInRect(rect: CellRect) {
    if (this.propGroup) {
      const doomed = this.propGroup.children.filter((o) => {
        const x = o.position.x;
        const z = o.position.z;
        return x >= rect.x0 && x < rect.x1 + 1 && z >= rect.z0 && z < rect.z1 + 1;
      });
      for (const o of doomed) {
        this.propGroup.remove(o);
        this.boats = this.boats.filter((b) => b !== o);
        this.chests = this.chests.filter((c) => c.holder !== o);
        this.forges = this.forges.filter((f) => f !== o);
      }
    }
    if (this.instancedPropGroup) {
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const child of this.instancedPropGroup.children) {
        const im = child as THREE.InstancedMesh;
        const list = im.userData.positions as
          | { x: number; z: number }[]
          | undefined;
        if (!im.isInstancedMesh || !list) continue;
        let touched = false;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          if (
            it.x >= rect.x0 &&
            it.x < rect.x1 + 1 &&
            it.z >= rect.z0 &&
            it.z < rect.z1 + 1
          ) {
            im.setMatrixAt(i, zero);
            touched = true;
          }
        }
        if (touched) im.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private addNpc(model: string, p: THREE.Vector3) {
    if (!this.scene_) return;
    this.pushUndo();
    const obj: NpcObject = {
      id: newId("npc"),
      kind: "npc",
      model,
      pos: { x: p.x, y: p.y, z: p.z },
      yaw: 0,
      scale: 1,
      npcId: null,
      behavior: "idle",
      patrolRadius: 3,
      patrolSpeed: 0.5,
    };
    this.scene_.npcs.push(obj);
    void this.spawnAuthoredNpc(obj);
    this.commitScene();
    this.selectObject(obj.id);
  }

  private addCollider(p: THREE.Vector3) {
    if (!this.scene_) return;
    this.pushUndo();
    const obj: ColliderObject = {
      id: newId("col"),
      kind: "collider",
      pos: { x: Math.round(p.x), y: Math.round(p.y) + 2, z: Math.round(p.z) },
      size: { x: 4, y: 4, z: 4 },
    };
    this.scene_.colliders.push(obj);
    this.buildGizmoFor(obj);
    this.syncWorldPhysicsColliders();
    this.commitScene();
    this.selectObject(obj.id);
  }

  private addTrigger(p: THREE.Vector3) {
    if (!this.scene_) return;
    this.pushUndo();
    const obj: TriggerObject = {
      id: newId("trg"),
      kind: "trigger",
      pos: { x: Math.round(p.x), y: Math.round(p.y) + 2, z: Math.round(p.z) },
      size: { x: 4, y: 4, z: 4 },
      event: "message",
      message: "Hello!",
      once: true,
    };
    this.scene_.triggers.push(obj);
    this.buildGizmoFor(obj);
    this.commitScene();
    this.selectObject(obj.id);
  }

  private addPathPoint(p: THREE.Vector3) {
    if (!this.scene_) return;
    const wp: Vec3 = { x: p.x, y: p.y, z: p.z };
    let path = this.activePathId
      ? this.scene_.paths.find((pa) => pa.id === this.activePathId)
      : undefined;
    this.pushUndo();
    if (!path) {
      path = {
        id: newId("path"),
        kind: "path",
        waypoints: [wp],
        loop: true,
        speed: 2,
      };
      this.scene_.paths.push(path);
      this.activePathId = path.id;
    } else {
      path.waypoints.push(wp);
    }
    this.rebuildGizmos();
    this.commitScene();
    this.selectObject(path.id);
  }

  /* ---------- authored model spawning ---------- */
  private async spawnAuthoredProp(obj: PropObject, token?: number) {
    // Full-map shells / multi-packs never enter play (stacked walk-through maps)
    if (isMultiMapPack(obj.model) || isRealmShellModel(obj.model)) {
      console.warn(
        `[VoxelEngine] skipped realm-shell prop "${obj.model}" — play map is voxel arena only`,
      );
      return;
    }
    const def =
      PROPS.find((d) => d.key === obj.model) ??
      TOOLS.find((d) => d.key === obj.model);
    if (!def || !this.authoredGroup) return;
    try {
      const tmpl = await getTemplate(def);
      if (this.disposed || !this.authoredGroup || !tmpl) return;
      if (token !== undefined && token !== this.authoredToken.id) return;
      const inst = instantiate(def, tmpl);
      const wrap = new THREE.Group();
      wrap.add(inst.holder);
      wrap.position.set(obj.pos.x, obj.pos.y, obj.pos.z);
      wrap.rotation.y = obj.yaw;
      wrap.scale.setScalar(obj.scale);
      wrap.userData.editorId = obj.id;
      wrap.userData.kind = "prop";
      wrap.userData.propKey = obj.model;
      this.authoredGroup.add(wrap);

      // Home-island watercraft: boardable raft/boat + deck modules
      if (isRideableWatercraft(obj.model)) {
        this.boats.push(wrap);
        const tok = this.modelsToken.id;
        if (
          raftHasModule(obj.model, "cannon") ||
          obj.model === "boat" ||
          obj.model === "dock_boat" ||
          obj.model === "rowboat"
        ) {
          void this.attachCannonToBoat(wrap, tok);
        }
        if (raftHasModule(obj.model, "chest")) {
          void this.attachChestToRaft(wrap, tok);
        }
        if (raftHasModule(obj.model, "sails") && obj.model !== "upgraded_raft") {
          void this.attachSailsToRaft(wrap, tok);
        }
      }
      if (obj.model === "cannon") {
        this.cannons.push({ holder: wrap, cd: 0, recoilT: 0, boat: null });
      }
      if (obj.model === "chest" || obj.model === "dungeon_chest") {
        this.chests.push({
          holder: wrap,
          dungeon: obj.model === "dungeon_chest",
          opened: false,
        });
      }
      if (
        obj.model === "forge" ||
        obj.model === "anvil" ||
        obj.model === "workbench" ||
        obj.model === "workbench_advanced" ||
        obj.model === "blast_furnace"
      ) {
        this.forges.push(wrap);
      }
    } catch {
      /* asset failed to load — skip */
    }
  }

  private async spawnAuthoredNpc(obj: NpcObject, token?: number) {
    const def =
      CHARACTERS.find((d) => d.key === obj.model) ??
      ANIMALS.find((d) => d.key === obj.model) ??
      CREATURES.find((d) => d.key === obj.model);
    if (!def || !this.authoredGroup) return;
    try {
      const tmpl = await getTemplate(def);
      if (this.disposed || !this.authoredGroup || !tmpl) return;
      if (token !== undefined && token !== this.authoredToken.id) return;
      const inst = instantiate(def, tmpl);
      const wrap = new THREE.Group();
      wrap.add(inst.holder);
      wrap.position.set(obj.pos.x, obj.pos.y, obj.pos.z);
      wrap.rotation.y = obj.yaw;
      wrap.scale.setScalar(obj.scale);
      wrap.userData.editorId = obj.id;
      wrap.userData.kind = "npc";
      wrap.userData.npcId = obj.npcId ?? null;
      wrap.userData.npcName = obj.npcId ?? obj.model;
      wrap.userData.behavior = obj.behavior ?? "idle";
      this.authoredGroup.add(wrap);
      // TVS / animal clips: prefer Idle, else first clip on this mixer.
      if (inst.mixer && inst.actions) {
        const idleKey = Object.keys(inst.actions).find((k) => /idle/i.test(k));
        const idle =
          (idleKey ? inst.actions[idleKey] : undefined) ??
          Object.values(inst.actions)[0];
        if (idle) idle.play();
        this.authoredMixers.push(inst.mixer);
      }
    } catch {
      /* asset failed to load — skip */
    }
  }

  /* ---------- gizmos ---------- */
  private makeBoxGizmo(
    pos: Vec3,
    size: Vec3,
    color: number,
    opacity: number,
  ): THREE.Group {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
    const fill = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color }),
    );
    g.add(fill);
    g.add(edges);
    g.position.set(pos.x, pos.y, pos.z);
    return g;
  }

  private makePathGizmo(obj: PathObject): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x33ff88 });
    const sgeo = new THREE.SphereGeometry(0.5, 8, 8);
    for (const w of obj.waypoints) {
      const s = new THREE.Mesh(sgeo, mat);
      s.position.set(w.x, w.y, w.z);
      g.add(s);
    }
    if (obj.waypoints.length >= 2) {
      const pts = obj.waypoints.map(
        (w) => new THREE.Vector3(w.x, w.y, w.z),
      );
      const lgeo = new THREE.BufferGeometry().setFromPoints(pts);
      g.add(new THREE.Line(lgeo, new THREE.LineBasicMaterial({ color: 0x33ff88 })));
    }
    return g;
  }

  private buildGizmoFor(
    obj: ColliderObject | TriggerObject | PathObject,
  ) {
    if (!this.gizmoGroup) return;
    let node: THREE.Object3D;
    if (obj.kind === "collider")
      node = this.makeBoxGizmo(obj.pos, obj.size, 0x44aaff, 0.12);
    else if (obj.kind === "trigger")
      node = this.makeBoxGizmo(obj.pos, obj.size, 0xffcc33, 0.18);
    else node = this.makePathGizmo(obj);
    node.userData.editorId = obj.id;
    node.userData.kind = obj.kind;
    this.gizmoGroup.add(node);
  }

  private disposeGizmos() {
    if (!this.gizmoGroup) return;
    this.gizmoGroup.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as
        | THREE.Material
        | THREE.Material[]
        | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  }

  private rebuildGizmos() {
    if (!this.gizmoGroup) return;
    this.disposeGizmos();
    this.gizmoGroup.clear();
    if (this.scene_) {
      for (const c of this.scene_.colliders) this.buildGizmoFor(c);
      for (const t of this.scene_.triggers) this.buildGizmoFor(t);
      for (const p of this.scene_.paths) this.buildGizmoFor(p);
    }
    this.gizmoGroup.visible = this.mode === "editor";
    this.refreshSelectionBox();
  }

  /* ---------- scene application ---------- */
  private async applyScene() {
    this.rebuildGizmos();
    await this.respawnAuthored();
    this.syncWorldPhysicsColliders();
  }

  private async initWorldPhysics(): Promise<void> {
    try {
      // No flat groundY — voxel surface heightfield owns walkable ground
      // (three.js #physics_rapier_terrain). Flat y=0 would fight hills.
      this.worldPhysics = await WorldPhysics.create({
        gravity: -30,
        groundY: null,
      });
      const show =
        wantPhysicsDebug() || this.mode === "editor";
      this.worldPhysics.attachHelper(this.scene, show);
      this.syncWorldPhysicsColliders();
      if (this.mode === "play") this.ensurePlayerCct();
      console.log(
        `[VoxelEngine] Rapier WorldPhysics ready (heightfield + CCT; helper=${show ? "on" : "off"}; ?physicsDebug=1)`,
      );
    } catch (err) {
      console.warn("[VoxelEngine] Rapier WorldPhysics failed", err);
      this.worldPhysics = null;
    }
  }

  private syncWorldPhysicsColliders(): void {
    if (!this.worldPhysics) return;
    // three.js physics_rapier_terrain pattern: heightfield from surface heights
    if (this.heights && this.genCHUNK >= 2) {
      this.worldPhysics.setVoxelSurfaceHeightfield(this.genCHUNK, this.heights);
    }
    if (this.scene_) {
      this.worldPhysics.syncAuthoredColliders(this.scene_.colliders);
    }
    this.syncMeshWrappedColliders();
    // In editor always show helper wires for colliders
    if (this.mode === "editor") {
      this.worldPhysics.setHelperVisible(true);
    } else {
      this.worldPhysics.setHelperVisible(wantPhysicsDebug());
    }
  }

  /**
   * Wrap harvestables / buildings / props / NPCs / bosses with Rapier colliders
   * from mesh AABB (or capsule / optional trimesh) — same idea as heightfield:
   * visual mesh → matching physics shape.
   */
  private syncMeshWrappedColliders(): void {
    const phys = this.worldPhysics;
    if (!phys) return;
    phys.beginWrapPass();
    let n = 0;
    const MAX_WRAP = 96; // hard cap for frame budget
    const seenHolders = new Set<THREE.Object3D>();

    const wrapHuman = (
      id: string,
      holder: THREE.Object3D,
      role: "boss" | "npc" | "player",
    ) => {
      if (n >= MAX_WRAP || seenHolders.has(holder)) return;
      seenHolders.add(holder);
      if (phys.wrapObject(id, holder, role)) n++;
    };

    // Humanoids (NPCs, bosses, allies)
    for (let i = 0; i < this.humanoids.length && n < MAX_WRAP; i++) {
      const h = this.humanoids[i]!;
      const role =
        h.role === "boss" ? "boss" : h.role === "explorer" ? "player" : "npc";
      wrapHuman(`humanoid_${h.holder.id ?? i}`, h.holder, role);
    }
    // Patrols not already covered
    for (let i = 0; i < this.patrols.length && n < MAX_WRAP; i++) {
      const p = this.patrols[i]!;
      wrapHuman(
        `patrol_${p.holder.id ?? i}`,
        p.holder,
        p.isBoss ? "boss" : "npc",
      );
    }
    // Player third-person body — CCT capsule owns the player; do not wrap
    // the mesh as a second collider (self-hit / hip fight).
    if (this.playerAvatar && !this.worldPhysics?.getPlayerController(PLAYER_CCT_ID)) {
      wrapHuman("player_local", this.playerAvatar, "player");
    }

    // Harvest nodes from def collider specs (sensor AABBs at instance pose)
    for (const inst of this.harvestWorld.alive()) {
      if (n >= MAX_WRAP) break;
      if (inst.state === "broken" || inst.state === "respawning") continue;
      const def = getHarvestDef(inst.defId);
      const col = def?.collider;
      if (!col) continue;
      const ox = col.offset?.x ?? 0;
      const oy = col.offset?.y ?? col.halfExtents.y;
      const oz = col.offset?.z ?? 0;
      if (
        phys.wrapAabb(
          `harvest_${inst.instanceId}`,
          {
            x: inst.pos.x + ox,
            y: inst.pos.y + oy,
            z: inst.pos.z + oz,
          },
          col.halfExtents,
          { sensor: !col.preferMesh, material: "wood_prop" },
        )
      ) {
        n++;
      }
    }

    // Authored props / buildings / scene NPCs
    if (this.scene_) {
      for (const prop of this.scene_.props ?? []) {
        if (n >= MAX_WRAP) break;
        const node = this.findNode(prop.id);
        if (!node || seenHolders.has(node)) continue;
        seenHolders.add(node);
        const building = looksLikeBuilding(prop.model);
        // Skip tiny scatter-like props unless building
        if (!building && prop.scale < 0.85) continue;
        if (
          phys.wrapObject(
            `prop_${prop.id}`,
            node,
            building ? "building" : "prop",
          )
        ) {
          n++;
        }
      }
      for (const npc of this.scene_.npcs ?? []) {
        if (n >= MAX_WRAP) break;
        const node = this.findNode(npc.id);
        if (!node || seenHolders.has(node)) continue;
        wrapHuman(`scene_npc_${npc.id}`, node, "npc");
      }
    }
    // Scatter buildings only
    if (this.propGroup && n < MAX_WRAP) {
      let pi = 0;
      this.propGroup.traverse((o) => {
        if (n >= MAX_WRAP) return;
        if (o === this.propGroup) return;
        if (o.parent !== this.propGroup) return;
        const key = String(o.userData?.modelKey ?? o.name ?? "");
        if (!looksLikeBuilding(key) || seenHolders.has(o)) return;
        seenHolders.add(o);
        if (phys.wrapObject(`scatter_${pi++}_${o.id}`, o, "building")) n++;
      });
    }
    phys.endWrapPass();
    if (n > 0) {
      console.info(
        `[WorldPhysics] mesh-wrap colliders=${phys.wrappedCount} (touched ${n})`,
      );
    }
  }

  /** Move kinematic capsules with living humanoids each play frame. */
  private followWrappedHumanoids(): void {
    const phys = this.worldPhysics;
    if (!phys || this.mode !== "play") return;
    if (
      this.playerAvatar &&
      !phys.getPlayerController(PLAYER_CCT_ID)
    ) {
      phys.followWrappedCapsule("player_local", this.playerAvatar);
    }
    for (let i = 0; i < this.humanoids.length; i++) {
      const h = this.humanoids[i]!;
      phys.followWrappedCapsule(
        `humanoid_${h.holder.id ?? i}`,
        h.holder,
      );
    }
    for (let i = 0; i < this.patrols.length; i++) {
      const p = this.patrols[i]!;
      phys.followWrappedCapsule(`patrol_${p.holder.id ?? i}`, p.holder);
    }
  }

  /** Public: toggle Rapier debug wires (also persists grudge_physics_debug) */
  setPhysicsDebug(visible: boolean): void {
    try {
      localStorage.setItem("grudge_physics_debug", visible ? "1" : "0");
    } catch {
      /* ignore */
    }
    this.worldPhysics?.setHelperVisible(visible);
  }

  getWorldPhysics(): WorldPhysics | null {
    return this.worldPhysics;
  }

  /** Create or teleport the Rapier CCT to current play feet. */
  private ensurePlayerCct(): void {
    const phys = this.worldPhysics;
    if (!phys || this.mode !== "play") return;
    if (phys.getPlayerController(PLAYER_CCT_ID)) {
      phys.teleportPlayer(PLAYER_CCT_ID, this.playPos);
      return;
    }
    phys.createPlayerController(this.playPos, {
      id: PLAYER_CCT_ID,
      tuning: VOXEL_CCT,
    });
  }

  private dropPlayerCct(): void {
    this.worldPhysics?.removePlayerController(PLAYER_CCT_ID);
  }

  private syncPlayerCct(): void {
    this.worldPhysics?.teleportPlayer(PLAYER_CCT_ID, this.playPos);
  }

  /**
   * On-foot Rapier CCT step. Returns false → caller uses voxel AABB movePlayer.
   * Wish speed comes from already-computed playVel.xz (sprint/dodge included).
   */
  private stepPlayerCct(dt: number, jump: boolean): boolean {
    const phys = this.worldPhysics;
    if (!phys || this.mode !== "play") return false;
    if (
      this.playInWater ||
      this.parachuteOpen ||
      this.mountedBoat ||
      this.climbLatchT > 0
    ) {
      return false;
    }
    if (!phys.getPlayerController(PLAYER_CCT_ID)) this.ensurePlayerCct();
    const handle = phys.getPlayerController(PLAYER_CCT_ID);
    if (!handle) return false;
    const spd = Math.hypot(this.playVel.x, this.playVel.z);
    const result = phys.movePlayer(
      PLAYER_CCT_ID,
      { x: this.playVel.x, z: this.playVel.z },
      { jump, dt, speed: spd },
    );
    if (!result) return false;
    this.playPos.copy(result.feet);
    this.playOnGround = result.grounded;
    this.playVel.y = handle.verticalVel;
    if (this.collides(this.playPos.x, this.playPos.y, this.playPos.z)) {
      const ox = this.playPos.x;
      const oy = this.playPos.y;
      const oz = this.playPos.z;
      if (!this.collides(ox, oy + 0.08, oz)) this.playPos.y = oy + 0.08;
      this.syncPlayerCct();
    }
    return true;
  }

  private async respawnAuthored() {
    if (!this.authoredGroup || !this.scene_) return;
    // clones share cached templates — detach only, never dispose.
    for (const m of this.authoredMixers) m.stopAllAction();
    this.authoredMixers = [];
    // Drop watercraft/cannons/chests/forges that lived on authored props so we
    // don't double-register when the scene is rebuilt.
    const wasAuthored = (o: THREE.Object3D) =>
      !!o.userData?.editorId || o.parent === this.authoredGroup;
    this.boats = this.boats.filter((b) => !wasAuthored(b));
    this.cannons = this.cannons.filter((c) => !wasAuthored(c.holder));
    this.chests = this.chests.filter((c) => !wasAuthored(c.holder));
    this.forges = this.forges.filter((f) => !wasAuthored(f));
    if (this.mountedBoat && wasAuthored(this.mountedBoat)) {
      this.mountedBoat = null;
    }
    this.authoredGroup.clear();
    // bump so any in-flight spawn from a previous respawn bails out instead of
    // re-adding stale wrappers/mixers after this reset.
    const myToken = ++this.authoredToken.id;
    const props = this.scene_.props ?? [];
    const npcs = this.scene_.npcs ?? [];
    const total = Math.max(1, props.length + npcs.length);
    let done = 0;
    const tickProgress = (label: string) => {
      done++;
      if (this.onProgress) {
        // 85% → 99% while scene objects load
        const pct = 85 + Math.min(14, Math.floor((done / total) * 14));
        this.onProgress(pct, `SCENE ${label.toUpperCase()} (${done}/${total})…`);
      }
    };
    // Bounded concurrency so one hung GLB (pre-timeout) doesn't serialize forever
    const CONC = 6;
    const runPool = async <T>(
      items: T[],
      worker: (item: T) => Promise<void>,
    ) => {
      let i = 0;
      const runners = Array.from({ length: Math.min(CONC, items.length) }, async () => {
        while (i < items.length) {
          const idx = i++;
          const item = items[idx]!;
          try {
            await worker(item);
          } catch (e) {
            console.warn("[VoxelEngine] scene object spawn failed", e);
          }
        }
      });
      await Promise.all(runners);
    };
    await runPool(props, async (obj) => {
      if (myToken !== this.authoredToken.id) return;
      await this.spawnAuthoredProp(obj, myToken);
      tickProgress(obj.model);
    });
    await runPool(npcs, async (obj) => {
      if (myToken !== this.authoredToken.id) return;
      await this.spawnAuthoredNpc(obj, myToken);
      tickProgress(obj.model);
    });
  }

  /* ---------- selection ---------- */
  selectObject(id: string | null) {
    this.selectedId = id;
    this.refreshSelectionBox();
    if (this.onSelect) this.onSelect(this.findObject(id));
  }

  private findObject(id: string | null): SceneObject | null {
    if (!id || !this.scene_) return null;
    const s = this.scene_;
    return (
      s.props.find((o) => o.id === id) ||
      s.npcs.find((o) => o.id === id) ||
      s.colliders.find((o) => o.id === id) ||
      s.triggers.find((o) => o.id === id) ||
      s.paths.find((o) => o.id === id) ||
      null
    );
  }

  private findNode(id: string): THREE.Object3D | null {
    const search = (g: THREE.Group | null): THREE.Object3D | null => {
      if (!g) return null;
      for (const c of g.children)
        if (c.userData.editorId === id) return c;
      return null;
    };
    return search(this.authoredGroup) ?? search(this.gizmoGroup);
  }

  private refreshSelectionBox() {
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
      this.selectionBox.traverse((o) => {
        const m = o as THREE.Mesh | THREE.LineSegments;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | undefined;
        if (mat) mat.dispose();
      });
      this.selectionBox = null;
    }
    if (!this.selectedId || this.mode !== "editor") return;
    const node = this.findNode(this.selectedId);
    if (!node) return;
    const box = new THREE.Box3().setFromObject(node);
    if (box.isEmpty()) return;
    const helper = new THREE.Box3Helper(box, new THREE.Color(0xffee00));
    this.selectionBox = helper;
    this.scene.add(helper);
  }

  /* ---------- inspector edits ---------- */
  updateObject(id: string, patch: Record<string, unknown>) {
    const obj = this.findObject(id);
    if (!obj || !this.scene_) return;
    this.pushUndo();
    Object.assign(obj as unknown as Record<string, unknown>, patch);
    if (obj.kind === "prop" || obj.kind === "npc") {
      const node = this.findNode(id);
      if (node) {
        node.position.set(obj.pos.x, obj.pos.y, obj.pos.z);
        node.rotation.y = obj.yaw;
        node.scale.setScalar(obj.scale);
      }
    } else {
      this.rebuildGizmos();
    }
    this.refreshSelectionBox();
    this.commitScene();
  }

  /** Replace the scene's Creator content (custom foes / missions / movement).
   *  Undo-aware and committed like any other editor mutation, so it autosaves,
   *  exports, and relays with the rest of the scene. */
  setCustomContent(custom: CustomContent | null) {
    if (!this.scene_) return;
    this.pushUndo();
    this.scene_.custom = custom;
    this.commitScene();
  }

  deleteObject(id: string) {
    if (!this.scene_) return;
    this.pushUndo();
    const s = this.scene_;
    s.props = s.props.filter((o) => o.id !== id);
    s.npcs = s.npcs.filter((o) => o.id !== id);
    s.colliders = s.colliders.filter((o) => o.id !== id);
    s.triggers = s.triggers.filter((o) => o.id !== id);
    s.paths = s.paths.filter((o) => o.id !== id);
    if (this.selectedId === id) this.selectedId = null;
    if (this.activePathId === id) this.activePathId = null;
    this.rebuildGizmos();
    this.syncWorldPhysicsColliders();
    void this.respawnAuthored();
    if (this.onSelect) this.onSelect(null);
    this.commitScene();
  }

  setSpawnHere() {
    if (!this.scene_) return;
    // place spawn at the orbit target's column surface
    const x = Math.floor(this.orb.target.x);
    const z = Math.floor(this.orb.target.z);
    const y = this.surfaceY(x, z) + 1;
    this.pushUndo();
    this.scene_.spawn = { x: x + 0.5, y, z: z + 0.5 };
    this.commitScene();
  }

  /* ---------- undo / redo ---------- */
  undo() {
    if (!this.scene_ || !this.undoStack.length) return;
    const prev = this.scene_;
    this.redoStack.push(cloneScene(prev));
    this.scene_ = this.undoStack.pop()!;
    void this.applyUndoRedo(prev);
  }
  redo() {
    if (!this.scene_ || !this.redoStack.length) return;
    const prev = this.scene_;
    this.undoStack.push(cloneScene(prev));
    this.scene_ = this.redoStack.pop()!;
    void this.applyUndoRedo(prev);
  }
  private async applyUndoRedo(prev: SceneDoc) {
    const terrainChanged =
      JSON.stringify(prev.blockEdits) !==
      JSON.stringify(this.scene_!.blockEdits);
    if (terrainChanged) {
      await this.generate(this.lastSeed, {
        skipLoading: true,
        keepCamera: true,
      });
    } else {
      this.rebuildGizmos();
      await this.respawnAuthored();
    }
    this.selectedId = null;
    this.refreshSelectionBox();
    if (this.onSelect) this.onSelect(null);
    this.commitScene();
  }

  /* ---------- mode switching ---------- */
  setMode(mode: EngineMode) {
    if (mode === this.mode) return;
    if (mode === "play") {
      this.enterPlay(this.mode);
      return;
    }
    if (this.mode === "play") {
      this.exitPlay(mode);
      return;
    }
    this.mode = mode;
    if (this.gizmoGroup) this.gizmoGroup.visible = mode === "editor";
    this.worldPhysics?.setHelperVisible(
      mode === "editor" || wantPhysicsDebug(),
    );
    this.refreshSelectionBox();
    if (this.onModeChange) this.onModeChange(mode);
  }

  private surfaceY(x: number, z: number): number {
    if (!this.heights || !this.genCHUNK) return 40;
    const ix = Math.max(0, Math.min(this.genCHUNK - 1, x));
    const iz = Math.max(0, Math.min(this.genCHUNK - 1, z));
    return this.heights[iz * this.genCHUNK + ix];
  }

  /**
   * World Y where character **feet** stand on terrain (SSOT).
   * heights[] is the top solid block Y; standing surface is +1 (block top).
   * fixedY pins underground / dungeon floors.
   */
  private terrainFeetY(x: number, z: number, fixedY?: number | null): number {
    if (fixedY != null && Number.isFinite(fixedY)) return fixedY;
    return this.surfaceY(Math.round(x), Math.round(z)) + 1;
  }

  /**
   * Lightweight ground walkability check used by wandering NPCs/critters.
   * Rejects a step that would leave the map, climb/drop a cliff steeper than one
   * voxel, or wade into water — so movers follow the terrain instead of clipping
   * through hills or wandering into the sea.
   */
  private canWalkTo(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
  ): boolean {
    if (!this.heights || !this.genCHUNK) return true;
    const ix = Math.round(toX);
    const iz = Math.round(toZ);
    if (ix < 0 || iz < 0 || ix >= this.genCHUNK || iz >= this.genCHUNK)
      return false;
    const h1 = this.surfaceY(ix, iz);
    if (h1 <= this.waterLevel) return false; // don't walk into water
    const h0 = this.surfaceY(Math.round(fromX), Math.round(fromZ));
    if (Math.abs(h1 - h0) > 1) return false; // too steep — a cliff
    return true;
  }

  /** Cross-fade a critter to the first available clip from a preference list.
     Clip inventories differ (e.g. chickens have Run but no Walk), so callers
     pass ordered candidates rather than a single name. */
  private playCritter(
    c: { actions: Record<string, THREE.AnimationAction>; current: THREE.AnimationAction | null },
    candidates: string[],
  ) {
    let next: THREE.AnimationAction | null = null;
    for (const name of candidates) {
      if (c.actions[name]) {
        next = c.actions[name];
        break;
      }
    }
    if (!next) next = Object.values(c.actions)[0] ?? null;
    if (!next || next === c.current) return;
    next.reset().play();
    if (c.current) c.current.crossFadeTo(next, 0.25, false);
    c.current = next;
  }

  /* ---------- player avatar (visible animated body, Play mode) ---------- */

  /**
   * Bind the active Builder / Foundry character (4-slot roster).
   * Rebuilds third-person avatar from GRUDOX Mixamo explorer (or TVS pin).
   * null / missing → same explorer as tvs-showcase (idle.fbx + race boxes).
   */
  setFleetPlayer(ch: FleetCharacter | null | undefined) {
    const resolved = ch ?? guestExplorerCharacter();
    this.fleetPlayer = resolved;
    this.avatarPlan = resolvePlayerAvatar(resolved);
    this.beamColor = beamColorForCharacter({
      classId: this.avatarPlan.classId,
      raceId: this.avatarPlan.raceId,
      role: this.avatarPlan.vfxRole,
    });
    if (this.mode === "play") {
      this.playerToken++;
      // Placeholder voxel box immediately, then Mixamo explorer / TVS.
      this.attachLocalVoxelBody(this.avatarPlan);
      void this.buildPlayerAvatar();
    }
  }

  /**
   * Ensure fleet identity exists before avatar build / enterPlay.
   * Guests and empty slots get default Explorer with full anim systems.
   */
  private ensurePlayIdentity(): void {
    if (!this.fleetPlayer) {
      this.fleetPlayer = guestExplorerCharacter();
    }
    if (!this.avatarPlan) {
      this.avatarPlan = resolvePlayerAvatar(this.fleetPlayer);
      this.beamColor = beamColorForCharacter({
        classId: this.avatarPlan.classId,
        raceId: this.avatarPlan.raceId,
        role: this.avatarPlan.vfxRole,
      });
    }
  }

  getFleetPlayer(): FleetCharacter | null {
    return this.fleetPlayer;
  }

  getAvatarPlan(): PlayerAvatarPlan | null {
    return this.avatarPlan;
  }

  /**
   * GRUDOX Mixamo explorer (idle.fbx + bone boxes, 1.8 m) — third-person play body.
   * Not a Warlords Toon kit. Falls back to voxel box if CDN/FBX fails.
   */
  private async attachExplorerMixamo(plan: PlayerAvatarPlan, token: number) {
    if (!this.entityGroup || this.mode !== "play") return;
    const tpl = await buildGrudgeExplorerTemplate({
      raceId: plan.raceId,
      heightM: plan.heightM,
      look: plan.look,
      tintHex: plan.tintHex,
    });
    if (!tpl || token !== this.playerToken || this.mode !== "play" || !this.entityGroup) {
      return;
    }
    const def =
      findModelDef("grudge_explorer") ||
      CHARACTERS.find((d) => d.key === "grudge_explorer") ||
      ({
        key: "grudge_explorer",
        kind: "character",
        format: "fbx",
        dir: "explorer",
        file: "idle.fbx",
        targetHeight: 1.8,
      } as ModelDef);
    const inst = instantiate(def, tpl);
    inst.holder.traverse((o) => {
      o.visible = true;
      o.frustumCulled = false;
    });
    if (this.playerAnimator) {
      this.playerAnimator.dispose();
      this.playerAnimator = null;
    }
    if (this.playerAvatar) this.entityGroup.remove(this.playerAvatar);
    this.entityGroup.add(inst.holder);
    this.playerAvatar = inst.holder;
    const ground = deployGroundHumanoid(inst.holder);
    if (
      plan.heightM > 0 &&
      ground.height > 0.2 &&
      Math.abs(ground.height - plan.heightM) > 0.35
    ) {
      const s = plan.heightM / ground.height;
      if (Number.isFinite(s) && s > 0.2 && s < 4) {
        inst.holder.scale.multiplyScalar(s);
        deployGroundHumanoid(inst.holder);
      }
    }
    this.playerAvatar.position.set(this.playPos.x, this.playPos.y, this.playPos.z);
    this.playerAvatar.rotation.y = this.playYaw;
    this.playerAvatar.visible = true;
    this.playerAvatar.name = `player_${plan.characterId || "guest"}`;
    this.playerAvatar.userData.pipeline = "explorer_mixamo";
    this.playerAvatar.userData.catalogKey = "grudge_explorer";
    this.playerAvatar.userData.fleetCharacterId = plan.characterId;
    this.playerAvatar.userData.era = "voxel";
    this.applyEquipmentTo(this.playerAvatar, this.localEquip, this.heldKey);
    if (inst.mixer && inst.actions) {
      this.playerAnimator = this.makeGroundedAnimator(
        inst.holder,
        inst.mixer,
        inst.actions,
      );
    }
    this.camView = "third";
    if (this.heldHolder) this.heldHolder.visible = false;
    console.info(
      `[PlayerAvatar] explorer Mixamo id=${plan.characterId || "guest"} h=${ground.height.toFixed(2)}m third=1`,
    );
  }

  /**
   * Sync Minecraft-style voxel body. Placeholder until Mixamo explorer loads.
   * Feet at local Y=0; holder follows playPos each frame.
   */
  private attachLocalVoxelBody(plan: PlayerAvatarPlan) {
    if (!this.entityGroup) return;
    if (this.playerAnimator) {
      this.playerAnimator.dispose();
      this.playerAnimator = null;
    }
    if (this.playerAvatar) {
      this.entityGroup.remove(this.playerAvatar);
      this.playerAvatar = null;
    }
    const body = buildVoxelPlayBody({
      raceId: plan.raceId,
      heightM: plan.heightM > 0.5 ? plan.heightM : 1.8,
      look: plan.look,
      tintHex: plan.tintHex,
      name: plan.displayName,
    });
    body.name = `player_${plan.characterId || "guest"}`;
    body.userData.fleetCharacterId = plan.characterId;
    body.userData.raceId = plan.raceId;
    body.userData.classId = plan.classId;
    body.userData.pipeline = "voxel_box";
    body.userData.catalogKey = plan.catalogKey;
    body.userData.era = "voxel";
    body.position.set(this.playPos.x, this.playPos.y, this.playPos.z);
    body.rotation.y = this.playYaw;
    body.visible = true;
    this.entityGroup.add(body);
    this.playerAvatar = body;
    this.camView = "third";
    if (this.heldHolder) this.heldHolder.visible = false;
    this.applyEquipmentTo(body, this.localEquip, this.heldKey);
    console.info(
      `[PlayerAvatar] ${plan.displayName} voxel_box race=${plan.raceId} h=${plan.heightM.toFixed(2)}m parent=${!!body.parent}`,
    );
  }

  /**
   * Default play body is the local voxel Steve (sync). TVS catalog skins may
   * replace it after load; Mixamo / box_hero / capsule are no longer used.
   */
  private async buildPlayerAvatar() {
    const token = ++this.playerToken;
    this.ensurePlayIdentity();
    const plan = this.avatarPlan ?? resolvePlayerAvatar(this.fleetPlayer);
    this.avatarPlan = plan;
    if (!this.entityGroup || this.mode !== "play") return;

    this.attachLocalVoxelBody(plan);
    if (token !== this.playerToken) return;

    if (plan.pipeline === "explorer_mixamo" || plan.catalogKey === "grudge_explorer") {
      await this.attachExplorerMixamo(plan, token);
      return;
    }
    if (plan.pipeline !== "voxel_tvs") return;

    let def =
      plan.modelDef ||
      CHARACTERS.find((d) => d.key === plan.catalogKey) ||
      findModelDef(plan.catalogKey) ||
      null;
    if (!def || def.key === "grudge_explorer" || def.key === "box_hero") return;
    if (plan.cdnUrl && !def.cdnKey) {
      def = {
        ...def,
        cdnKey: plan.cdnUrl.replace(/^https?:\/\/[^/]+\//, ""),
      };
    }
    const t = await getTemplate(def, { timeoutMs: 12_000 });
    if (!t || this.mode !== "play" || token !== this.playerToken || !this.entityGroup) {
      return;
    }
    const inst = instantiate(def, t);
    inst.holder.traverse((o) => {
      o.visible = true;
      o.frustumCulled = false;
    });
    if (this.playerAvatar) this.entityGroup.remove(this.playerAvatar);
    this.entityGroup.add(inst.holder);
    this.playerAvatar = inst.holder;
    const ground = deployGroundHumanoid(inst.holder);
    if (
      plan.heightM > 0 &&
      ground.height > 0.2 &&
      Math.abs(ground.height - plan.heightM) > 0.35
    ) {
      const s = plan.heightM / ground.height;
      if (Number.isFinite(s) && s > 0.2 && s < 4) {
        inst.holder.scale.multiplyScalar(s);
        deployGroundHumanoid(inst.holder);
      }
    }
    this.playerAvatar.position.set(this.playPos.x, this.playPos.y, this.playPos.z);
    this.playerAvatar.rotation.y = this.playYaw;
    this.playerAvatar.visible = true;
    this.playerAvatar.name = `player_${plan.characterId || "guest"}`;
    this.playerAvatar.userData.pipeline = plan.pipeline;
    this.playerAvatar.userData.catalogKey = plan.catalogKey;
    this.playerAvatar.userData.fleetCharacterId = plan.characterId;
    this.playerAvatar.userData.era = "voxel";
    this.applyEquipmentTo(this.playerAvatar, this.localEquip, this.heldKey);
    this.camView = "third";
    if (this.heldHolder) this.heldHolder.visible = false;
    console.info(
      `[PlayerAvatar] TVS ${plan.catalogKey} h=${ground.height.toFixed(2)}m`,
    );
  }

  private ensureEmergencyPlayerBody(displayName: string) {
    this.ensurePlayIdentity();
    const plan = this.avatarPlan ?? resolvePlayerAvatar(this.fleetPlayer);
    plan.displayName = displayName || plan.displayName;
    this.attachLocalVoxelBody(plan);
  }

  private clearPlayerAvatar() {
    this.playerToken++;
    if (this.playerAnimator) {
      this.playerAnimator.dispose();
      this.playerAnimator = null;
    }
    if (this.playerAvatar) {
      // shared template materials/geo — detach only, never dispose
      this.entityGroup?.remove(this.playerAvatar);
      this.playerAvatar = null;
    }
  }

  /* ---------- modular visual equipment (weapons / armor / cosmetics) ---------- */

  /** Update the local player's visual equipment (armor tiers + cosmetic model
   *  keys) from the React inventory. Applies immediately to the third-person
   *  avatar when one exists; peers pick it up via getLocalPlayerState. */
  setEquipment(raw: unknown) {
    this.localEquip = normalizeEquipmentSummary(raw);
    if (this.playerAvatar)
      this.applyEquipmentTo(this.playerAvatar, this.localEquip, this.heldKey);
  }

  /** Shared cached box geometry for procedural armor pieces (keyed by dims). */
  private equipGeo(size: [number, number, number]): THREE.BoxGeometry {
    const key = size.join("x");
    let g = this.equipGeoCache.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(size[0], size[1], size[2]);
      this.equipGeoCache.set(key, g);
    }
    return g;
  }

  /** Shared cached material per armor tier / procedural-prop color. */
  private equipMatFor(key: string, hex: number): THREE.MeshStandardMaterial {
    let m = this.equipMatCache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.55,
        metalness: 0.35,
      });
      this.equipMatCache.set(key, m);
    }
    return m;
  }

  /** Bone-space scale compensation so attachment sizes are authored in
   *  character-local world units: divides out the model/armature scale chain
   *  while keeping the holder's own scale (a 2.4× boss gets 2.4× gear). */
  private boneComp(root: THREE.Object3D, bone: THREE.Object3D): number {
    root.updateWorldMatrix(true, true);
    const bs = bone.getWorldScale(new THREE.Vector3()).x || 1e-6;
    const rs = root.getWorldScale(new THREE.Vector3()).x || 1;
    return rs / bs;
  }

  /** Procedural mini-crossbow held prop (shared cached geo/materials; the
   *  first-person view-model is a separate, richer build). */
  private buildEquipCrossbow(): THREE.Group {
    const g = new THREE.Group();
    const wood = this.equipMatFor("xbow_wood", 0x6b4a2f);
    const metal = this.equipMatFor("xbow_metal", 0x8f949c);
    const stock = new THREE.Mesh(this.equipGeo([0.07, 0.07, 0.52]), wood);
    stock.position.z = -0.1;
    const bow = new THREE.Mesh(this.equipGeo([0.46, 0.045, 0.05]), metal);
    bow.position.z = -0.32;
    const rail = new THREE.Mesh(this.equipGeo([0.03, 0.03, 0.4]), metal);
    rail.position.set(0, 0.05, -0.14);
    g.add(stock, bow, rail);
    return g;
  }

  /** Attach/refresh the full visual equipment set (held weapon + armor boxes +
   *  cosmetics) on any rigged humanoid clone. Idempotent per (summary, held)
   *  key; detaches the previous set first (never disposes — attachments ride
   *  shared cached geometry/materials). Rigs without matching bones (static
   *  FBX characters) no-op silently. `rawEq` may be untrusted network data —
   *  it is clamp-normalized here. */
  private applyEquipmentTo(
    root: THREE.Object3D,
    rawEq: unknown,
    held: string | null,
  ): boolean {
    const key = equipmentKey(rawEq ?? null, held);
    let rig = this.equipRigs.get(root);
    if (rig && rig.key === key) return false;
    if (!rig) {
      rig = { objs: [], key: "", token: 0 };
      this.equipRigs.set(root, rig);
    }
    rig.token++;
    for (const o of rig.objs) o.parent?.remove(o);
    rig.objs = [];
    rig.key = key;
    const sum = normalizeEquipmentSummary(rawEq);
    // --- armor: procedural tier-tinted boxes on body bones (sync) ---
    for (const slot of ARMOR_SLOTS) {
      const tier = sum.armor[slot];
      if (!tier) continue;
      for (const spec of ARMOR_PIECES[slot]) {
        const bone = findBone(root, spec.point);
        if (!bone) continue;
        const mesh = new THREE.Mesh(
          this.equipGeo(spec.size),
          this.equipMatFor("tier_" + tier, tierTint(tier)),
        );
        const comp = this.boneComp(root, bone);
        mesh.scale.setScalar(comp);
        mesh.position.set(
          spec.offset[0] * comp,
          spec.offset[1] * comp,
          spec.offset[2] * comp,
        );
        bone.add(mesh);
        rig.objs.push(mesh);
      }
    }
    // --- held weapon in the right hand (per-weapon grip for MagicaVoxel flips) ---
    if (held === "crossbow") {
      const bone = findBone(root, "handR") ?? root;
      const grip = resolveHandGrip("crossbow");
      const xb = this.buildEquipCrossbow();
      const comp = bone === root ? 1 : this.boneComp(root, bone);
      xb.scale.setScalar(comp * grip.scale);
      if (bone === root) {
        // boneless rig fallback: float weapon at chest height so it's still visible
        xb.position.set(0.35 * comp, 1.1 * comp, 0.15 * comp);
      } else {
        xb.position.set(
          grip.offset[0] * comp,
          grip.offset[1] * comp,
          grip.offset[2] * comp,
        );
      }
      xb.rotation.set(
        THREE.MathUtils.degToRad(grip.rotDeg[0]),
        THREE.MathUtils.degToRad(grip.rotDeg[1]),
        THREE.MathUtils.degToRad(grip.rotDeg[2]),
      );
      bone.add(xb);
      rig.objs.push(xb);
    } else if (held) {
      const grip = resolveHandGrip(held);
      this.attachModelToBone(
        root,
        rig.token,
        held,
        "handR",
        grip.offset,
        grip.rotDeg,
        grip.scale,
      );
    }
    // --- cosmetics (hat / cape) ---
    for (const slot of COSMETIC_SLOTS) {
      const mk = sum.cosmetics[slot];
      if (!mk) continue;
      const spec = resolveCosmeticAttach(slot, mk);
      this.attachModelToBone(
        root,
        rig.token,
        mk,
        spec.point,
        spec.offset,
        spec.rotDeg,
        spec.scale,
      );
    }
    return true;
  }

  /** Dev-only observability: log when a REMOTE peer's visual equipment set
   *  actually changes, so live multiplayer checks can assert gear propagation
   *  from the browser console. No-op in production builds. */
  private logRemoteEquip(id: string, s: RemotePlayerState): void {
    if (!eqDebugEnabled()) return;
    console.info(
      `[eq] remote ${id} held=${s.held ?? "none"} eq=${JSON.stringify(s.eq ?? null)}`,
    );
  }

  /** Async: load a catalog model (weapon/cosmetic) and hang its clone off a
   *  named bone. Guarded by the rig token so a re-apply/clear that lands while
   *  the template is loading discards the stale attachment. Unknown model keys
   *  and boneless rigs no-op. */
  private attachModelToBone(
    root: THREE.Object3D,
    token: number,
    modelKey: string,
    point: AttachPoint,
    offset: [number, number, number],
    rotDeg: [number, number, number],
    scale: number,
  ) {
    const def = findModelDef(modelKey);
    if (!def) {
      if (eqDebugEnabled())
        console.warn(`[eq] unknown model key "${modelKey}" — cannot attach`);
      return;
    }
    // Prefer the named bone; fall back to root so enemies still *show* a
    // weapon even on boneless static FBX / TVS packs without mixamorig hands.
    const bone = findBone(root, point) ?? (point === "handR" ? root : null);
    if (!bone) {
      if (eqDebugEnabled())
        console.warn(
          `[eq] no ${point} bone on "${root.name || "rig"}" for ${modelKey}`,
        );
      return;
    }
    const rootFallback = bone === root && point === "handR";
    void getTemplate(def).then((tmpl) => {
      if (this.disposed || !tmpl) return;
      const rig = this.equipRigs.get(root);
      if (!rig || rig.token !== token) return; // superseded — drop it
      const inst = instantiate(def, tmpl);
      const comp = rootFallback ? 1 : this.boneComp(root, bone);
      inst.holder.scale.multiplyScalar(scale * comp);
      if (rootFallback) {
        // Chest-right float so weapon is visible even without a hand socket
        inst.holder.position.set(0.35 * comp, 1.15 * comp, 0.2 * comp);
      } else {
        inst.holder.position.set(
          offset[0] * comp,
          offset[1] * comp,
          offset[2] * comp,
        );
      }
      inst.holder.rotation.set(
        THREE.MathUtils.degToRad(rotDeg[0]),
        THREE.MathUtils.degToRad(rotDeg[1]),
        THREE.MathUtils.degToRad(rotDeg[2]),
      );
      bone.add(inst.holder);
      rig.objs.push(inst.holder);
    });
  }

  /** Give an NPC humanoid the weapon matching its attack style (or an explicit
   *  Creator-authored weapon model). Unarmed styles hold nothing. */
  private attachStyleWeapon(
    holder: THREE.Object3D,
    style: AttackStyle,
    weaponKey?: string | null,
  ) {
    const key = weaponKey ?? styleWeaponKey(style);
    if (!key) return;
    this.applyEquipmentTo(holder, null, key);
  }

  /** Drive the visible player avatar each play frame: follow the player position,
   *  face the look/move direction, and drive locomotion via playerLocomotion SSOT.
   *  Attack/Hit/Death one-shots are fired from the combat methods.
   *  Position/facing always run — even when clips failed to load (static mesh). */
  private updatePlayerAvatar(dt: number) {
    // Recover body if clearWorldModels / race left us body-less mid-play
    if (!this.playerAvatar && this.mode === "play" && !this.playDead) {
      this.avatarRebuildAcc = (this.avatarRebuildAcc ?? 0) + dt;
      if (this.avatarRebuildAcc > 0.6) {
        this.avatarRebuildAcc = 0;
        void this.buildPlayerAvatar().then(() => {
          if (this.mode === "play" && !this.playerAvatar) {
            this.ensureEmergencyPlayerBody(
              this.avatarPlan?.displayName || "Explorer",
            );
          }
        });
      }
      return;
    }
    this.avatarRebuildAcc = 0;
    const a = this.playerAvatar;
    if (!a) return;
    // Re-parent orphan meshes (entityGroup.clear without nulling used to leave ghosts)
    if (this.entityGroup && a.parent !== this.entityGroup) {
      this.entityGroup.add(a);
    }
    const anim = this.playerAnimator;
    a.visible = this.camView === "third";
    // Capsule playPos.y is feet. Re-ground local soles from skinned min.y
    // after mixer so hip tracks cannot float the body.
    a.position.x = this.playPos.x;
    a.position.z = this.playPos.z;
    // Mixamo mixer owns pose — procedural limb tick is voxel-box only
    if (!anim) {
      tickVoxelPlayLimbs(
        a,
        dt,
        Math.hypot(this.playVel.x, this.playVel.z),
        this.playOnGround,
      );
    }
    // Keep Rapier capsules on player + humanoids (mesh-wrap path)
    this.followWrappedHumanoids();
    const sp2 =
      this.playVel.x * this.playVel.x + this.playVel.z * this.playVel.z;
    const speed = Math.sqrt(sp2);
    // Facing: when locked-on or aiming a shot, keep the body square to the look
    // heading (strafe/circle behaviour). Otherwise face the actual movement
    // direction so strafing/backpedaling no longer look like moonwalking. Turn
    // is smoothed so quick direction flips don't snap.
    let hx: number, hz: number;
    if (this.lockTarget || this.adsActive || this.focusStrafe || speed < 0.5) {
      hx = -Math.sin(this.playYaw);
      hz = -Math.cos(this.playYaw);
    } else {
      hx = this.playVel.x;
      hz = this.playVel.z;
    }
    const ang = Math.atan2(hz, hx); // engine convention: rot.y = -ang + PI/2
    a.rotation.y = this.lerpAngle(
      a.rotation.y,
      -ang + Math.PI / 2,
      Math.min(1, dt * 12),
    );
    if (anim) {
      // One-shots (attack/jump/hit) own the mixer while busy; loco only fills base
      if (!anim.busy && !this.playDead) {
        const loco = resolvePlayerLocomotion({
          speed,
          speedSq: sp2,
          onGround: this.playOnGround,
          inWater: this.playInWater,
          dead: this.playDead,
          dodging: this.playDodgeT > 0,
          climbing: this.climbLatchT > 0,
          velY: this.playVel.y,
          aiming: !!(this.adsActive || this.lockTarget || this.focusStrafe),
          ranged: !!this.heldRanged,
          sprinting: this.held("sprint"),
        });
        anim.setBase(loco.baseClips);
        anim.setBaseTimeScale(loco.timeScale);
      }
      anim.update(dt);
    }
    placeFeetOnTerrain(a, this.playPos.y, { regroundLocal: true });
    // Harvest two-bone IK must win over the mixer pose this frame.
    this.updateHarvestIk(dt);
  }

  /* ---------- co-op (WebRTC P2P) ---------- */

  /** The local player's transform/held-item snapshot, broadcast to co-op peers. */
  getLocalPlayerState(): RemotePlayerState {
    return {
      x: this.playPos.x,
      y: this.playPos.y,
      z: this.playPos.z,
      yaw: this.playYaw,
      pitch: this.playPitch,
      vx: this.playVel.x,
      vz: this.playVel.z,
      held: this.heldKey,
      inWater: this.playInWater,
      dead: this.playDead,
      embodied: this.mode === "play",
      party: this.localParty,
      eq: this.localEquip,
    };
  }

  /** Restore a server-persisted player transform (shared persistent world). If a
   *  Play session is already running, it applies immediately; otherwise it's
   *  consumed by the next enterPlay so the player spawns where they left off. */
  restorePlayerTransform(pos: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
  }): void {
    if (this.mode === "play") {
      this.playPos.set(pos.x, pos.y, pos.z);
      this.playVel.set(0, 0, 0);
      this.playYaw = pos.yaw;
      this.playPitch = pos.pitch;
      this.pendingPlaySpawn = null;
    } else {
      this.pendingPlaySpawn = { ...pos };
    }
  }

  /** Set the local player's party tag (uppercased; blank → no party). Players
   *  sharing a non-empty party are friendly and can't damage each other. */
  setLocalParty(p: string | null): void {
    const tag = (p ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    this.localParty = tag.length ? tag : null;
  }

  /** True when `party` matches our own non-empty party (i.e. a friendly). A null
   *  or empty party is never friendly — solo players are open to PvP. */
  private samePartyAs(party: string | null): boolean {
    return !!this.localParty && this.localParty === party;
  }

  /** Current world parameters (for the host's shared-world snapshot). */
  getWorldParams(): { seed: number; chunkIdx: number; tod: number } {
    return { seed: this.lastSeed, chunkIdx: this.cfg.chunkIdx, tod: this.cfg.tod };
  }

  /** Apply a block edit received from a peer. Routes through the same mutation
   *  path as a local edit but guarded so it isn't re-broadcast (no echo loop). */
  applyRemoteBlock(b: RemoteBlockEdit): void {
    if (!this.scene_ || !this.colMap) return;
    if (
      b.x < 0 ||
      b.x >= this.genCHUNK ||
      b.z < 0 ||
      b.z >= this.genCHUNK ||
      b.y < 0
    )
      return;
    this.applyingRemote = true;
    try {
      this.setBlockEdit(b.x, b.y, b.z, b.type);
      this.mutateCell(b.x, b.y, b.z, b.type);
      for (const [ox, oz] of this.tileOriginsForCell(b.x, b.z))
        this.remeshTile(ox, oz);
      this.commitScene();
    } finally {
      this.applyingRemote = false;
    }
  }

  /** Joiner-side: apply a host-authoritative live authored-scene update
   *  (props/npcs/colliders/triggers/paths/spawn) on top of the existing world
   *  WITHOUT regenerating terrain. Terrain block edits are owned by the live
   *  `applyRemoteBlock` path, so the incoming scene's blockEdits are ignored and
   *  the local terrain (and its blockEdits) is preserved. Rebuilds gizmos +
   *  authored entities so the change is visible immediately. */
  applyRemoteScene(scene: SceneDoc): void {
    if (!this.scene_) return;
    // a remote roster edit must respawn this client's villagers too (outside
    // Play — mid-Play the procedural scatter is owned by the live foe list).
    const villagersChanged =
      JSON.stringify(this.scene_.villagers ?? null) !==
      JSON.stringify(scene.villagers ?? null);
    // keep our own (live-relayed) terrain edits; adopt the host's authored content.
    const keepBlockEdits = this.scene_.blockEdits;
    this.scene_ = { ...scene, blockEdits: keepBlockEdits };
    if (villagersChanged && this.mode !== "play" && this.lastPopulate) {
      void this.populateModels(this.lastPopulate.result, this.lastPopulate.seed);
      this.clearRemoteAvatarMeshes();
    }
    this.undoStack = [];
    this.redoStack = [];
    // a remote-driven scene can drop the object we had selected locally.
    if (this.selectedId && !this.findObject(this.selectedId)) {
      this.selectedId = null;
      if (this.onSelect) this.onSelect(null);
    }
    this.rebuildGizmos();
    void this.respawnAuthored().then(() => {
      // Mid-Play, the respawn above detached every authored node the live foe
      // list referenced, so rebuild the authored tail of `foes` against the new
      // nodes — joiners see the host's custom foes with authored stats without
      // re-entering Play — and re-apply the scene's active movement preset so a
      // host toggle reaches playing joiners live. Procedural patrol foes keep
      // their state and list position (index order matters for foe snapshots).
      if (this.mode !== "play") return;
      this.movement = resolveMovement(this.scene_?.custom);
      this.foes = this.foes.filter((f) => !f.authored);
      this.spawnAuthoredFoes();
    });
    this.commitScene();
  }

  /** Update (or register) a peer's transform. Avatars are built lazily by the
   *  render tick from these states, so this is always synchronous & cheap. */
  setRemoteState(id: string, s: RemotePlayerState): void {
    this.remoteStates.set(id, s);
  }

  /** Set a peer's display name (repaints the floating label if already built). */
  setRemoteName(id: string, name: string): void {
    this.remoteNames.set(id, name);
    const r = this.remoteAvatars.get(id);
    if (r) this.paintNameLabel(r.labelTex, name);
  }

  /** A peer left: tear down its avatar and forget its state/name. */
  removeRemoteAvatar(id: string): void {
    const r = this.remoteAvatars.get(id);
    if (r) this.teardownRemoteAvatar(r);
    this.remoteAvatars.delete(id);
    this.remoteStates.delete(id);
    this.remoteNames.delete(id);
    this.remoteTokens.delete(id);
  }

  /** Detach + dispose every remote avatar mesh/label. Keeps states/names so the
   *  render tick rebuilds them (used on generate, which clears entityGroup). */
  private clearRemoteAvatarMeshes(): void {
    for (const r of this.remoteAvatars.values()) this.teardownRemoteAvatar(r);
    this.remoteAvatars.clear();
  }

  /** Full reset of co-op presence (used on leaving a session / dispose). */
  resetRemotePlayers(): void {
    this.clearRemoteAvatarMeshes();
    this.remoteStates.clear();
    this.remoteNames.clear();
    this.remoteTokens.clear();
  }

  private teardownRemoteAvatar(r: {
    holder: THREE.Group;
    animator: CharacterAnimator | null;
    labelTex: THREE.CanvasTexture;
    labelMat: THREE.SpriteMaterial;
  }): void {
    r.animator?.dispose();
    // holder is a clone of shared cached templates — detach only, never dispose.
    this.entityGroup?.remove(r.holder);
    // the label sprite/material/texture ARE ours — dispose them.
    r.labelMat.dispose();
    r.labelTex.dispose();
  }

  /** Build the tinted box_hero avatar + name label for one peer (async template
   *  load, cached after generate). Guarded per-peer by remoteTokens. */
  private async buildRemoteAvatar(id: string): Promise<void> {
    const token = (this.remoteTokens.get(id) ?? 0) + 1;
    this.remoteTokens.set(id, token);
    const def = CHARACTERS.find((d) => d.key === "box_hero");
    if (!def) return;
    const t = await getTemplate(def);
    // bail if disposed, the peer left, or a newer build superseded this one
    if (
      !t ||
      !this.entityGroup ||
      this.remoteTokens.get(id) !== token ||
      !this.remoteStates.has(id) ||
      this.remoteAvatars.has(id)
    )
      return;
    const inst = instantiate(def, t);
    const model = inst.holder.children[0];
    if (model) model.rotation.y += HUMANOID_FACE_YAW;
    this.tintHumanoid(inst.holder, "villager", REMOTE_TINT);
    const name = this.remoteNames.get(id) ?? "Player";
    const { sprite, tex, mat } = this.makeNameSprite(name);
    sprite.position.set(0, 2.6, 0);
    inst.holder.add(sprite);
    this.entityGroup.add(inst.holder);
    const s = this.remoteStates.get(id)!;
    const animator =
      inst.mixer && inst.actions
        ? this.makeGroundedAnimator(inst.holder, inst.mixer, inst.actions)
        : null;
    animator?.forceBase("Idle");
    // reflect the peer's held weapon + armor + cosmetics (after tint — the
    // tint pass replaces all mesh materials, which would repaint attachments)
    if (this.applyEquipmentTo(inst.holder, s.eq ?? null, s.held))
      this.logRemoteEquip(id, s);
    this.remoteAvatars.set(id, {
      holder: inst.holder,
      animator,
      labelTex: tex,
      labelMat: mat,
      cur: { x: s.x, y: s.y, z: s.z, yaw: s.yaw },
      token,
    });
  }

  /** Per-frame: build any missing remote avatars and drive existing ones toward
   *  their latest received transform (smoothed), picking a locomotion clip. */
  private updateRemoteAvatars(dt: number): void {
    if (this.remoteStates.size === 0) return;
    const k = Math.min(1, dt * 12); // position/turn smoothing factor
    for (const [id, s] of this.remoteStates) {
      const r = this.remoteAvatars.get(id);
      if (!r) {
        void this.buildRemoteAvatar(id);
        continue;
      }
      // a peer only has a body while it's in Play mode
      r.holder.visible = s.embodied;
      if (!s.embodied) {
        r.animator?.update(dt);
        continue;
      }
      // keep visual equipment in sync with the latest received state (cheap:
      // no-ops via the per-rig key check unless something actually changed)
      if (this.applyEquipmentTo(r.holder, s.eq ?? null, s.held))
        this.logRemoteEquip(id, s);
      r.cur.x += (s.x - r.cur.x) * k;
      r.cur.y += (s.y - r.cur.y) * k;
      r.cur.z += (s.z - r.cur.z) * k;
      r.holder.position.set(r.cur.x, r.cur.y, r.cur.z);
      // face look heading (engine convention: rot.y = -ang + PI/2)
      const hx = -Math.sin(s.yaw);
      const hz = -Math.cos(s.yaw);
      const ang = Math.atan2(hz, hx);
      r.holder.rotation.y = this.lerpAngle(
        r.holder.rotation.y,
        -ang + Math.PI / 2,
        k,
      );
      if (r.animator && !r.animator.busy) {
        if (s.dead) {
          r.animator.setBase("Idle");
        } else {
          const sp2 = s.vx * s.vx + s.vz * s.vz;
          if (s.inWater) r.animator.setBase(["Swim", "Walk", "Idle"]);
          else if (sp2 > 45) r.animator.setBase(["Run", "SwordRun", "Walk"]);
          else if (sp2 > 0.6) r.animator.setBase(["Walk", "Run"]);
          else r.animator.setBase("Idle");
        }
      }
      r.animator?.update(dt);
    }
  }

  /** A small canvas-texture sprite used as a floating name label above avatars. */
  private makeNameSprite(name: string): {
    sprite: THREE.Sprite;
    tex: THREE.CanvasTexture;
    mat: THREE.SpriteMaterial;
  } {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    this.paintNameLabel(tex, name);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3, 0.75, 1);
    sprite.renderOrder = 999;
    return { sprite, tex, mat };
  }

  /** (Re)draw a name onto an existing label texture's canvas. */
  private paintNameLabel(tex: THREE.CanvasTexture, name: string): void {
    const canvas = tex.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const label = (name || "Player").slice(0, 16);
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(label).width;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    const pad = 14;
    ctx.fillRect(cx - w / 2 - pad, cy - 22, w + pad * 2, 44);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cx, cy);
    tex.needsUpdate = true;
  }

  /** A far point along the camera's forward (crosshair) ray. Used as the aim
   *  fallback when the crosshair ray hits nothing solid in range. */
  private aimPoint(dist = 60): THREE.Vector3 {
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return this.camera.position.clone().addScaledVector(d, dist);
  }

  /** TRUE world-space point under the screen-center crosshair. Marches the
   *  camera's own forward ray (origin = camera position, so it passes exactly
   *  through the reticle) against terrain voxels and foes and returns the first
   *  real hit — falling back to a far point when nothing is struck. Firing the
   *  projectile from the muzzle toward THIS point makes the shot converge on
   *  whatever the crosshair covers at ANY distance, eliminating the
   *  third-person camera-to-muzzle parallax (the classic over-the-shoulder
   *  aiming error). First-person is unaffected since the camera sits at the eye. */
  private crosshairTarget(maxDist = 240): THREE.Vector3 {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    const ox = this.camera.position.x,
      oy = this.camera.position.y,
      oz = this.camera.position.z;
    // nearest solid terrain cell along the ray (voxel DDA)
    let bestT = maxDist;
    const step = 0.2;
    let px = NaN,
      py = NaN,
      pz = NaN;
    for (let t = 0; t <= maxDist; t += step) {
      const x = Math.floor(ox + dir.x * t);
      const y = Math.floor(oy + dir.y * t);
      const z = Math.floor(oz + dir.z * t);
      if (x === px && y === py && z === pz) continue;
      px = x;
      py = y;
      pz = z;
      if (this.solidAtCell(x, y, z)) {
        bestT = t;
        break;
      }
    }
    // nearest foe along the ray (ray-sphere), only if in front of any terrain hit
    for (let fi = 0; fi < this.foes.length; fi++) {
      const f = this.foes[fi];
      if (f.state === "dead") continue;
      const cx = f.holder.position.x - ox;
      const cy = f.holder.position.y + 1.0 - oy;
      const cz = f.holder.position.z - oz;
      const proj = cx * dir.x + cy * dir.y + cz * dir.z; // along-ray distance to closest approach
      if (proj <= 0 || proj > bestT) continue;
      const r = f.isBoss ? 2.4 : 1.1;
      const ex = cx - dir.x * proj,
        ey = cy - dir.y * proj,
        ez = cz - dir.z * proj;
      if (ex * ex + ey * ey + ez * ez <= r * r) bestT = proj;
    }
    return new THREE.Vector3(
      ox + dir.x * bestT,
      oy + dir.y * bestT,
      oz + dir.z * bestT,
    );
  }

  /** Normalized horizontal heading from the player toward the crosshair point —
   *  used for the melee cone + "can hit" feedback so they track the reticle.
   *  Uses a short crosshair march (these consumers are all short-range, and
   *  this path runs every frame from computeAiming() so the cost stays low). */
  private aimForward(): THREE.Vector3 {
    const p = this.crosshairTarget(40);
    const d = new THREE.Vector3(p.x - this.playPos.x, 0, p.z - this.playPos.z);
    if (d.lengthSq() < 1e-6)
      return new THREE.Vector3(
        -Math.sin(this.playYaw),
        0,
        -Math.cos(this.playYaw),
      );
    return d.normalize();
  }

  /** Toggle first/third-person. Third-person shows the avatar + hides the held
   *  view-model; first-person does the reverse. */
  private toggleCamView() {
    this.camView = this.camView === "first" ? "third" : "first";
    if (this.heldHolder) this.heldHolder.visible = this.camView === "first";
    if (this.playerAvatar) this.playerAvatar.visible = this.camView === "third";
    this.emitCombat(true);
  }

  /* ---------- parachute (Play mode) ---------- */
  /** True only while falling clear of the ground/water — the canopy can't be
   *  popped at the apex of a normal jump or while standing. */
  private canDeployParachute(): boolean {
    return (
      this.mode === "play" &&
      !this.playDead &&
      !this.mountedBoat &&
      !this.playInWater &&
      !this.playOnGround &&
      this.airborneT > PARACHUTE_MIN_AIRTIME &&
      this.playVel.y < -0.5
    );
  }

  /** P key: open the parachute while falling, or cut it away if already open. */
  private toggleParachute() {
    if (this.parachuteOpen) {
      this.closeParachute();
      return;
    }
    if (!this.canDeployParachute()) return;
    this.openParachute();
  }

  private openParachute() {
    this.parachuteOpen = true;
    // soften an existing fast free-fall so the canopy "catches" instead of snapping
    if (this.playVel.y < -6) this.playVel.y = -6;
    const token = ++this.parachuteToken;
    const def = PROPS.find((d) => d.key === "parachute");
    if (!def) return;
    void getTemplate(def).then((t) => {
      // bail if disposed, cut away, or a newer deploy superseded this load
      if (this.disposed || !this.parachuteOpen || token !== this.parachuteToken)
        return;
      // template failed to load — stow so the player can't glide with an
      // invisible canopy (falls back to normal gravity next frame)
      if (!t) {
        this.closeParachute();
        return;
      }
      const inst = instantiate(def, t);
      this.parachuteMesh = inst.holder;
      this.entityGroup?.add(inst.holder);
    });
  }

  private closeParachute() {
    this.parachuteOpen = false;
    this.parachuteToken++;
    if (this.parachuteMesh) {
      // shared cached template — detach only, never dispose
      this.entityGroup?.remove(this.parachuteMesh);
      this.parachuteMesh = null;
    }
  }

  /** Float the open canopy above the player and turn it to the look heading. */
  private updateParachute(_dt: number) {
    if (!this.parachuteMesh) return;
    this.parachuteMesh.position.set(
      this.playPos.x,
      this.playPos.y + PARACHUTE_OFFSET,
      this.playPos.z,
    );
    this.parachuteMesh.rotation.y = this.playYaw;
  }

  /** Sample the terrain back along the camera boom and clamp the follow distance
   *  so the third-person camera doesn't clip through hills/ground. */
  private cameraCollide(
    pivot: THREE.Vector3,
    lookDir: THREE.Vector3,
    maxDist: number,
  ): number {
    // March the boom backward from the eye and stop at the first solid voxel
    // (full 3D sampling, so it works underground and around overhangs/props —
    // not just against the heightmap surface).
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * maxDist;
      const px = pivot.x - lookDir.x * t;
      const py = pivot.y - lookDir.y * t;
      const pz = pivot.z - lookDir.z * t;
      if (this.solidAtCell(Math.floor(px), Math.floor(py), Math.floor(pz)))
        return Math.max(1.4, t - 0.45);
    }
    return maxDist;
  }

  /* ---------- lock-on targeting (Play mode) ---------- */

  /**
   * Soft-lock cycle (Tab / Ctrl+Tab). dir +1 next, -1 previous.
   * God-dragon arenas cycle weak points first.
   */
  private cycleLockOn(dir: 1 | -1 = 1) {
    if (this.mode !== "play" || this.playDead) return;
    // Harvest HUD: Tab cycles harvestable soft-lock (default lock stays on).
    if (this.playHudMode === "harvest") {
      const next = cycleHarvestLock(
        this.harvestWorld.alive(),
        { x: this.playPos.x, z: this.playPos.z },
        this.harvestLockId,
        dir,
      );
      this.harvestLockId = next?.instanceId ?? null;
      this.emitCombat(true);
      return;
    }
    // Soft-lock = Tab (not R — R is ultimate). RMB short-click = hard focus.
    if (this.godDragonArena && this.godDragonArena.living.length > 0) {
      const id = this.godDragonArena.cycleFocus(this.playPos, dir < 0);
      this.lockTarget = null;
      if (id) {
        this.emitCombat(true);
        return;
      }
    }
    const living = this.foes.filter((f) => f.state !== "dead");
    if (living.length === 0) {
      this.lockTarget = null;
      this.emitCombat(true);
      return;
    }
    living.sort((a, b) => {
      const da = Math.hypot(
        a.holder.position.x - this.playPos.x,
        a.holder.position.z - this.playPos.z,
      );
      const db = Math.hypot(
        b.holder.position.x - this.playPos.x,
        b.holder.position.z - this.playPos.z,
      );
      return da - db;
    });
    let idx = this.lockTarget ? living.indexOf(this.lockTarget) : -1;
    if (idx < 0) idx = dir > 0 ? -1 : 0;
    idx = (idx + dir + living.length) % living.length;
    this.lockTarget = living[idx];
    this.emitCombat(true);
  }

  /** Shift+Tab — cycle ally focus (self included as index 0) for heals. */
  private cycleAllyFocus() {
    const n = Math.max(1, this.allies.length + 1); // +1 self
    this.allyFocusIdx = (this.allyFocusIdx + 1) % n;
    this.emitCombat(true);
  }

  /** Legacy toggle name kept for any remaining callers. */
  private toggleLockOn() {
    this.cycleLockOn(1);
  }

  private tryRoll() {
    // X / XA / XD — roll back or side using move keys held with roll
    if (this.mode !== "play" || this.playDead || this.playDodgeCd > 0) return;
    if (this.playStamina < DODGE_COST) return;
    this.playStamina -= DODGE_COST;
    this.playDodgeT = DODGE_DUR;
    this.playDodgeCd = DODGE_CD;
    const fwd = new THREE.Vector3(-Math.sin(this.playYaw), 0, -Math.cos(this.playYaw));
    const right = new THREE.Vector3(Math.cos(this.playYaw), 0, -Math.sin(this.playYaw));
    const dir = new THREE.Vector3();
    if (this.held("moveLeft")) dir.sub(right);
    else if (this.held("moveRight")) dir.add(right);
    else dir.copy(fwd).multiplyScalar(-1); // back
    if (dir.lengthSq() < 0.001) dir.copy(fwd).multiplyScalar(-1);
    dir.normalize();
    this.playDodgeDir.copy(dir);
    this.emitCombat(true);
  }

  /** Active weapon style for skill kit (avatar plan + held item). */
  private playerWeaponStyle(): SkillWeaponStyle {
    if (this.heldGun) return "gun";
    if (this.heldRanged) return "bow";
    if (this.heldMagic) return "magic";
    const plan = this.avatarPlan?.weaponStyle;
    if (plan === "bow" || plan === "magic" || plan === "gun" || plan === "unarmed")
      return plan;
    const k = (this.heldKey ?? "").toLowerCase();
    if (!k || k.includes("hand") || k === "null") return "unarmed";
    return "sword";
  }

  private skillCds = new Map<string, number>();

  /** Bender / vfxgrudge sandbox effect at player chest + aim point. */
  private spawnBenderSkillFx(def: WeaponSkillDef) {
    const effectId = def.effectId || effectIdForWeaponSkill(def.id);
    const aim = this.aimForward();
    const ox = this.playPos.x + aim.x * 1.2;
    const oy = this.playPos.y + 1.1;
    const oz = this.playPos.z + aim.z * 1.2;
    const power =
      def.kind === "ultimate" ? 1.2 : def.kind === "combo" ? 0.9 : 0.65;
    const api = {
      burst: (
        x: number,
        y: number,
        z: number,
        colors: number[],
        count: number,
        speed: number,
        up?: number,
      ) => this.spawnBurst(x, y, z, colors, count, speed, up),
      flash: (
        x: number,
        y: number,
        z: number,
        color: number,
        from: number,
        to: number,
        dur: number,
        op?: number,
      ) => this.spawnFlash(x, y, z, color, from, to, dur, op),
    };
    deployBenderEffect(api, effectId, { x: ox, y: oy, z: oz }, power);
    if (
      effectId === "fire_aura" ||
      effectId === "moon_beam" ||
      effectId === "arcane_swirl"
    ) {
      deployBenderEffect(
        api,
        effectId,
        { x: this.playPos.x, y: this.playPos.y + 1.0, z: this.playPos.z },
        power * 0.8,
      );
    }
  }

  /** TVS / foe attack bender FX at holder. */
  private spawnTvsFoeAttackFx(modelKey: string, holder: THREE.Object3D) {
    try {
      const brain = tvsFoeBrain(modelKey);
      const p = holder.position;
      deployBenderEffect(
        {
          burst: (x, y, z, colors, count, speed, up) =>
            this.spawnBurst(x, y, z, colors, count, speed, up),
          flash: (x, y, z, color, from, to, dur, op) =>
            this.spawnFlash(x, y, z, color, from, to, dur, op),
        },
        brain.effectId,
        { x: p.x, y: p.y + 1.1, z: p.z },
        brain.role === "boss" ? 1.15 : 0.75,
      );
    } catch {
      /* optional */
    }
  }

  /** Execute a weapon skill def (stamina/mana/cd + anim + strike). */
  private castWeaponSkill(def: WeaponSkillDef) {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    const nowCd = this.skillCds.get(def.id) ?? 0;
    if (nowCd > 0) return;
    if (this.playStamina < def.stamina) return;
    if (this.playMana < def.mana) return;
    this.playStamina -= def.stamina;
    this.playMana = Math.max(0, this.playMana - def.mana);
    this.skillCds.set(def.id, def.cooldown);
    this.spawnBenderSkillFx(def);

    // Class barrier / mend
    if (def.id === "unique_barrier" || def.id.includes("barrier")) {
      this.barrierHp = Math.max(this.barrierHp, 40);
      this.playerAnimator?.playOnce(def.clips, { fit: 0.6, fade: 0.1 });
      this.emitCombat(true);
      return;
    }
    if (def.id === "class_mend" || def.id.includes("mend") || def.id.includes("heal")) {
      this.playHealth = Math.min(this.playMaxHealth, this.playHealth + 28);
      this.playerAnimator?.playOnce(def.clips, { fit: 0.55, fade: 0.1 });
      this.emitCombat(true);
      return;
    }
    if (this.heldMagic && (def.kind === "standard" || def.id.includes("bolt"))) {
      this.castSpell("fireball");
      this.emitCombat(true);
      return;
    }
    if (this.heldMagic && def.id.includes("frost")) {
      this.castSpell("blizzard");
      this.emitCombat(true);
      return;
    }
    if (this.heldMagic && def.id.includes("meteor")) {
      this.castSpell("fireball");
      this.castSpell("push");
      this.emitCombat(true);
      return;
    }

    // Melee / hybrid: boosted attack window + lunge
    if (this.playAttackT > 0 || this.playAttackCd > 0) return;
    this.playAttackT = Math.max(ATTACK_DUR, 0.35 + def.lunge * 0.15);
    this.playAttackHit = false;
    this.playAttackCd = Math.max(0.15, def.cooldown * 0.15);
    // stash mul for applyMeleeHit via heldDamage boost
    const base = this.weaponDamage();
    this.heldDamage = Math.round(base * def.dmgMul);
    const aim = this.aimForward();
    if (Math.abs(def.lunge) > 0.05) {
      const profile = comboMotionProfile(def.kind === "ultimate" ? 2 : 1);
      this.motionDash.startFromProfile(
        this.playPos,
        new THREE.Vector3(aim.x, 0, aim.z).multiplyScalar(def.lunge >= 0 ? 1 : -1),
        { ...profile, peak: profile.peak * Math.abs(def.lunge) },
        this.playAttackT,
      );
    }
    this.playerAnimator?.playOnce(def.clips, {
      fit: this.playAttackT,
      fade: 0.08,
    });
    this.wakeFoes(this.playPos.x, this.playPos.z, 16);
    if (this.coopActive) this.onCoopAction?.({ kind: "melee" });
    this.emitCombat(true);
    // restore heldDamage next frame after hit window
    setTimeout(() => {
      if (this.heldDamage === Math.round(base * def.dmgMul)) this.heldDamage = base;
    }, Math.max(200, this.playAttackT * 1000));
  }

  private tryClassAbility() {
    const def = skillBySlot(this.playerWeaponStyle(), "class");
    if (def) this.castWeaponSkill(def);
    else if (this.heldMagic) this.castSpell("push");
    else this.performAttack();
    this.emitCombat(true);
  }

  private tryUltimate() {
    const def = skillBySlot(this.playerWeaponStyle(), "ultimate");
    if (def) this.castWeaponSkill(def);
    else if (this.heldMagic) this.castSpell("fireball");
    else {
      this.comboStage = 2;
      this.performAttack();
    }
    this.emitCombat(true);
  }

  /** Combat hotbar skill 1–5 (when combat HUD mode). */
  tryWeaponSkillSlot(slot1to5: number) {
    if (this.playHudMode !== "combat") return;
    const def = skillForHotbar(this.playerWeaponStyle(), slot1to5 - 1);
    if (def) this.castWeaponSkill(def);
  }

  /** @deprecated path for old nearest-only lock; use cycleLockOn */
  private _legacyPickNearestLock() {
    let best: Foe | null = null;
    let bestDist = Infinity;
    for (const f of this.foes) {
      if (f.state === "dead") continue;
      const dx = f.holder.position.x - this.playPos.x;
      const dz = f.holder.position.z - this.playPos.z;
      const d = Math.hypot(dx, dz);
      if (d > 30) continue;
      if (
        !this.hasLineOfSight(
          this.playPos.x,
          this.playPos.z,
          f.holder.position.x,
          f.holder.position.z,
        )
      )
        continue;
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    this.lockTarget = best;
    this.emitCombat(true);
  }

  /** Shortest-arc angular lerp (handles the ±PI wrap). */
  private lerpAngle(a: number, b: number, t: number): number {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  /** Keep the locked target valid and steer the player's yaw/pitch toward it so
   *  the camera frames it and melee aim tracks it. Cleared when the foe dies or
   *  leaves range. Also steers toward god-dragon hot-zone soft focus when set. */
  private updateLockOn(dt: number) {
    // Soft-lock / RMB hard focus → god-dragon hot zone
    if (this.godDragonArena?.focusId && (this.focusStrafe || !this.lockTarget)) {
      const pts = this.godDragonArena.list.flatMap((b) => b.listFocusPoints());
      const pt = pts.find((p) => p.id === this.godDragonArena!.focusId);
      if (pt && !this.godDragonArena.list.every((b) => b.dead)) {
        const dx = pt.position.x - this.playPos.x;
        const dz = pt.position.z - this.playPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 55 && this.focusStrafe) {
          const desiredYaw = Math.atan2(-dx, -dz);
          this.playYaw = this.lerpAngle(
            this.playYaw,
            desiredYaw,
            Math.min(1, dt * 8),
          );
          const dy = pt.position.y - (this.playPos.y + PLAYER_EYE);
          const desiredPitch = Math.atan2(dy, Math.max(0.5, dist));
          this.playPitch = THREE.MathUtils.clamp(
            this.lerpAngle(this.playPitch, desiredPitch, Math.min(1, dt * 6)),
            -1.2,
            1.2,
          );
        }
        // Keep lock marker on hot zone
        if (!this.lockMarker) {
          const geo = new THREE.RingGeometry(0.6, 0.78, 32);
          const mat = new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.9,
            depthTest: false,
            side: THREE.DoubleSide,
          });
          this.lockMarker = new THREE.Mesh(geo, mat);
          this.lockMarker.rotation.x = -Math.PI / 2;
          this.lockMarker.renderOrder = 999;
          this.scene.add(this.lockMarker);
        }
        this.lockMarker.visible = true;
        this.lockMarker.position.set(pt.position.x, pt.position.y + 0.05, pt.position.z);
        if (!this.lockTarget) return;
      }
    }

    const f = this.lockTarget;
    if (!f) return;
    if (f.state === "dead" || !this.foes.includes(f)) {
      this.lockTarget = null;
      return;
    }
    const dx = f.holder.position.x - this.playPos.x;
    const dz = f.holder.position.z - this.playPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 34) {
      this.lockTarget = null;
      return;
    }
    // Always soft-aim gently; hard focus (RMB) pulls faster
    const turn = this.focusStrafe ? 10 : 8;
    const desiredYaw = Math.atan2(-dx, -dz);
    this.playYaw = this.lerpAngle(this.playYaw, desiredYaw, Math.min(1, dt * turn));
    const dy = f.holder.position.y + 1.2 - (this.playPos.y + PLAYER_EYE);
    const desiredPitch = Math.atan2(dy, Math.max(0.5, dist));
    this.playPitch = THREE.MathUtils.clamp(
      this.lerpAngle(this.playPitch, desiredPitch, Math.min(1, dt * 6)),
      -1.2,
      1.2,
    );
  }

  /** True when a living foe sits inside the melee reach + swing arc (drives the
   *  crosshair "can hit" feedback). */
  private computeAiming(): boolean {
    const fwd = this.aimForward();
    const fx = fwd.x;
    const fz = fwd.z;
    for (const f of this.foes) {
      if (f.state === "dead") continue;
      const dx = f.holder.position.x - this.playPos.x;
      const dz = f.holder.position.z - this.playPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > ATTACK_REACH + (f.isBoss ? 1.5 : 0)) continue;
      if (dist > 0.001) {
        const dot = (dx / dist) * fx + (dz / dist) * fz;
        if (dot < ATTACK_ARC) continue;
      }
      return true;
    }
    return false;
  }

  /** Position + show the lock-on ground ring under the locked target. */
  private updateLockMarker() {
    if (!this.lockTarget) {
      if (this.lockMarker) this.lockMarker.visible = false;
      return;
    }
    if (!this.lockMarker) {
      const geo = new THREE.RingGeometry(0.6, 0.78, 32);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd24a,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
        side: THREE.DoubleSide,
      });
      this.lockMarker = new THREE.Mesh(geo, mat);
      this.lockMarker.rotation.x = -Math.PI / 2;
      this.lockMarker.renderOrder = 999;
      this.scene.add(this.lockMarker);
    }
    const f = this.lockTarget;
    this.lockMarker.visible = true;
    this.lockMarker.position.set(
      f.holder.position.x,
      f.holder.position.y + 0.08,
      f.holder.position.z,
    );
  }

  private enterPlay(from: EngineMode) {
    // Snapshot the editor context so exiting Play restores exactly where the
    // player left off (camera/orbit + current selection), not a reset world.
    this.playReturnToEditor = from === "editor";
    this.playReturnOrb = {
      theta: this.orb.theta,
      phi: this.orb.phi,
      radius: this.orb.radius,
      target: this.orb.target.clone(),
    };
    this.playReturnSelection = this.playReturnToEditor ? this.selectedId : null;
    this.playDirty = false;
    this.mode = "play";
    if (this.gizmoGroup) this.gizmoGroup.visible = false;
    this.selectedId = null;
    this.refreshSelectionBox();
    this.cfg.autoRotate = false;
    this.firedTriggers.clear();
    this.insideTriggers.clear();
    this.playKeys = Object.create(null);
    // never start a Play session paused — a stale forge-bench pause from a prior
    // session must not lock the player out of input/sim.
    this.playPaused = false;
    // preload the TNT template so the first bomb throw (local or a co-op
    // relay) uses the real model instead of the fallback sphere
    if (!this.tntTmpl) {
      const tntDef = findModelDef("tnt");
      if (tntDef)
        void getTemplate(tntDef).then((t) => {
          if (!this.disposed && t) this.tntTmpl = t;
        });
    }
    // Creator: apply the scene's active movement preset (defaults when none)
    // and reset per-session reach-mission state.
    this.movement = resolveMovement(this.scene_?.custom);
    // Harvest field: seed default nodes (or authored scene.harvestables)
    this.ensureHarvestField(this.lastSeed ?? 0);
    // Production chests: if map has none, seed starter loot near spawn
    void this.ensureStarterChests();
    // Sensor/solid wrap for trees/ore/etc. after harvest field exists
    this.syncMeshWrappedColliders();
    this.reachFired.clear();
    this.reachAcc = 0;
    // rebuild beacons for all active targets (a new session refires) and show
    // them — they're Play-mode-only visuals
    this.syncReachMarkers();
    // start grounded with no canopy; a leftover open parachute must not carry over
    this.closeParachute();
    this.airborneT = 0;
    // clear transient damage/recoil accumulators so they can't leak across sessions
    this.lavaDmgAcc = 0;
    this.dungeonSpikeAcc = 0;
    this.heldRecoilT = 0;
    // no mid-sip or throw cooldown may leak across play sessions
    this.consumeT = 0;
    this.throwCd = 0;
    this.setupMovers();
    // Path movers and patrolling NPCs reposition authored nodes during play, so
    // the authored objects must be rebuilt on exit to return to their pose.
    if (this.movers.length > 0) this.playDirty = true;
    else if (this.scene_?.npcs.some((n) => n.behavior === "patrol"))
      this.playDirty = true;
    // A server-restored transform (shared persistent world) wins over the
    // scene spawn for this one entry; consumed so later entries use the spawn.
    const ov = this.pendingPlaySpawn;
    this.pendingPlaySpawn = null;
    const sp = this.scene_?.spawn;
    const cx = this.genCHUNK / 2,
      cz = this.genCHUNK / 2;
    const x = ov ? ov.x : sp ? sp.x : cx;
    const z = ov ? ov.z : sp ? sp.z : cz;
    const y = ov
      ? ov.y
      : sp
        ? sp.y
        : this.surfaceY(Math.floor(x), Math.floor(z)) + 2;
    this.playPos.set(x, y, z);
    this.playVel.set(0, 0, 0);
    this.playYaw = ov ? ov.yaw : 0;
    this.playPitch = ov ? ov.pitch : 0;
    this.playOnGround = false;
    this.ensurePlayerCct();
    this.lastPlayTime = performance.now();
    this.heldBob = 0;
    this.heldEquipT = 0;
    if (this.heldHolder) this.heldHolder.visible = true;
    // reset & build combat: entering Play heals to full and arms all foes
    this.playHealth = this.playMaxHealth;
    this.playStamina = STAMINA_MAX;
    // playAmmo is synced from the inventory via setAmmo() right after enterPlay,
    // so don't reset it here (no free full quiver on entering Play).
    this.clearBoltDrops();
    this.clearBlockItemDrops();
    this.playAttackT = 0;
    this.playAttackCd = 0;
    this.playAttackHit = false;
    this.playParryT = 0;
    this.playParryCd = 0;
    this.playDodgeT = 0;
    this.playDodgeCd = 0;
    this.playBlocking = false;
    this.weaponsSheathed = false;
    this.playHurtT = 0;
    this.playDead = false;
    this.playRespawnT = 0;
    this.combatEmitAcc = 0;
    this.playInWater = false;
    this.mountedBoat = null;
    this.boatSpeed = 0;
    this.lastPrompt = null;
    this.onPrompt?.(null);
    this.lockTarget = null;
    this.aimingFoe = false;
    this.adsActive = false;
    this.bossFightActive = false;
    this.allyFocus = -1;
    this.airJumpsLeft = MAX_AIR_JUMPS;
    this.jumpHeldPrev = false;
    this.gunChargeT = 0;
    this.gunCharging = false;
    this.clearGunChargeOrb();
    this.clearProjectiles();
    this.clearCoopProjectiles();
    this.remoteFoeStates.clear();
    // fresh magic state each Play session: full mana, no cooldowns, no lingering
    // barrier/blizzard visuals from a previous run
    this.clearSpellFx(true);
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
    this.camDistCur = this.camDist;
    if (this.heldHolder) this.heldHolder.visible = this.camView === "first";
    void loadProjectileBombTemplate();
    // Always have a playable body identity before combat bootstrap
    this.ensurePlayIdentity();
    if (this.avatarPlan) this.attachLocalVoxelBody(this.avatarPlan);
    // Await body build so we never leave Play with an empty entityGroup while
    // pointer-lock errors steal the console. Failures are handled inside.
    void this.bootstrapPlayCombat().then(() => {
      if (this.disposed || this.mode !== "play") return;
      this.camView = "third";
      if (this.heldHolder) this.heldHolder.visible = false;
      if (this.playerAvatar) this.playerAvatar.visible = true;
      const n = this.entityGroup?.children.length ?? 0;
      console.info(
        `[enterPlay] bodies entityGroup=${n} player=${!!this.playerAvatar} foes=${this.foes.length} allies=${this.allies.length}`,
      );
    });
    // Danger Room: MM combat + optional god-aspect / Namma bosses from URL
    this.setupDangerRoomPlay();
    // Default third-person so the player body is visible (V toggles FPS)
    this.camView = "third";
    if (this.heldHolder) this.heldHolder.visible = false;
    if (this.playerAvatar) this.playerAvatar.visible = true;
    // entering Play is a user gesture — create/resume the audio context now so
    // the first trap/hit SFX can actually sound (autoplay policy).
    this.ensureAudio();
    // Pointer lock often rejects (iframe / no user gesture / wrong document).
    // NEVER leave that as Uncaught (in promise) — it is not a character bug.
    this.safeRequestPointerLock();
    if (this.onModeChange) this.onModeChange("play");
    this.emitCombat(true);
  }

  /** requestPointerLock returns a Promise in Chromium — always catch rejects. */
  private safeRequestPointerLock() {
    try {
      const el = this.canvas as HTMLCanvasElement & {
        requestPointerLock?: (opts?: unknown) => Promise<void> | void;
      };
      const ret = el.requestPointerLock?.();
      if (ret != null && typeof (ret as Promise<void>).then === "function") {
        (ret as Promise<void>).catch(() => {
          /* WrongDocumentError / security — play continues without lock */
        });
      }
    } catch {
      /* ignore */
    }
  }

  /**
   * Danger Room / god-dragon arena from URL:
   *   #/play?boss=usurper|nightmare|soul_eater|boar|terror_bringer|namma|all
   *   #/play?danger=1  (MM combat without forced boss spawn)
   */
  private setupDangerRoomPlay(): void {
    this.teardownDangerRoomPlay();
    const { boss, danger } = parseDangerRoomQuery();
    this.dangerRoomEnabled = danger;
    this.comboStage = 0;
    this.motionDash.cancel();
    if (!boss) return;
    const aspects: BossAspectId[] =
      boss === "all"
        ? [
            "usurper",
            "nightmare",
            "soul_eater",
            "boar",
            "terror_bringer",
            "namma",
          ]
        : [boss];
    // Prefer authored map.boss / roost center (dragon islands) over player feet
    let roost = this.playPos.clone();
    const mapBoss =
      this.scene_?.map?.kind === "arena" ? this.scene_.map.boss : null;
    if (mapBoss) {
      const gy =
        this.scene_.map?.kind === "arena"
          ? this.scene_.map.ground + 1
          : this.playPos.y;
      roost.set(mapBoss.x, gy + 2, mapBoss.z);
    }
    this.godDragonArena = new GodDragonArena(this.scene);
    this.godDragonArena.spawn(aspects, roost);
    this.bossFightActive = true;
    this.dangerRoomEnabled = true;
    console.info(
      `[DangerRoom] Roost fight: ${aspects.join(", ")} @ (${roost.x.toFixed(0)},${roost.z.toFixed(0)}) — LMB MM · R hot zones`,
    );
  }

  private teardownDangerRoomPlay(): void {
    this.godDragonArena?.clear();
    this.godDragonArena = null;
    this.dangerRoomEnabled = false;
    this.motionDash.cancel();
    this.comboStage = 0;
  }

  private exitPlay(to: "editor" | "view") {
    this.dropPlayerCct();
    this.mode = to;
    if (this.heldHolder) this.heldHolder.visible = false;
    if (document.pointerLockElement === this.canvas)
      document.exitPointerLock?.();
    this.movers = [];
    this.firedTriggers.clear();
    this.insideTriggers.clear();
    // clear any forge-bench pause so it can't latch across Play sessions
    this.playPaused = false;
    this.closeParachute();
    this.airborneT = 0;
    this.mountedBoat = null;
    this.boatSpeed = 0;
    this.playInWater = false;
    this.lastPrompt = null;
    this.onPrompt?.(null);
    this.lockTarget = null;
    this.aimingFoe = false;
    this.adsActive = false;
    this.clearProjectiles();
    this.clearCoopProjectiles();
    this.remoteFoeStates.clear();
    this.clearBoltDrops();
    this.clearSpellFx(true);
    this.clearTraps();
    this.clearFx();
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
    if (this.lockMarker) this.lockMarker.visible = false;
    // reach beacons are Play-mode visuals — hide (not dispose) so re-entering
    // Play shows them again without a rebuild
    for (const m of this.reachMarkers.values()) m.group.visible = false;
    this.clearPlayerAvatar();
    this.clearFoes();
    this.clearAllies();
    this.teardownDangerRoomPlay();
    // Only rebuild authored objects if Play actually moved or spawned them.
    // When nothing changed this skip keeps the editor/play loop instant.
    if (this.playDirty) void this.respawnAuthored();
    this.playDirty = false;
    // Restore the editor orbit camera the player left on (Play moves the camera
    // imperatively without touching the orbit, so this returns them to it).
    if (this.playReturnOrb) {
      this.orb.theta = this.playReturnOrb.theta;
      this.orb.phi = this.playReturnOrb.phi;
      this.orb.radius = this.playReturnOrb.radius;
      this.orb.target.copy(this.playReturnOrb.target);
      this.playReturnOrb = null;
    }
    // Restore the selection from before Play (only when returning to the editor).
    this.selectedId =
      to === "editor" && this.playReturnToEditor
        ? this.playReturnSelection
        : null;
    this.playReturnSelection = null;
    this.playReturnToEditor = false;
    if (this.gizmoGroup) this.gizmoGroup.visible = to === "editor";
    this.refreshSelectionBox();
    if (this.onModeChange) this.onModeChange(to);
    // Re-emit the selection so the editor inspector reopens on the same object.
    if (to === "editor" && this.onSelect)
      this.onSelect(this.findObject(this.selectedId));
  }

  /* ---------- keybindings ---------- */
  // token → actions reverse map for the current bindings (rebuilt on setBindings).
  private buildActionByToken(b: Bindings): Map<string, GameAction[]> {
    const m = new Map<string, GameAction[]>();
    for (const a of GAME_ACTIONS) {
      const t = b[a];
      const list = m.get(t);
      if (list) list.push(a);
      else m.set(t, [a]);
    }
    return m;
  }
  /** Replace the Play-mode control scheme (called by React when the save's
   *  keybindings change). Held-key state is left as-is; the new map takes effect
   *  on the next input event / polled frame. */
  setBindings(next: Bindings) {
    this.bindings = { ...next };
    this.actionByToken = this.buildActionByToken(this.bindings);
  }
  /** Is the key currently bound to `action` being held? (polled movement.) */
  private held(action: GameAction): boolean {
    return !!this.playKeys[this.bindings[action]];
  }
  // The primary attack input (LMB by default): deploy a held trap, place a held
  // block, throw/consume, fire a ranged weapon / while aiming, otherwise melee.
  // Gun: press starts charge (tap releases seeker; full 1s charge → beam).
  private doAttackInput() {
    if (this.heldTrap && this.heldTrapCount > 0) this.placeHeldTrap();
    else if (this.heldPlaceType && this.heldPlaceCount > 0) this.tryPlaceHeldBlock();
    else if (this.heldThrow) this.throwHeldItem();
    else if (this.heldConsume) this.consumeHeldItem();
    else if (this.heldGun) this.beginGunCharge();
    else if (this.heldRanged || this.adsActive) this.fireProjectile();
    else this.performAttack();
  }
  // Edge-triggered (press) dispatch for a bound action. Movement/sprint/jump/sink
  // and hotbar actions are NOT handled here — movement is polled each frame and
  // hotbar selection is handled in React.
  private firePress(action: GameAction) {
    switch (action) {
      case "interact":
        this.interact();
        break;
      case "leaveDungeon":
        this.tryLeaveDungeon();
        break;
      case "camera":
        this.toggleCamView();
        break;
      case "parachute":
        this.toggleParachute();
        break;
      case "block":
        // Hold starts guard (polled via held("block") in damage path)
        this.playBlocking = true;
        break;
      case "parry":
        if (!this.playDead && !this.mountedBoat) this.tryParry();
        break;
      case "dodge":
        if (!this.playDead && !this.mountedBoat) this.tryDodge();
        break;
      case "roll":
        if (!this.playDead && !this.mountedBoat) this.tryRoll();
        break;
      case "classAbility":
        if (!this.playDead) this.tryClassAbility();
        break;
      case "ultimate":
        if (!this.playDead) this.tryUltimate();
        break;
      case "sheath":
        this.weaponsSheathed = !this.weaponsSheathed;
        if (this.heldHolder) this.heldHolder.visible = !this.weaponsSheathed && this.camView === "first";
        this.emitCombat(true);
        break;
      case "lockon":
        if (!this.playDead && !this.mountedBoat) this.cycleLockOn(1);
        break;
      case "lockonPrev":
        if (!this.playDead && !this.mountedBoat) this.cycleLockOn(-1);
        break;
      case "allyTarget":
        this.cycleAllyFocus();
        break;
      case "weaponSwap":
        // Tap Q handled specially; edge fire only if not modeHold
        break;
      case "modeHold":
        // Hold Q handled specially
        break;
      case "aim":
        if (this.pointerLocked && !this.playDead) {
          if (this.playHudMode === "harvest" && this.tryHarvestContextMenu()) {
            break;
          }
          this.rmbDownAt = performance.now();
          this.rmbMoved = false;
          this.adsActive = true;
        }
        break;
      case "attack":
        if (this.pointerLocked && !this.playDead && !this.weaponsSheathed) this.doAttackInput();
        break;
      case "spellFireball":
        this.castSpell("fireball");
        break;
      case "spellBlizzard":
        this.castSpell("blizzard");
        break;
      case "spellHeal":
        this.castSpell("heal");
        break;
      case "spellBarrier":
        this.castSpell("barrier");
        break;
      case "spellPush":
        this.castSpell("push");
        break;
      case "ally1":
        this.commandAlly(0);
        break;
      case "ally2":
        this.commandAlly(1);
        break;
      case "ally3":
        this.commandAlly(2);
        break;
      default:
        break;
    }
  }
  // Release dispatch — press-and-hold actions (aim, gun charge, block).
  private fireRelease(action: GameAction) {
    if (action === "block") {
      this.playBlocking = false;
    }
    if (action === "aim") {
      this.adsActive = false;
      // Short RMB click toggles hard focus / soft-lock aim (cast direction, ADS, melee steer)
      const heldMs = performance.now() - this.rmbDownAt;
      if (
        this.mode === "play" &&
        !this.playDead &&
        this.playHudMode === "combat" &&
        heldMs > 0 &&
        heldMs < 220 &&
        !this.rmbMoved
      ) {
        this.focusStrafe = !this.focusStrafe;
        if (this.focusStrafe && !this.lockTarget) {
          this.cycleLockOn(1);
        }
        this.emitCombat(true);
      }
    }
    if (action === "attack" && this.heldGun) this.releaseGunCharge();
  }

  /** React sets Harvest / Combat HUD mode so RMB routing stays correct. */
  setPlayHudMode(mode: "harvest" | "combat") {
    if (mode !== "harvest" && mode !== "combat") return;
    this.playHudMode = mode;
    if (mode === "combat") {
      this.onInteractMenu?.(null);
      this.harvestLockId = null;
      this.harvestHoverId = null;
    }
    // Keep React HUD + combat snapshot in lockstep (Hold-Q radial / mode chips)
    this.onPlayHudModeChange?.(mode);
    try {
      this.emitCombat(true);
    } catch {
      /* combat listeners optional during boot */
    }
  }

  /**
   * PlayModeHud Auto Harvest ability — when on (Harvest HUD mode), engine
   * swings at nearest harvest nodes / mineable blocks without LMB.
   */
  setPlayerAutoHarvest(on: boolean): void {
    this.playerAutoHarvest = !!on;
    if (!on) this.autoHarvestCd = 0;
  }

  isPlayerAutoHarvest(): boolean {
    return this.playerAutoHarvest;
  }

  /**
   * Deployable chest registration — props, rafts, starter spawns, Forge maps.
   * E / open_chest use the same list. Returns false if holder already registered.
   */
  registerChest(
    holder: THREE.Object3D,
    opts?: {
      dungeon?: boolean;
      mixer?: THREE.AnimationMixer | null;
      open?: THREE.AnimationAction | null;
    },
  ): boolean {
    if (!holder) return false;
    if (this.chests.some((c) => c.holder === holder)) return false;
    this.chests.push({
      holder,
      dungeon: !!opts?.dungeon,
      opened: false,
      mixer: opts?.mixer ?? null,
      open: opts?.open ?? null,
    });
    return true;
  }

  /** Unopened chest count (deploy / smoke). */
  getOpenableChestCount(): number {
    return this.chests.filter((c) => !c.opened && c.holder.visible).length;
  }

  /**
   * Harvest-mode RMB: raycast interactables (chest, boat, harvest, forge, …)
   * and open the context dropdown. Returns true if a menu was opened.
   */
  tryHarvestContextMenu(): boolean {
    if (this.mode !== "play" || this.playDead || this.playPaused) return false;
    const target = this.pickInteractTarget();
    if (!target) {
      this.onInteractMenu?.(null);
      return false;
    }
    const actions = actionsForTarget(target);
    // Project target to screen for menu placement (center reticle slightly offset)
    const rect = this.canvas.getBoundingClientRect();
    const screen = {
      x: rect.left + rect.width * 0.55,
      y: rect.top + rect.height * 0.42,
    };
    const menu: InteractMenuPayload = {
      target,
      actions,
      screen,
      at: performance.now(),
    };
    this.onInteractMenu?.(menu);
    this.setPlayPaused(true);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    return true;
  }

  /** Resolve interactable under aim (forward ray + nearby authored props). */
  private pickInteractTarget(): InteractTarget | null {
    const origin = this.playPos.clone();
    origin.y += 1.45;
    const dir = new THREE.Vector3(0, 0, -1)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), this.playPitch)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.playYaw)
      .normalize();
    const reach = 4.2;
    const candidates: { t: InteractTarget; score: number }[] = [];

    // Authored props (chests, forges, boats, buildings)
    if (this.authoredGroup) {
      this.authoredGroup.traverse((o) => {
        if (!o.userData?.editorId || o.userData.kind !== "prop") return;
        const key = String(o.userData.propKey ?? "");
        if (!key) return;
        const wp = new THREE.Vector3();
        o.getWorldPosition(wp);
        const to = wp.clone().sub(origin);
        const dist = to.length();
        if (dist > reach + 1.5) return;
        to.normalize();
        const dot = to.dot(dir);
        if (dot < 0.35 && dist > 1.8) return;
        const kind = kindFromPropModel(key);
        candidates.push({
          score: dist - dot * 2,
          t: {
            kind,
            id: String(o.userData.editorId),
            label: labelForTarget(kind, key),
            pos: { x: wp.x, y: wp.y, z: wp.z },
            modelKey: key,
            deckId: kind === "raft" || kind === "boat" ? `deck_${o.userData.editorId}` : undefined,
          },
        });
      });
    }

    // Harvest nodes
    for (const inst of this.harvestWorld.alive()) {
      const p = inst.pos;
      const to = new THREE.Vector3(p.x - origin.x, p.y + 0.5 - origin.y, p.z - origin.z);
      const dist = to.length();
      if (dist > reach + 1) continue;
      to.normalize();
      const dot = to.dot(dir);
      if (dot < 0.3 && dist > 2) continue;
      const def = getHarvestDef(inst.defId);
      candidates.push({
        score: dist - dot * 2,
        t: {
          kind: "harvest",
          id: inst.instanceId,
          label: def?.name ?? "Harvestable",
          pos: { x: p.x, y: p.y, z: p.z },
          defId: inst.defId,
          profession: def?.profession,
        },
      });
    }

    // Nearest ally unit (auto-order target)
    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i]!;
      const h = a.holder;
      if (!h?.visible) continue;
      const wp = h.position;
      const dist = Math.hypot(wp.x - origin.x, wp.z - origin.z);
      if (dist > reach + 0.5) continue;
      candidates.push({
        score: dist,
        t: {
          kind: "unit",
          id: allyUnitId(i, a.name),
          label: a.name || "Unit",
          pos: { x: wp.x, y: wp.y, z: wp.z },
        },
      });
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => a.score - b.score);
    return candidates[0]!.t;
  }

  /**
   * Execute a context-menu action from React.
   * Returns a short toast string or null.
   */
  runInteractAction(
    actionId: string,
    target: InteractTarget,
  ): string | null {
    this.onInteractMenu?.(null);
    this.setPlayPaused(false);

    switch (actionId) {
      case "open_chest": {
        const chest = this.chests.find((c) => {
          const wp = new THREE.Vector3();
          c.holder.getWorldPosition(wp);
          return Math.hypot(wp.x - target.pos.x, wp.z - target.pos.z) < 2.5;
        });
        if (chest && !chest.opened) {
          this.openChest(chest);
          return "Opened chest";
        }
        return "No chest to open";
      }
      case "open_forge":
        this.openForge();
        return "Forge open";
      case "board":
        this.toggleBoat();
        return this.mountedBoat ? "Boarded — WASD to sail" : "No craft nearby";
      case "dismount":
        this.dismountBoat();
        return "Dismounted";
      case "harvest_now":
        this.tryHarvestNodeSwing();
        return "Harvest swing";
      case "view_inventory":
      case "inspect":
        return `${target.label} · ${target.kind}${target.defId ? ` (${target.defId})` : ""}`;
      case "view_deck": {
        const deck = this.ensureDeckForTarget(target);
        return `${deck.label}: ${deck.storage.length}/${deck.capacity} slots`;
      }
      case "build_chest_on_deck": {
        const deck = this.ensureDeckForTarget(target);
        const next = buildChestOnDeck(deck);
        if (!next) return "Deck full";
        this.decks.set(deck.id, next);
        return "Chest built on deck";
      }
      case "place_on_deck": {
        const deck = this.ensureDeckForTarget(target);
        const held = this.heldKey;
        if (!held) return "Nothing held to place";
        const next = placeOnDeck(deck, {
          itemId: held,
          name: held,
          emoji: "📦",
          count: 1,
          model: held,
        });
        if (!next) return "Deck full";
        this.decks.set(deck.id, next);
        return `Placed ${held} on deck`;
      }
      case "move_item": {
        // Minimal production path: held stack → deck storage when targeting deck/raft/boat
        const deck = this.ensureDeckForTarget(target);
        const held = this.heldKey;
        if (!held) return "Nothing held to move";
        const next = placeOnDeck(deck, {
          itemId: held,
          name: held,
          emoji: "📦",
          count: 1,
          model: held,
        });
        if (!next) return "Destination full";
        this.decks.set(deck.id, next);
        return `Moved ${held} → deck (${next.storage.length}/${next.capacity})`;
      }
      case "upgrade_raft":
        this.openForge();
        return "Craft raft upgrades at the forge (QuickCraft)";
      case "start_job_lumber":
      case "start_job_ore":
      case "start_job_mystic":
      case "start_job_cooking":
      case "start_job_crafting": {
        const family = jobFamilyFromAction(actionId);
        if (!family) return null;
        const def = getJobDef(family);
        const job = startJob(family, target.id, performance.now());
        if (!job || !def) return "Cannot start job";
        this.workbenchJobs.push(job);
        // workbench hand anim
        if (this.playerAnimator) {
          const intent = seatAnimIntent(target.modelKey ?? "forge", {
            working: true,
          });
          try {
            this.playerAnimator.playOnce?.(intent.clips, {
              fade: 0.1,
              timeScale: 1,
            });
          } catch {
            /* optional */
          }
        }
        return `${def.emoji} ${def.name} started (${def.durationSec}s)`;
      }
      case "assign_auto_harvest": {
        const units = this.allies.map((a, i) => ({
          id: allyUnitId(i, a.name),
          x: a.holder.position.x,
          z: a.holder.position.z,
        }));
        const uid =
          target.kind === "unit"
            ? target.id
            : pickNearestUnit(units, target.pos.x, target.pos.z);
        if (!uid) return "No unit nearby";
        orderAutoHarvest(uid, target.pos, target.id, target.defId);
        return `Unit ${uid} → auto-harvest`;
      }
      case "assign_auto_profession": {
        const units = this.allies.map((a, i) => ({
          id: allyUnitId(i, a.name),
          x: a.holder.position.x,
          z: a.holder.position.z,
        }));
        const uid =
          target.kind === "unit"
            ? target.id
            : pickNearestUnit(units, target.pos.x, target.pos.z);
        if (!uid) return "No unit nearby";
        const fam = jobFamilyFromAction("start_job_crafting") ?? "crafting";
        orderAutoProfession(uid, target.pos, fam, target.id);
        return `Unit ${uid} → auto-profession at station`;
      }
      default:
        return null;
    }
  }

  private ensureDeckForTarget(target: InteractTarget): DeckSurface {
    const id = target.deckId ?? `deck_${target.id}`;
    let deck = this.decks.get(id);
    if (!deck) {
      deck = deckForWatercraft(target.id, target.pos, `${target.label} deck`);
      this.decks.set(id, deck);
    }
    return deck;
  }

  private tickWorkbenchJobs(now: number) {
    if (!this.workbenchJobs.length) return;
    const { running, completed } = tickJobs(this.workbenchJobs, now);
    this.workbenchJobs = running;
    for (const job of completed) {
      const def = getJobDef(job.family);
      if (def) this.onWorkbenchJobDone?.(job, def.output);
    }
  }

  /* ---------- play update ---------- */
  private onKeyDown = (e: KeyboardEvent) => {
    if (this.mode !== "play" || this.playPaused) return;
    const token = e.key.toLowerCase();
    const now = performance.now();

    // Tab family — always prevent default in play
    if (e.key === "Tab") {
      e.preventDefault();
      if (e.repeat) return;
      if (e.shiftKey) this.cycleAllyFocus();
      else if (e.ctrlKey || e.metaKey) this.cycleLockOn(-1);
      else this.cycleLockOn(1);
      return;
    }

    // Q hold = mode radial (top combat / bottom harvest), tap = weapon swap
    if (token === "q" && !e.repeat) {
      e.preventDefault();
      this.qDownAt = now;
      this.playKeys[token] = true;
      if (this.qHoldTimer) clearTimeout(this.qHoldTimer);
      this.qHoldTimer = setTimeout(() => {
        this.modeRadialOpen = true;
        this.modeRadialHover =
          this.playHudMode === "combat" ? "combat" : "harvest";
        this.onModeRadial?.({
          open: true,
          hover: this.modeRadialHover,
        });
        this.qHoldTimer = null;
      }, VoxelEngine.Q_HOLD_MS);
      return;
    }

    // Radial open: W/↑ combat (top), S/↓ harvest (bottom)
    if (this.modeRadialOpen && !e.repeat) {
      if (token === "w" || token === "arrowup" || token === "1") {
        this.modeRadialHover = "combat";
        this.onModeRadial?.({ open: true, hover: "combat" });
        e.preventDefault();
        return;
      }
      if (token === "s" || token === "arrowdown" || token === "2") {
        this.modeRadialHover = "harvest";
        this.onModeRadial?.({ open: true, hover: "harvest" });
        e.preventDefault();
        return;
      }
    }

    // Double-tap A/D → dodge left/right
    if ((token === "a" || token === "d") && !e.repeat) {
      const last = this.lastMoveTap.get(token) || 0;
      if (now - last < 260 && !this.playDead) {
        this.tryDodge();
        // force dodge direction
        const right = new THREE.Vector3(Math.cos(this.playYaw), 0, -Math.sin(this.playYaw));
        this.playDodgeDir.copy(token === "a" ? right.clone().multiplyScalar(-1) : right);
      }
      this.lastMoveTap.set(token, now);
    }

    const actions = this.actionByToken.get(token);
    if (actions && actions.length) e.preventDefault();
    this.playKeys[token] = true;
    if (e.repeat) return;
    // Skip modeHold/weaponSwap generic fire — handled by Q path
    if (actions) {
      for (const a of actions) {
        if (a === "modeHold" || a === "weaponSwap") continue;
        this.firePress(a);
      }
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    const token = e.key.toLowerCase();
    this.playKeys[token] = false;

    if (token === "q") {
      if (this.qHoldTimer) {
        clearTimeout(this.qHoldTimer);
        this.qHoldTimer = null;
        // Tap Q → swap held hotbar tool / weapon
        this.quickSwapHotbarWeapon();
      } else if (this.modeRadialOpen) {
        // Hold release → confirm hovered half of radial
        const pick = this.modeRadialHover ?? this.playHudMode;
        this.modeRadialOpen = false;
        this.setPlayHudMode(pick);
        this.onPlayHudModeChange?.(pick);
        this.onModeRadial?.({
          open: false,
          hover: pick,
          confirmed: pick,
        });
        this.modeRadialHover = null;
      }
      this.qDownAt = 0;
    }

    const actions = this.actionByToken.get(token);
    if (actions) for (const a of actions) this.fireRelease(a);
  };

  /** React mirrors the selected hotbar index so Tap-Q can cycle from it. */
  setHeldSlot(slot: number) {
    this.heldSlot = Math.max(0, Math.min(8, Math.floor(slot)));
  }

  /** Tap Q — cycle combat-relevant hotbar (weapon/tool swap among slots 0–4). */
  private quickSwapHotbarWeapon() {
    if (this.mode !== "play" || this.playDead) return;
    const start = this.heldSlot;
    // Cycle within first 5 combat/tool slots, wrapping
    const next = (start + 1) % 5;
    this.heldSlot = next;
    this.onHotbarSwap?.(next);
    this.emitCombat(true);
  }
  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private updatePlay(now: number) {
    const dt = Math.min(0.05, (now - this.lastPlayTime) / 1000);
    this.lastPlayTime = now;
    // a blocking UI (forge bench) is open — freeze the sim/input but keep
    // rendering the frozen frame behind the modal.
    if (this.playPaused) return;
    // Danger-room MM owns XZ during lunge (peak → rebound settle)
    const dashing = this.motionDash.apply(this.playPos, dt);
    if (this.motionDash.consumeImpact()) {
      // Impact frame: re-check melee (hot-zone mult) if swing already open
      if (this.playAttackT > 0 && !this.playAttackHit) {
        this.playAttackHit = true;
        this.applyMeleeHit();
      }
    }
    const speed = this.held("sprint")
      ? this.movement.sprintSpeed
      : this.movement.walkSpeed;
    const fwd = this._sFwd.set(-Math.sin(this.playYaw), 0, -Math.cos(this.playYaw));
    const right = this._sRight.set(Math.cos(this.playYaw), 0, -Math.sin(this.playYaw));
    const move = this._sMove.set(0, 0, 0);
    if (!dashing) {
      if (this.held("moveForward")) move.add(fwd);
      if (this.held("moveBack")) move.sub(fwd);
      if (this.held("moveRight")) move.add(right);
      if (this.held("moveLeft")) move.sub(right);
      if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);
    }
    // God-aspect arena AI — player takes contact; allies soak splash by proximity
    if (this.godDragonArena && !this.playDead) {
      const dmg = this.godDragonArena.update(dt, this.playPos);
      if (dmg > 0) {
        this.damagePlayer(dmg);
        // Splash: crew near the player or under the dragon also get hit
        // (tanks can block/taunt-soak; others dodge)
        for (const a of this.allies) {
          if (a.state === "dead") continue;
          const dPlayer = Math.hypot(
            a.holder.position.x - this.playPos.x,
            a.holder.position.z - this.playPos.z,
          );
          const nearDragon = this.nearestGodDragonTo(
            a.holder.position.x,
            a.holder.position.z,
          );
          if (dPlayer < 10 || (nearDragon && nearDragon.dist < 14)) {
            // Prefer damage on tank first — non-tanks take less splash
            const share = a.taunts ? dmg * 0.85 : dmg * 0.45;
            this.damageAlly(a, Math.max(1, Math.ceil(share)));
          }
        }
      }
    }
    // tick combat timers / stamina / death-respawn first so the rest of the
    // frame (movement override, foe AI) sees fresh state
    this.tickCombat(dt);
    // Harvest regrow / wash-up / animal soft-respawn (~4 Hz is enough)
    this.harvestTickAcc += dt;
    if (this.harvestTickAcc >= 0.25) {
      const hdt = this.harvestTickAcc;
      this.harvestTickAcc = 0;
      this.harvestWorld.update(hdt, {
        worldSeed: this.lastSeed,
        enableWashUp: true,
      });
    }
    // Player Auto Harvest (HUD toggle → engine, not React-only)
    this.tickPlayerAutoHarvest(dt);
    this.tickHarvestActor(dt);
    // dungeon spike traps: damage the player standing on a spike cell, on the
    // same 0.5s DoT cadence as lava (mirrors lavaDmgAcc).
    if (this.dungeonActive && this.dungeonSpikes.length && !this.playDead) {
      let onSpike = 0;
      for (const s of this.dungeonSpikes) {
        const dx = this.playPos.x - s.x;
        const dz = this.playPos.z - s.z;
        if (
          dx * dx + dz * dz <= s.radius * s.radius &&
          Math.abs(this.playPos.y - s.y) < 2.5
        ) {
          onSpike = Math.max(onSpike, s.damage);
        }
      }
      if (onSpike > 0) {
        this.dungeonSpikeAcc += dt;
        if (this.dungeonSpikeAcc >= 0.5) {
          this.dungeonSpikeAcc = 0;
          this.damagePlayer(onSpike);
        }
      } else {
        this.dungeonSpikeAcc = 0;
      }
    }
    // reach-mission targets: throttled proximity check. Runs before the boat
    // early-return so sailing into a target still counts (boating invariant).
    if (this.reachTargets.length && !this.playDead) {
      this.reachAcc += dt;
      if (this.reachAcc >= 0.25) {
        this.reachAcc = 0;
        for (const t of this.reachTargets) {
          if (this.reachFired.has(t.id)) continue;
          const dx = this.playPos.x - t.x;
          const dz = this.playPos.z - t.z;
          const dy = Math.abs(this.playPos.y - t.y);
          if (
            dx * dx + dz * dz <= t.radius * t.radius &&
            dy <= Math.max(6, t.radius)
          ) {
            this.reachFired.add(t.id);
            this.removeReachMarker(t.id);
            this.onReachTarget?.(t.id);
          }
        }
      }
    }
    // driving a boat takes over the whole movement model (throttle/turn on the
    // water plane); skip the on-foot walking/gravity path entirely.
    if (this.mountedBoat) {
      // C (sink) dismounts so E can fire the deck cannon
      if (this.held("sink")) this.dismountBoat();
      else this.updateBoat(dt, now);
      this.updateCannons(dt);
      this.updateEnemyWatercraft(dt, now);
      this.cannonVfx?.update(dt);
      this.oceanPolish?.update(dt);
      this.tickWorkbenchJobs(now);
      return;
    }
    this.tickWorkbenchJobs(now);
    if (this.playDodgeT > 0) {
      // roll: ignore steering input, slide along the locked roll direction
      this.playVel.x = this.playDodgeDir.x * DODGE_SPEED;
      this.playVel.z = this.playDodgeDir.z * DODGE_SPEED;
    } else if (this.playDead) {
      this.playVel.x = 0;
      this.playVel.z = 0;
    } else if (this.parachuteOpen) {
      // gliding: drift forward along the look heading + steer with WASD, capped
      const drift = this.movement.parachuteDrift;
      let gx = -Math.sin(this.playYaw) * drift + move.x * 0.85;
      let gz = -Math.cos(this.playYaw) * drift + move.z * 0.85;
      const gl = Math.hypot(gx, gz);
      if (gl > PARACHUTE_GLIDE_MAX) {
        gx = (gx / gl) * PARACHUTE_GLIDE_MAX;
        gz = (gz / gl) * PARACHUTE_GLIDE_MAX;
      }
      this.playVel.x = gx;
      this.playVel.z = gz;
    } else {
      // Accel toward desired XZ (was a snap). ~0.2 s to full walk.
      const k = Math.min(1, dt * 10);
      this.playVel.x += (move.x - this.playVel.x) * k;
      this.playVel.z += (move.z - this.playVel.z) * k;
    }
    // water physics: a column is water where the terrain there sits below the
    // water level; the player is submerged when their feet drop below it. In
    // water we swap hard gravity for buoyancy + drag and let Space swim up.
    const groundY = this.surfaceY(
      Math.floor(this.playPos.x),
      Math.floor(this.playPos.z),
    );
    const waterHere = this.cfg.showWater && groundY < this.waterLevel;
    const inSeaWater = waterHere && this.playPos.y < this.waterLevel + 0.4;
    // lava (underground): sample the cells around the player's feet/knees and,
    // if molten, find the top of the lava column so the player floats to it.
    const lx = Math.floor(this.playPos.x);
    const lz = Math.floor(this.playPos.z);
    const isLava = (yy: number) =>
      !!this.getBlockFn && this.getBlockFn(lx, yy, lz) === "lava";
    const feetY = Math.floor(this.playPos.y);
    const inLava = isLava(feetY) || isLava(feetY + 1);
    let lavaTop = -Infinity;
    if (inLava) {
      lavaTop = feetY + 1;
      for (let yy = feetY; yy <= feetY + 5 && isLava(yy); yy++) lavaTop = yy + 1;
    }
    this.playInWater = inSeaWater || inLava;
    if (this.playInWater) {
      // fluid swimming: slow horizontal drag + buoyancy toward the fluid surface.
      // Space swims up, C swims down (works in both water and lava).
      this.playVel.x *= 0.6;
      this.playVel.z *= 0.6;
      const surf = inLava ? lavaTop : this.waterLevel;
      const depth = surf - this.playPos.y; // >0 below the surface
      this.playVel.y += Math.min(Math.max(depth, 0), 2) * 9 * dt; // buoyant lift
      this.playVel.y -= 5 * dt; // mild residual gravity
      this.playVel.y *= 0.82; // vertical fluid drag
      const swim = this.movement.swimSpeed;
      if (!this.playDead && this.held("jump")) this.playVel.y = swim; // swim up
      else if (!this.playDead && this.held("sink"))
        this.playVel.y = -swim; // swim down
      const swimCap = Math.max(5, swim + 0.5);
      this.playVel.y = Math.max(-swimCap, Math.min(swimCap, this.playVel.y));
      this.jumpHeldPrev = !this.playDead && this.held("jump");
      this.airJumpsLeft = MAX_AIR_JUMPS; // leave water ready for a jump
      this.playerAnimator?.setBase(["Swim", "Walk", "Idle"]);
      // lava burns the player while submerged
      if (inLava && !this.playDead) {
        this.lavaDmgAcc += dt;
        if (this.lavaDmgAcc >= 0.5) {
          this.lavaDmgAcc = 0;
          this.damagePlayer(6);
        }
      } else {
        this.lavaDmgAcc = 0;
      }
    } else {
      this.lavaDmgAcc = 0;
      if (this.parachuteOpen) {
        // open canopy: ease the descent toward a gentle terminal rate (catches a
        // fast free-fall with a soft "whump" instead of a hard clamp)
        this.playVel.y +=
          (-this.movement.parachuteFall - this.playVel.y) *
          Math.min(1, dt * 2.2);
      } else {
        const jumpHeld = !this.playDead && this.held("jump");
        const jumpEdge = jumpHeld && !this.jumpHeldPrev;
        const cctOnFoot =
          !!this.worldPhysics?.getPlayerController(PLAYER_CCT_ID) ||
          !!this.worldPhysics;
        if (cctOnFoot && !this.playInWater) {
          // Rapier CCT owns gravity + grounded jump. Air-jump writes verticalVel.
          if (jumpEdge) {
            if (this.playOnGround) {
              this.airJumpsLeft = MAX_AIR_JUMPS;
              this.playerAnimator?.playOnce(["Jump", "Dodge"], {
                fit: 0.45,
                fade: 0.06,
              });
            } else if (canAirJump(this.airJumpsLeft, false)) {
              const h = this.worldPhysics?.getPlayerController(PLAYER_CCT_ID);
              if (h) h.verticalVel = this.movement.jumpPower * 0.92;
              else this.playVel.y = this.movement.jumpPower * 0.92;
              this.airJumpsLeft -= 1;
              this.playerAnimator?.playOnce(["Jump", "Dodge", "Kick"], {
                fit: 0.4,
                fade: 0.05,
              });
            } else if (this.tryClimb(dt)) {
              /* wall climb consumes the jump press */
            }
          } else if (jumpHeld && this.tryClimb(dt)) {
            /* climbing while holding jump against a face */
          }
          this.jumpHeldPrev = jumpHeld;
          this.updateLocomotionAssist(dt);
          const usedCct = this.stepPlayerCct(
            dt,
            jumpEdge && this.playOnGround,
          );
          if (!usedCct) {
            if (this.climbLatchT <= 0) {
              this.playVel.y -= this.movement.gravity * dt;
            }
            this.movePlayer(this.playVel.x * dt, 0, 0);
            this.movePlayer(0, 0, this.playVel.z * dt);
            this.playOnGround = false;
            this.movePlayer(0, this.playVel.y * dt, 0);
          }
        } else {
          this.playVel.y -= this.movement.gravity * dt;
          if (jumpEdge) {
            if (this.playOnGround) {
              this.playVel.y = this.movement.jumpPower;
              this.playOnGround = false;
              this.airJumpsLeft = MAX_AIR_JUMPS;
              this.playerAnimator?.playOnce(["Jump", "Dodge"], {
                fit: 0.45,
                fade: 0.06,
              });
            } else if (canAirJump(this.airJumpsLeft, false)) {
              this.playVel.y = this.movement.jumpPower * 0.92;
              this.airJumpsLeft -= 1;
              this.playerAnimator?.playOnce(["Jump", "Dodge", "Kick"], {
                fit: 0.4,
                fade: 0.05,
              });
            } else if (this.tryClimb(dt)) {
              // wall climb consumes the jump press
            }
          } else if (jumpHeld && this.tryClimb(dt)) {
            /* climbing while holding jump against a face */
          }
          this.jumpHeldPrev = jumpHeld;
          this.updateLocomotionAssist(dt);
          this.movePlayer(this.playVel.x * dt, 0, 0);
          this.movePlayer(0, 0, this.playVel.z * dt);
          this.playOnGround = false;
          this.movePlayer(0, this.playVel.y * dt, 0);
        }
      }
    }
    if (this.parachuteOpen || this.playInWater) {
      this.updateLocomotionAssist(dt);
      this.movePlayer(this.playVel.x * dt, 0, 0);
      this.movePlayer(0, 0, this.playVel.z * dt);
      this.playOnGround = false;
      this.movePlayer(0, this.playVel.y * dt, 0);
    }
    if (this.playPos.y < WORLD_FLOOR - 18) {
      const y =
        this.surfaceY(
          Math.floor(this.playPos.x),
          Math.floor(this.playPos.z),
        ) + 2;
      this.playPos.set(this.playPos.x, y, this.playPos.z);
      this.playVel.set(0, 0, 0);
      this.syncPlayerCct();
    }
    // parachute: track airtime (gates deploy) and auto-stow the canopy on landing,
    // entering water, or death so it never lingers into the next situation.
    if (this.playOnGround) {
      this.airborneT = 0;
      this.airJumpsLeft = MAX_AIR_JUMPS;
      this.climbLatchT = 0;
    } else this.airborneT += dt;
    if (
      this.parachuteOpen &&
      (this.playOnGround || this.playInWater || this.playDead)
    )
      this.closeParachute();
    this.updateParachute(dt);
    // keep the locked target valid + steer the look toward it before placing the
    // camera, so both the camera framing and melee aim track it
    this.updateLockOn(dt);
    const eye = this._sEye.copy(this.playPos);
    eye.y += PLAYER_EYE;
    const dir = this._sDir.set(
      -Math.sin(this.playYaw) * Math.cos(this.playPitch),
      Math.sin(this.playPitch),
      -Math.cos(this.playYaw) * Math.cos(this.playPitch),
    );
    if (this.camView === "third") {
      // orbit the camera behind the head along the look direction, pulled in by
      // terrain so it never clips through the world. A lateral shoulder offset
      // (applied to BOTH camera + look target, so they cancel in the forward
      // direction) shifts the avatar off-center without skewing the aim ray.
      const right = this._sCamRight.set(
        Math.cos(this.playYaw),
        0,
        -Math.sin(this.playYaw),
      );
      const sx = right.x * CAM_SHOULDER;
      const sz = right.z * CAM_SHOULDER;
      const dist = this.cameraCollide(eye, dir, this.camDist);
      this.camDistCur += (dist - this.camDistCur) * Math.min(1, dt * 12);
      // raise the boom a touch so the camera looks down over the avatar's head
      // and you can see the ground/enemies ahead instead of the back of the body
      const lift = 0.9;
      this.camera.position.set(
        eye.x - dir.x * this.camDistCur + sx,
        eye.y - dir.y * this.camDistCur + lift,
        eye.z - dir.z * this.camDistCur + sz,
      );
      this.camera.lookAt(
        eye.x + dir.x + sx,
        eye.y + dir.y - 0.15,
        eye.z + dir.z + sz,
      );
    } else {
      this.camera.position.copy(eye);
      this.camera.lookAt(eye.x + dir.x, eye.y + dir.y, eye.z + dir.z);
    }
    // ranged aim (ADS) zooms; FPS uses wider FOV (MC clone ~70°) than third-person
    const baseFov = this.camView === "first" ? FPS_FOV : BASE_FOV;
    const targetFov = this.adsActive ? ADS_FOV : baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
    }
    // drive the visible player avatar (third-person body)
    this.updatePlayerAvatar(dt);
    // crosshair feedback + lock-on marker
    this.aimingFoe = this.computeAiming();
    this.updateLockMarker();
    // animate the first-person hand + tool view-model (lower-right of view):
    // equip dip on item change, walk bob, idle breathing sway, attack swing,
    // parry guard, and crossbow recoil all compose on the same heldHolder.
    // Rest pose / FOV / swing amp from MC_FP_VIEW (minecraft-threejs-clone hybrid).
    if (this.heldHolder && this.camView === "first") {
      // equip dip: the hand drops out of view and rises with the new item
      if (this.heldEquipT > 0)
        this.heldEquipT = Math.max(0, this.heldEquipT - dt);
      const equip =
        this.heldEquipT > 0 ? this.heldEquipT / EQUIP_DUR : 0; // 1->0
      // rest pose — MC clone tool.container + combat readability
      const pose = this.heldVmActive ? GUN_FP_VIEW : MC_FP_VIEW;
      const baseRX = pose.restRotation.x;
      const baseRY = pose.restRotation.y;
      const baseRZ = pose.restRotation.z;
      const baseX = pose.restPosition.x;
      const baseY = pose.restPosition.y;
      const baseZ = pose.restPosition.z;
      const swingAmp = this.heldVmActive ? 0.18 : MC_FP_VIEW.swingAmp;
      const bobAmp = pose.bobAmp;
      if (this.heldVmMixer) this.heldVmMixer.update(dt);
      if (this.playAttackT > 0) {
        // overhead chop: 0->1 progress drives a quick down-and-up arc (clone sin swing)
        const prog = 1 - this.playAttackT / ATTACK_DUR;
        const swing = Math.sin(Math.min(1, prog) * Math.PI); // 0..1..0
        this.heldHolder.rotation.set(
          baseRX + swing * swingAmp,
          baseRY - swing * 0.55,
          baseRZ,
        );
        this.heldHolder.position.set(
          baseX - swing * 0.2,
          baseY + swing * 0.12 - equip * 0.45,
          baseZ + swing * 0.04,
        );
      } else {
        // parry raises the guard; otherwise idle/walk bob + breathing sway
        const guard = this.playParryT > 0 ? 1 : 0;
        const sp2 =
          this.playVel.x * this.playVel.x + this.playVel.z * this.playVel.z;
        const moving = guard === 0 && this.playOnGround && sp2 > 0.5;
        // walk bob accelerates with speed; idle uses a slow breathing clock
        this.heldBob += dt * (moving ? 9 : 2.2);
        const bobY = moving ? Math.sin(this.heldBob) * bobAmp : 0;
        const bobX = moving ? Math.cos(this.heldBob * 0.5) * (bobAmp * 0.65) : 0;
        // gentle idle breathing when standing still and not guarding
        const idle = !moving && guard === 0 ? 1 : 0;
        const breatheY = idle ? Math.sin(this.heldBob) * 0.006 : 0;
        const breatheR = idle ? Math.sin(this.heldBob * 0.5) * 0.03 : 0;
        // crossbow draw/recoil: a quick down-back kick that tilts the muzzle up
        // and snaps the weapon toward the camera, easing back over RECOIL_DUR.
        if (this.heldRecoilT > 0)
          this.heldRecoilT = Math.max(0, this.heldRecoilT - dt);
        const kick =
          this.heldRecoilT > 0
            ? Math.sin((this.heldRecoilT / RECOIL_DUR) * Math.PI)
            : 0;
        // eat/drink: raise the item up toward the face and back down over
        // CONSUME_DUR (a smooth 0→1→0 sine over the whole sip)
        const use =
          this.consumeT > 0
            ? Math.sin(((CONSUME_DUR - this.consumeT) / CONSUME_DUR) * Math.PI)
            : 0;
        this.heldHolder.rotation.set(
          baseRX - guard * 0.5 - kick * 0.35 + breatheR + use * 0.85,
          baseRY + guard * 0.4 + use * 0.3,
          baseRZ,
        );
        this.heldHolder.position.set(
          baseX + bobX - guard * 0.12 - use * 0.14,
          baseY + bobY + breatheY + guard * 0.12 - kick * 0.04 - equip * 0.45 + use * 0.16,
          baseZ + kick * 0.1 + use * 0.22,
        );
      }
    }
    this.updateFoes(dt);
    this.updateBossFightGate();
    this.updateAllies(dt);
    this.updateGunCharge(dt);
    this.updateProjectiles(dt);
    this.updateConsume(dt);
    this.updateTraps(dt);
    this.updateCannons(dt);
    this.updateEnemyWatercraft(dt, now);
    this.cannonVfx?.update(dt);
    this.oceanPolish?.update(dt);
    this.updateBoltDrops(dt);
    this.updateBlockItemDrops(dt);
    this.updateMagic(dt);
    this.updateMovers(dt);
    this.updateAuthoredPatrols(now);
    this.updateDungeonDoors(dt);
    this.checkTriggers();
    this.updatePrompt();
    this.emitCombat(false, dt);
  }

  /* =====================================================
     BOATS (Play mode) — rideable rowboat mounts
     ===================================================== */

  /** E: close UI / open-close / talk / vendor / chest / parry in combat.
   *  Leave dungeon is intentionally NOT here — bound to L (leaveDungeon). */
  private interact() {
    if (this.mode !== "play" || this.playDead) return;
    if (this.onCloseUi?.()) {
      this.updatePrompt();
      return;
    }
    const resolved = resolveInteractE({
      uiOpen: false,
      mounted: !!this.mountedBoat,
      hasDeckGun: this.cannons.some((c) => c.boat === this.mountedBoat),
      hudMode: this.playHudMode,
      candidates: this.collectInteractECandidates(),
    });
    this.applyInteractE(resolved.kind);
  }

  private collectInteractECandidates(): InteractECandidate[] {
    const out: InteractECandidate[] = [];
    const door = this.nearestDungeonDoor();
    if (door && door.d < 2.8) {
      out.push({
        kind: door.entry.open ? "close_door" : "open_door",
        dist: door.d,
        label: "door",
      });
    }
    const vendor = this.nearestVendorByRapierRay() ?? this.nearestVendorProp();
    if (vendor) {
      out.push({
        kind: "talk_vendor",
        dist: vendor.d,
        label: vendor.label,
      });
    }
    const friend = this.nearestTalkFriendly();
    if (friend) {
      out.push({
        kind: "talk_friendly",
        dist: friend.d,
        label: friend.label,
      });
    }
    const cannon = this.nearestCannon();
    if (cannon) {
      out.push({ kind: "fire_cannon", dist: cannon.d, label: "cannon" });
    }
    const forge = this.nearestForge();
    if (forge) {
      out.push({
        kind: "open_forge",
        dist: forge.d,
        label: "station",
      });
    }
    const chest = this.nearestChest();
    if (chest) {
      out.push({
        kind: "open_chest",
        dist: chest.d,
        label: chest.entry.dungeon ? "dungeon chest" : "chest",
      });
    }
    const boat = this.nearestBoat();
    if (boat) out.push({ kind: "board", dist: boat.d, label: "boat" });
    return out;
  }

  private applyInteractE(kind: InteractEKind): void {
    switch (kind) {
      case "dismount":
        this.dismountBoat();
        return;
      case "fire_cannon":
        if (this.mountedBoat) {
          if (this.fireNearestCannon(true)) return;
          this.dismountBoat();
          return;
        }
        {
          const cannon = this.nearestCannon();
          if (cannon) this.fireCannon(cannon.entry);
        }
        return;
      case "open_door":
      case "close_door": {
        const door = this.nearestDungeonDoor();
        if (door && door.d < 2.8) this.toggleDungeonDoor(door.entry);
        return;
      }
      case "talk_vendor": {
        const v = this.nearestVendorByRapierRay() ?? this.nearestVendorProp();
        if (v) this.onTalkVendor?.(v.id, v.label);
        return;
      }
      case "talk_friendly": {
        const f = this.nearestTalkFriendly();
        if (f) this.onTalkFriendly?.(f.id, f.label);
        return;
      }
      case "open_forge":
        this.openForge();
        return;
      case "open_chest": {
        const chest = this.nearestChest();
        if (chest) this.openChest(chest.entry);
        return;
      }
      case "board":
        this.toggleBoat();
        return;
      case "parry":
        if (!this.mountedBoat) this.tryParry();
        return;
      default:
        return;
    }
  }

  private nearestVendorProp(): {
    id: string;
    label: string;
    d: number;
  } | null {
    if (!this.authoredGroup) return null;
    let best: { id: string; label: string; d: number } | null = null;
    const origin = this.playPos;
    this.authoredGroup.traverse((o) => {
      const key = String(o.userData?.propKey ?? "");
      const npcId = String(o.userData?.npcId ?? "");
      const innStaff = isInnStaffNpcId(npcId);
      if (key && kindFromPropModel(key) === "vendor") {
        /* inn building itself */
      } else if (!innStaff) {
        return;
      }
      const wp = new THREE.Vector3();
      o.getWorldPosition(wp);
      const d = Math.hypot(wp.x - origin.x, wp.z - origin.z);
      if (d > 3.2) return;
      const staff = innStaff ? getInnStaff(npcId) : undefined;
      const label = staff
        ? staff.name
        : innStaff
          ? npcId.replace(/_/g, " ")
          : labelForTarget("vendor", key);
      const id = innStaff ? npcId : String(o.userData?.editorId ?? npcId ?? key);
      if (!best || d < best.d) best = { id, label, d };
    });
    return best;
  }

  /** Prefer Rapier castRayAndGetNormal (look dir) over distance-only vendor pick. */
  private nearestVendorByRapierRay(): {
    id: string;
    label: string;
    d: number;
  } | null {
    const phys = this.worldPhysics;
    if (!phys) return null;
    const origin = new THREE.Vector3(
      this.playPos.x,
      this.playPos.y + 1.5,
      this.playPos.z,
    );
    const dir = new THREE.Vector3(
      -Math.sin(this.playYaw),
      0,
      -Math.cos(this.playYaw),
    );
    const hit = phys.castRayAndGetNormal(origin, dir, { maxToi: 5 });
    if (!hit) return null;
    let best: { id: string; label: string; d: number } | null = null;
    this.authoredGroup?.traverse((o) => {
      const npcId = String(o.userData?.npcId ?? "");
      const key = String(o.userData?.propKey ?? "");
      const innStaff = isInnStaffNpcId(npcId);
      if (!innStaff && kindFromPropModel(key) !== "vendor") return;
      const wp = new THREE.Vector3();
      o.getWorldPosition(wp);
      const d = hit.point.distanceTo(wp);
      if (d > 1.8) return;
      const staff = innStaff ? getInnStaff(npcId) : undefined;
      const label = staff
        ? staff.name
        : innStaff
          ? npcId.replace(/_/g, " ")
          : labelForTarget("vendor", key);
      const id = innStaff ? npcId : String(o.userData?.editorId ?? npcId ?? key);
      if (!best || d < best.d) best = { id, label, d };
    });
    return best;
  }

  private nearestFriendly(): { id: string; label: string; d: number } | null {
    let best: { id: string; label: string; d: number } | null = null;
    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i]!;
      if (!a.holder?.visible || a.hp <= 0 || a.state === "dead") continue;
      const d = Math.hypot(
        a.holder.position.x - this.playPos.x,
        a.holder.position.z - this.playPos.z,
      );
      if (d > 2.8) continue;
      const id = allyUnitId(i, a.name);
      if (!best || d < best.d) best = { id, label: a.name || "Ally", d };
    }
    return best;
  }

  /** Authored TVS / villager NPCs with a chat id (not foes). */
  private nearestAuthoredTalkNpc(): { id: string; label: string; d: number } | null {
    let best: { id: string; label: string; d: number } | null = null;
    const origin = this.playPos;
    this.authoredGroup?.traverse((o) => {
      if (o.userData?.kind !== "npc") return;
      const behavior = String(o.userData?.behavior ?? "idle");
      if (behavior === "enemy" || behavior === "boss") return;
      const npcId = String(o.userData?.npcId ?? "");
      if (!npcId) return;
      const wp = new THREE.Vector3();
      o.getWorldPosition(wp);
      const d = Math.hypot(wp.x - origin.x, wp.z - origin.z);
      if (d > 2.8) return;
      const def = getNpc(npcId);
      const label =
        def?.name ?? String(o.userData?.npcName ?? npcId.replace(/_/g, " "));
      if (!best || d < best.d) best = { id: npcId, label, d };
    });
    for (const [holder, entry] of this.rosterVillagers) {
      if (!holder.visible) continue;
      const d = Math.hypot(
        holder.position.x - origin.x,
        holder.position.z - origin.z,
      );
      if (d > 2.8) continue;
      const id = entry.id || entry.role;
      const label = entry.name || id;
      if (!best || d < best.d) best = { id, label, d };
    }
    return best;
  }

  private nearestTalkFriendly(): { id: string; label: string; d: number } | null {
    const authored = this.nearestAuthoredTalkNpc();
    const ally = this.nearestFriendly();
    if (!authored) return ally;
    if (!ally) return authored;
    return authored.d <= ally.d ? authored : ally;
  }

  private nearestDungeonDoor(): {
    entry: (typeof this.dungeonDoors)[0];
    d: number;
  } | null {
    let best: { entry: (typeof this.dungeonDoors)[0]; d: number } | null = null;
    const px = this.playPos.x;
    const pz = this.playPos.z;
    for (const d of this.dungeonDoors) {
      if (!d.holder.visible) continue;
      const dx = d.holder.position.x - px;
      const dz = d.holder.position.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.2 && (!best || dist < best.d)) best = { entry: d, d: dist };
    }
    return best;
  }

  /** E near door: swing leaf 90° on hinge. Only animates on this toggle. */
  private toggleDungeonDoor(d: (typeof this.dungeonDoors)[0]) {
    d.open = !d.open;
    this.updatePrompt();
  }

  /** Advance door open amounts each play frame (no idle motion when settled). */
  private updateDungeonDoors(dt: number) {
    for (const d of this.dungeonDoors) {
      const target = d.open ? 1 : 0;
      if (Math.abs(d.amount - target) < 0.002) {
        d.amount = target;
      } else {
        d.amount += (target - d.amount) * Math.min(1, dt * 3.2);
      }
      // Swing ±90° from wall-flush base yaw
      d.holder.rotation.y = d.baseYaw + d.hinge * (Math.PI / 2) * d.amount;
    }
  }

  /**
   * L: leave dungeon when near entrance spawn.
   * Does not share E with doors — avoids open+leave state fights.
   */
  private tryLeaveDungeon() {
    if (this.mode !== "play" || this.playDead) return;
    if (!this.dungeonActive || !this.dungeon) {
      this.onPrompt?.("Not in a dungeon");
      return;
    }
    const spawn = dungeonContent(this.dungeon).spawn;
    const d = Math.hypot(this.playPos.x - spawn.x, this.playPos.z - spawn.z);
    if (d > 4.5) {
      this.onPrompt?.("Move to the dungeon entrance, then press L to leave");
      return;
    }
    // Exit play back to editor/view — React may re-enter world map
    this.exitPlay("editor");
    this.onPrompt?.("Left the dungeon");
  }

  /** Mount a cannon.glb on a boat/raft deck (stern). Token-guarded async load. */
  private async attachCannonToBoat(boat: THREE.Object3D, token: number) {
    const def = PROPS.find((d) => d.key === "cannon") ?? findModelDef("cannon");
    if (!def) return;
    const t = await getTemplate(def);
    if (!t || this.disposed || this.modelsToken.id !== token) return;
    if (this.cannons.some((c) => c.boat === boat)) return;
    const inst = instantiate(def, t);
    const key = String(boat.userData?.propKey ?? "");
    const isBig = key === "boat" || key === "dock_boat";
    const isUpgraded = key === "upgraded_raft";
    inst.holder.position.set(
      0,
      isUpgraded ? 0.85 : isBig ? 1.1 : 0.48,
      isUpgraded ? -1.1 : isBig ? -1.4 : -0.7,
    );
    inst.holder.rotation.y = Math.PI;
    inst.holder.scale.setScalar(isUpgraded ? 0.85 : isBig ? 1 : 0.75);
    boat.add(inst.holder);
    this.cannons.push({ holder: inst.holder, cd: 0, recoilT: 0, boat });
  }

  /** Deck chest on upgraded / cargo rafts. */
  private async attachChestToRaft(boat: THREE.Object3D, token: number) {
    if (boat.userData.raftChest) return;
    const def = findModelDef("chest") ?? PROPS.find((d) => d.key === "chest");
    if (!def) return;
    const t = await getTemplate(def);
    if (!t || this.disposed || this.modelsToken.id !== token) return;
    if (boat.userData.raftChest) return;
    const inst = instantiate(def, t);
    const key = String(boat.userData?.propKey ?? "");
    const isUpgraded = key === "upgraded_raft";
    inst.holder.position.set(isUpgraded ? 0.35 : 0.25, isUpgraded ? 0.55 : 0.35, 0.2);
    inst.holder.scale.setScalar(0.55);
    boat.add(inst.holder);
    boat.userData.raftChest = inst.holder;
    this.chests.push({
      holder: inst.holder,
      dungeon: false,
      opened: false,
    });
  }

  /** Simple sail billboard for mid-tier rafts (upgraded_raft mesh already has sails). */
  private async attachSailsToRaft(boat: THREE.Object3D, token: number) {
    if (boat.userData.raftSails) return;
    if (this.disposed || this.modelsToken.id !== token) return;
    const geo = new THREE.PlaneGeometry(1.4, 1.8);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf2e8d5,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
    });
    const sail = new THREE.Mesh(geo, mat);
    sail.position.set(0, 1.6, 0.1);
    sail.name = "raft_sail";
    // mast stub
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }),
    );
    mast.position.set(0, 1.1, 0);
    const group = new THREE.Group();
    group.add(mast, sail);
    boat.add(group);
    boat.userData.raftSails = group;
  }

  private nearestCannon(): {
    entry: (typeof this.cannons)[0];
    d: number;
  } | null {
    let best: { entry: (typeof this.cannons)[0]; d: number } | null = null;
    const px = this.playPos.x;
    const pz = this.playPos.z;
    for (const c of this.cannons) {
      if (!c.holder.visible) continue;
      const wp = new THREE.Vector3();
      c.holder.getWorldPosition(wp);
      const d = Math.hypot(wp.x - px, wp.z - pz);
      if (d < CANNON_USE_RANGE && (!best || d < best.d)) best = { entry: c, d };
    }
    return best;
  }

  private fireNearestCannon(preferBoat: boolean): boolean {
    let entry: (typeof this.cannons)[number] | null = null;
    if (preferBoat && this.mountedBoat) {
      entry = this.cannons.find((c) => c.boat === this.mountedBoat) ?? null;
    }
    if (!entry) entry = this.nearestCannon()?.entry ?? null;
    if (!entry) return false;
    this.fireCannon(entry);
    return true;
  }

  private fireCannon(entry: (typeof this.cannons)[number]) {
    if (entry.cd > 0) return;
    entry.cd = CANNON_CD;
    entry.recoilT = 0.28;
    this.ensureCannonVfx();
    const mesh = createCannonballMesh();
    const muzzle = new THREE.Vector3();
    entry.holder.getWorldPosition(muzzle);
    muzzle.y += 0.55;
    let dir: THREE.Vector3;
    if (entry.boat && this.mountedBoat === entry.boat) {
      dir = new THREE.Vector3(
        Math.cos(this.boatHeading),
        0.05,
        Math.sin(this.boatHeading),
      ).normalize();
    } else {
      dir = this.aimForward().clone();
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
      dir.y = Math.max(-0.15, Math.min(0.35, dir.y));
      dir.normalize();
    }
    mesh.position.copy(muzzle).addScaledVector(dir, 0.9);
    this.scene.add(mesh);
    this.cannonVfx?.spawnMuzzle(mesh.position.clone());
    this.projectiles.push({
      mesh,
      vel: dir.multiplyScalar(CANNON_PROJ_SPEED),
      life: 3.2,
      dmg: CANNON_DMG,
      kind: "cannon",
      aoe: 2.4,
    });
    this.wakeFoes(muzzle.x, muzzle.z, 22);
    this.emitCombat(true);
    if (this.coopActive)
      this.onCoopAction?.({
        kind: "shoot",
        ox: mesh.position.x,
        oy: mesh.position.y,
        oz: mesh.position.z,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
      });
    this.updatePrompt();
  }

  private ensureCannonVfx(): void {
    if (!this.cannonVfx) this.cannonVfx = new CannonVfxSystem(this.scene);
  }

  /** Spawn a cannonball from world origin+dir (player or enemy craft). */
  private spawnCannonProjectile(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    dmg: number,
  ): void {
    this.ensureCannonVfx();
    const mesh = createCannonballMesh();
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    mesh.position.set(ox, oy, oz);
    this.scene.add(mesh);
    this.cannonVfx?.spawnMuzzle(mesh.position.clone());
    this.projectiles.push({
      mesh,
      vel: dir.multiplyScalar(CANNON_PROJ_SPEED),
      life: 3.2,
      dmg,
      kind: "cannon",
      aoe: 2.2,
    });
  }

  private updateCannons(dt: number) {
    for (const c of this.cannons) {
      if (c.cd > 0) c.cd = Math.max(0, c.cd - dt);
      if (c.recoilT > 0) {
        c.recoilT = Math.max(0, c.recoilT - dt);
        c.holder.rotation.x =
          Math.sin(c.recoilT * 40) * 0.04 * (c.recoilT / 0.28);
      } else if (c.holder.rotation.x !== 0) {
        c.holder.rotation.x *= 0.8;
        if (Math.abs(c.holder.rotation.x) < 0.001) c.holder.rotation.x = 0;
      }
    }
  }

  /** Place freestanding cannon.glb from crafted inventory item. */
  private async placeCannonProp(x: number, y: number, z: number) {
    const def = PROPS.find((d) => d.key === "cannon") ?? findModelDef("cannon");
    if (!def || !this.propGroup) return;
    const token = this.modelsToken.id;
    const t = await getTemplate(def);
    if (!t || this.disposed || this.modelsToken.id !== token || !this.propGroup)
      return;
    const inst = instantiate(def, t);
    inst.holder.position.set(x, y, z);
    inst.holder.rotation.y = this.playYaw + Math.PI;
    inst.holder.userData.propKey = "cannon";
    this.propGroup.add(inst.holder);
    this.cannons.push({ holder: inst.holder, cd: 0, recoilT: 0, boat: null });
  }

  /** Nearest usable blacksmith forge/anvil within reach + its distance, or null. */
  private nearestForge(): { holder: THREE.Object3D; d: number } | null {
    let best = null as { holder: THREE.Object3D; d: number } | null;
    for (const f of this.forges) {
      if (!f.visible) continue;
      const d = Math.hypot(
        f.position.x - this.playPos.x,
        f.position.z - this.playPos.z,
      );
      if (d < FORGE_USE_RANGE && (!best || d < best.d)) best = { holder: f, d };
    }
    return best;
  }

  /** Open the forge/crafting UI: release pointer lock + pause Play sim/input so
   *  the player doesn't move behind the modal, then let React show the bench. */
  private openForge() {
    this.setPlayPaused(true);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.onOpenForge?.();
  }

  /** Pause/resume Play-mode input + simulation (used while the forge UI is open).
   *  Clears held movement keys on pause so they don't "stick" when resumed. */
  setPlayPaused(paused: boolean) {
    this.playPaused = paused;
    if (paused) this.playKeys = Object.create(null);
  }

  /** Nearest openable (unopened) chest within reach + its distance, or null. */
  private nearestChest():
    | { entry: { holder: THREE.Object3D; dungeon: boolean; opened: boolean }; d: number }
    | null {
    let best = null as
      | { entry: { holder: THREE.Object3D; dungeon: boolean; opened: boolean }; d: number }
      | null;
    const wp = new THREE.Vector3();
    for (const c of this.chests) {
      if (c.opened || !c.holder.visible) continue;
      c.holder.getWorldPosition(wp);
      const d = Math.hypot(wp.x - this.playPos.x, wp.z - this.playPos.z);
      if (d < CHEST_OPEN_RANGE && (!best || d < best.d)) best = { entry: c, d };
    }
    return best;
  }

  /** Nearest boardable boat within reach + its distance, or null. */
  private nearestBoat(): { boat: THREE.Object3D; d: number } | null {
    let best = null as { boat: THREE.Object3D; d: number } | null;
    for (const b of this.boats) {
      if (!b.visible) continue;
      const d = Math.hypot(
        b.position.x - this.playPos.x,
        b.position.z - this.playPos.z,
      );
      if (d < 3.2 && (!best || d < best.d)) best = { boat: b, d };
    }
    return best;
  }

  /** Open a chest once: roll its loot, hand it to React, and mark it spent so it
   *  can't be re-looted. A small lid-tilt + sink reads as "opened". */
  private openChest(c: {
    holder: THREE.Object3D;
    dungeon: boolean;
    opened: boolean;
    mixer?: THREE.AnimationMixer | null;
    open?: THREE.AnimationAction | null;
  }) {
    if (c.opened) return;
    c.opened = true;
    // visual cue: the GLB chest plays its rigged lid-open clip (held on the
    // last frame so it stays open); modelless chests fall back to the tilt.
    if (c.open && c.mixer) {
      c.open.reset();
      c.open.setLoop(THREE.LoopOnce, 1);
      c.open.clampWhenFinished = true;
      c.open.play();
      this.chestAnims.push(c.mixer);
    } else {
      c.holder.rotation.x = -0.18;
    }
    // treasure feedback: a little golden sparkle over the lid + a wooden
    // creak-and-latch sound (audio is a nice-to-have — helpers no-op safely)
    const chestWp = new THREE.Vector3();
    c.holder.getWorldPosition(chestWp);
    this.spawnBurst(
      chestWp.x,
      chestWp.y + 0.9,
      chestWp.z,
      [0xffd24a, 0xfff0b0, 0xd9a441],
      12,
      2.5,
      0.9,
    );
    this.playChestSfx();
    const loot = this.filterLoot(rollChestLoot(c.dungeon));
    // pause + release pointer lock like the forge so the container window is
    // clickable; React resumes via setPlayPaused(false) when it closes.
    this.setPlayPaused(true);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.onOpenContainer?.(loot, c.dungeon);
    // refresh the prompt immediately so the "open chest" hint clears
    this.updatePrompt();
  }

  /** E: board the nearest boat within reach, or dismount the current one. */
  private toggleBoat() {
    if (this.mode !== "play" || this.playDead) return;
    if (this.mountedBoat) {
      this.dismountBoat();
      return;
    }
    let best: THREE.Object3D | null = null;
    let bestD = 3.2;
    for (const b of this.boats) {
      if (!b.visible) continue;
      const d = Math.hypot(
        b.position.x - this.playPos.x,
        b.position.z - this.playPos.z,
      );
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (!best) return;
    // boarding stows the canopy (boat takes over the movement model)
    this.closeParachute();
    this.mountedBoat = best;
    // engine facing convention: rotation.y = -heading + PI/2
    this.boatHeading = Math.PI / 2 - best.rotation.y;
    this.boatSpeed = 0;
    best.position.y = this.waterLevel;
    if (this.heldHolder) this.heldHolder.visible = false;
    // boarding cancels ranged aim (can't fire while rowing)
    this.adsActive = false;
    // sitting + oar/wheel control pose (uMMORPG seat / hand control mapping)
    if (this.playerAnimator) {
      const key = String(best.userData?.propKey ?? "home_raft");
      const intent = seatAnimIntent(key, { moving: false });
      try {
        this.playerAnimator.playOnce?.(intent.clips, {
          fade: 0.15,
          timeScale: 1,
        });
      } catch {
        /* optional clips */
      }
    }
  }

  /** Step off the boat onto the nearest walkable land cell (or just splash into
   *  the water beside it when there's no land within reach). */
  private dismountBoat() {
    const boat = this.mountedBoat;
    if (!boat) return;
    let placed = false;
    for (let r = 1; r <= 4 && !placed; r++) {
      for (let a = 0; a < 8 && !placed; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const tx = Math.round(boat.position.x + Math.cos(ang) * r);
        const tz = Math.round(boat.position.z + Math.sin(ang) * r);
        const gy = this.surfaceY(tx, tz);
        if (gy > this.waterLevel) {
          this.playPos.set(tx + 0.5, gy + 1, tz + 0.5);
          placed = true;
        }
      }
    }
    if (!placed) {
      this.playPos.set(boat.position.x, this.waterLevel + 1, boat.position.z);
    }
    this.playVel.set(0, 0, 0);
    this.mountedBoat = null;
    this.boatSpeed = 0;
    if (this.heldHolder) this.heldHolder.visible = true;
  }

  /** Per-frame boat control while mounted: A/D turn, W/S throttle, drive across
   *  the water plane (blocked from beaching onto land), rider + camera follow. */
  private updateBoat(dt: number, now: number) {
    const boat = this.mountedBoat;
    if (!boat) return;
    const key = String(boat.userData?.propKey ?? "");
    // shipCatalog bridge: raft tier × fleet class speed
    const stats = resolveWatercraftStats(key);
    const turn = stats.turnRate;
    const accel = stats.accel;
    const maxSpd = stats.maxSpeed;
    const sitY = stats.sitY;
    if (this.held("moveLeft")) this.boatHeading += turn * dt;
    if (this.held("moveRight")) this.boatHeading -= turn * dt;
    if (this.held("moveForward")) this.boatSpeed += accel * dt;
    else if (this.held("moveBack")) this.boatSpeed -= accel * dt;
    else this.boatSpeed *= 0.92; // coast to a stop
    this.boatSpeed = Math.max(-maxSpd * 0.5, Math.min(maxSpd, this.boatSpeed));
    // gentle ocean bob (tactical infinity style water feel)
    const bob = Math.sin(now * 0.002 + boat.position.x * 0.08) * 0.06;
    boat.position.y = this.waterLevel + bob;
    const nx = boat.position.x + Math.cos(this.boatHeading) * this.boatSpeed * dt;
    const nz = boat.position.z + Math.sin(this.boatHeading) * this.boatSpeed * dt;
    const gy = this.surfaceY(Math.floor(nx), Math.floor(nz));
    const inBounds = nx >= 0 && nz >= 0 && nx < this.genCHUNK && nz < this.genCHUNK;
    if (inBounds && gy < this.waterLevel) {
      boat.position.x = nx;
      boat.position.z = nz;
    } else {
      this.boatSpeed = 0; // bumped land or the world edge
    }
    boat.position.y = this.waterLevel + bob;
    boat.rotation.y = -this.boatHeading + Math.PI / 2;
    // light roll from throttle (steering feel)
    boat.rotation.z = THREE.MathUtils.lerp(
      boat.rotation.z,
      -this.boatSpeed * 0.02,
      0.1,
    );
    // rider sits on deck (sitY from raft tier) — character follows boat
    this.playPos.set(
      boat.position.x,
      this.waterLevel + sitY,
      boat.position.z,
    );
    this.playVel.set(0, 0, 0);
    const dir = new THREE.Vector3(
      -Math.sin(this.playYaw) * Math.cos(this.playPitch),
      Math.sin(this.playPitch),
      -Math.cos(this.playYaw) * Math.cos(this.playPitch),
    );
    const fwd = new THREE.Vector3(
      Math.cos(this.boatHeading),
      0,
      Math.sin(this.boatHeading),
    );
    if (this.camView === "third") {
      // chase camera: behind + above the boat along its heading, looking ahead
      // over the bow so you can see the water and obstacles in front of you.
      this.camera.position.set(
        boat.position.x - fwd.x * 7,
        this.waterLevel + 4.5,
        boat.position.z - fwd.z * 7,
      );
      this.camera.lookAt(
        boat.position.x + fwd.x * 4,
        this.waterLevel + 0.5,
        boat.position.z + fwd.z * 4,
      );
    } else {
      // raised first-person so the hull/bow doesn't block the view of the water
      const eye = this.playPos.clone();
      eye.y += 2.4;
      this.camera.position.copy(eye);
      this.camera.lookAt(eye.x + dir.x, eye.y + dir.y, eye.z + dir.z);
    }
    if (this.heldHolder) this.heldHolder.visible = false;
    // hide the on-foot avatar while rowing (the boat is the visible body)
    if (this.playerAvatar) this.playerAvatar.visible = false;
    this.aimingFoe = false;
    this.updateLockMarker();
    this.updateFoes(dt);
    this.updateBossFightGate();
    this.updateAllies(dt);
    this.updateGunCharge(dt);
    this.updateProjectiles(dt);
    this.updateConsume(dt);
    this.updateTraps(dt);
    this.updateCannons(dt);
    this.updateEnemyWatercraft(dt, now);
    this.cannonVfx?.update(dt);
    this.oceanPolish?.update(dt);
    this.updateBoltDrops(dt);
    this.updateBlockItemDrops(dt);
    this.updateMagic(dt);
    this.updateMovers(dt);
    this.updateAuthoredPatrols(now);
    this.updateDungeonDoors(dt);
    this.checkTriggers();
    this.updatePrompt();
    this.emitCombat(false, dt);
  }

  /** Emit a contextual play-mode hint, deduped so React only re-renders on a
   *  change of text. */
  private updatePrompt() {
    let text: string | null = null;
    if (this.mode === "play" && !this.playDead) {
      if (this.parachuteOpen) {
        text = "Press P to cut away the parachute";
      } else if (this.canDeployParachute() && !this.mountedBoat) {
        text = "Press P to open the parachute";
      } else {
        if (this.dungeonActive && this.dungeon) {
          const spawn = dungeonContent(this.dungeon).spawn;
          const ed = Math.hypot(this.playPos.x - spawn.x, this.playPos.z - spawn.z);
          if (ed < 4.5) text = "Press L to leave the dungeon";
        }
        if (!text) {
          const resolved = resolveInteractE({
            uiOpen: !!this.onQueryUiOpen?.(),
            mounted: !!this.mountedBoat,
            hasDeckGun: this.cannons.some((c) => c.boat === this.mountedBoat),
            hudMode: this.playHudMode,
            candidates: this.collectInteractECandidates(),
          });
          text = resolved.prompt;
          if (
            !text &&
            this.playHudMode === "harvest" &&
            this.harvestActor.lock
          ) {
            const n = this.harvestActor.lock;
            text =
              this.harvestActor.phase === "blocked"
                ? `Need ${n.requiredTool} for ${n.name}`
                : `${n.name} · LMB harvest · Tab cycle`;
          }
        }
      }
    }
    if (text !== this.lastPrompt) {
      this.lastPrompt = text;
      this.onPrompt?.(text);
    }
  }

  /* =====================================================
     COMBAT (Play mode) — souls-style melee
  ===================================================== */

  /** React sets the player's max health from the save so Play heals to the
   *  correct value (defaults to 20). */
  setCombatMaxHealth(max: number) {
    if (Number.isFinite(max) && max > 0) this.playMaxHealth = Math.round(max);
  }

  /** Sync the engine's live bolt count from the React inventory. Called when
   *  entering Play so the crossbow draws from the player's real ammo; from then
   *  on the engine is the authority and mirrors changes back via onCombat. */
  setAmmo(count: number, arrows?: number) {
    this.playAmmo = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    if (arrows !== undefined)
      this.playArrows = Number.isFinite(arrows) ? Math.max(0, Math.floor(arrows)) : 0;
  }

  /** Sync the active reach-mission targets (id = mission id). React calls this
   *  whenever the accepted reach quests change; already-fired targets stay
   *  fired for the rest of the Play session. */
  setReachTargets(
    targets: { id: string; x: number; y: number; z: number; radius: number }[],
  ) {
    this.reachTargets = targets
      .filter(
        (t) =>
          typeof t?.id === "string" &&
          Number.isFinite(t.x) &&
          Number.isFinite(t.y) &&
          Number.isFinite(t.z),
      )
      .map((t) => ({
        id: t.id,
        x: t.x,
        y: t.y,
        z: t.z,
        radius: Math.min(64, Math.max(1, Number.isFinite(t.radius) ? t.radius : 3)),
      }));
    this.syncReachMarkers();
  }

  /** Reconcile the glowing reach-mission beacons with the current targets:
   *  every unfired target gets a light beam + pulsing ground ring at its spot;
   *  fired/removed targets lose theirs. Shown only in Play mode (updated per
   *  frame by updateReachMarkers). Markers own their geometry/materials. */
  private syncReachMarkers() {
    const want = new Set<string>();
    for (const t of this.reachTargets) {
      if (this.reachFired.has(t.id)) continue;
      want.add(t.id);
      let m = this.reachMarkers.get(t.id);
      if (!m) {
        const group = new THREE.Group();
        const beamGeo = new THREE.CylinderGeometry(0.5, 0.5, 48, 12, 1, true);
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0x4fd8ff,
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.y = 24;
        beam.renderOrder = 998;
        beam.frustumCulled = false;
        group.add(beam);
        const ringGeo = new THREE.RingGeometry(0.72, 1, 40);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x4fd8ff,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.15;
        ring.renderOrder = 999;
        ring.frustumCulled = false;
        group.add(ring);
        m = { group, ring, beam, radius: t.radius };
        this.scene.add(group);
        this.reachMarkers.set(t.id, m);
      }
      m.radius = t.radius;
      // anchor slightly below the target so the beam still reads when the
      // objective floats a little above the terrain
      m.group.position.set(t.x, t.y - 2, t.z);
      m.group.visible = this.mode === "play";
    }
    for (const id of [...this.reachMarkers.keys()]) {
      if (!want.has(id)) this.removeReachMarker(id);
    }
  }

  /** Remove + dispose one reach beacon (mission fired or dropped). */
  private removeReachMarker(id: string) {
    const m = this.reachMarkers.get(id);
    if (!m) return;
    this.reachMarkers.delete(id);
    this.scene.remove(m.group);
    for (const mesh of [m.ring, m.beam]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }

  private clearReachMarkers() {
    for (const id of [...this.reachMarkers.keys()]) this.removeReachMarker(id);
  }

  /** Per-frame pulse for the reach beacons (Play mode only): the ground ring
   *  breathes between ~70% and 100% of the mission radius while ring + beam
   *  opacity throb in sync, so the beacon reads as "go here" from afar. */
  private updateReachMarkers(now: number) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 1000 * 3);
    for (const m of this.reachMarkers.values()) {
      m.group.visible = true;
      const rs = m.radius * (0.7 + 0.3 * pulse);
      m.ring.scale.set(rs, rs, 1);
      (m.ring.material as THREE.MeshBasicMaterial).opacity =
        0.3 + 0.35 * pulse;
      (m.beam.material as THREE.MeshBasicMaterial).opacity =
        0.2 + 0.2 * pulse;
    }
  }

  /** Build the Play-mode foe list from procedural patrols (zombies + the boss)
   *  and authored enemy/boss NPCs. References existing holders/nodes — never
   *  owns geometry. Re-run on every enterPlay so foes revive for a rematch. */
  /** CharacterAnimator with feet re-ground on skill/attack one-shots. */
  private makeGroundedAnimator(
    holder: THREE.Object3D,
    mixer: THREE.AnimationMixer,
    actions: Record<string, THREE.AnimationAction>,
  ): CharacterAnimator {
    deployGroundHumanoid(holder as THREE.Group);
    const anim = new CharacterAnimator(mixer, actions, {
      groundHolder: holder,
      groundY: 0,
    });
    return anim;
  }

  /** Avatar + foes + allies after enterPlay (async authored combat bodies). */
  private async bootstrapPlayCombat() {
    // Selected 4-slot hero or default Explorer — always a wired controller body
    this.ensurePlayIdentity();
    await this.buildPlayerAvatar();
    if (this.mode === "play" && !this.playerAvatar) {
      this.ensureEmergencyPlayerBody(
        this.avatarPlan?.displayName || this.fleetPlayer?.name || "Explorer",
      );
    }
    // Default held weapon from style when React hasn't equipped yet
    if (!this.heldKey && this.avatarPlan) {
      const key = defaultHeldForStyle(this.avatarPlan.weaponStyle);
      if (key) this.setHeldItem(key, { damage: 14 });
    }
    await this.buildFoes();
    this.buildAllies();
    // If world had zero patrols (template miss), seed a visible boss dummy so
    // combat is never an empty arena after fleet deep-link.
    if (
      this.mode === "play" &&
      this.foes.length === 0 &&
      this.patrols.filter((p) => !p.ally).length === 0
    ) {
      await this.ensureFallbackBoss();
    }
    // Capsules on player / NPCs / bosses after bodies exist
    this.syncMeshWrappedColliders();
    this.emitCombat(true);
  }

  /** Visible fallback boss when scatter produced no combatants. */
  private async ensureFallbackBoss() {
    if (!this.entityGroup || this.mode !== "play") return;
    const def =
      CHARACTERS.find((d) => d.key === "box_hero") || findModelDef("box_hero");
    if (!def) return;
    const t = await getTemplate(def);
    if (!t || this.mode !== "play" || !this.entityGroup) return;
    const inst = instantiate(def, t);
    const model = inst.holder.children[0];
    if (model) model.rotation.y += HUMANOID_FACE_YAW;
    this.tintHumanoid(inst.holder, "boss", ROLE_TINT.boss ?? 0xaa3344);
    const x = this.playPos.x + 8;
    const z = this.playPos.z + 6;
    const y =
      this.surfaceY(Math.floor(x), Math.floor(z)) + 1;
    inst.holder.position.set(x, y, z);
    inst.holder.scale.multiplyScalar(1.6);
    inst.holder.visible = true;
    this.entityGroup.add(inst.holder);
    if (inst.mixer && inst.actions) {
      const animator = this.makeGroundedAnimator(
        inst.holder,
        inst.mixer,
        inst.actions,
      );
      animator.setBase("Idle");
      this.humanoids.push({
        holder: inst.holder,
        animator,
        role: "boss",
        style: "magic",
      });
      this.foeAnim.set(inst.holder, { animator, style: "magic" });
    }
    this.attachStyleWeapon(inst.holder, "magic");
    this.patrols.push({
      holder: inst.holder,
      homeX: x,
      homeZ: z,
      roam: 5,
      speed: 1.5,
      dir: 0,
      timer: 2,
      isBoss: true,
      bossName: "Arena Warden",
      baseScale: inst.holder.scale.x,
    });
    // Rebuild foes list so combat AI sees the warden
    this.foes = [];
    for (const p of this.patrols.filter((p) => !p.ally)) {
      this.foes.push(
        this.makeFoe(p.holder, false, !!p.isBoss, p.bossName ?? "Enemy", p.fixedY),
      );
    }
    console.info("[PlayCombat] seeded fallback Arena Warden (no patrols)");
  }

  private async buildFoes() {
    this.foes = [];
    // Prefer bosses, then nearest patrols — hard cap skinned combat bodies
    const candidates = this.patrols
      .filter((p) => !p.ally)
      .sort((a, b) => {
        if (!!a.isBoss !== !!b.isBoss) return a.isBoss ? -1 : 1;
        return 0;
      });
    let skinned = 0;
    for (const p of candidates) {
      if (skinned >= MAX_SKINNED_FOES) {
        p.holder.visible = false;
        continue;
      }
      const boss = !!p.isBoss;
      p.holder.visible = true;
      p.holder.rotation.x = 0;
      if (boss && p.baseScale) p.holder.scale.setScalar(p.baseScale);
      p.holder.position.set(
        p.homeX,
        p.fixedY != null
          ? p.fixedY
          : this.surfaceY(Math.round(p.homeX), Math.round(p.homeZ)) + 1,
        p.homeZ,
      );
      // reset the rig to a clean Idle (clears any held Death pose from a prior
      // Play session) before the combat AI takes over
      this.foeAnim.get(p.holder)?.animator.forceBase("Idle");
      this.foes.push(
        this.makeFoe(p.holder, false, boss, p.bossName ?? "Enemy", p.fixedY),
      );
      skinned++;
    }
    await this.spawnAuthoredFoes();
  }

  /**
   * Append authored enemy / boss NPCs. Static FBX/TVS nodes get a Mixamo
   * combat body (box_hero) at the same pose so attack/death clips always work.
   * Original mesh is hidden; exit rebuild restores via respawnAuthored.
   */
  private async spawnAuthoredFoes() {
    if (!this.scene_) return;
    const defs = this.scene_.custom?.foes ?? [];
    const heroDef =
      CHARACTERS.find((d) => d.key === "box_hero") || findModelDef("box_hero");
    const heroTmpl = heroDef ? await getTemplate(heroDef) : null;
    // Room left under skinned foe cap (patrols already counted in this.foes)
    let room = Math.max(0, MAX_SKINNED_FOES - this.foes.length);

    for (const n of this.scene_.npcs) {
      if (n.behavior !== "enemy" && n.behavior !== "boss") continue;
      if (room <= 0 && n.behavior !== "boss") continue;
      const node = this.findNode(n.id);
      if (!node) continue;
      const boss = n.behavior === "boss";
      let holder: THREE.Object3D = node;
      let style: AttackStyle = boss ? "magic" : "sword";
      const modelKey = String(n.model || "").toLowerCase();
      const isBandit = modelKey.startsWith("bandit_");
      // Display / brain name: model key drives foeBrains tokens (thug/poacher/…)
      const brainName = boss
        ? "Boss"
        : n.npcId ||
          (n as { name?: string }).name ||
          n.model ||
          "Enemy";

      // Bandits Free: keep real SI mesh (no author clips). Wire style; weapon
      // attached after makeFoe so we don't double-equip. Brains + pathfinding
      // still run via makeFoe + stepFoeToward.
      let banditWeapon: string | null = isBandit
        ? modelKey.includes("poacher")
          ? "bandit_crossbow"
          : modelKey.includes("scavenger")
            ? "bandit_bottle"
            : "bandit_club"
        : null;
      if (isBandit && !this.foeAnim.has(node)) {
        if (modelKey.includes("poacher")) style = "magic"; // ranged (brain reach)
        else if (modelKey.includes("scavenger")) style = "unarmed";
        else style = "sword";
        this.foeAnim.set(node, {
          animator: null as unknown as CharacterAnimator,
          style,
        });
        room--;
      } else if (
        !this.foeAnim.has(node) &&
        heroDef &&
        heroTmpl &&
        this.entityGroup
      ) {
        // Promote static authored mesh → animated combat humanoid (box_hero)
        if (room <= 0 && !boss) {
          node.visible = true; // keep static mesh only
          continue;
        }
        const inst = instantiate(heroDef, heroTmpl);
        if (inst.mixer && inst.actions) {
          node.visible = false;
          const model = inst.holder.children[0];
          if (model) model.rotation.y += HUMANOID_FACE_YAW;
          const role: HumanoidRole = boss ? "boss" : "zombie";
          this.tintHumanoid(inst.holder, role, ROLE_TINT[role] ?? 0x888888);
          inst.holder.position.copy(node.position);
          inst.holder.rotation.y = node.rotation.y;
          if (boss) inst.holder.scale.multiplyScalar(1.6);
          this.entityGroup.add(inst.holder);
          const animator = this.makeGroundedAnimator(
            inst.holder,
            inst.mixer,
            inst.actions,
          );
          animator.forceBase("Idle");
          style = boss ? "magic" : "sword";
          this.humanoids.push({
            holder: inst.holder,
            animator,
            role,
            style,
          });
          this.foeAnim.set(inst.holder, { animator, style });
          holder = inst.holder;
          room--;
        }
      }

      const foe = this.makeFoe(holder, true, boss, brainName);
      const def = n.customFoeId
        ? defs.find((d) => d.id === n.customFoeId)
        : undefined;
      let weaponModel: string | null = banditWeapon;
      if (def) {
        const s = resolveFoeStats(def);
        foe.customId = def.id;
        foe.name = s.name;
        foe.isBoss = s.isBoss;
        foe.hp = s.hp;
        foe.maxHp = s.hp;
        foe.staggerMax = s.isBoss ? 120 : 45;
        foe.aggro = s.aggro;
        foe.reach = s.reach;
        foe.speed = s.speed;
        foe.dmg = s.dmg;
        foe.windup = s.windup;
        foe.maxStage = s.maxStage;
        foe.aoeRadius = s.aoeRadius;
        if (s.style !== "auto") foe.style = s.style;
        if (s.loot.length) foe.lootTable = s.loot.map((l) => ({ ...l }));
        weaponModel = s.weaponModel ?? weaponModel;
      }
      this.attachStyleWeapon(holder, foe.style, weaponModel);
      this.foes.push(foe);
      this.playDirty = true;
    }
  }

  private makeFoe(
    holder: THREE.Object3D,
    authored: boolean,
    isBoss: boolean,
    name: string,
    groundY?: number,
  ): Foe {
    // Pure brain: TVS unit keys use tvsRegistry (classHint + bender effect);
    // other names use foeBrains token map.
    const n = String(name || "").toLowerCase();
    const tvsish =
      /wizard|witch|warlock|knight|ranger|archer|crusader|priest|monk|nun|farmer|village_|farm_|palace|champion|commander|captain|hooded|guard/.test(
        n,
      );
    const brain = tvsish
      ? tvsFoeBrain(name, { isBoss, stage: 1 })
      : foeBrainFromLoadout({
          name,
          weapon: /poacher|bandit_crossbow|crossbow/.test(n)
            ? "bandit_crossbow"
            : /scavenger|bottle/.test(n)
              ? "bandit_bottle"
              : /thug|bandit_club|bandit_thug/.test(n)
                ? "bandit_club"
                : undefined,
          isBoss,
          stage: 1,
        });
    const styleMap: Record<string, AttackStyle> = {
      sword: "sword",
      magic: "magic",
      punch: "unarmed",
      bow: "magic", // ranged reach still from brain; clips via animator aliases
    };
    const styleFromBrain = styleMap[brain.style] ?? "sword";
    const style = this.foeAnim.get(holder)?.style ?? styleFromBrain;
    return {
      holder,
      authored,
      isBoss: brain.role === "boss" || isBoss,
      name,
      homeX: holder.position.x,
      homeZ: holder.position.z,
      baseScale: holder.scale.x,
      hp: brain.hp,
      maxHp: brain.hp,
      stagger: 0,
      staggerMax: brain.staggerMax,
      state: "idle",
      stateT: 0,
      attackCd: 0,
      dir: 0,
      hitDone: false,
      stage: 1,
      flashT: 0,
      hitT: 0,
      hitMag: 0,
      kbX: 0,
      kbZ: 0,
      deadT: 0,
      aggro: brain.aggro,
      reach: brain.reach,
      speed: brain.speed,
      dmg: Math.max(2, Math.round(brain.dmg * 0.35)), // scale vs player HP curve
      windup: brain.windup,
      aoe: false,
      aoeRadius: isBoss || brain.role === "boss" ? 6 : 0,
      lastSeenX: holder.position.x,
      lastSeenZ: holder.position.z,
      alert: 0,
      animator: this.foeAnim.get(holder)?.animator,
      style,
      groundY,
      customId: null,
      maxStage: isBoss || brain.role === "boss" ? 3 : 1,
    };
  }

  /** Restore procedural foe holders (lean/scale/visibility) when leaving Play. */
  private clearFoes() {
    for (const f of this.foes) {
      if (f.authored) continue; // authored nodes are rebuilt by respawnAuthored
      f.holder.rotation.x = 0;
      f.holder.visible = true;
      f.holder.scale.setScalar(f.baseScale);
      // recover from a clamped Death/Hit pose back to a standing Idle loop
      f.animator?.forceBase("Idle");
    }
    this.foes = [];
    this.bossTelegraph?.hide();
  }

  /* =====================================================
     TEAM / ALLIES (friendly combat agents)
  ===================================================== */

  /** Build the Play-mode ally list from friendly ("ally") patrols. Mirrors
   *  buildFoes: references existing holders, re-run on every enterPlay so the
   *  team revives for a rematch. Role + stats come from the ally brain. */
  private buildAllies() {
    this.allies = [];
    for (const p of this.patrols) {
      if (!p.ally) continue;
      p.holder.visible = true;
      p.holder.rotation.x = 0;
      if (p.baseScale) p.holder.scale.setScalar(p.baseScale);
      p.holder.position.set(
        p.homeX,
        this.surfaceY(Math.round(p.homeX), Math.round(p.homeZ)) + 1,
        p.homeZ,
      );
      this.foeAnim.get(p.holder)?.animator.forceBase("Idle");
      const stats = loadoutToStats(p.ally);
      this.allies.push({
        holder: p.holder,
        name: p.ally.name || roleLabel(stats.role),
        role: stats.role,
        baseScale: p.holder.scale.x,
        homeX: p.homeX,
        homeZ: p.homeZ,
        hp: stats.hp,
        maxHp: stats.hp,
        state: "idle",
        stateT: 0,
        attackCd: 0,
        hitDone: false,
        flashT: 0,
        hitT: 0,
        hitMag: 0,
        kbX: 0,
        kbZ: 0,
        deadT: 0,
        aggro: stats.aggro,
        reach: stats.reach,
        speed: stats.speed,
        dmg: stats.dmg,
        windup: stats.windup,
        ranged: stats.ranged,
        heals: stats.heals,
        taunts: stats.taunts,
        blocks: stats.blocks,
        blockMitigation: stats.blockMitigation,
        dodges: stats.dodges,
        followDist: stats.followDist,
        healCd: 0,
        blockT: 0,
        blockCd: 0,
        dodgeInvulnT: 0,
        dodgeCd: 0,
        animator: this.foeAnim.get(p.holder)?.animator,
        style: this.foeAnim.get(p.holder)?.style ?? "sword",
      });
    }
  }

  /** Restore ally holders (lean/scale/visibility) when leaving Play. */
  private clearAllies() {
    for (const a of this.allies) {
      a.holder.rotation.x = 0;
      a.holder.visible = true;
      a.holder.scale.setScalar(a.baseScale);
      a.animator?.forceBase("Idle");
    }
    this.allies = [];
  }

  /** Step an ally toward (tx,tz), trying a fan of headings around the direct
   *  line so it routes around hills/water instead of walking into them. */
  private stepAllyToward(a: Ally, tx: number, tz: number, dt: number): boolean {
    const ax = a.holder.position.x;
    const az = a.holder.position.z;
    const base = Math.atan2(tz - az, tx - ax);
    const step = a.speed * dt;
    const offsets = [0, 0.4, -0.4, 0.85, -0.85, 1.3, -1.3, 1.9, -1.9];
    for (const off of offsets) {
      const ang = base + off;
      const nx = ax + Math.cos(ang) * step;
      const nz = az + Math.sin(ang) * step;
      if (this.canWalkTo(ax, az, nx, nz)) {
        a.holder.position.x = nx;
        a.holder.position.z = nz;
        placeFeetOnTerrain(a.holder, this.terrainFeetY(nx, nz), {
          regroundLocal: false,
        });
        a.holder.rotation.y = -ang + Math.PI / 2;
        return true;
      }
    }
    return false;
  }

  /** Find the nearest living foe to a point (an ally's target acquisition). */
  private nearestFoeTo(x: number, z: number): Foe | null {
    let best: Foe | null = null;
    let bestD = Infinity;
    for (const f of this.foes) {
      if (f.state === "dead") continue;
      const d = Math.hypot(f.holder.position.x - x, f.holder.position.z - z);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  /** Per-frame team AI. Host/solo only — peers render allies idle (allies are
   *  not yet networked). Each ally targets the nearest foe / god-dragon and
   *  engages by role: tank taunts+blocks, melee chases, ranged kites+bolts,
   *  support heals. All can dodge. Leash to player when no target in range.
   *  Before the boss fight starts, allies only hold formation behind the player. */
  private updateAllies(dt: number) {
    if (this.allies.length === 0) return;
    if (this.coopIsPeer) return; // host is the authority; peers just render
    this.navComputeThisFrame = 0; // reset the per-frame A* path-recompute budget
    for (const a of this.allies) {
      if (a.flashT > 0) a.flashT = Math.max(0, a.flashT - dt);
      if (a.healCd > 0) a.healCd -= dt;
      if (a.attackCd > 0) a.attackCd -= dt;
      if (a.blockCd > 0) a.blockCd -= dt;
      if (a.dodgeCd > 0) a.dodgeCd -= dt;
      if (a.blockT > 0) a.blockT = Math.max(0, a.blockT - dt);
      if (a.dodgeInvulnT > 0) a.dodgeInvulnT = Math.max(0, a.dodgeInvulnT - dt);

      if (a.state === "dead") {
        a.deadT -= dt;
        if (a.deadT < 0.6) a.holder.position.y -= dt * 0.5;
        if (a.deadT <= 0) a.holder.visible = false;
        continue;
      }

      // hit reaction (scale punch + decaying knockback), mirroring foes
      if (a.hitT > 0) {
        a.hitT = Math.max(0, a.hitT - dt);
        const punch =
          a.hitMag * (a.hitT > 0 ? a.hitT / (0.16 + a.hitMag * 0.14) : 0);
        a.holder.scale.setScalar(a.baseScale * (1 + punch * 0.28));
      } else if (a.holder.scale.x !== a.baseScale) {
        a.holder.scale.setScalar(a.baseScale);
      }
      if (a.kbX !== 0 || a.kbZ !== 0) {
        const nx = a.holder.position.x + a.kbX * dt;
        const nz = a.holder.position.z + a.kbZ * dt;
        if (this.canWalkTo(a.holder.position.x, a.holder.position.z, nx, nz)) {
          a.holder.position.x = nx;
          a.holder.position.z = nz;
        }
        const decay = Math.exp(-9 * dt);
        a.kbX *= decay;
        a.kbZ *= decay;
        if (Math.abs(a.kbX) < 0.05 && Math.abs(a.kbZ) < 0.05) {
          a.kbX = 0;
          a.kbZ = 0;
        }
      }

      if (a.state === "stagger") {
        a.stateT -= dt;
        if (a.stateT <= 0) {
          a.animator?.setBase("Idle");
          a.state = "chase";
        }
        continue;
      }

      const ax = a.holder.position.x;
      const az = a.holder.position.z;
      const distToPlayer = Math.hypot(
        this.playPos.x - ax,
        this.playPos.z - az,
      );

      // RTS unit orders (auto-harvest / auto-profession) — before combat hold
      const allyIdx = this.allies.indexOf(a);
      const unitOrder = getOrder(allyUnitId(allyIdx, a.name));
      if (unitOrder?.kind === "auto_harvest") {
        this.runAllyAutoHarvest(a, unitOrder, dt);
        continue;
      }
      if (unitOrder?.kind === "auto_profession") {
        this.runAllyAutoProfession(a, unitOrder, dt);
        continue;
      }

      // support: mend the player + wounded allies on cooldown regardless of state
      if (a.heals && a.healCd <= 0) {
        let healed = false;
        if (
          !this.playDead &&
          this.playHealth < this.playMaxHealth &&
          distToPlayer < a.reach
        ) {
          this.playHealth = Math.min(
            this.playMaxHealth,
            this.playHealth + Math.ceil(this.playMaxHealth * 0.18),
          );
          healed = true;
        }
        for (const o of this.allies) {
          if (o === a || o.state === "dead" || o.hp >= o.maxHp) continue;
          if (
            Math.hypot(o.holder.position.x - ax, o.holder.position.z - az) <
            a.reach
          ) {
            o.hp = Math.min(o.maxHp, o.hp + Math.ceil(o.maxHp * 0.18));
            o.flashT = 0.2;
            healed = true;
          }
        }
        if (healed) {
          a.healCd = 4;
          a.animator?.playOnce(["MagicCast", "GreatSword", "Punch"], {
            fit: 0.7,
            fade: 0.08,
          });
          this.emitCombat(true);
        }
      }

      // Pre-fight: hold staggered posts behind the player (no combat yet).
      if (!this.bossFightActive) {
        const idx = this.allies.indexOf(a);
        const behind = this.allyHoldBehindPoint(idx);
        const holdDist = Math.hypot(behind.x - ax, behind.z - az);
        if (holdDist > 0.55) {
          a.state = "chase";
          a.animator?.setBase(a.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
          this.stepAllyToward(a, behind.x, behind.z, dt);
        } else {
          a.state = "idle";
          a.animator?.setBase("Idle");
          // face the same way as the player / arena
          a.holder.rotation.y = this.playYaw + Math.PI;
        }
        continue;
      }

      // Prefer living voxel foe; else god-dragon roost target
      const foe = this.nearestFoeTo(ax, az);
      const dragonTgt = !foe ? this.nearestGodDragonTo(ax, az) : null;
      const tx = foe
        ? foe.holder.position.x
        : dragonTgt
          ? dragonTgt.x
          : 0;
      const tz = foe
        ? foe.holder.position.z
        : dragonTgt
          ? dragonTgt.z
          : 0;
      const foeDist = foe
        ? Math.hypot(foe.holder.position.x - ax, foe.holder.position.z - az)
        : dragonTgt
          ? dragonTgt.dist
          : Infinity;
      // only engage a foe within the ally's aggro AND not too far from the
      // player (the leash) — protectors don't wander off across the map
      const tooFarFromPlayer = distToPlayer > a.followDist + a.aggro;
      const engage =
        (foe || dragonTgt) && foeDist < a.aggro + (dragonTgt ? 12 : 0) && !tooFarFromPlayer;

      // leash: no foe to fight (or out of leash) → regroup on the player
      if (!engage) {
        if (distToPlayer > a.followDist) {
          a.state = "chase";
          a.animator?.setBase(a.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
          const wp = this.navWaypoint(a, ax, az, this.playPos.x, this.playPos.z, dt);
          const moved = wp
            ? this.stepAllyToward(a, wp.x, wp.z, dt)
            : this.stepAllyToward(a, this.playPos.x, this.playPos.z, dt);
          if (!moved && a.nav) a.nav.idx = a.nav.path.length;
        } else {
          a.state = "idle";
          a.animator?.setBase("Idle");
        }
        continue;
      }

      // face target
      a.holder.rotation.y =
        -Math.atan2(tz - az, tx - ax) + Math.PI / 2;

      // Threat reaction: block / dodge when foe telegraphs or god-dragon is close
      if (
        a.state !== "windup" &&
        a.state !== "strike" &&
        foeDist < (a.ranged ? 8 : a.reach * 2.2)
      ) {
        const threatened =
          (!!foe && (foe.state === "windup" || foe.state === "strike")) ||
          (!!dragonTgt && foeDist < 10);
        if (threatened) {
          this.allyDefend(a, ax, az, tx, tz);
        }
      }

      if (a.state === "recover") {
        a.stateT -= dt;
        if (a.stateT <= 0) {
          a.state = "chase";
          a.animator?.setBase(a.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
        }
        continue;
      }
      if (a.state === "windup") {
        a.stateT -= dt;
        if (a.stateT <= 0) {
          a.state = "strike";
          a.stateT = 0.18;
          a.hitDone = false;
        }
        continue;
      }
      if (a.state === "strike") {
        if (!a.hitDone) {
          a.hitDone = true;
          this.allyStrike(a, foe, dragonTgt);
        }
        a.stateT -= dt;
        if (a.stateT <= 0) {
          a.state = "recover";
          a.stateT = a.ranged ? 0.4 : 0.6;
          a.attackCd = a.ranged ? 1.1 : 0.9;
        }
        continue;
      }

      // idle/chase → close to engagement range, then attack
      const meleeReach = a.ranged ? a.reach : a.reach + (dragonTgt ? 6 : 0);
      const inRange = a.ranged
        ? foeDist <= a.reach &&
          (foe
            ? this.hasLineOfSight(ax, az, tx, tz)
            : true)
        : foeDist <= meleeReach;
      if (inRange && a.attackCd <= 0 && a.blockT <= 0) {
        a.state = "windup";
        a.stateT = a.windup;
        a.hitDone = false;
        this.playAllyAttack(a);
      } else if (a.ranged && foeDist < a.reach * 0.5) {
        // ranged kiter — back away a little to keep distance
        a.state = "chase";
        a.animator?.setBase(["Run"]);
        this.stepAllyToward(
          a,
          ax + (ax - tx),
          az + (az - tz),
          dt,
        );
      } else if (!inRange) {
        a.state = "chase";
        a.animator?.setBase(a.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
        const wp = this.navWaypoint(a, ax, az, tx, tz, dt);
        const moved = wp
          ? this.stepAllyToward(a, wp.x, wp.z, dt)
          : this.stepAllyToward(a, tx, tz, dt);
        if (!moved && a.nav) a.nav.idx = a.nav.path.length;
      }
    }
  }

  /** Tank/melee raise guard; everyone with dodges can roll sideways off threat. */
  private allyDefend(
    a: Ally,
    ax: number,
    az: number,
    tx: number,
    tz: number,
  ): void {
    // Prefer block for tanks; dodge for ranged/support; melee mixes both
    const preferBlock =
      a.blocks && a.blockCd <= 0 && (a.taunts || a.role === "melee");
    if (preferBlock && a.blockCd <= 0) {
      a.blockT = a.taunts ? 0.75 : 0.45;
      a.blockCd = a.taunts ? 1.6 : 2.2;
      a.animator?.playOnce(["Block", "Guard", "SwordAttack", "Punch"], {
        fit: 0.55,
        fade: 0.06,
      });
      return;
    }
    if (a.dodges && a.dodgeCd <= 0) {
      a.dodgeCd = 2.0;
      a.dodgeInvulnT = 0.38;
      a.blockT = 0;
      const ang = Math.atan2(tz - az, tx - ax) + (Math.random() > 0.5 ? 1 : -1) * (Math.PI / 2);
      const step = 3.2;
      const nx = ax + Math.cos(ang) * step;
      const nz = az + Math.sin(ang) * step;
      if (this.canWalkTo(ax, az, nx, nz)) {
        a.holder.position.x = nx;
        a.holder.position.z = nz;
        placeFeetOnTerrain(a.holder, this.terrainFeetY(nx, nz), {
          regroundLocal: false,
        });
      }
      a.animator?.playOnce(["Dodge", "Roll", "Run", "SwordRun"], {
        fit: 0.4,
        fade: 0.05,
      });
    }
  }

  /** Closest living god-dragon body (danger-room roost fights). */
  private nearestGodDragonTo(
    x: number,
    z: number,
  ): { x: number; y: number; z: number; dist: number } | null {
    if (!this.godDragonArena) return null;
    let best: { x: number; y: number; z: number; dist: number } | null = null;
    for (const b of this.godDragonArena.list) {
      if (b.dead) continue;
      const p = b.group.position;
      const d = Math.hypot(p.x - x, p.z - z);
      if (!best || d < best.dist) best = { x: p.x, y: p.y, z: p.z, dist: d };
    }
    return best;
  }

  /** Play an ally's attack clip (matches its style/role). */
  private playAllyAttack(a: Ally) {
    if (!a.animator) return;
    const names: string[] = a.ranged
      ? ["BowDraw", "SwordAttack", "Punch"]
      : a.style === "magic"
        ? ["MagicCast", "GreatSword"]
        : ["SwordAttack", "GreatSword"];
    a.animator.playOnce(names, { fit: a.windup + 0.6, fade: 0.08 });
  }

  /** Resolve an ally's landed hit: voxel foe and/or god-dragon body.
   *  Taunting tanks yank foe awareness onto themselves. */
  private allyStrike(
    a: Ally,
    foe: Foe | null,
    dragonTgt: { x: number; y: number; z: number; dist: number } | null,
  ) {
    const ax = a.holder.position.x;
    const az = a.holder.position.z;
    const ay = a.holder.position.y + 1.2;

    if (foe && foe.state !== "dead") {
      const tx = foe.holder.position.x;
      const tz = foe.holder.position.z;
      if (a.ranged) {
        this.spawnVisualProjectile(
          ax,
          ay,
          az,
          tx - ax,
          foe.holder.position.y + 1.0 - ay,
          tz - az,
        );
      }
      this.damageFoe(foe, a.dmg);
      if (a.taunts) {
        foe.lastSeenX = ax;
        foe.lastSeenZ = az;
        foe.alert = Math.max(foe.alert, 5);
      }
    }

    // Danger-room god dragons: allies contribute real damage
    if (this.godDragonArena && dragonTgt) {
      const origin = new THREE.Vector3(ax, a.holder.position.y + 1, az);
      const dx = dragonTgt.x - ax;
      const dz = dragonTgt.z - az;
      const len = Math.hypot(dx, dz) || 1;
      const bossDmg = a.ranged ? a.dmg * 2.2 : a.dmg * 2.8;
      const landed = this.godDragonArena.applyPlayerMelee(
        origin,
        dx / len,
        dz / len,
        (a.ranged ? a.reach : a.reach + 6) + 4,
        a.ranged ? -1 : 0.15, // ranged: ignore facing cone
        bossDmg,
      );
      if (landed && a.ranged) {
        this.spawnVisualProjectile(
          ax,
          ay,
          az,
          dx,
          dragonTgt.y - ay,
          dz,
        );
      }
      if (landed) {
        this.spawnHitFx(dragonTgt.x, dragonTgt.y, dragonTgt.z, 0.35);
        this.emitCombat(true);
      }
    }
  }

  /** Apply damage to an ally (foe / god-dragon strikes). Dodge i-frames fully
   *  avoid; active block mitigates. Death sinks the body until next enterPlay. */
  private damageAlly(a: Ally, dmg: number) {
    if (a.state === "dead") return;
    if (a.dodgeInvulnT > 0) {
      // clean dodge — spark only
      this.spawnHitFx(
        a.holder.position.x,
        a.holder.position.y + 1.2,
        a.holder.position.z,
        0.12,
      );
      return;
    }
    let applied = dmg;
    if (a.blockT > 0 && a.blockMitigation > 0) {
      applied = Math.max(1, Math.ceil(dmg * (1 - a.blockMitigation)));
      a.animator?.playOnce(["Block", "Guard", "Hit"], { fit: 0.35, fade: 0.05 });
    }
    a.hp -= applied;
    a.flashT = 0.18;
    const mag = Math.max(0.18, Math.min(1, applied / 30));
    a.hitT = 0.16 + mag * 0.14;
    a.hitMag = mag;
    this.spawnHitFx(
      a.holder.position.x,
      a.holder.position.y + 1.0,
      a.holder.position.z,
      mag,
    );
    if (a.hp <= 0) {
      a.hp = 0;
      a.state = "dead";
      a.deadT = a.animator ? 2.2 : 1.4;
      a.animator?.playOnce("Death", { hold: true, fade: 0.15 });
      this.emitCombat(true);
      return;
    }
    if (a.blockT <= 0) a.animator?.playOnce("Hit");
    this.emitCombat(true);
  }

  /* =====================================================
     CO-OP COMBAT SYNC (host-authority foes + relayed actions)
  ===================================================== */

  /** True when this client is a co-op session member that is NOT the host — i.e.
   *  it must render the host's foe state rather than run its own foe AI. */
  private get coopIsPeer(): boolean {
    return this.coopActive && !this.coopHost;
  }

  /** Set this client's co-op role. `active` toggles co-op sync on/off; `isHost`
   *  marks this client as the foe authority. Called by the co-op hook on session
   *  start/leave. Clearing it also drops any buffered host foe snapshots. */
  setCoopRole(active: boolean, isHost: boolean): void {
    this.coopActive = active;
    this.coopHost = isHost;
    if (!active || isHost) this.remoteFoeStates.clear();
  }

  /** Host → peers: a compact snapshot of every live foe (pos / facing / hp /
   *  state / boss stage). Indexed by the foe's array position so it resolves to
   *  the same deterministic entity on every client. Empty unless in Play mode. */
  getFoeSnapshots(): FoeSnapshot[] {
    if (this.mode !== "play") return [];
    const out: FoeSnapshot[] = [];
    for (let i = 0; i < this.foes.length; i++) {
      const f = this.foes[i];
      if (!f.holder.visible) continue;
      out.push({
        i,
        x: f.holder.position.x,
        y: f.holder.position.y,
        z: f.holder.position.z,
        ry: f.holder.rotation.y,
        hp: f.hp,
        st: Math.max(0, FOE_STATES.indexOf(f.state)),
        stg: f.stage,
        bz: f.isBoss,
      });
    }
    return out;
  }

  /** Peer: receive the host's latest foe snapshots. Replaces the buffer wholesale
   *  so foes the host no longer reports (e.g. fully sunk corpses) stop updating. */
  applyRemoteFoes(snaps: FoeSnapshot[]): void {
    if (this.disposed || !this.coopIsPeer) return;
    this.remoteFoeStates.clear();
    for (const s of snaps) this.remoteFoeStates.set(s.i, s);
  }

  /** Peer per-frame: drive local foe holders toward the host's snapshots
   *  (smoothed pos/facing) and fire the matching clips on state transitions.
   *  Does NOT tick the animator — humanoids are ticked centrally in animate(). */
  private applyRemoteFoeStates(dt: number): void {
    const k = Math.min(1, dt * 12);
    for (let i = 0; i < this.foes.length; i++) {
      const f = this.foes[i];
      // dead foes sink + hide locally (mirrors the host) regardless of whether
      // the host still reports them — its corpse stops broadcasting once hidden
      if (f.state === "dead") {
        f.deadT -= dt;
        if (f.deadT < 0.6) f.holder.position.y -= dt * 0.5;
        if (f.deadT <= 0) f.holder.visible = false;
        continue;
      }
      const s = this.remoteFoeStates.get(i);
      if (!s) continue;
      f.holder.visible = true;
      f.holder.position.x += (s.x - f.holder.position.x) * k;
      f.holder.position.y += (s.y - f.holder.position.y) * k;
      f.holder.position.z += (s.z - f.holder.position.z) * k;
      f.holder.rotation.y = this.lerpAngle(f.holder.rotation.y, s.ry, k);
      f.hp = s.hp;
      f.stage = s.stg;
      const ns = FOE_STATES[s.st] ?? "idle";
      if (ns !== f.state) {
        this.driveRemoteFoeAnim(f, ns);
        if (ns === "dead") f.deadT = f.animator ? 2.2 : 1.4;
        f.state = ns;
      }
    }
  }

  /** Pick the clip for a peer-rendered foe's new state (transition-driven). */
  private driveRemoteFoeAnim(f: Foe, ns: FoeState): void {
    if (!f.animator) return;
    switch (ns) {
      case "dead":
        f.animator.playOnce("Death", { hold: true, fade: 0.15 });
        break;
      case "stagger":
        f.animator.playOnce(["Hit", "Stagger"], { fade: 0.08 });
        break;
      case "windup":
        this.playFoeAttack(f);
        break;
      case "chase":
        f.animator.setBase(f.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
        break;
      case "strike":
        // covered by the windup attack clip — keep it playing
        break;
      default:
        f.animator.setBase("Idle");
        break;
    }
  }

  /** Host: a peer reported landing `dmg` on foe `h.i`. The host is the foe
   *  authority, so it applies the damage (and re-broadcasts the result). */
  applyRemoteHit(h: CoopHit): void {
    if (this.disposed || this.coopIsPeer) return;
    const f = this.foes[h.i];
    if (!f || f.state === "dead") return;
    this.damageFoe(f, h.dmg);
  }

  /** Peer: the host reported that foe `foeIdx` struck us for `dmg`. A perfectly
   *  timed parry (window still open when the blow arrives) negates the blow AND
   *  reports back to the host so it staggers that foe — mirroring the local
   *  player's parry-stagger. AOE slams are unblockable (dodge only). Otherwise
   *  apply the damage locally — our damagePlayer still honors our armor + dodge
   *  i-frames, and our own death/respawn runs locally and is mirrored back to the
   *  host via getLocalPlayerState (so the host stops targeting a dead peer). */
  applyRemotePlayerHit(foeIdx: number, dmg: number, aoe = false): void {
    if (this.disposed || !this.coopIsPeer || this.mode !== "play") return;
    if (!aoe && !this.playDead && !this.isPlayerInvuln() && this.playParryT > 0) {
      // perfect parry: take no damage and tell the host to stagger the foe
      this.onCoopPlayerParry?.(foeIdx);
      this.emitCombat(true);
      return;
    }
    this.damagePlayer(dmg);
  }

  /** Host: a peer reported a perfect parry against foe `foeIdx`. The host is the
   *  foe authority, so it applies the stagger (mirrors the local parry-stagger)
   *  and re-broadcasts the foe state in its next snapshot. */
  applyRemotePlayerParry(foeIdx: number): void {
    if (this.disposed || this.coopIsPeer) return;
    const f = this.foes[foeIdx];
    if (!f || f.state === "dead") return;
    f.state = "stagger";
    f.stateT = 1.8;
    f.stagger = 0;
    if (f.animator) f.animator.playOnce("Hit");
    else f.holder.rotation.x = -0.35;
  }

  /** Any client: another player landed a PvP hit on us for `dmg`. Apply it to
   *  our own local player (our own armor / dodge i-frames / death + respawn). No
   *  host/peer role gate — PvP is symmetric, unlike the host-authoritative
   *  foe→player relay. The attacker already filtered out party friendlies. */
  applyRemotePvpHit(dmg: number): void {
    if (this.disposed || !this.coopActive || this.mode !== "play") return;
    this.damagePlayer(dmg);
  }

  /** Co-op PvP: deal a player-sourced hit (melee cone / projectile / explosion)
   *  to every embodied, living remote player that is NOT in our party and whose
   *  body position passes `test`. Relays the damage to each (they apply it
   *  locally) and plays a local impact spark. No-op outside an active co-op
   *  session. Returns true if at least one player was struck. */
  private hitRemotePlayers(
    dmg: number,
    test: (x: number, y: number, z: number) => boolean,
  ): boolean {
    if (!this.coopActive || dmg <= 0) return false;
    let landed = false;
    for (const [id, s] of this.remoteStates) {
      if (!s.embodied || s.dead) continue;
      if (this.samePartyAs(s.party)) continue; // friendly — never hurt teammates
      // prefer the smoothed avatar position (honest to what we see) when built
      const r = this.remoteAvatars.get(id);
      const x = r ? r.holder.position.x : s.x;
      const y = r ? r.holder.position.y : s.y;
      const z = r ? r.holder.position.z : s.z;
      if (!test(x, y, z)) continue;
      this.onCoopPvpHit?.(id, dmg);
      this.spawnHitFx(x, y + 1.0, z, Math.max(0.18, Math.min(1, dmg / 30)));
      landed = true;
    }
    return landed;
  }

  /** Host-only (foe authority): every player a foe may target — our own local
   *  player plus each embodied, living peer. Used by updateFoes for proximity /
   *  line-of-sight targeting and to route a strike's damage to whoever it hit. */
  private collectFoeTargets(): FoeTarget[] {
    const out: FoeTarget[] = [];
    if (this.mode === "play" && !this.playDead)
      out.push({ x: this.playPos.x, y: this.playPos.y, z: this.playPos.z, id: null });
    for (const [id, s] of this.remoteStates) {
      if (s.embodied && !s.dead) out.push({ x: s.x, y: s.y, z: s.z, id });
    }
    // friendly allies are valid foe targets too, so the team genuinely soaks
    // damage (tanks pull aggro). Routed to damageAlly() in the strike handler.
    for (const a of this.allies) {
      if (a.state === "dead") continue;
      out.push({
        x: a.holder.position.x,
        y: a.holder.position.y,
        z: a.holder.position.z,
        id: null,
        allyRef: a,
      });
    }
    return out;
  }

  /** Any client: render another player's relayed combat action — a swing clip on
   *  their avatar, or a bow pose + a visual (non-damaging) bolt for a shot. */
  applyRemoteAction(id: string, a: CoopAction): void {
    if (this.disposed) return;
    const r = this.remoteAvatars.get(id);
    if (a.kind === "melee") {
      r?.animator?.playOnce(["SwordAttack", "GreatSword", "Punch"], {
        fit: ATTACK_DUR,
        fade: 0.08,
      });
      return;
    }
    if (a.kind === "spell") {
      // cast pose + a purely visual effect — the caster's client owns all the
      // damage (foe hits relay to the host; PvP is attacker-authoritative)
      r?.animator?.playOnce(["MagicCast", "MagicArea", "Punch"], {
        fit: 0.6,
        fade: 0.08,
      });
      switch (a.spell) {
        case "fireball":
          this.spawnVisualProjectile(a.ox, a.oy, a.oz, a.dx, a.dy, a.dz, "fire");
          break;
        case "blizzard":
          this.spawnBlizzard(a.ox, a.oy, a.oz, true);
          break;
        case "heal":
        case "barrier":
        case "push":
          this.spawnHitFx(a.ox, a.oy + 1.2, a.oz, 0.5);
          break;
      }
      return;
    }
    if (a.kind === "throw") {
      // overhand pose + a visual lobbed bomb; only the thrower's client deals
      // damage (foe hits relay to the host; PvP is attacker-authoritative)
      r?.animator?.playOnce(["Punch", "SwordAttack"], {
        fit: 0.45,
        fade: 0.08,
      });
      this.spawnVisualProjectile(a.ox, a.oy, a.oz, a.dx, a.dy, a.dz, "thrown", a.explode);
      return;
    }
    // shoot: bow pose on the avatar + a purely visual bolt that everyone sees
    r?.animator?.playOnce(["BowDraw", "MagicCast", "SwordAttack", "Punch"], {
      fit: 0.5,
      fade: 0.08,
    });
    this.spawnVisualProjectile(a.ox, a.oy, a.oz, a.dx, a.dy, a.dz);
  }

  /** Spawn a non-damaging tracer bolt (shares the projectile geo/material) so a
   *  remote player's shot is visible. Advanced + culled in updateCoopProjectiles. */
  private spawnVisualProjectile(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    kind: "bolt" | "fire" | "thrown" = "bolt",
    flash = false,
  ): void {
    if (!this.projGeo) this.projGeo = new THREE.SphereGeometry(0.16, 8, 8);
    if (!this.projMat)
      this.projMat = new THREE.MeshBasicMaterial({ color: 0x66ddff });
    if (kind === "fire" && !this.fireMat)
      this.fireMat = new THREE.MeshBasicMaterial({ color: 0xff7722 });
    const dir = new THREE.Vector3(dx, dy, dz);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    // thrown bombs use the same TNT-model-or-sphere mesh as local throws
    const mesh: THREE.Object3D =
      kind === "thrown"
        ? this.makeThrownMesh()
        : new THREE.Mesh(
            this.projGeo,
            kind === "fire" ? this.fireMat! : this.projMat,
          );
    if (kind === "fire") mesh.scale.setScalar(1.9);
    mesh.position.set(ox, oy, oz);
    mesh.renderOrder = 998;
    this.scene.add(mesh);
    this.coopProjectiles.push({
      mesh,
      vel: dir.multiplyScalar(
        kind === "fire"
          ? FIREBALL_SPEED
          : kind === "thrown"
            ? THROW_SPEED
            : PROJ_SPEED,
      ),
      life: kind === "fire" ? 3 : kind === "thrown" ? 4 : 2.5,
      gravity: kind === "thrown",
      flash: kind === "thrown" && flash,
    });
  }

  /** Advance the visual-only co-op bolts; expire by terrain hit / lifetime.
   *  Meshes share cached geo/material — detach only, never dispose per-shot. */
  private updateCoopProjectiles(dt: number): void {
    if (this.coopProjectiles.length === 0) return;
    for (let i = this.coopProjectiles.length - 1; i >= 0; i--) {
      const p = this.coopProjectiles[i];
      if (p.gravity) p.vel.y -= ARROW_GRAVITY * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.life -= dt;
      let hit = p.life <= 0;
      if (!hit) {
        const px = Math.round(p.mesh.position.x);
        const pz = Math.round(p.mesh.position.z);
        if (p.mesh.position.y <= this.surfaceY(px, pz) + 0.1) hit = true;
        else if (this.solidAtCell(px, Math.round(p.mesh.position.y), pz))
          hit = true;
      }
      if (hit) {
        // a remote bomb detonates where it lands with the full bomb FX
        // package (visual/audio only — the thrower's client owns all damage)
        if (p.flash)
          this.spawnTrapFx(
            "bomb",
            p.mesh.position.x,
            p.mesh.position.y - 0.3,
            p.mesh.position.z,
          );
        this.scene.remove(p.mesh);
        this.coopProjectiles.splice(i, 1);
      }
    }
  }

  /** Detach all visual co-op bolts (shared geo/material survive). */
  private clearCoopProjectiles(): void {
    for (const p of this.coopProjectiles) this.scene.remove(p.mesh);
    this.coopProjectiles = [];
  }

  /** Apply a peer's transient (non-persisted) Play-mode terrain change — mining.
   *  Mutates + remeshes the cell but never writes it to the saved scene. */
  applyRemoteTransient(e: RemoteBlockEdit): void {
    if (this.disposed) return;
    if (e.y < WORLD_FLOOR || e.y > 255) return;
    this.mutateCell(e.x, e.y, e.z, e.type);
    for (const [tox, toz] of this.tileOriginsForCell(e.x, e.z))
      this.remeshTile(tox, toz);
  }

  /** True if nothing in the terrain blocks a straight sight-line from (ax,az) to
   *  (bx,bz). Samples surface heights along the ray against a linearly-interpolated
   *  eye-height line, so a foe behind a hill or wall can't "see" the player. */
  private hasLineOfSight(
    ax: number,
    az: number,
    bx: number,
    bz: number,
  ): boolean {
    const dx = bx - ax;
    const dz = bz - az;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.001) return true;
    if (dist > 42) return false; // beyond sight range
    const eyeA = this.surfaceY(Math.round(ax), Math.round(az)) + 1.4;
    const eyeB = this.playPos.y + PLAYER_EYE * 0.8;
    const steps = Math.max(2, Math.ceil(dist));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = ax + dx * t;
      const sz = az + dz * t;
      const ground = this.surfaceY(Math.round(sx), Math.round(sz));
      const sight = eyeA + (eyeB - eyeA) * t;
      if (ground > sight + 0.3) return false; // terrain crests above the ray
    }
    return true;
  }

  /** Dungeon pathfinding: pick the next world-space waypoint a combatant should
   *  steer toward to reach (tx,tz) through rooms/doorways, or null to let the
   *  caller fall back to the open-world "fan of headings" steering (no dungeon,
   *  off the grid, same cell as the target, or no path found). The agent caches
   *  its A* path in `agent.nav` and only recomputes when the target crosses into
   *  a new grid cell, the path runs out, or it gets blocked — throttled per agent
   *  (NAV_RECOMPUTE_CD) and capped per frame (navComputeThisFrame budget). */
  private navWaypoint(
    agent: { nav?: NavState },
    fx: number,
    fz: number,
    tx: number,
    tz: number,
    dt: number,
  ): { x: number; z: number } | null {
    const d = this.dungeon;
    const grid = this.navGrid;
    if (!this.dungeonActive || !d || !grid) return null;
    const sgx = Math.floor((fx - d.ox) / d.cell);
    const sgz = Math.floor((fz - d.oz) / d.cell);
    const ggx = Math.floor((tx - d.ox) / d.cell);
    const ggz = Math.floor((tz - d.oz) / d.cell);
    if (sgx < 0 || sgx >= d.gw || sgz < 0 || sgz >= d.gh) return null;
    if (ggx < 0 || ggx >= d.gw || ggz < 0 || ggz >= d.gh) return null;
    // already in the target's cell — close enough to steer directly
    if (sgx === ggx && sgz === ggz) {
      agent.nav = undefined;
      return null;
    }
    let nav = agent.nav;
    if (nav) nav.cooldown -= dt;
    const stale =
      !nav ||
      nav.goalGX !== ggx ||
      nav.goalGZ !== ggz ||
      nav.idx >= nav.path.length;
    if (
      stale &&
      (!nav || nav.cooldown <= 0) &&
      this.navComputeThisFrame < NAV_BUDGET_PER_FRAME
    ) {
      this.navComputeThisFrame++;
      const cells = findPath(grid, sgx, sgz, ggx, ggz);
      if (cells && cells.length > 1) {
        // world-space cell centers, skipping the start cell we're already in
        const path = cells.slice(1).map((c) => ({
          x: d.ox + c.x * d.cell + d.cell / 2,
          z: d.oz + c.z * d.cell + d.cell / 2,
        }));
        nav = { path, idx: 0, goalGX: ggx, goalGZ: ggz, cooldown: NAV_RECOMPUTE_CD };
        agent.nav = nav;
      } else {
        // no path — back off A* for a bit and fall back to steering
        agent.nav = {
          path: [],
          idx: 0,
          goalGX: ggx,
          goalGZ: ggz,
          cooldown: NAV_RECOMPUTE_CD,
        };
        return null;
      }
    }
    if (!nav || nav.idx >= nav.path.length) return null;
    // advance past waypoints we've already reached
    const reachR = d.cell * 0.6;
    let wp = nav.path[nav.idx];
    while (
      nav.idx < nav.path.length &&
      Math.hypot(wp.x - fx, wp.z - fz) < reachR
    ) {
      nav.idx++;
      if (nav.idx < nav.path.length) wp = nav.path[nav.idx];
    }
    if (nav.idx >= nav.path.length) return null; // reached the goal cell
    return wp;
  }

  /** Step a foe toward (tx,tz), trying the direct heading first and then a fan of
   *  ever-wider candidate angles so it steers around hills/water/cliffs instead
   *  of jamming straight into the obstacle. Returns whether it actually moved. */
  private stepFoeToward(f: Foe, tx: number, tz: number, dt: number): boolean {
    const fx = f.holder.position.x;
    const fz = f.holder.position.z;
    const base = Math.atan2(tz - fz, tx - fx);
    // blizzard chill: crawl at reduced speed while the slow timer is live
    const chilled = f.slowT !== undefined && f.slowT > 0;
    const step = f.speed * (chilled ? BLIZZARD_SLOW : 1) * dt;
    const offsets = [0, 0.4, -0.4, 0.85, -0.85, 1.3, -1.3, 1.9, -1.9];
    for (const off of offsets) {
      const a = base + off;
      const nx = fx + Math.cos(a) * step;
      const nz = fz + Math.sin(a) * step;
      if (f.groundY != null || this.canWalkTo(fx, fz, nx, nz)) {
        f.holder.position.x = nx;
        f.holder.position.z = nz;
        // Feet on terrain (same SSOT as player) — never hip height
        placeFeetOnTerrain(
          f.holder,
          this.terrainFeetY(nx, nz, f.groundY),
          { regroundLocal: false },
        );
        f.holder.rotation.y = -a + Math.PI / 2;
        return true;
      }
    }
    return false;
  }

  /** Drop the setup-screen-disabled items/blocks from a loot roll. Reads the
   *  live scene's content config, so relayed content changes apply instantly. */
  private filterLoot(stacks: LootStack[]): LootStack[] {
    return filterLootStacks(
      this.scene_?.content,
      stacks,
      (id) => blockMeta(id)?.category,
    );
  }

  /** A loud action (e.g. the player swinging) alerts nearby foes — they snap to
   *  the noise position and start investigating even without line of sight. */
  private wakeFoes(x: number, z: number, radius: number) {
    for (const f of this.foes) {
      if (f.state === "dead") continue;
      const d = Math.hypot(f.holder.position.x - x, f.holder.position.z - z);
      if (d > radius) continue;
      f.lastSeenX = x;
      f.lastSeenZ = z;
      f.alert = Math.max(f.alert, f.isBoss ? 8 : 5);
      if (f.state === "idle") {
        f.state = "chase";
        f.animator?.setBase(f.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
      }
    }
  }

  private updateFoes(dt: number) {
    if (this.foes.length === 0) return;
    // co-op peers don't run foe AI — the host is the foe authority. Render its
    // last-broadcast snapshots (lerp pos/face, drive clips) and bail.
    if (this.coopIsPeer) {
      this.applyRemoteFoeStates(dt);
      return;
    }
    // host is the foe authority: foes can target ANY connected player (our own
    // local player + every embodied, living peer), picking the nearest each tick.
    const targets = this.collectFoeTargets();
    this.navComputeThisFrame = 0; // reset the per-frame A* path-recompute budget
    // setup-screen aggression: scales the engagement range each tick (passive=0
    // → foes never initiate; they still retaliate via wakeFoes/damage chase).
    const aggroMul = aggressionScale(this.scene_?.content);
    let bossTelegraphing = false;
    for (const f of this.foes) {
      if (f.flashT > 0) f.flashT = Math.max(0, f.flashT - dt);
      if (f.state === "dead") {
        f.deadT -= dt;
        if (f.animator) {
          // the Death clip lays it down; just sink gently near the end so the
          // body disappears below the surface
          if (f.deadT < 0.6) f.holder.position.y -= dt * 0.5;
        } else {
          // static mesh: sink + topple, then drop out of sight
          f.holder.rotation.x = Math.min(1.4, f.holder.rotation.x + dt * 1.8);
          f.holder.position.y -= dt * 0.8;
        }
        if (f.deadT <= 0) f.holder.visible = false;
        continue;
      }
      // blizzard chill wears off
      if (f.slowT !== undefined && f.slowT > 0)
        f.slowT = Math.max(0, f.slowT - dt);
      // hit reaction: a brief scale "punch" + decaying knockback shove. Both
      // scale with the blow so heavier crafted weapons read harder on impact.
      if (f.hitT > 0) {
        f.hitT = Math.max(0, f.hitT - dt);
        const punch = f.hitMag * (f.hitT > 0 ? f.hitT / (0.16 + f.hitMag * 0.14) : 0);
        f.holder.scale.setScalar(f.baseScale * (1 + punch * 0.28));
      } else if (f.holder.scale.x !== f.baseScale) {
        f.holder.scale.setScalar(f.baseScale);
      }
      if (f.kbX !== 0 || f.kbZ !== 0) {
        const nx = f.holder.position.x + f.kbX * dt;
        const nz = f.holder.position.z + f.kbZ * dt;
        // only shove into walkable space (pinned foes ignore the cliff test)
        if (f.groundY != null || this.canWalkTo(f.holder.position.x, f.holder.position.z, nx, nz)) {
          f.holder.position.x = nx;
          f.holder.position.z = nz;
        }
        const decay = Math.exp(-9 * dt);
        f.kbX *= decay;
        f.kbZ *= decay;
        if (Math.abs(f.kbX) < 0.05 && Math.abs(f.kbZ) < 0.05) {
          f.kbX = 0;
          f.kbZ = 0;
        }
      }
      // pick the nearest player as this foe's target (host's local player +
      // embodied peers). Falls back to the foe's own spot when nobody is around
      // (dist = ∞ keeps it from aggroing / striking).
      let tgt: FoeTarget | null = null;
      let bestD = Infinity;
      for (const t of targets) {
        const d = Math.hypot(t.x - f.holder.position.x, t.z - f.holder.position.z);
        if (d < bestD) {
          bestD = d;
          tgt = t;
        }
      }
      const px = tgt ? tgt.x : f.holder.position.x;
      const pz = tgt ? tgt.z : f.holder.position.z;
      const py = tgt ? tgt.y : f.holder.position.y;
      const dx = px - f.holder.position.x;
      const dz = pz - f.holder.position.z;
      const dist = tgt ? Math.hypot(dx, dz) : Infinity;
      // vertical gap between the player and this foe — distance is horizontal, so
      // this gate stops foes (esp. Y-pinned underground ones) engaging/striking
      // the player through the floor/ceiling from far above or below.
      const dy = Math.abs(py - f.holder.position.y);
      const inVertRange = dy < FOE_VERT_RANGE;
      const angle = Math.atan2(dz, dx);
      // awareness: only "see" the player within sight range and with a clear
      // line over the terrain. Seeing refreshes the last-known position + a
      // memory timer the foe keeps pursuing after losing sight.
      // underground foes use distance-only awareness — the terrain-crest LOS
      // test samples the far-above surface and would always block their sight.
      const los =
        inVertRange &&
        dist < f.aggro * 1.6 * aggroMul &&
        (f.groundY != null ||
          this.hasLineOfSight(
            f.holder.position.x,
            f.holder.position.z,
            px,
            pz,
          ));
      if (los) {
        f.lastSeenX = px;
        f.lastSeenZ = pz;
        f.alert = f.isBoss ? 8 : 5;
      } else if (f.alert > 0) {
        f.alert = Math.max(0, f.alert - dt);
      }
      // face the player only while actively engaged; idle/searching foes keep
      // their current facing instead of magically tracking the player
      if (
        los ||
        f.state === "windup" ||
        f.state === "strike" ||
        f.state === "stagger"
      )
        f.holder.rotation.y = -angle + Math.PI / 2;

      if (f.state === "stagger") {
        if (!f.animator) f.holder.rotation.x = -0.35;
        f.stateT -= dt;
        if (f.stateT <= 0) {
          if (f.animator) f.animator.setBase("Idle");
          else f.holder.rotation.x = 0;
          f.state = "chase";
        }
        continue;
      }
      if (f.attackCd > 0) f.attackCd -= dt;

      if (f.state === "idle") {
        if (f.animator) f.animator.setBase("Idle");
        else f.holder.rotation.x *= 0.85;
        // aggro only on a real sighting (in range + line of sight)
        if (los && dist < f.aggro * aggroMul) {
          f.state = "chase";
          f.animator?.setBase(f.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
        }
        continue;
      }

      if (f.state === "chase") {
        if (!f.animator) f.holder.rotation.x *= 0.85;
        // give up only after losing sight AND the memory timer running out
        if (!los && f.alert <= 0) {
          f.state = "idle";
          continue;
        }
        if (los && dist <= f.reach && f.attackCd <= 0) {
          f.state = "windup";
          f.stateT =
            f.isBoss && f.stage >= 3
              ? f.windup * 0.5
              : f.isBoss && f.stage >= 2
                ? f.windup * 0.7
                : f.windup;
          f.hitDone = false;
          // boss in stage 2+ unleashes the telegraphed ground-slam AOE
          f.aoe = f.isBoss && f.stage >= 2;
          this.playFoeAttack(f);
        } else {
          f.animator?.setBase(f.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
          // pursue the player when visible, else the last place we saw them,
          // steering around hills/water rather than walking straight into them
          const tx = los ? px : f.lastSeenX;
          const tz = los ? pz : f.lastSeenZ;
          const reached =
            Math.hypot(tx - f.holder.position.x, tz - f.holder.position.z) <=
            f.reach * 0.85;
          if (!reached) {
            // route through the dungeon via A* when one is active; the next
            // waypoint feeds the existing fan-of-headings steering for the
            // fine-grained move. Off-grid/no-path → steer straight (open world).
            const wp = this.navWaypoint(
              f,
              f.holder.position.x,
              f.holder.position.z,
              tx,
              tz,
              dt,
            );
            const moved = wp
              ? this.stepFoeToward(f, wp.x, wp.z, dt)
              : this.stepFoeToward(f, tx, tz, dt);
            // blocked on a waypoint → drop the path so it re-routes next tick
            if (!moved && f.nav) f.nav.idx = f.nav.path.length;
          } else if (!los) {
            // arrived at the last-known spot and still can't see them — search ends
            f.state = "idle";
          }
        }
        continue;
      }

      if (f.state === "windup") {
        // lean/raise back to telegraph the incoming blow (animated foes show the
        // attack clip's own wind-up instead of a transform lean)
        if (!f.animator)
          f.holder.rotation.x = Math.max(-0.5, f.holder.rotation.x - dt * 2.5);
        if (f.aoe) {
          bossTelegraphing = true;
          const prog = 1 - f.stateT / (f.isBoss ? f.windup : 1);
          this.showBossRing(f, Math.max(0.1, prog));
        }
        f.stateT -= dt;
        if (f.stateT <= 0) {
          f.state = "strike";
          f.stateT = 0.18;
          f.hitDone = false;
        }
        continue;
      }

      if (f.state === "strike") {
        if (!f.animator)
          f.holder.rotation.x = Math.min(0.6, f.holder.rotation.x + dt * 6);
        if (!f.hitDone) {
          f.hitDone = true;
          if (f.aoe) {
            // unblockable slam — only a dodge i-frame avoids it. Routed to
            // whichever player it caught (peers apply it locally over the net).
            if (tgt && dist <= f.aoeRadius && inVertRange) {
              if (tgt.id === null) {
                if (tgt.allyRef) {
                  this.damageAlly(tgt.allyRef, f.dmg + 2);
                } else if (!this.isPlayerInvuln()) this.damagePlayer(f.dmg + 2);
              } else {
                // unblockable slam: peer can only dodge it (aoe = true)
                this.onCoopPlayerHit?.(
                  tgt.id,
                  this.foes.indexOf(f),
                  f.dmg + 2,
                  true,
                );
              }
            }
          } else if (tgt && dist <= f.reach * 1.25 && inVertRange) {
            if (tgt.id === null && tgt.allyRef) {
              // a friendly ally soaked the blow
              this.damageAlly(tgt.allyRef, f.dmg);
            } else if (tgt.id === null) {
              // our own local player: dodge i-frames + parry apply here
              if (!this.isPlayerInvuln()) {
                if (this.playParryT > 0) {
                  // perfect parry: stagger the attacker, take no damage
                  f.state = "stagger";
                  f.stateT = 1.8;
                  f.stagger = 0;
                  if (f.animator) f.animator.playOnce("Hit");
                  else f.holder.rotation.x = -0.35;
                  continue;
                }
                this.damagePlayer(f.dmg);
              }
            } else {
              // a peer: relay the hit; their client applies it (honoring their
              // own armor / dodge i-frames AND parry, reporting a successful
              // parry back so we stagger this foe) and runs death/respawn.
              this.onCoopPlayerHit?.(tgt.id, this.foes.indexOf(f), f.dmg, false);
            }
          }
        }
        f.stateT -= dt;
        if (f.stateT <= 0) {
          f.state = "recover";
          f.stateT = f.isBoss
            ? f.stage >= 3
              ? 0.35
              : f.stage >= 2
                ? 0.5
                : 0.9
            : 0.8;
          f.attackCd = f.isBoss
            ? f.stage >= 3
              ? 0.7
              : f.stage >= 2
                ? 1.0
                : 1.7
            : 1.4;
          if (f.aoe) this.bossTelegraph?.hide();
        }
        continue;
      }

      if (f.state === "recover") {
        if (!f.animator) f.holder.rotation.x *= 0.8;
        f.stateT -= dt;
        if (f.stateT <= 0) {
          f.state = "chase";
          f.animator?.setBase(f.style === "sword" ? ["SwordRun", "Run"] : ["Run"]);
        }
      }
    }
    if (!bossTelegraphing) this.bossTelegraph?.hide();
  }

  /** Weapon damage for the held item. Prefers the explicit damage carried on
   *  the inventory item (crafted weapons set it); falls back to the legacy
   *  string-match by model key for items without a damage value. */
  private weaponDamage(): number {
    if (this.heldDamage != null && this.heldDamage > 0) return this.heldDamage;
    const k = (this.heldKey ?? "").toLowerCase();
    if (k.includes("sword")) return 22;
    if (k.includes("hammer") || k.includes("mace")) return 20;
    if (k.includes("axe")) return 18;
    if (k.includes("dagger") || k.includes("knife")) return 14;
    if (k.includes("pick")) return 10;
    if (k.includes("shovel") || k.includes("hoe")) return 8;
    return 12; // bare-handed / generic tool
  }

  /** Left-click: start a stamina-gated melee swing. The blow lands mid-swing
   *  (see tickCombat / applyMeleeHit). */
  private performAttack() {
    if (this.mode !== "play" || this.playDead) return;
    if (this.mountedBoat) return; // can't swing while rowing
    if (this.playAttackT > 0 || this.playAttackCd > 0) return;
    if (this.playStamina < ATTACK_COST) return;
    this.playStamina -= ATTACK_COST;
    this.playAttackT = ATTACK_DUR;
    this.playAttackHit = false;
    // Danger-room combo stage + Motion-Math lunge/rebound (Z/X profiles)
    const now = performance.now();
    if (now - this.lastComboAt > 900) this.comboStage = 0;
    else this.comboStage = (this.comboStage + 1) % 3;
    this.lastComboAt = now;
    const profile = comboMotionProfile(this.comboStage);
    const aim = this.aimForward();
    this.motionDash.startFromProfile(
      this.playPos,
      new THREE.Vector3(aim.x, 0, aim.z),
      profile,
      ATTACK_DUR,
    );
    // avatar swing (third-person body); fit the clip to the swing window
    this.playerAnimator?.playOnce(["SwordAttack", "GreatSword", "Punch"], {
      fit: ATTACK_DUR,
      fade: 0.08,
    });
    // Harvest nodes (trees/ore/scrap) — tool cone + colliders / profession gate
    const hitNode = this.tryHarvestNodeSwing();
    // Harvest blocks under crosshair (terrain) when tool can dig
    if (!hitNode) this.tryMineBlock();
    // co-op: let other players see the swing animation
    if (this.coopActive) this.onCoopAction?.({ kind: "melee" });
    // the swing is loud — nearby foes notice and start investigating
    this.wakeFoes(this.playPos.x, this.playPos.z, 14);
    this.emitCombat(true);
  }

  /** Held tool family for harvest gating. */
  private heldToolFamily(): "pick" | "shovel" | "axe" | "sword" | "hand" {
    const k = (this.heldKey ?? "").toLowerCase();
    if (k.includes("pickaxe") || k.includes("pick")) return "pick";
    if (k.includes("shovel")) return "shovel";
    if (k.includes("axe")) return "axe";
    if (
      k.includes("sword") ||
      k.includes("mace") ||
      k.includes("hammer") ||
      k.includes("dagger") ||
      k.includes("spear") ||
      k.includes("saber") ||
      k.includes("scimitar")
    )
      return "sword";
    return "hand";
  }

  /** True when the held item (or bare hand) can harvest this block type. */
  private canHarvestType(type: string): boolean {
    const fam = this.heldToolFamily();
    const soft =
      type === "dirt" ||
      type === "grass" ||
      type === "sand" ||
      type === "snow" ||
      type === "torch";
    if (soft) return fam === "shovel" || fam === "hand" || fam === "pick" || fam === "axe";
    if (type === "log" || type === "pinelog") return fam === "axe" || fam === "sword";
    // stone, deep, brick, catalog ores, etc. need a pick
    if (type.startsWith("cat:") || type === "stone" || type === "deep" || type === "brick")
      return fam === "pick";
    // glass / planks / misc — pick or axe or hand
    if (type === "planks" || type === "glass") return fam !== "sword";
    return fam === "pick" || fam === "axe" || fam === "shovel";
  }

  /** Cast a short ray from the eye along the crosshair and return the first
   *  solid terrain cell within `reach`, or null. Cast from the camera through
   *  the screen-center crosshair so the targeted block is exactly under the
   *  reticle in both first- and third-person, while reach is still measured
   *  from the player eye so the over-the-shoulder offset can't extend it. */
  private raycastVoxel(
    reach: number,
  ): { x: number; y: number; z: number } | null {
    if (!this.getBlockFn) return null;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (dir.lengthSq() < 1e-6) return null;
    dir.normalize();
    // Cast from the CAMERA through the screen-center crosshair so the block we
    // break is exactly the one under the reticle — in third-person the camera
    // sits behind/beside the player, so a ray from the eye would target the
    // wrong cell. Reach is still measured from the player eye so the
    // over-the-shoulder offset never extends our actual dig range.
    const ox = this.camera.position.x,
      oy = this.camera.position.y,
      oz = this.camera.position.z;
    const ex = this.playPos.x,
      ey = this.playPos.y + PLAYER_EYE,
      ez = this.playPos.z;
    const maxT = reach + this.camDistCur + 2;
    const reachSq = reach * reach;
    const step = 0.1;
    let px = NaN,
      py = NaN,
      pz = NaN;
    for (let t = 0; t <= maxT; t += step) {
      const x = Math.floor(ox + dir.x * t);
      const y = Math.floor(oy + dir.y * t);
      const z = Math.floor(oz + dir.z * t);
      if (x === px && y === py && z === pz) continue;
      px = x;
      py = y;
      pz = z;
      if (this.solidAtCell(x, y, z)) {
        // only mineable if the crosshair block is within the player's reach
        const ddx = x + 0.5 - ex,
          ddy = y + 0.5 - ey,
          ddz = z + 0.5 - ez;
        if (ddx * ddx + ddy * ddy + ddz * ddz <= reachSq) return { x, y, z };
        return null;
      }
    }
    return null;
  }

  /** Play-mode mining: break the first solid block under the crosshair within
   *  reach, remesh the affected tiles, and emit its material drops to React via
   *  onLoot. Returns true when a block was broken. */
  private tryMineBlock(): boolean {
    if (this.mode !== "play" || this.playDead || !this.getBlockFn) return false;
    // holding a placeable block stack → place path owns LMB
    if (this.heldPlaceType && this.heldPlaceCount > 0) return false;
    const hit = this.raycastVoxel(MINE_REACH);
    if (!hit) return false;
    const { x, y, z } = hit;
    if (x < 0 || x >= this.genCHUNK || z < 0 || z >= this.genCHUNK) return false;
    if (y < WORLD_FLOOR + 1) return false; // never carve the bedrock floor away
    // Arena maps: the bedrock layers + perimeter walls are unbreakable so the
    // containment box can never be dug through or escaped. Ore + stone stay
    // mineable resources.
    if (this.arenaActive) {
      const t = this.arenaWallT;
      const isWall =
        x < t || x >= this.genCHUNK - t || z < t || z >= this.genCHUNK - t;
      if (isWall || y <= this.arenaBedrockTop) return false;
      for (const p of this.arenaPillars)
        if (x >= p.x0 && x < p.x1 && z >= p.z0 && z < p.z1 && y <= p.top)
          return false;
    }
    // Dungeon maps: solid rock walls + the bedrock floor are unbreakable so the
    // enclosure can't be dug through. Carved interiors (stone/ore floors) stay
    // mineable, and CRACKED-wall cells are deliberately mineable secret passages.
    if (this.dungeonActive && this.dungeon) {
      const d = this.dungeon;
      const gx = Math.floor((x - d.ox) / d.cell);
      const gz = Math.floor((z - d.oz) / d.cell);
      if (gx < 0 || gx >= d.gw || gz < 0 || gz >= d.gh) return false; // outer void
      const ci = gz * d.gw + gx;
      if (d.solid[ci]) return false; // a real rock wall / void column
      if (y <= d.bedrockTop) return false; // unbreakable bedrock base
    }
    const type = this.getBlockFn(x, y, z);
    if (!type) return false;
    // Tool gate: soft dirt/sand with hands/shovel; logs with axe; stone/ore with pick.
    // Combat swords do not strip harvestable ground (except wood as emergency).
    if (!this.canHarvestType(type)) {
      this.spawnHitFx(x + 0.5, y + 0.5, z + 0.5, 0.15);
      return false;
    }
    // Hardness gate: harder (catalog) blocks take several swings to break. We
    // track progress on the targeted cell and reset it the moment the player
    // aims at any other block (even a 1-hit one), so partial mining never
    // carries between blocks.
    const key = `${x},${y},${z}`;
    if (this.mineProgress && this.mineProgress.key !== key) {
      this.mineProgress = null;
    }
    const required = blockMineHits(type);
    if (required > 1) {
      if (!this.mineProgress) {
        this.mineProgress = { key, hits: 0 };
      }
      this.mineProgress.hits += 1;
      if (this.mineProgress.hits < required) {
        // a chip, not a break: spark some feedback and keep the block in place
        this.spawnHitFx(x + 0.5, y + 0.5, z + 0.5, 0.3);
        return true;
      }
      this.mineProgress = null;
    }
    this.mutateCell(x, y, z, null);
    // persist dig into scene edits when a scene is loaded (shared / lobby worlds)
    if (this.scene_) this.setBlockEdit(x, y, z, null);
    // co-op: mirror the terrain change for everyone
    if (this.coopActive) this.onCoopTransient?.({ x, y, z, type: null });
    // Minecraft liquids: water/lava fall and flow into the hole (and channels).
    this.applyFluidFlowAfterBreak(x, y, z, {
      persist: !!this.scene_,
      remesh: true,
    });
    for (const [tox, toz] of this.tileOriginsForCell(x, z))
      this.remeshTile(tox, toz);
    // Profession-aware harvest resolution when this block maps to a harvest def
    const toolId = this.heldToolItemId ?? this.heldKey ?? "hand";
    const harvestRes = BLOCK_TO_HARVEST[type]
      ? this.harvestWorld.resolveBlockMine(
          type,
          this.harvestProfessions,
          toolId,
          this.heldKey ?? undefined,
        )
      : null;
    if (harvestRes?.hit && harvestRes.professions) {
      this.harvestProfessions = harvestRes.professions;
      this.onHarvest?.(harvestRes);
    }
    const drops = this.filterLoot(
      harvestRes?.loot?.length
        ? harvestRes.loot.map((l) => ({
            id: l.id,
            name: l.name,
            emoji: l.emoji,
            count: l.count,
            model: l.model,
          }))
        : rollBlockDrops(type),
    );
    // Block break → floating item drop; absorbed into inventory within 4 blocks.
    if (drops.length) {
      this.spawnBlockItemDrops(drops, {
        x: x + 0.5,
        y: y + 0.55,
        z: z + 0.5,
      });
    }
    return true;
  }

  /** Bind React profession bag + optional snapshot before Play. */
  setHarvestState(
    professions: ProfessionBag,
    snapshot?: import("./harvest/world").HarvestWorldSnapshot | null,
  ): void {
    this.harvestProfessions = professions ?? {};
    if (snapshot) this.harvestWorld.loadSnapshot(snapshot);
  }

  getHarvestWorld(): HarvestWorld {
    return this.harvestWorld;
  }

  getHarvestProfessions(): ProfessionBag {
    return this.harvestProfessions;
  }

  /** Seed default harvest field if empty (first enter Play). */
  ensureHarvestField(worldSeed: number): void {
    if (this.harvestWorld.all().length > 0) return;
    // Authored scene harvestables
    const authored = this.scene_?.harvestables ?? [];
    if (authored.length) {
      for (const h of authored) {
        const def = getHarvestDef(h.defId);
        if (!def) continue;
        this.harvestWorld.spawnFromDef(def, h.pos, {
          yaw: h.yaw,
          scale: h.scale,
          worldSeed,
          locationId: h.locationId,
          instanceId: h.id.startsWith("hrvi_") ? h.id : undefined,
        });
      }
    } else {
      this.harvestWorld.seedDefaultField(worldSeed, 28);
      this.harvestWorld.spawnWashUp(worldSeed, 24, 3);
    }
    this.harvestWorld.snapToTerrain(
      (x, z) => this.topSolidAt(Math.floor(x), Math.floor(z)),
      this.waterLevel,
    );
  }

  /**
   * Swing at harvest nodes (trees/ore props) using tool collider cone + layers.
   * Called from play attack path before/after block mine.
   */
  tryHarvestNodeSwing(): boolean {
    if (this.mode !== "play" || this.playDead) return false;
    const origin = this.playPos.clone();
    origin.y += 1.45;
    const dir = new THREE.Vector3(0, 0, -1)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), this.playPitch)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.playYaw)
      .normalize();
    const toolId = this.heldToolItemId ?? this.heldKey ?? "hand";
    const res = this.harvestWorld.applySwing({
      origin: { x: origin.x, y: origin.y, z: origin.z },
      direction: { x: dir.x, y: dir.y, z: dir.z },
      reach: MINE_REACH,
      arcDot: ATTACK_ARC,
      toolItemId: toolId,
      toolModel: this.heldKey ?? undefined,
      professions: this.harvestProfessions,
      worldHour: this.cfg.tod ?? 12,
    });
    return this.consumeHarvestSwing(res, { playPlayerAnim: true });
  }

  /**
   * Directional harvest swing (auto-harvest + ally unit orders).
   * Wider arcDot so AFK gather does not require perfect aim.
   */
  tryHarvestToward(
    origin: { x: number; y: number; z: number },
    target: { x: number; y: number; z: number },
    toolItemId: string,
    opts?: { playPlayerAnim?: boolean; toolModel?: string; arcDot?: number },
  ): boolean {
    if (this.mode !== "play" || this.playDead) return false;
    const dx = target.x - origin.x;
    const dy = target.y + 0.75 - origin.y;
    const dz = target.z - origin.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const res = this.harvestWorld.applySwing({
      origin,
      direction: { x: dx / len, y: dy / len, z: dz / len },
      reach: MINE_REACH + 0.6,
      arcDot: opts?.arcDot ?? 0.22,
      toolItemId,
      toolModel: opts?.toolModel ?? this.heldKey ?? undefined,
      professions: this.harvestProfessions,
      worldHour: this.cfg.tod ?? 12,
    });
    return this.consumeHarvestSwing(res, {
      playPlayerAnim: opts?.playPlayerAnim ?? false,
    });
  }

  /** Apply loot / FX / professions from a HarvestWorld.applySwing result. */
  private consumeHarvestSwing(
    res: HarvestSwingResult,
    opts: { playPlayerAnim: boolean },
  ): boolean {
    if (!res.hit) return false;
    if (res.professions) this.harvestProfessions = res.professions;
    this.lastHarvestAnim = res.anim ?? null;
    this.onHarvest?.(res);
    if (res.loot?.length) {
      this.onLoot?.(
        res.loot.map((l) => ({
          id: l.id,
          name: l.name,
          emoji: l.emoji,
          count: l.count,
          model: l.model,
        })),
      );
    }
    if (res.anim?.ik?.target) {
      const p = res.anim.ik.target;
      this.spawnHitFx(p.x, p.y, p.z, res.broken ? 0.55 : 0.28);
      if (opts.playPlayerAnim) this.beginHarvestIk(res.anim.ik);
    }
    if (res.anim?.chunks && res.anim.chunks.count > 0) {
      const p = res.anim.ik?.target ?? {
        x: this.playPos.x,
        y: this.playPos.y + 1,
        z: this.playPos.z - 1,
      };
      const def = res.defId ? getHarvestDef(res.defId) : undefined;
      this.spawnHarvestDebris(p, res.anim.chunks, def?.kind, {
        instanceId: res.instanceId ?? res.anim.ik?.instanceId,
        locationId: res.locationId ?? res.anim.ik?.locationId,
        hitIndex: res.anim.ik?.hitIndex ?? 0,
      });
    }
    if (
      opts.playPlayerAnim &&
      this.playerAnimator &&
      res.anim?.playerClips?.length
    ) {
      this.playerAnimator.playOnce(res.anim.playerClips, {
        fade: 0.08,
        timeScale: res.anim.timeScale ?? 1,
      });
    }
    return true;
  }

  /**
   * Player Auto Harvest tick — nearest node in range, else tryMineBlock.
   * No combat lunge; light swing only.
   */
  private tickPlayerAutoHarvest(dt: number): void {
    if (!this.playerAutoHarvest) return;
    if (this.playHudMode !== "harvest") return;
    if (this.playDead || this.mountedBoat || this.playPaused) return;
    if (this.playAttackT > 0) return;
    this.autoHarvestCd = Math.max(0, this.autoHarvestCd - dt);
    if (this.autoHarvestCd > 0) return;

    const toolId = this.heldToolItemId ?? this.heldKey ?? "hand";
    const node = this.harvestWorld.nearestAlive(
      this.playPos.x,
      this.playPos.z,
      VoxelEngine.AUTO_HARVEST_RANGE,
    );
    if (node) {
      const hit = this.tryHarvestToward(
        {
          x: this.playPos.x,
          y: this.playPos.y + 1.45,
          z: this.playPos.z,
        },
        node.pos,
        toolId,
        { playPlayerAnim: true },
      );
      this.autoHarvestCd = hit
        ? VoxelEngine.AUTO_HARVEST_INTERVAL
        : 0.22;
      return;
    }
    // Soft terrain mine under crosshair when no node nearby
    if (this.tryMineBlock()) {
      this.autoHarvestCd = VoxelEngine.AUTO_HARVEST_INTERVAL + 0.1;
    } else {
      this.autoHarvestCd = 0.35;
    }
  }

  /**
   * Harvest HUD actor: default soft-lock, hover, Kenney cursor, lock ring.
   * Does not replace HarvestWorld — only the player session on top of it.
   */
  private tickHarvestActor(dt: number): void {
    if (this.mode !== "play" || this.playDead) {
      this.harvestActor = emptyHarvestActor();
      this.applyHarvestCursor("default");
      this.syncHarvestLockRing();
      return;
    }
    this.harvestHoverId = this.pickHarvestHoverId();
    const held = this.heldToolItemId ?? this.heldKey ?? "hand";
    const actor = tickPlayerHarvest({
      hudHarvest: this.playHudMode === "harvest",
      autoHarvest: this.playerAutoHarvest,
      origin: { x: this.playPos.x, z: this.playPos.z },
      yaw: this.playYaw,
      heldToolId: String(held),
      nodes: this.harvestWorld.alive(),
      hoverId: this.harvestHoverId,
      lockId: this.harvestLockId,
      defaultSoftLock: true,
      dt,
      swingCd: this.autoHarvestCd,
    });
    if (actor.lock) this.harvestLockId = actor.lock.instanceId;
    else if (this.playHudMode !== "harvest") this.harvestLockId = null;
    this.harvestActor = actor;
    const interactCursor = this.bestInteractCursor();
    this.harvestCursor = interactCursor ?? actor.cursor;
    this.applyHarvestCursor(this.harvestCursor);
    this.syncHarvestLockRing();
  }

  private pickHarvestHoverId(): string | null {
    if (this.playHudMode !== "harvest") return null;
    const origin = this.playPos;
    const fx = -Math.sin(this.playYaw);
    const fz = -Math.cos(this.playYaw);
    let best: { id: string; s: number } | null = null;
    for (const n of this.harvestWorld.alive()) {
      const dx = n.pos.x - origin.x;
      const dz = n.pos.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > HARVEST_SOFT_LOCK_RANGE) continue;
      const facing = dist > 1e-3 ? (dx * fx + dz * fz) / dist : 1;
      if (facing < 0.25 && dist > 2.2) continue;
      const s = facing * 2 + Math.max(0, 1 - dist / HARVEST_SOFT_LOCK_RANGE);
      if (!best || s > best.s) best = { id: n.instanceId, s };
    }
    return best?.id ?? null;
  }

  private bestInteractCursor(): HarvestCursorIntent | null {
    const pick = pickInteractECandidate(this.collectInteractECandidates());
    if (!pick || pick.dist > 3.2) return null;
    if (pick.kind === "open_door" || pick.kind === "close_door") return "door";
    if (pick.kind === "talk_vendor") return "vendor";
    if (pick.kind === "talk_friendly") return "talk";
    if (
      pick.kind === "open_chest" ||
      pick.kind === "open_forge" ||
      pick.kind === "board" ||
      pick.kind === "fire_cannon" ||
      pick.kind === "dismount"
    ) {
      return "interact";
    }
    return null;
  }

  private applyHarvestCursor(intent: HarvestCursorIntent): void {
    if (!this.canvas) return;
    const next = kenneyCursorCss(intent);
    if (this.canvas.style.cursor !== next) this.canvas.style.cursor = next;
  }

  private syncHarvestLockRing(): void {
    const lock = this.playHudMode === "harvest" ? this.harvestActor.lock : null;
    if (!lock) {
      if (this.harvestLockRing) this.harvestLockRing.visible = false;
      return;
    }
    if (!this.harvestLockRing) {
      const geo = new THREE.RingGeometry(0.42, 0.58, 28);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7dff9a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = "harvestLockRing";
      mesh.renderOrder = 4;
      this.harvestLockRing = mesh;
      this.scene.add(mesh);
    }
    const ring = this.harvestLockRing;
    ring.visible = true;
    ring.position.set(lock.pos.x, lock.pos.y + 0.06, lock.pos.z);
    const denied = this.harvestActor.cursor === "denied";
    (ring.material as THREE.MeshBasicMaterial).color.setHex(
      denied ? 0xff5a5a : 0x7dff9a,
    );
    const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.06;
    ring.scale.setScalar(pulse);
  }

  /** Ally with auto_harvest order: walk to node and swing. Loot → player bag. */
  private runAllyAutoHarvest(a: Ally, order: UnitOrder, dt: number): void {
    const ax = a.holder.position.x;
    const az = a.holder.position.z;
    let node = this.harvestWorld.nearestAlive(ax, az, 32, {
      instanceId: order.targetId,
      filterDefId: order.filter,
    });
    if (!node) {
      node = this.harvestWorld.nearestAlive(
        order.targetPos.x,
        order.targetPos.z,
        18,
        { filterDefId: order.filter },
      );
    }
    if (node) {
      order.targetId = node.instanceId;
      order.targetPos = {
        x: node.pos.x,
        y: node.pos.y,
        z: node.pos.z,
      };
    }
    const playerDist = Math.hypot(this.playPos.x - ax, this.playPos.z - az);
    const intent = tickAllyHarvest({
      origin: { x: ax, z: az },
      target: node,
      filter: order.filter,
      attackCd: a.attackCd,
      followPlayer: true,
      playerDist,
      followDist: a.followDist,
    });
    if (intent.faceYaw != null) a.holder.rotation.y = intent.faceYaw;
    if (intent.phase === "regroup") {
      a.state = "chase";
      a.animator?.setBase(intent.clips);
      this.stepAllyToward(a, this.playPos.x, this.playPos.z, dt);
      return;
    }
    if (intent.phase === "idle") {
      a.state = "idle";
      a.animator?.setBase(intent.clips);
      return;
    }
    if (intent.walkTo) {
      a.state = "chase";
      a.animator?.setBase(intent.clips);
      this.stepAllyToward(a, intent.walkTo.x, intent.walkTo.z, dt);
      return;
    }
    a.state = "idle";
    if (!intent.swing) {
      a.animator?.setBase(intent.clips);
      return;
    }
    a.attackCd = 0.72;
    a.animator?.playOnce(intent.clips, {
      fit: 0.42,
      fade: 0.08,
    });
    this.tryHarvestToward(
      { x: ax, y: a.holder.position.y + 1.2, z: az },
      node!.pos,
      intent.toolId,
      { playPlayerAnim: false, toolModel: intent.toolId },
    );
  }

  /** Ally with auto_profession: stand at station (jobs tick via workbench list). */
  private runAllyAutoProfession(a: Ally, order: UnitOrder, dt: number): void {
    const ax = a.holder.position.x;
    const az = a.holder.position.z;
    const tx = order.targetPos.x;
    const tz = order.targetPos.z;
    const dist = Math.hypot(tx - ax, tz - az);
    a.holder.rotation.y = -Math.atan2(tz - az, tx - ax) + Math.PI / 2;
    if (dist > 1.8) {
      a.state = "chase";
      a.animator?.setBase(
        a.style === "sword" ? ["SwordRun", "Run"] : ["Run"],
      );
      this.stepAllyToward(a, tx, tz, dt);
      return;
    }
    a.state = "idle";
    a.animator?.setBase("Idle");
  }

  /**
   * Production fallback: if the map registered zero chests, place 1–2 near spawn
   * so E-open loot works on bare harvest seeds.
   */
  private async ensureStarterChests(): Promise<void> {
    if (this.chests.length > 0) return;
    const def =
      findModelDef("chest") ?? PROPS.find((d) => d.key === "chest");
    if (!def) return;
    const tmpl = await getTemplate(def);
    if (!tmpl || this.disposed || this.chests.length > 0) return;
    const spots = [
      {
        x: this.playPos.x + 3.2,
        y: this.playPos.y,
        z: this.playPos.z + 1.5,
      },
      {
        x: this.playPos.x - 2.4,
        y: this.playPos.y,
        z: this.playPos.z + 3.0,
      },
    ];
    for (const p of spots) {
      const inst = instantiate(def, tmpl);
      // Ground: prefer surface under spot
      let y = p.y;
      if (this.getBlockFn) {
        for (let dy = 8; dy >= -4; dy--) {
          const cy = Math.floor(p.y) + dy;
          if (this.solidAtCell(Math.floor(p.x), cy, Math.floor(p.z))) {
            y = cy + 1;
            break;
          }
        }
      }
      inst.holder.position.set(p.x, y, p.z);
      inst.holder.userData.propKey = "chest";
      inst.holder.userData.starterChest = true;
      if (this.propGroup) this.propGroup.add(inst.holder);
      else this.scene.add(inst.holder);
      this.registerChest(inst.holder, {
        dungeon: false,
        mixer: inst.mixer ?? null,
        open: Object.values(inst.actions ?? {})[0] ?? null,
      });
    }
  }

  /** Start two-bone IK envelope toward harvest strike point. */
  private beginHarvestIk(ik: IkHandHint): void {
    this.harvestIk = {
      target: new THREE.Vector3(ik.target.x, ik.target.y, ik.target.z),
      peak: Math.max(0, Math.min(1, ik.weight)),
      blendIn: Math.max(0.02, ik.blendIn),
      hold: 0.12,
      blendOut: Math.max(0.05, ik.blendOut),
      elapsed: 0,
      poleSign: ik.poleSign,
      instanceId: ik.instanceId,
      locationId: ik.locationId,
    };
  }

  /** Ensure InstancedMesh lanes for rock boxes + foliage flakes. */
  private ensureDebrisMesh(palette: number[]): void {
    if (this.debrisMesh && this.debrisMeshFoliage) {
      this.debrisColors = palette.slice();
      return;
    }
    this.debrisColors = palette.slice();
    const makeLane = (
      existing: THREE.InstancedMesh | null,
      geo: THREE.BufferGeometry,
    ): THREE.InstancedMesh => {
      if (existing) {
        this.scene.remove(existing);
        existing.geometry.dispose();
        (existing.material as THREE.Material).dispose();
      }
      const colors = new Float32Array(this.debrisPool.max * 3);
      for (let i = 0; i < this.debrisPool.max; i++) {
        const c = new THREE.Color(palette[i % palette.length]!);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      geo.setAttribute("color", new THREE.InstancedBufferAttribute(colors, 3));
      this.debrisMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        metalness: 0.05,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.InstancedMesh(geo, this.debrisMat, this.debrisPool.max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.count = 0;
      mesh.userData.harvestLayer = DebrisPool.layer();
      this.scene.add(mesh);
      return mesh;
    };
    this.debrisMesh = makeLane(this.debrisMesh, new THREE.BoxGeometry(0.16, 0.16, 0.16));
    this.debrisMeshFoliage = makeLane(
      this.debrisMeshFoliage,
      new THREE.BoxGeometry(0.2, 0.035, 0.11),
    );
  }

  private spawnHarvestDebris(
    origin: { x: number; y: number; z: number },
    spec: NonNullable<HarvestAnimIntent["chunks"]>,
    harvestKind?: string,
    ids?: { instanceId?: string; locationId?: string; hitIndex?: number },
  ): void {
    const palette = debrisPaletteForFx(spec.fx);
    this.ensureDebrisMesh(palette);
    const kind =
      harvestKind === "crop"
        ? "farm"
        : debrisKindForFx(spec.fx);
    const isRockBreak = kind === "rock";
    const rockDebris = isRockBreak
      ? {
          scaleMin: 0.1,
          scaleMax: 0.36,
          pickMesh: rockDebrisPickMesh,
        }
      : undefined;
    this.debrisPool.spawnBurst({
      origin,
      spec: {
        ...spec,
        count: isRockBreak ? Math.max(spec.count, 6) : spec.count,
        instanced: true,
      },
      paletteSize: palette.length,
      rockDebris,
      kind,
      instanceId: ids?.instanceId,
      locationId: ids?.locationId,
      hitIndex: ids?.hitIndex,
    });
    // Re-tint instances by colorIndex
    if (this.debrisMesh) {
      const attr = this.debrisMesh.geometry.getAttribute(
        "color",
      ) as THREE.InstancedBufferAttribute;
      for (let i = 0; i < this.debrisPool.max; i++) {
        const ch = this.debrisPool.chunks[i]!;
        if (!ch.active) continue;
        const col = new THREE.Color(
          palette[ch.colorIndex % palette.length] ?? 0x888888,
        );
        attr.setXYZ(i, col.r, col.g, col.b);
      }
      attr.needsUpdate = true;
    }
    this.syncDebrisMesh();
  }

  /** Push debris sim → InstancedMesh matrices (rock boxes vs foliage flakes). */
  private syncDebrisMesh(): void {
    const dummy = this.debrisDummy;
    const write = (mesh: THREE.InstancedMesh | null, rockLane: boolean) => {
      if (!mesh) return;
      let visible = 0;
      for (let i = 0; i < this.debrisPool.max; i++) {
        const c = this.debrisPool.chunks[i]!;
        if (!c.active) continue;
        const isRock = (c.kind ?? "rock") === "rock";
        if (isRock !== rockLane) continue;
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(c.rx, c.ry, c.rz);
        dummy.scale.setScalar(c.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(visible, dummy.matrix);
        visible++;
      }
      mesh.count = visible;
      mesh.instanceMatrix.needsUpdate = true;
    };
    write(this.debrisMesh, true);
    write(this.debrisMeshFoliage, false);
  }

  /**
   * Apply two-bone IK on box_hero right arm toward harvest target.
   * Must run **after** CharacterAnimator/mixer update so it wins the frame.
   */
  private updateHarvestIk(dt: number): void {
    if (!this.playerAvatar) return;
    let w = 0;
    let target = this.harvestIk?.target ?? null;
    let poleSign: 1 | -1 = this.harvestIk?.poleSign ?? 1;
    if (this.harvestIk) {
      const ik = this.harvestIk;
      ik.elapsed += dt;
      w = ikWeightEnvelope(
        ik.elapsed,
        ik.blendIn,
        ik.hold,
        ik.blendOut,
        ik.peak,
      );
      if (w <= 0.001) {
        this.harvestIk = null;
        w = 0;
      }
    }
    // Default harvest soft-lock: keep the held tool aimed at the node.
    if (
      w < 0.05 &&
      this.playHudMode === "harvest" &&
      this.harvestActor.lock &&
      this.harvestActor.ikWeight > 0.05
    ) {
      const p = this.harvestActor.lock.strikePoint;
      target = new THREE.Vector3(p.x, p.y, p.z);
      w = this.harvestActor.ikWeight;
      poleSign = 1;
    }
    if (!target || w <= 0.001) return;
    const root = this.playerAvatar;
    const upper = findNamedBone(root, ARM_BONE_CANDIDATES.upper) as THREE.Object3D | null;
    const mid = findNamedBone(root, ARM_BONE_CANDIDATES.mid) as THREE.Object3D | null;
    const end = findNamedBone(root, ARM_BONE_CANDIDATES.end) as THREE.Object3D | null;
    if (!upper || !mid || !end) return;

    // World positions from current (animated) pose
    const rootW = new THREE.Vector3();
    const midW = new THREE.Vector3();
    const endW = new THREE.Vector3();
    upper.getWorldPosition(rootW);
    mid.getWorldPosition(midW);
    end.getWorldPosition(endW);
    const lenA = rootW.distanceTo(midW) || 0.28;
    const lenB = midW.distanceTo(endW) || 0.26;

    // Pole: to the side of the shoulder (character right * poleSign)
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(
      root.getWorldQuaternion(new THREE.Quaternion()),
    );
    const pole = rootW
      .clone()
      .add(right.multiplyScalar(0.45 * poleSign))
      .add(new THREE.Vector3(0, -0.15, 0));

    const solved = solveTwoBone({
      root: { x: rootW.x, y: rootW.y, z: rootW.z },
      mid: { x: midW.x, y: midW.y, z: midW.z },
      end: { x: endW.x, y: endW.y, z: endW.z },
      lenA,
      lenB,
      pole: { x: pole.x, y: pole.y, z: pole.z },
      target: { x: target.x, y: target.y, z: target.z },
    });

    // Convert world bone directions into parent-local rotations (Mixamo +Y).
    this.applyBoneDirBlend(upper, solved.dirA, w);
    this.applyBoneDirBlend(mid, solved.dirB, w);

    // First-person: nudge held tool slightly toward target for readability
    if (this.camView === "first" && this.heldHolder && w > 0.2) {
      const aim = target.clone().sub(this.playPos);
      aim.y -= 1.2;
      const yawOff = Math.atan2(aim.x, -aim.z) - this.playYaw;
      this.heldHolder.rotation.z = THREE.MathUtils.lerp(
        this.heldHolder.rotation.z,
        THREE.MathUtils.clamp(yawOff, -0.35, 0.35) * w,
        0.4,
      );
      this.heldHolder.rotation.x = THREE.MathUtils.lerp(
        this.heldHolder.rotation.x,
        -0.25 * w,
        0.35,
      );
    }
  }

  /** Blend a bone's local rotation so its +Y aims along world `dir`. */
  private applyBoneDirBlend(
    bone: THREE.Object3D,
    dir: { x: number; y: number; z: number },
    weight: number,
  ): void {
    const parent = bone.parent;
    if (!parent) return;
    const parentQ = parent.getWorldQuaternion(new THREE.Quaternion());
    const invParent = parentQ.clone().invert();
    // world rotation that maps +Y → dir
    const qWorld = quatFromYToDir(dir);
    const worldQuat = new THREE.Quaternion(qWorld.x, qWorld.y, qWorld.z, qWorld.w);
    const localTarget = invParent.multiply(worldQuat);
    const cur = bone.quaternion.clone();
    const blended = slerpQuat(
      { x: cur.x, y: cur.y, z: cur.z, w: cur.w },
      { x: localTarget.x, y: localTarget.y, z: localTarget.z, w: localTarget.w },
      weight,
    );
    bone.quaternion.set(blended.x, blended.y, blended.z, blended.w);
  }

  /** Terrain height sample for debris sphere colliders. */
  private sampleDebrisGround(x: number, z: number): { groundY: number | null } {
    if (!this.getBlockFn) return { groundY: this.playPos.y - 0.05 };
    // Walk down a short column for top solid
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    for (let y = Math.min(80, Math.floor(this.playPos.y) + 4); y >= 0; y--) {
      const t = this.getBlockFn(ix, y, iz);
      if (t) return { groundY: y + 1 };
    }
    return { groundY: 0 };
  }

  private updateHarvestDebris(dt: number): void {
    if (this.debrisPool.activeCount() === 0) {
      if (this.debrisMesh) this.debrisMesh.count = 0;
      return;
    }
    this.debrisPool.update(dt, (x, z) => this.sampleDebrisGround(x, z));
    this.syncDebrisMesh();
  }

  /**
   * Play-mode place: put the held placeable block in the empty cell adjacent to
   * the crosshair hit (Minecraft-style). Consumes one from inventory via
   * onItemUsed. Returns true when a block was placed.
   */
  private tryPlaceHeldBlock(): boolean {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return false;
    if (!this.heldPlaceType || this.heldPlaceCount < 1 || !this.getBlockFn)
      return false;
    const target = this.raycastVoxelPlace(MINE_REACH);
    if (!target) return false;
    const { x, y, z } = target;
    if (x < 0 || x >= this.genCHUNK || z < 0 || z >= this.genCHUNK) return false;
    if (y < WORLD_FLOOR + 1 || y > 200) return false;
    // don't place inside the player capsule
    const px = Math.floor(this.playPos.x);
    const py = Math.floor(this.playPos.y);
    const pz = Math.floor(this.playPos.z);
    if (x === px && z === pz && (y === py || y === py + 1)) return false;
    if (this.getBlockFn(x, y, z)) return false; // occupied
    const type = this.heldPlaceType;
    this.mutateCell(x, y, z, type);
    if (this.scene_) {
      this.setBlockEdit(x, y, z, type);
      this.commitScene();
    }
    if (this.coopActive) this.onCoopTransient?.({ x, y, z, type });
    for (const [tox, toz] of this.tileOriginsForCell(x, z))
      this.remeshTile(tox, toz);
    this.spawnHitFx(x + 0.5, y + 0.5, z + 0.5, 0.2);
    this.heldPlaceCount -= 1;
    if (this.heldPlaceItemId) this.onItemUsed?.(this.heldPlaceItemId);
    if (this.heldPlaceCount < 1) {
      this.heldPlaceType = null;
      this.heldPlaceItemId = null;
    }
    return true;
  }

  /**
   * Raycast for place: return the empty cell just before the first solid hit
   * (face-adjacent), within reach of the player eye.
   */
  private raycastVoxelPlace(
    reach: number,
  ): { x: number; y: number; z: number } | null {
    if (!this.getBlockFn) return null;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (dir.lengthSq() < 1e-6) return null;
    dir.normalize();
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;
    const ex = this.playPos.x;
    const ey = this.playPos.y + PLAYER_EYE;
    const ez = this.playPos.z;
    const maxT = reach + this.camDistCur + 2;
    const reachSq = reach * reach;
    const step = 0.08;
    let prev: { x: number; y: number; z: number } | null = null;
    let px = NaN,
      py = NaN,
      pz = NaN;
    for (let t = 0; t <= maxT; t += step) {
      const x = Math.floor(ox + dir.x * t);
      const y = Math.floor(oy + dir.y * t);
      const z = Math.floor(oz + dir.z * t);
      if (x === px && y === py && z === pz) continue;
      px = x;
      py = y;
      pz = z;
      if (this.solidAtCell(x, y, z)) {
        if (!prev) return null;
        const ddx = prev.x + 0.5 - ex;
        const ddy = prev.y + 0.5 - ey;
        const ddz = prev.z + 0.5 - ez;
        if (ddx * ddx + ddy * ddy + ddz * ddz <= reachSq) return prev;
        return null;
      }
      prev = { x, y, z };
    }
    return null;
  }

  /** Apply the swing's hit to every foe inside the reach + arc cone (cleave). */
  private applyMeleeHit() {
    const fwd = this.aimForward();
    const dmg = this.weaponDamage();
    const peer = this.coopIsPeer;
    let landed = false;
    // God-aspect / Namma hot-zone melee (danger-room MM impact)
    if (this.godDragonArena) {
      const gd = this.godDragonArena.applyPlayerMelee(
        this.playPos,
        fwd.x,
        fwd.z,
        ATTACK_REACH + 4.5,
        ATTACK_ARC,
        dmg * 3.5, // scale voxel weapon dmg up to boss HP band
      );
      if (gd) {
        landed = true;
        this.spawnHitFx(
          this.playPos.x + fwd.x * 2,
          this.playPos.y + 1.2,
          this.playPos.z + fwd.z * 2,
          0.45,
        );
        this.emitCombat(true);
      }
    }
    for (let i = 0; i < this.foes.length; i++) {
      const f = this.foes[i];
      if (f.state === "dead") continue;
      const dx = f.holder.position.x - this.playPos.x;
      const dz = f.holder.position.z - this.playPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > ATTACK_REACH + (f.isBoss ? 1.5 : 0)) continue;
      if (dist > 0.001) {
        const dot = (dx / dist) * fwd.x + (dz / dist) * fwd.z;
        if (dot < ATTACK_ARC) continue;
      }
      if (peer) {
        // peers aren't the foe authority: report the hit to the host (which
        // applies damage + re-broadcasts) and just play a local impact spark.
        this.onCoopHit?.({ i, dmg });
        this.spawnHitFx(
          f.holder.position.x,
          f.holder.position.y + 1.0,
          f.holder.position.z,
          Math.max(0.18, Math.min(1, dmg / 30)),
        );
      } else {
        this.damageFoe(f, dmg);
      }
      landed = true;
    }
    // co-op PvP: the same cleave cone also strikes non-party players (their
    // client applies the damage). Party friendlies are filtered out inside.
    if (this.coopActive) {
      const pvpLanded = this.hitRemotePlayers(dmg, (x, _y, z) => {
        const dx = x - this.playPos.x;
        const dz = z - this.playPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > ATTACK_REACH) return false;
        if (dist > 0.001) {
          const dot = (dx / dist) * fwd.x + (dz / dist) * fwd.z;
          if (dot < ATTACK_ARC) return false;
        }
        return true;
      });
      landed = landed || pvpLanded;
    }
    // one impact sound per connecting swing, meatier for heavier weapons
    if (landed) this.playHitSfx(Math.min(1, dmg / 30));
  }

  /** Left-click while aiming (ADS): fire a projectile from the eye toward the
   *  crosshair point. Stamina-gated + rate-limited; shares one geo/material.
   *  Seeker guns use fireSeekerBomb instead (barrel spawn + homing). */
  private fireProjectile() {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    // only a ranged weapon can fire (gates ADS-without-weapon out)
    if (!this.heldRanged) return;
    if (this.heldGun) {
      this.fireSeekerBomb();
      return;
    }
    if (this.rangedCd > 0) return;
    const arrow = this.heldAmmo === "arrow";
    // out of ammo — restock by recovering spent shots off the ground
    if (arrow ? this.playArrows < 1 : this.playAmmo < 1) return;
    if (this.playStamina < RANGED_COST) return;
    if (arrow) this.playArrows -= 1;
    else this.playAmmo -= 1;
    this.playStamina -= RANGED_COST;
    this.rangedCd = RANGED_CD;
    if (!this.projGeo) this.projGeo = new THREE.SphereGeometry(0.16, 8, 8);
    if (!this.projMat)
      this.projMat = new THREE.MeshBasicMaterial({ color: 0x66ddff });
    if (!this.arrowGeo) this.arrowGeo = new THREE.ConeGeometry(0.09, 0.62, 6);
    if (!this.arrowMat)
      this.arrowMat = new THREE.MeshStandardMaterial({
        color: 0xd8b45a,
        emissive: 0x332200,
        emissiveIntensity: 0.4,
        roughness: 0.55,
      });
    const eye = this.playPos.clone();
    eye.y += PLAYER_EYE;
    // Aim from the muzzle (eye) toward the TRUE point under the crosshair so the
    // bolt converges on what the reticle covers — true in both first- and
    // third-person regardless of the over-the-shoulder camera offset.
    const dir = this.crosshairTarget().sub(eye).normalize();
    const mesh = new THREE.Mesh(
      arrow ? this.arrowGeo : this.projGeo,
      arrow ? this.arrowMat : this.projMat,
    );
    mesh.position.copy(eye).addScaledVector(dir, 0.8);
    mesh.renderOrder = 998;
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      // arrows launch slower and arc under gravity (see updateProjectiles)
      vel: dir.multiplyScalar(arrow ? ARROW_SPEED : PROJ_SPEED),
      life: arrow ? 4 : 2.5,
      // crafted ranged weapons carry their own damage; default to RANGED_DMG
      dmg: this.heldDamage != null && this.heldDamage > 0 ? this.heldDamage : RANGED_DMG,
      kind: arrow ? "arrow" : "bolt",
    });
    // bow-draw/release pose on the avatar (falls back to a cast/swing if the
    // ranged clips aren't baked in); also kick the first-person view-model.
    this.playerAnimator?.playOnce(["BowDraw", "MagicCast", "SwordAttack", "Punch"], {
      fit: 0.5,
      fade: 0.08,
    });
    this.heldRecoilT = RECOIL_DUR;
    // co-op: let other players see the shot (bow pose + a visual bolt)
    if (this.coopActive)
      this.onCoopAction?.({
        kind: "shoot",
        ox: mesh.position.x,
        oy: mesh.position.y,
        oz: mesh.position.z,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
      });
    this.wakeFoes(this.playPos.x, this.playPos.z, 16);
    this.emitCombat(true);
  }

  /* =====================================================
     GUN: seeker bombs + charged beams (projectilebomb.glb)
  ===================================================== */

  /** World-space muzzle at the gun barrel (held view-model tip or eye + forward). */
  private barrelMuzzle(): { pos: THREE.Vector3; dir: THREE.Vector3 } {
    const eye = this.playPos.clone();
    eye.y += PLAYER_EYE;
    const dir = this.crosshairTarget().sub(eye).normalize();
    // offset slightly down/right from eye toward the held weapon barrel
    const right = new THREE.Vector3(
      Math.cos(this.playYaw),
      0,
      -Math.sin(this.playYaw),
    );
    const pos = eye
      .clone()
      .addScaledVector(dir, 0.55)
      .addScaledVector(right, 0.18)
      .add(new THREE.Vector3(0, -0.12, 0));
    if (this.heldToolHolder && this.camView === "first") {
      const wp = new THREE.Vector3();
      this.heldToolHolder.getWorldPosition(wp);
      wp.addScaledVector(dir, 0.35);
      pos.copy(wp);
    }
    return { pos, dir };
  }

  private beginGunCharge() {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    if (!this.heldGun) return;
    this.gunCharging = true;
    this.gunChargeT = 0;
    this.ensureGunChargeOrb();
  }

  private releaseGunCharge() {
    if (!this.heldGun || !this.gunCharging) {
      this.gunCharging = false;
      this.gunChargeT = 0;
      this.clearGunChargeOrb();
      return;
    }
    const prog = chargeProgress(this.gunChargeT);
    this.gunCharging = false;
    this.clearGunChargeOrb();
    if (prog >= 0.98) this.fireChargedBeam();
    else this.fireSeekerBomb();
    this.gunChargeT = 0;
  }

  private updateGunCharge(dt: number) {
    if (!this.heldGun || !this.gunCharging) return;
    this.gunChargeT = Math.min(BEAM_CHARGE_DUR, this.gunChargeT + dt);
    const prog = chargeProgress(this.gunChargeT);
    const { pos } = this.barrelMuzzle();
    if (this.gunChargeOrb) {
      this.gunChargeOrb.position.copy(pos);
      const r = chargeOrbRadius(prog);
      this.gunChargeOrb.scale.setScalar(r / 0.2);
      const mat = this.gunChargeOrb.material as THREE.MeshBasicMaterial;
      mat.color.setHex(this.beamColor);
      mat.opacity = 0.35 + prog * 0.55;
    }
    if (prog >= 1) {
      // full charge pulse — ready to release for beam
      this.playerAnimator?.setBase(["RifleIdle", "Idle"]);
    }
  }

  private ensureGunChargeOrb() {
    if (this.gunChargeOrb) return;
    const geo = new THREE.SphereGeometry(0.2, 14, 14);
    const mat = new THREE.MeshBasicMaterial({
      color: this.beamColor,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.gunChargeOrb = new THREE.Mesh(geo, mat);
    this.gunChargeOrb.renderOrder = 999;
    this.scene.add(this.gunChargeOrb);
  }

  private clearGunChargeOrb() {
    if (!this.gunChargeOrb) return;
    this.scene.remove(this.gunChargeOrb);
    this.gunChargeOrb.geometry.dispose();
    (this.gunChargeOrb.material as THREE.Material).dispose();
    this.gunChargeOrb = null;
  }

  /** Tap / short charge: small projectilebomb seeker from the barrel. */
  private fireSeekerBomb() {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    if (!this.heldGun) return;
    if (this.rangedCd > 0) return;
    if (this.playAmmo < 1) return;
    if (this.playStamina < RANGED_COST * 0.5) return;
    this.playAmmo -= 1;
    this.playStamina -= RANGED_COST * 0.5;
    this.rangedCd = GUN_SEEKER_CD;
    const { pos, dir } = this.barrelMuzzle();
    const mesh = cloneSeekerMesh(SEEKER_MESH_SCALE);
    mesh.position.copy(pos);
    mesh.renderOrder = 998;
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.clone().multiplyScalar(SEEKER_SPEED),
      life: SEEKER_LIFE,
      dmg:
        this.heldDamage != null && this.heldDamage > 0
          ? this.heldDamage
          : SEEKER_DMG,
      kind: "seeker",
      push: SEEKER_PUSH,
    });
    this.playerAnimator?.playOnce(["RifleRun", "BowDraw", "MagicCast", "Punch"], {
      fit: 0.35,
      fade: 0.06,
    });
    this.heldRecoilT = RECOIL_DUR * 0.7;
    this.ensureAudio();
    this.noise(0.08, { gain: 0.06, lpStart: 3200, lpEnd: 900 });
    this.wakeFoes(this.playPos.x, this.playPos.z, 18);
    if (!this.bossFightActive) this.bossFightActive = true;
    this.emitCombat(true);
  }

  /** Full 1s charge: colored beam along aim path (explorer / grudge palette). */
  private fireChargedBeam() {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    if (!this.heldGun) return;
    if (this.playAmmo < 1) return;
    if (this.playStamina < RANGED_COST) return;
    this.playAmmo -= 1;
    this.playStamina -= RANGED_COST;
    this.rangedCd = GUN_SEEKER_CD * 1.4;
    const { pos, dir } = this.barrelMuzzle();
    const color = this.beamColor;
    // visual beam cylinder along path
    const geo = new THREE.CylinderGeometry(BEAM_RADIUS * 0.35, BEAM_RADIUS, BEAM_RANGE, 10, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(geo, mat);
    // cylinder is Y-up; align to dir
    const mid = pos.clone().addScaledVector(dir, BEAM_RANGE * 0.5);
    beam.position.copy(mid);
    beam.quaternion.setFromUnitVectors(UP_AXIS, dir.clone().normalize());
    beam.renderOrder = 997;
    this.scene.add(beam);
    this.projectiles.push({
      mesh: beam,
      vel: new THREE.Vector3(),
      life: BEAM_FLASH,
      dmg: BEAM_DMG,
      kind: "beam",
      push: BEAM_PUSH,
      color,
    });
    // hitscan foes along the ray
    for (let fi = 0; fi < this.foes.length; fi++) {
      const f = this.foes[fi];
      if (f.state === "dead") continue;
      const to = f.holder.position
        .clone()
        .add(new THREE.Vector3(0, 1, 0))
        .sub(pos);
      const along = to.dot(dir);
      if (along < 0 || along > BEAM_RANGE) continue;
      const closest = pos.clone().addScaledVector(dir, along);
      const lat = f.holder.position
        .clone()
        .add(new THREE.Vector3(0, 1, 0))
        .distanceTo(closest);
      const r = (f.isBoss ? 2.4 : 1.1) + BEAM_RADIUS;
      if (lat > r) continue;
      const blocked = isPushBlocked({
        bossSlamWindup: !!(f.isBoss && f.aoe && f.state === "windup"),
      });
      if (this.coopIsPeer) this.onCoopHit?.({ i: fi, dmg: BEAM_DMG });
      else
        this.damageFoe(f, BEAM_DMG, {
          push: blocked ? 0 : BEAM_PUSH,
          blocked,
        });
    }
    this.playerAnimator?.playOnce(["MagicCast", "RifleRun", "BowDraw"], {
      fit: 0.55,
      fade: 0.08,
    });
    this.heldRecoilT = RECOIL_DUR;
    this.ensureAudio();
    this.tone(880, 0.12, { type: "sawtooth", gain: 0.08, glideTo: 220 });
    this.wakeFoes(this.playPos.x, this.playPos.z, 22);
    this.bossFightActive = true;
    this.emitCombat(true);
  }

  private seekerTarget(from: THREE.Vector3): THREE.Vector3 | null {
    if (this.lockTarget && this.lockTarget.state !== "dead") {
      return this.lockTarget.holder.position
        .clone()
        .add(new THREE.Vector3(0, 1.05, 0));
    }
    let best: Foe | null = null;
    let bestD = 48;
    for (const f of this.foes) {
      if (f.state === "dead") continue;
      const d = from.distanceTo(f.holder.position);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    if (!best) return null;
    return best.holder.position.clone().add(new THREE.Vector3(0, 1.05, 0));
  }

  /** Boss fight starts when any boss leaves idle, player is in boss aggro, or combat opens. */
  private updateBossFightGate() {
    if (this.bossFightActive) return;
    for (const f of this.foes) {
      if (!f.isBoss || f.state === "dead") continue;
      if (f.state !== "idle") {
        this.bossFightActive = true;
        return;
      }
      const dx = this.playPos.x - f.holder.position.x;
      const dz = this.playPos.z - f.holder.position.z;
      if (dx * dx + dz * dz < (f.aggro * 0.55) ** 2) {
        // close approach primes the fight once player attacks (or ally command)
      }
    }
  }

  /** Formation point behind the player for pre-fight ally hold. */
  private allyHoldBehindPoint(index: number): { x: number; z: number } {
    const back = this.playYaw + Math.PI;
    const side = (index - 1) * 1.35;
    const dist = 2.4 + index * 0.15;
    const fx = -Math.sin(this.playYaw);
    const fz = -Math.cos(this.playYaw);
    const rx = Math.cos(this.playYaw);
    const rz = -Math.sin(this.playYaw);
    return {
      x: this.playPos.x - fx * dist + rx * side,
      z: this.playPos.z - fz * dist + rz * side,
    };
  }

  /** F1–F3: focus ally; if pre-fight, start boss fight and send them forward. */
  private commandAlly(index: number) {
    if (this.mode !== "play" || this.playDead) return;
    if (index < 0 || index >= this.allies.length) return;
    this.allyFocus = index;
    const a = this.allies[index];
    if (a.state === "dead") return;
    // Starting a boss fight: team moves up with the player.
    if (!this.bossFightActive) {
      for (const f of this.foes) {
        if (f.isBoss && f.state === "idle") {
          f.state = "chase";
          f.alert = Math.max(f.alert, 8);
        }
      }
      this.bossFightActive = true;
    }
    // focused ally: snap aggro / taunt if tank
    const foe = this.nearestFoeTo(a.holder.position.x, a.holder.position.z);
    if (foe && a.taunts) {
      foe.lastSeenX = a.holder.position.x;
      foe.lastSeenZ = a.holder.position.z;
      foe.alert = Math.max(foe.alert, 6);
    }
    a.animator?.playOnce(["SwordAttack", "MagicCast", "Punch"], {
      fit: 0.5,
      fade: 0.08,
    });
    this.emitCombat(true);
  }

  /**
   * Climb: when holding jump against a solid face with a ledge within reach,
   * pull the player up (swim-like vertical assist on walls).
   */
  private tryClimb(dt: number): boolean {
    if (this.playInWater || this.playDead) return false;
    const yaw = this.playYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const px = this.playPos.x + fx * 0.55;
    const pz = this.playPos.z + fz * 0.55;
    const foot = Math.floor(this.playPos.y);
    const wall =
      this.solidAtCell(Math.round(px), foot, Math.round(pz)) ||
      this.solidAtCell(Math.round(px), foot + 1, Math.round(pz));
    if (!wall) return false;
    // ledge: solid under a free cell above
    const ledgeY = foot + 2;
    const headFree = !this.solidAtCell(
      Math.round(this.playPos.x),
      ledgeY + 1,
      Math.round(this.playPos.z),
    );
    if (!headFree && !this.solidAtCell(Math.round(px), ledgeY, Math.round(pz))) {
      // climb up the face
      this.playVel.y = Math.max(this.playVel.y, this.movement.swimSpeed * 1.15);
      this.playVel.x *= 0.4;
      this.playVel.z *= 0.4;
      this.climbLatchT = 0.25;
      this.playerAnimator?.setBase(["Climb", "Jump", "Idle"]);
      return true;
    }
    if (this.climbLatchT > 0) {
      this.climbLatchT -= dt;
      this.playVel.y = Math.max(this.playVel.y, this.movement.swimSpeed);
      return true;
    }
    return false;
  }

  /**
   * Edge detection assist: if sprinting toward a cliff drop >1 block with no
   * solid ahead, bleed horizontal speed (player still chooses to jump/run off).
   */
  private updateLocomotionAssist(_dt: number) {
    if (this.playDead || this.playInWater || !this.playOnGround) return;
    if (!this.held("sprint")) return;
    const yaw = this.playYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const ax = this.playPos.x + fx * 1.1;
    const az = this.playPos.z + fz * 1.1;
    if (!this.heights) return;
    const h0 = this.surfaceY(Math.round(this.playPos.x), Math.round(this.playPos.z));
    const h1 = this.surfaceY(Math.round(ax), Math.round(az));
    if (h0 - h1 > 1.6) {
      // cliff edge — damp sprint so we don't auto-run off
      this.playVel.x *= 0.55;
      this.playVel.z *= 0.55;
    }
  }

  /* ---- block break → world item drops (absorb ≤4 blocks) ---- */

  private spawnBlockItemDrops(
    stacks: { id: string; name: string; emoji: string; count: number; model?: string }[],
    origin: { x: number; y: number; z: number },
  ) {
    const made = makeBlockDrops(stacks, origin);
    this.blockItemDrops = capBlockDrops([...this.blockItemDrops, ...made]);
    if (!this.blockDropGeo) this.blockDropGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
    if (!this.blockDropMat)
      this.blockDropMat = new THREE.MeshStandardMaterial({
        color: 0xc8a86a,
        emissive: 0x332211,
        emissiveIntensity: 0.35,
        roughness: 0.7,
      });
    for (const d of made) {
      const m = new THREE.Mesh(this.blockDropGeo, this.blockDropMat);
      m.position.set(d.x, d.y, d.z);
      m.userData.dropId = `${d.id}@${d.x.toFixed(2)}`;
      this.scene.add(m);
      this.blockDropMeshes.push(m);
    }
  }

  private updateBlockItemDrops(dt: number) {
    if (this.blockItemDrops.length === 0) return;
    const { remaining, absorbed } = stepBlockDrops(
      this.blockItemDrops,
      { x: this.playPos.x, y: this.playPos.y, z: this.playPos.z },
      dt,
      BLOCK_ITEM_ABSORB_RANGE,
    );
    this.blockItemDrops = remaining;
    // sync meshes (simple: rebuild positions; detach extras)
    while (this.blockDropMeshes.length > remaining.length) {
      const m = this.blockDropMeshes.pop()!;
      this.scene.remove(m);
    }
    for (let i = 0; i < remaining.length; i++) {
      const d = remaining[i];
      let m = this.blockDropMeshes[i];
      if (!m) {
        m = new THREE.Mesh(
          this.blockDropGeo ?? new THREE.BoxGeometry(0.35, 0.35, 0.35),
          this.blockDropMat ??
            new THREE.MeshStandardMaterial({ color: 0xc8a86a }),
        );
        this.scene.add(m);
        this.blockDropMeshes[i] = m;
      }
      m.position.set(d.x, d.y + 0.12 * Math.sin(d.phase), d.z);
      m.rotation.y = d.phase;
    }
    if (absorbed.length && this.onLoot) this.onLoot(absorbed);
  }

  private clearBlockItemDrops() {
    for (const m of this.blockDropMeshes) this.scene.remove(m);
    this.blockDropMeshes = [];
    this.blockItemDrops = [];
  }

  /** Left-click with a throwable held: lob it toward the crosshair point. The
   *  thrown item rides the shared projectile machinery (arrow-style gravity
   *  arc); on impact it deals direct damage or detonates (AOE) per its spec.
   *  Decrements the stack via onItemUsed — same contract as placing a trap. */
  private throwHeldItem() {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    const spec = this.heldThrow;
    if (!spec || this.heldUseCount < 1 || this.throwCd > 0) return;
    this.throwCd = THROW_CD;
    this.heldUseCount -= 1;
    if (this.heldUseItemId) this.onItemUsed?.(this.heldUseItemId);
    const eye = this.playPos.clone();
    eye.y += PLAYER_EYE;
    // true-aim: from the eye toward the real point under the crosshair, with a
    // small upward loft so the bomb lobs like a grenade instead of a bullet
    const dir = this.crosshairTarget().sub(eye).normalize();
    dir.y += 0.16;
    dir.normalize();
    const mesh = this.makeThrownMesh();
    mesh.position.copy(eye).addScaledVector(dir, 0.7);
    mesh.renderOrder = 998;
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.clone().multiplyScalar(THROW_SPEED),
      life: 4,
      dmg: spec.damage,
      kind: "thrown",
      aoe: spec.explode ? spec.radius : 0,
    });
    // overhand throw pose + first-person kick
    this.playerAnimator?.playOnce(["Punch", "SwordAttack"], {
      fit: 0.45,
      fade: 0.08,
    });
    this.heldRecoilT = RECOIL_DUR;
    this.ensureAudio();
    this.noise(0.12, { gain: 0.07, lpStart: 2600, lpEnd: 900 });
    // co-op: everyone sees the lobbed bomb (visual-only on their side)
    if (this.coopActive)
      this.onCoopAction?.({
        kind: "throw",
        ox: mesh.position.x,
        oy: mesh.position.y,
        oz: mesh.position.z,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
        explode: !!spec.explode,
      });
    this.wakeFoes(this.playPos.x, this.playPos.z, 16);
    this.emitCombat(true);
  }

  /** Left-click with a consumable held: start the raise-to-face eat/drink.
   *  Gated so a bite is never wasted — needs a missing stat it can restore.
   *  The effect lands when the timer completes (updateConsume). */
  private consumeHeldItem() {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    const c = this.heldConsume;
    if (!c || this.heldUseCount < 1 || this.consumeT > 0) return;
    const needHp = c.heal > 0 && this.playHealth < this.playMaxHealth;
    const needMana = c.mana > 0 && this.playMana < MANA_MAX;
    if (!needHp && !needMana) return; // full — don't waste the item
    this.consumeT = CONSUME_DUR;
    // third-person: a raise/drink gesture on the avatar
    this.playerAnimator?.playOnce(["MagicArea", "Punch"], {
      fit: CONSUME_DUR,
      fade: 0.1,
    });
    this.ensureAudio();
    this.noise(0.1, { gain: 0.05, lpStart: 1800, lpEnd: 700 });
  }

  /** Tick the eat/drink timer + the throw cooldown. Applies the consumable's
   *  effect when the raise completes and decrements the stack via onItemUsed.
   *  Called from BOTH the on-foot and boat play paths (invariant §2). */
  private updateConsume(dt: number) {
    if (this.throwCd > 0) this.throwCd = Math.max(0, this.throwCd - dt);
    if (this.consumeT <= 0) return;
    // dying mid-bite cancels the consumption (nothing applied, nothing spent)
    if (this.playDead) {
      this.consumeT = 0;
      return;
    }
    this.consumeT -= dt;
    if (this.consumeT > 0) return;
    this.consumeT = 0;
    const c = this.heldConsume;
    if (!c || this.heldUseCount < 1) return;
    if (c.heal > 0)
      this.playHealth = Math.min(this.playMaxHealth, this.playHealth + c.heal);
    if (c.mana > 0) this.playMana = Math.min(MANA_MAX, this.playMana + c.mana);
    this.spawnHitFx(this.playPos.x, this.playPos.y + 1.2, this.playPos.z, 0.5);
    this.ensureAudio();
    this.tone(520, 0.16, { type: "sine", gain: 0.1, glideTo: 760 });
    this.heldUseCount -= 1;
    if (this.heldUseItemId) this.onItemUsed?.(this.heldUseItemId);
    this.emitCombat(true);
  }

  /** Advance live projectiles: move, test foe/terrain hits, expire by lifetime.
   *  Meshes share cached geo/material — detach only, never dispose per-shot. */
  private updateProjectiles(dt: number) {
    if (this.rangedCd > 0) this.rangedCd = Math.max(0, this.rangedCd - dt);
    this.gunFxT += dt;
    if (this.projectiles.length === 0) return;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      // beam flash is a short-lived path visual (damage applied on spawn)
      if (p.kind === "beam") {
        p.life -= dt;
        const mat = (p.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (mat?.opacity != null) mat.opacity = Math.max(0, p.life / BEAM_FLASH);
        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }
      // seeker: strong homing toward nearest living foe (or lock target)
      if (p.kind === "seeker") {
        const tgt = this.seekerTarget(p.mesh.position);
        if (tgt) {
          const steered = seekVelocity(
            p.mesh.position.x,
            p.mesh.position.y,
            p.mesh.position.z,
            p.vel.x,
            p.vel.y,
            p.vel.z,
            tgt.x,
            tgt.y,
            tgt.z,
            dt,
            SEEKER_HOMING,
            SEEKER_SPEED,
          );
          p.vel.set(steered.vx, steered.vy, steered.vz);
        }
        tickSeekerMesh(p.mesh, dt, this.gunFxT);
      }
      // arrows/thrown arc: gravity bends the flight path; arrows also tip
      // their mesh to follow it (thrown bombs are round — no need)
      if (p.kind === "arrow" || p.kind === "thrown") {
        p.vel.y -= ARROW_GRAVITY * dt;
        if (p.kind === "arrow") {
          const next = this._sFwd.copy(p.vel).normalize();
          p.mesh.quaternion.setFromUnitVectors(UP_AXIS, next);
        }
      }
      // cannonballs: mild gravity + smoke trail
      if (p.kind === "cannon") {
        p.vel.y -= 6.5 * dt;
        this.cannonVfx?.maybeTrail(p.mesh.position, dt);
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.life -= dt;
      let hit = false;
      // Explosive throwables deal ALL their damage through the blast
      // (explodeSpell below) — body contact only triggers detonation, never a
      // direct hit, or the contacted target would take double damage.
      const explosive = p.kind === "thrown" && (p.aoe ?? 0) > 0;
      for (let fi = 0; fi < this.foes.length; fi++) {
        const f = this.foes[fi];
        if (f.state === "dead") continue;
        const dx = f.holder.position.x - p.mesh.position.x;
        const dy = f.holder.position.y + 1.0 - p.mesh.position.y;
        const dz = f.holder.position.z - p.mesh.position.z;
        const r = f.isBoss ? 2.4 : 1.1;
        if (dx * dx + dy * dy + dz * dz < r * r) {
          if (explosive) {
            hit = true;
            break;
          }
          const blocked = isPushBlocked({
            bossSlamWindup: !!(f.isBoss && f.aoe && f.state === "windup"),
          });
          if (this.coopIsPeer) {
            // peers report the hit to the host (foe authority) instead of
            // applying damage; spark + sound stay local for instant feedback.
            this.onCoopHit?.({ i: fi, dmg: p.dmg });
            this.spawnHitFx(
              f.holder.position.x,
              f.holder.position.y + 1.0,
              f.holder.position.z,
              Math.max(0.18, Math.min(1, p.dmg / 30)),
            );
          } else {
            this.damageFoe(f, p.dmg, {
              push: blocked ? 0 : p.push,
              blocked,
            });
          }
          this.playHitSfx(Math.min(1, p.dmg / 30));
          hit = true;
          break;
        }
      }
      // co-op PvP: a bolt can also strike a non-party player's body. The
      // shooter's client is authoritative for its own shots — it relays the hit
      // to the victim (party friendlies are filtered out inside hitRemotePlayers).
      if (!hit && this.coopActive) {
        if (explosive) {
          // body contact only detonates — the blast (explodeSpell) is the
          // single damage path for explosive throwables, PvP included. Any
          // embodied living body (friend or foe) triggers the fuse.
          for (const [id, s] of this.remoteStates) {
            if (!s.embodied || s.dead) continue;
            const r = this.remoteAvatars.get(id);
            const x = r ? r.holder.position.x : s.x;
            const y = r ? r.holder.position.y : s.y;
            const z = r ? r.holder.position.z : s.z;
            const dx = x - p.mesh.position.x;
            const dy = y + 1.0 - p.mesh.position.y;
            const dz = z - p.mesh.position.z;
            if (dx * dx + dy * dy + dz * dz < 1.1 * 1.1) {
              hit = true;
              break;
            }
          }
        } else {
          const pvpHit = this.hitRemotePlayers(p.dmg, (x, y, z) => {
            const dx = x - p.mesh.position.x;
            const dy = y + 1.0 - p.mesh.position.y;
            const dz = z - p.mesh.position.z;
            return dx * dx + dy * dy + dz * dz < 1.1 * 1.1;
          });
          if (pvpHit) {
            this.playHitSfx(Math.min(1, p.dmg / 30));
            hit = true;
          }
        }
      }
      if (!hit) {
        const px = Math.round(p.mesh.position.x);
        const pz = Math.round(p.mesh.position.z);
        // water hit for cannonballs
        if (
          p.kind === "cannon" &&
          p.mesh.position.y <= this.waterLevel + 0.15 &&
          this.surfaceY(px, pz) < this.waterLevel
        ) {
          hit = true;
          this.cannonVfx?.spawnSplash(p.mesh.position, this.waterLevel);
        } else if (p.mesh.position.y <= this.surfaceY(px, pz) + 0.1) {
          hit = true;
          if (p.kind === "cannon") this.cannonVfx?.spawnImpact(p.mesh.position);
        } else if (this.solidAtCell(px, Math.round(p.mesh.position.y), pz)) {
          hit = true;
          if (p.kind === "cannon") this.cannonVfx?.spawnImpact(p.mesh.position);
        }
        // cannon vs enemy watercraft hull
        if (!hit && p.kind === "cannon") {
          for (const eb of this.enemyBoats) {
            if (eb.hp <= 0 || !eb.holder.visible) continue;
            const dx = eb.holder.position.x - p.mesh.position.x;
            const dy = eb.holder.position.y + 0.6 - p.mesh.position.y;
            const dz = eb.holder.position.z - p.mesh.position.z;
            if (dx * dx + dy * dy + dz * dz < 2.8 * 2.8) {
              hit = true;
              const sunk = damageEnemyBoat(eb, p.dmg);
              this.cannonVfx?.spawnImpact(p.mesh.position);
              if (sunk) this.onPrompt?.("Enemy craft sunk!");
              break;
            }
          }
        }
        // enemy cannonballs can hit the player / mounted craft
        if (!hit && p.kind === "cannon" && this.mode === "play" && !this.playDead) {
          const dx = this.playPos.x - p.mesh.position.x;
          const dy = this.playPos.y + 1.0 - p.mesh.position.y;
          const dz = this.playPos.z - p.mesh.position.z;
          if (dx * dx + dy * dy + dz * dz < 1.6 * 1.6) {
            hit = true;
            this.damagePlayer(p.dmg);
            this.cannonVfx?.spawnImpact(p.mesh.position);
          }
        }
      }
      if (hit || p.life <= 0) {
        if (hit && p.kind === "fire") {
          // fireball: detonate — AOE damage + a big flash at the impact point
          this.explodeSpell(p.mesh.position, FIREBALL_DMG, FIREBALL_RADIUS);
        } else if (p.kind === "thrown") {
          // explosive throwables detonate on ANY end (impact or fuse-out);
          // direct-hit-only throwables just spend themselves on impact
          if (p.aoe && p.aoe > 0)
            this.explodeSpell(p.mesh.position, p.dmg, p.aoe, "bomb");
        } else if (hit && p.kind === "cannon") {
          if (p.aoe && p.aoe > 0)
            this.explodeSpell(p.mesh.position, p.dmg * 0.45, p.aoe);
        } else if (hit && (p.kind === "bolt" || p.kind === "arrow")) {
          // a bolt/arrow that struck terrain or a foe can be recovered; one that
          // simply timed out mid-air (over water/lava/a void) is lost.
          // seeker bombs are not recoverable ammo drops.
          this.dropBolt(p.mesh.position, p.kind);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  /* =====================================================
     AUDIO (synthesized SFX)
  ===================================================== */

  /** Lazily create/resume the WebAudio context. Called on entering Play (a user
   *  gesture) and defensively before each sound so autoplay policies are met. */
  private ensureAudio() {
    if (this.audioCtx) {
      if (this.audioCtx.state === "suspended") void this.audioCtx.resume();
      return;
    }
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = 0.45;
      master.connect(ctx.destination);
      // one second of white noise, reused by every noisy SFX
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.audioCtx = ctx;
      this.audioMaster = master;
      this.noiseBuf = buf;
    } catch {
      // audio is a nice-to-have — never let a failed context break the game
      this.audioCtx = null;
    }
  }

  /** Play a short pitched tone with an attack/decay envelope. */
  private tone(
    freq: number,
    dur: number,
    opts: {
      type?: OscillatorType;
      gain?: number;
      glideTo?: number;
      delay?: number;
    } = {},
  ) {
    const ctx = this.audioCtx;
    const master = this.audioMaster;
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.glideTo != null)
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.glideTo), t0 + dur);
    const peak = opts.gain ?? 0.3;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Play a filtered noise burst (clinks, whooshes, explosions). */
  private noise(
    dur: number,
    opts: {
      gain?: number;
      lpStart?: number;
      lpEnd?: number;
      hp?: number;
      delay?: number;
    } = {},
  ) {
    const ctx = this.audioCtx;
    const master = this.audioMaster;
    if (!ctx || !master || !this.noiseBuf) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(opts.lpStart ?? 4000, t0);
    if (opts.lpEnd != null)
      lp.frequency.exponentialRampToValueAtTime(Math.max(80, opts.lpEnd), t0 + dur);
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.3;
    g.gain.setValueAtTime(peak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node: AudioNode = src;
    if (opts.hp) {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = opts.hp;
      node.connect(hp);
      node = hp;
    }
    node.connect(lp);
    lp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** Trap-trigger sound, distinct per trap type. */
  private playTrapSfx(type: string) {
    this.ensureAudio();
    if (type === "spike") {
      // metallic shink + a couple of bright clinks
      this.noise(0.12, { gain: 0.35, lpStart: 6000, lpEnd: 1200, hp: 1500 });
      this.tone(1400, 0.1, { type: "square", gain: 0.12 });
      this.tone(2100, 0.08, { type: "square", gain: 0.08, delay: 0.04 });
    } else if (type === "fire") {
      // whooshing flare + low roar
      this.noise(0.5, { gain: 0.3, lpStart: 1800, lpEnd: 400 });
      this.tone(120, 0.45, { type: "sawtooth", gain: 0.16, glideTo: 60 });
    } else if (type === "snare") {
      // dull wooden thunk + rope twang
      this.tone(220, 0.18, { type: "sine", gain: 0.3, glideTo: 70 });
      this.tone(380, 0.12, { type: "triangle", gain: 0.12, delay: 0.02 });
    } else {
      // bomb: deep boom + debris noise
      this.tone(90, 0.6, { type: "sine", gain: 0.5, glideTo: 35 });
      this.noise(0.6, { gain: 0.45, lpStart: 3000, lpEnd: 120 });
      this.tone(160, 0.3, { type: "sawtooth", gain: 0.2, glideTo: 50, delay: 0.02 });
    }
  }

  /** Chest-open sound: a low wooden creak sliding up plus a bright latch
   *  click — matches the rigged lid-open animation. */
  private playChestSfx() {
    this.ensureAudio();
    this.tone(90, 0.35, { type: "sawtooth", gain: 0.1, glideTo: 180 });
    this.noise(0.25, { gain: 0.12, lpStart: 900, lpEnd: 300 });
    this.tone(1500, 0.06, { type: "square", gain: 0.08, delay: 0.22 });
  }

  /** Weapon-impact sound; `power` (0..1) makes stronger hits meatier. */
  private playHitSfx(power: number) {
    this.ensureAudio();
    const p = Math.max(0, Math.min(1, power));
    // a noise "thwack" plus a body thump that drops lower the harder the hit
    this.noise(0.06 + p * 0.05, {
      gain: 0.18 + p * 0.22,
      lpStart: 5000,
      lpEnd: 800 - p * 400,
      hp: 600,
    });
    this.tone(180 - p * 60, 0.1 + p * 0.08, {
      type: "sine",
      gain: 0.12 + p * 0.2,
      glideTo: 70 - p * 30,
    });
  }

  /* =====================================================
     IMPACT FX (particles + flashes)
  ===================================================== */

  /** Cache (and lazily build) an opaque particle material for a color. */
  private fxBitMat(color: number): THREE.MeshBasicMaterial {
    let m = this.fxBitMats.get(color);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color });
      this.fxBitMats.set(color, m);
    }
    return m;
  }

  /** Fling `count` small particle bits out from a point — a burst of debris.
   *  Colors are chosen at random from `colors`; `speed`/`up` shape the spread. */
  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colors: number[],
    count: number,
    speed: number,
    up = 1,
  ) {
    if (!this.fxBitGeo) this.fxBitGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < count; i++) {
      if (this.fxBits.length > 240) break; // hard cap
      const color = colors[(Math.random() * colors.length) | 0];
      const mesh = new THREE.Mesh(this.fxBitGeo, this.fxBitMat(color));
      mesh.position.set(x, y, z);
      const s = 0.6 + Math.random() * 0.9;
      mesh.scale.setScalar(s);
      mesh.renderOrder = 997;
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const horiz = (0.3 + Math.random()) * speed;
      const life = 0.45 + Math.random() * 0.5;
      this.fxBits.push({
        mesh,
        vx: Math.cos(ang) * horiz,
        vy: (0.6 + Math.random() * 1.2) * speed * up,
        vz: Math.sin(ang) * horiz,
        life,
        maxLife: life,
        grav: 14,
      });
    }
  }

  /** Spawn an expanding, fading flash sphere (fire flare / bomb blast). */
  private spawnFlash(
    x: number,
    y: number,
    z: number,
    color: number,
    from: number,
    to: number,
    dur: number,
    op = 0.7,
  ) {
    if (!this.fxFlashGeo) this.fxFlashGeo = new THREE.SphereGeometry(1, 12, 12);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: op,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.fxFlashGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(from);
    mesh.renderOrder = 999;
    this.scene.add(mesh);
    this.fxFlashes.push({ mesh, mat, life: dur, maxLife: dur, from, to, op });
  }

  /** Composite trap-trigger effect: particles + flash + sound, by trap type. */
  private spawnTrapFx(type: string, x: number, y: number, z: number) {
    const cy = y + 0.3;
    if (type === "spike") {
      this.spawnBurst(x, cy, z, [0xc8ccd2, 0xe6e9ee, 0x8a8f97], 14, 6, 1.4);
    } else if (type === "fire") {
      this.spawnBurst(x, cy, z, [0xff7a1e, 0xffc23c, 0xff3b14], 18, 5, 1.6);
      this.spawnFlash(x, cy + 0.3, z, 0xff8a2a, 0.4, 2.6, 0.35, 0.6);
    } else if (type === "snare") {
      this.spawnBurst(x, cy, z, [0x8a6a3a, 0x6b4f2a, 0xa98a5a], 12, 4, 1.1);
    } else {
      // bomb: big bright flash + heavy debris + smoke
      this.spawnFlash(x, cy + 0.4, z, 0xfff0b0, 0.6, 5.5, 0.45, 0.85);
      this.spawnBurst(x, cy + 0.2, z, [0xffd24a, 0xff7a1e, 0x4a4a4a, 0xff3b14], 30, 9, 1.5);
    }
    this.playTrapSfx(type);
  }

  /** Small spark burst where a weapon blow lands on a foe; scales with power. */
  private spawnHitFx(x: number, y: number, z: number, power: number) {
    const p = Math.max(0.15, Math.min(1, power));
    const count = 4 + Math.round(p * 12);
    this.spawnBurst(x, y, z, [0xffe08a, 0xffffff, 0xff5a4a], count, 3 + p * 4, 1.2);
    if (p > 0.7) this.spawnFlash(x, y, z, 0xfff2c4, 0.3, 1.4 + p, 0.18, 0.5);
  }

  /** Advance impact FX: move/expire particle bits and grow/fade flashes.
   *  Ticked from animate() every frame; detaches spent meshes (shared geo/mats
   *  are kept for reuse). */
  private updateFx(dt: number) {
    if (this.fxBits.length) {
      for (let i = this.fxBits.length - 1; i >= 0; i--) {
        const b = this.fxBits[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.scene.remove(b.mesh);
          this.fxBits.splice(i, 1);
          continue;
        }
        b.vy -= b.grav * dt;
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.x += dt * 6;
        b.mesh.rotation.y += dt * 8;
        const k = Math.max(0, b.life / b.maxLife);
        b.mesh.scale.setScalar(0.2 + k * 1.0);
      }
    }
    if (this.fxFlashes.length) {
      for (let i = this.fxFlashes.length - 1; i >= 0; i--) {
        const fl = this.fxFlashes[i];
        fl.life -= dt;
        if (fl.life <= 0) {
          this.scene.remove(fl.mesh);
          fl.mat.dispose();
          this.fxFlashes.splice(i, 1);
          continue;
        }
        const k = 1 - fl.life / fl.maxLife; // 0→1 over its life
        fl.mesh.scale.setScalar(fl.from + (fl.to - fl.from) * k);
        fl.mat.opacity = fl.op * (1 - k);
      }
    }
  }

  /** Remove all live impact FX (detach bits; dispose per-flash mats). Shared
   *  geo + cached bit materials are kept for reuse. */
  private clearFx() {
    for (const b of this.fxBits) this.scene.remove(b.mesh);
    this.fxBits.length = 0;
    for (const fl of this.fxFlashes) {
      this.scene.remove(fl.mesh);
      fl.mat.dispose();
    }
    this.fxFlashes.length = 0;
    this.debrisPool.clear();
    if (this.debrisMesh) {
      this.scene.remove(this.debrisMesh);
      this.debrisMesh.geometry.dispose();
      (this.debrisMesh.material as THREE.Material).dispose();
      this.debrisMesh = null;
    }
    this.harvestIk = null;
  }

  /** Build (and cache) the shared trap mesh material for a trap type. */
  private trapMaterial(type: string): THREE.Material {
    if (this.trapMats[type]) return this.trapMats[type];
    const color =
      type === "fire" ? 0xff5522
        : type === "snare" ? 0x6b4f2a
          : type === "bomb" ? 0x222222
            : 0xb0b4ba; // spike
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.7,
      metalness: type === "spike" ? 0.6 : 0.1,
      emissive: type === "fire" ? 0x551100 : 0x000000,
      emissiveIntensity: type === "fire" ? 0.8 : 0,
    });
    this.trapMats[type] = mat;
    return mat;
  }

  /** Left-click with a trap held: deploy one on the ground a couple of cells in
   *  front of the player. Decrements the held stack and tells React to remove
   *  one from the inventory via onTrapPlaced. */
  private placeHeldTrap() {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    if (!this.heldTrap || this.heldTrapCount < 1) return;
    const fwd = this.aimForward();
    // place a short reach ahead, snapped onto the surface
    const tx = this.playPos.x + fwd.x * 1.6;
    const tz = this.playPos.z + fwd.z * 1.6;
    const gy = this.surfaceY(Math.round(tx), Math.round(tz)) + 0.15;
    // Crafted naval cannon → 3D prop (cannon.glb), E-interactable
    if (this.heldTrap.type === "cannon") {
      void this.placeCannonProp(tx, gy, tz);
      this.heldTrapCount -= 1;
      if (this.heldTrapItemId) this.onTrapPlaced?.(this.heldTrapItemId);
      if (this.heldTrapCount < 1) this.heldTrap = null;
      return;
    }
    let mesh: THREE.Object3D | null = null;
    // bomb traps place the real TNT crate model when its template is loaded
    // (same detach-only clone as thrown bombs); other types keep the disc
    if (this.heldTrap.type === "bomb" || this.heldTrap.explode) {
      const def = findModelDef("tnt");
      if (def && this.tntTmpl) {
        const inst = instantiate(def, this.tntTmpl);
        inst.holder.scale.multiplyScalar(0.6);
        mesh = inst.holder;
      } else if (def && !this.tntTmpl) {
        // template not ready — fall back to the disc for this placement and
        // kick off the load so the next bomb uses the real crate
        void getTemplate(def).then((t) => {
          if (!this.disposed && t) this.tntTmpl = t;
        });
      }
    }
    if (!mesh) {
      if (!this.trapGeo) this.trapGeo = new THREE.CylinderGeometry(0.5, 0.6, 0.2, 8);
      mesh = new THREE.Mesh(this.trapGeo, this.trapMaterial(this.heldTrap.type));
    }
    mesh.position.set(tx, gy, tz);
    mesh.renderOrder = 996;
    this.scene.add(mesh);
    this.traps.push({
      mesh,
      spec: this.heldTrap,
      x: tx,
      z: tz,
      y: gy,
      cooldown: 0,
      burnT: 0,
    });
    this.heldTrapCount -= 1;
    if (this.heldTrapItemId) this.onTrapPlaced?.(this.heldTrapItemId);
    // a trap that empties the stack stops placing until React re-syncs the count
    if (this.heldTrapCount < 1) this.heldTrap = null;
  }

  /** Advance placed traps: trigger on a nearby foe (spike/snare/bomb) or burn
   *  foes standing in a fire patch. Re-arming traps go on cooldown; bombs and
   *  spent fire patches detonate once and are removed. Ticked from BOTH the
   *  on-foot and boat play paths. */
  private updateTraps(dt: number) {
    if (this.traps.length === 0) return;
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      const spec = t.spec;
      // fire patches keep dealing DoT for their burn window once lit
      if (spec.type === "fire" && t.burnT > 0) {
        t.burnT -= dt;
        // tick damage on a ~0.5s cadence using the cooldown slot as the tick gap
        t.cooldown -= dt;
        if (t.cooldown <= 0) {
          t.cooldown = 0.5;
          for (const f of this.foes) {
            if (f.state === "dead") continue;
            if (this.foeNearTrap(f, t, spec.radius)) this.damageFoe(f, spec.damage);
          }
          // co-op PvP: the burning patch also scorches non-party players standing
          // in it (party friendlies are filtered out inside hitRemotePlayers).
          if (this.coopActive)
            this.hitRemotePlayers(spec.damage, (x, _y, z) => {
              const dx = x - t.x;
              const dz = z - t.z;
              return dx * dx + dz * dz <= spec.radius * spec.radius;
            });
        }
        if (t.burnT <= 0) {
          this.scene.remove(t.mesh);
          this.traps.splice(i, 1);
        }
        continue;
      }
      if (t.cooldown > 0) {
        t.cooldown = Math.max(0, t.cooldown - dt);
        continue;
      }
      // armed: look for a foe within the trigger radius
      let triggered = false;
      // co-op PvP: a non-party player stepping onto the trap arms it too
      const pvpNear = this.coopActive && this.pvpNearTrap(t, spec.radius);
      for (const f of this.foes) {
        if (f.state === "dead") continue;
        if (!this.foeNearTrap(f, t, spec.radius)) continue;
        triggered = true;
        if (spec.type === "snare") {
          // root the foe: damage + a long stagger that pins it in place
          this.damageFoe(f, spec.damage);
          f.state = "stagger";
          f.stateT = Math.max(f.stateT, spec.snare ?? 3);
          f.animator?.playOnce("Hit");
        } else if (spec.type === "bomb" || spec.explode) {
          // one-shot AOE: damage everything in radius, then detonate
          for (const g of this.foes) {
            if (g.state === "dead") continue;
            if (this.foeNearTrap(g, t, spec.radius)) this.damageFoe(g, spec.damage);
          }
        } else {
          this.damageFoe(f, spec.damage);
        }
        break;
      }
      if (pvpNear) triggered = true;
      if (triggered) {
        // co-op PvP: a sprung trap also damages every non-party player in radius
        // (the bomb's AOE / spike / snare hit). Friendlies are filtered out.
        if (this.coopActive)
          this.hitRemotePlayers(spec.damage, (x, _y, z) => {
            const dx = x - t.x;
            const dz = z - t.z;
            return dx * dx + dz * dz <= spec.radius * spec.radius;
          });
        // visible burst + flash + sound at the trap, by type
        this.spawnTrapFx(spec.type, t.x, t.y, t.z);
        if (spec.type === "fire") {
          // light the patch: it now burns for its window
          t.burnT = spec.burn ?? 3;
          t.cooldown = 0;
        } else if (spec.type === "bomb" || spec.explode) {
          this.scene.remove(t.mesh);
          this.traps.splice(i, 1);
        } else {
          // spike/snare re-arm after a short cooldown
          t.cooldown = 2.5;
        }
      }
    }
  }

  /** True when foe `f` is within `radius` (xz) of trap `t`. */
  private foeNearTrap(
    f: Foe,
    t: { x: number; z: number },
    radius: number,
  ): boolean {
    const dx = f.holder.position.x - t.x;
    const dz = f.holder.position.z - t.z;
    return dx * dx + dz * dz <= radius * radius;
  }

  /** Co-op PvP: true when any embodied, living, non-party player is within
   *  `radius` (xz) of trap `t` — used to spring a trap on an enemy player. */
  private pvpNearTrap(t: { x: number; z: number }, radius: number): boolean {
    if (!this.coopActive) return false;
    for (const [id, s] of this.remoteStates) {
      if (!s.embodied || s.dead) continue;
      if (this.samePartyAs(s.party)) continue;
      const r = this.remoteAvatars.get(id);
      const x = r ? r.holder.position.x : s.x;
      const z = r ? r.holder.position.z : s.z;
      const dx = x - t.x;
      const dz = z - t.z;
      if (dx * dx + dz * dz <= radius * radius) return true;
    }
    return false;
  }

  /** Remove every placed trap (detach meshes; shared geo/mats kept for reuse). */
  private clearTraps() {
    for (const t of this.traps) this.scene.remove(t.mesh);
    this.traps.length = 0;
  }

  /** Mirror the player's equipped-armor defense from React (reduces incoming
   *  damage in damagePlayer + drives the HUD). */
  setArmorDefense(defense: number) {
    this.playArmorDef = Math.max(0, defense);
    this.emitCombat(true);
  }

  /** Drop a recoverable bolt where a spent shot landed so the player can walk
   *  over it to restock. Shares one geo/material; capped + lifetimed so spent
   *  bolts don't pile up forever. */
  private dropBolt(pos: THREE.Vector3, kind: "bolt" | "arrow" | "fire" = "bolt") {
    if (kind === "fire") return; // fireballs are spent, never recovered
    if (this.boltDrops.length >= BOLT_DROP_MAX) {
      const old = this.boltDrops.shift();
      if (old) this.scene.remove(old.mesh);
    }
    if (!this.boltGeo) this.boltGeo = new THREE.ConeGeometry(0.1, 0.5, 6);
    if (!this.boltMat)
      this.boltMat = new THREE.MeshStandardMaterial({
        color: 0x9c6a3c,
        emissive: 0x114455,
        emissiveIntensity: 0.5,
        roughness: 0.6,
      });
    if (!this.arrowGeo) this.arrowGeo = new THREE.ConeGeometry(0.09, 0.62, 6);
    if (!this.arrowMat)
      this.arrowMat = new THREE.MeshStandardMaterial({
        color: 0xd8b45a,
        emissive: 0x332200,
        emissiveIntensity: 0.4,
        roughness: 0.55,
      });
    const groundY = this.surfaceY(Math.round(pos.x), Math.round(pos.z)) + 0.25;
    const mesh = new THREE.Mesh(
      kind === "arrow" ? this.arrowGeo : this.boltGeo,
      kind === "arrow" ? this.arrowMat : this.boltMat,
    );
    // rest the bolt at the landing spot, just above the (clamped) ground
    mesh.position.set(pos.x, Math.max(pos.y, groundY), pos.z);
    mesh.rotation.set(Math.PI * 0.5, 0, Math.random() * Math.PI);
    mesh.renderOrder = 997;
    this.scene.add(mesh);
    this.boltDrops.push({ mesh, life: BOLT_DROP_LIFE, kind });
  }

  /** Age out recoverable bolts and restock any the player walks over. Ticked in
   *  both the on-foot and boat play paths. */
  private updateBoltDrops(dt: number) {
    if (this.boltDrops.length === 0) return;
    const px = this.playPos.x;
    const py = this.playPos.y;
    const pz = this.playPos.z;
    for (let i = this.boltDrops.length - 1; i >= 0; i--) {
      const d = this.boltDrops[i];
      d.life -= dt;
      // gentle spin so the pickup reads as collectible
      d.mesh.rotation.z += dt * 1.5;
      const dx = d.mesh.position.x - px;
      const dy = d.mesh.position.y - (py + PLAYER_EYE * 0.5);
      const dz = d.mesh.position.z - pz;
      const near =
        dx * dx + dz * dz < BOLT_PICKUP_RANGE * BOLT_PICKUP_RANGE &&
        Math.abs(dy) < 2.2;
      if (near) {
        if (d.kind === "arrow") this.playArrows += 1;
        else this.playAmmo += 1;
        this.scene.remove(d.mesh);
        this.boltDrops.splice(i, 1);
        this.emitCombat(true);
      } else if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.boltDrops.splice(i, 1);
      }
    }
  }

  /** Remove all recoverable bolt drops (on exit/respawn/dispose). */
  private clearBoltDrops() {
    for (const d of this.boltDrops) this.scene.remove(d.mesh);
    this.boltDrops = [];
  }

  /** Remove all in-flight projectiles (on exit/respawn/dispose). */
  private clearProjectiles() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    this.rangedCd = 0;
    this.gunCharging = false;
    this.gunChargeT = 0;
    this.clearGunChargeOrb();
  }

  /* =====================================================
     MAGE SPELLS (Play mode)
  ===================================================== */

  /** Cast a spell. Requires Play mode on foot, a held magic weapon, the spell
   *  off cooldown, and enough mana. All spell input routes here from the
   *  keybinding dispatch (never hardcoded keys). */
  private castSpell(spell: SpellId) {
    if (this.mode !== "play" || this.playDead || this.mountedBoat) return;
    if (!this.heldMagic) return;
    const def = SPELL_DEFS[spell];
    if (this.spellCds[spell] > 0) return;
    if (this.playMana < def.cost) return;
    // heal at full health is a no-op (don't waste the mana)
    if (spell === "heal" && this.playHealth >= this.playMaxHealth) return;
    this.playMana -= def.cost;
    this.spellCds[spell] = def.cd;
    const eye = this.playPos.clone();
    eye.y += PLAYER_EYE;
    const dir = this.crosshairTarget().sub(eye).normalize();
    // one relayed action shape for every spell: origin + direction
    let ox = this.playPos.x;
    let oy = this.playPos.y;
    let oz = this.playPos.z;
    switch (spell) {
      case "fireball": {
        if (!this.fireMat)
          this.fireMat = new THREE.MeshBasicMaterial({ color: 0xff7722 });
        if (!this.projGeo) this.projGeo = new THREE.SphereGeometry(0.16, 8, 8);
        const mesh = new THREE.Mesh(this.projGeo, this.fireMat);
        mesh.scale.setScalar(1.9);
        mesh.position.copy(eye).addScaledVector(dir, 0.9);
        mesh.renderOrder = 998;
        this.scene.add(mesh);
        this.projectiles.push({
          mesh,
          vel: dir.clone().multiplyScalar(FIREBALL_SPEED),
          life: 3,
          dmg: FIREBALL_DMG,
          kind: "fire",
        });
        ox = mesh.position.x;
        oy = mesh.position.y;
        oz = mesh.position.z;
        break;
      }
      case "blizzard": {
        // place the frozen zone where the crosshair points (range-clamped)
        const target = this.crosshairTarget();
        const ddx = target.x - this.playPos.x;
        const ddz = target.z - this.playPos.z;
        const dd = Math.hypot(ddx, ddz);
        const s = dd > BLIZZARD_MAX_RANGE ? BLIZZARD_MAX_RANGE / dd : 1;
        const zx = this.playPos.x + ddx * s;
        const zz = this.playPos.z + ddz * s;
        const zy = this.surfaceY(Math.round(zx), Math.round(zz));
        this.spawnBlizzard(zx, zy, zz, false);
        ox = zx;
        oy = zy;
        oz = zz;
        break;
      }
      case "heal": {
        this.playHealth = Math.min(this.playMaxHealth, this.playHealth + HEAL_AMOUNT);
        this.spawnHitFx(this.playPos.x, this.playPos.y + 1.2, this.playPos.z, 0.5);
        break;
      }
      case "barrier": {
        this.barrierHp = BARRIER_ABSORB;
        this.barrierT = BARRIER_DUR;
        this.ensureBarrierMesh();
        break;
      }
      case "push": {
        this.doForcePush();
        break;
      }
    }
    // staff cast pose (MagicArea for ground/self spells, MagicCast for bolts)
    this.playerAnimator?.playOnce(
      spell === "fireball" || spell === "push"
        ? ["MagicCast", "SwordAttack", "Punch"]
        : ["MagicArea", "MagicCast", "Punch"],
      { fit: 0.6, fade: 0.08 },
    );
    this.heldRecoilT = RECOIL_DUR;
    // synth cast chime: rising sine sweep + a soft whoosh
    this.ensureAudio();
    this.tone(340, 0.22, { type: "sine", gain: 0.16, glideTo: 620 });
    this.noise(0.16, { gain: 0.08, lpStart: 3200, lpEnd: 1200 });
    // co-op: let other players see the cast (pose + visual effect)
    if (this.coopActive)
      this.onCoopAction?.({
        kind: "spell",
        spell,
        ox,
        oy,
        oz,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
      });
    this.wakeFoes(this.playPos.x, this.playPos.z, 16);
    this.emitCombat(true);
  }

  /** Fireball detonation: flash + AOE damage to foes (and non-party players in
   *  co-op) around the impact point. Peer clients relay foe damage to the host
   *  (foe authority) exactly like projectile hits. */
  private explodeSpell(
    pos: THREE.Vector3,
    dmg: number,
    radius: number,
    fx: "hit" | "bomb" = "hit",
  ) {
    // bombs reuse the full bomb-trap detonation package (big flash + debris +
    // deep boom); fireballs keep the lighter spark/crack impact
    if (fx === "bomb") this.spawnTrapFx("bomb", pos.x, pos.y - 0.3, pos.z);
    else {
      this.spawnHitFx(pos.x, pos.y, pos.z, 1);
      this.playHitSfx(1);
    }
    const r2 = radius * radius;
    for (let fi = 0; fi < this.foes.length; fi++) {
      const f = this.foes[fi];
      if (f.state === "dead") continue;
      const dx = f.holder.position.x - pos.x;
      const dy = f.holder.position.y + 1.0 - pos.y;
      const dz = f.holder.position.z - pos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) continue;
      // falloff: full damage at the epicenter, half at the blast edge
      const fall = 1 - 0.5 * Math.sqrt(d2 / r2);
      const dealt = Math.max(1, Math.round(dmg * fall));
      if (this.coopIsPeer) this.onCoopHit?.({ i: fi, dmg: dealt });
      else this.damageFoe(f, dealt);
    }
    // co-op PvP: the blast can also hit non-party players (attacker-authoritative)
    if (this.coopActive) {
      this.hitRemotePlayers(Math.round(dmg * 0.75), (x, y, z) => {
        const dx = x - pos.x;
        const dy = y + 1.0 - pos.y;
        const dz = z - pos.z;
        return dx * dx + dy * dy + dz * dz < r2;
      });
    }
  }

  /** Spawn a blizzard ground zone (frost disc). `visual` zones come from remote
   *  casters and never damage — only render. */
  private spawnBlizzard(x: number, y: number, z: number, visual: boolean) {
    if (!this.blizzardGeo)
      this.blizzardGeo = new THREE.CylinderGeometry(
        BLIZZARD_RADIUS,
        BLIZZARD_RADIUS,
        0.25,
        24,
        1,
        false,
      );
    if (!this.blizzardMat)
      this.blizzardMat = new THREE.MeshBasicMaterial({
        color: 0x9fdcff,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      });
    const mesh = new THREE.Mesh(this.blizzardGeo, this.blizzardMat);
    mesh.position.set(x, y + 0.15, z);
    mesh.renderOrder = 996;
    this.scene.add(mesh);
    this.blizzards.push({ mesh, x, y, z, t: BLIZZARD_DUR, acc: 0, visual });
  }

  /** Build (or rebuild) the translucent barrier bubble around the player. Owns
   *  its geo/material — disposed in clearSpellFx, not shared with templates. */
  private ensureBarrierMesh() {
    if (this.barrierMesh) return;
    const geo = new THREE.SphereGeometry(1.4, 18, 14);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x66aaff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.barrierMesh = new THREE.Mesh(geo, mat);
    this.barrierMesh.renderOrder = 999;
    this.scene.add(this.barrierMesh);
  }

  /** Force push: shove every living foe in front of the caster away with heavy
   *  knockback + light damage. Foe damage routes through the same host-authority
   *  path as everything else. */
  private doForcePush() {
    const fx = -Math.sin(this.playYaw);
    const fz = -Math.cos(this.playYaw);
    const r2 = PUSH_RADIUS * PUSH_RADIUS;
    for (let fi = 0; fi < this.foes.length; fi++) {
      const f = this.foes[fi];
      if (f.state === "dead") continue;
      const dx = f.holder.position.x - this.playPos.x;
      const dz = f.holder.position.z - this.playPos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2 || d2 < 1e-4) continue;
      const d = Math.sqrt(d2);
      // only foes in the forward hemisphere (dot of normalized toFoe vs facing)
      if ((dx / d) * fx + (dz / d) * fz < 0.25) continue;
      if (this.coopIsPeer) {
        this.onCoopHit?.({ i: fi, dmg: PUSH_DMG });
      } else {
        this.damageFoe(f, PUSH_DMG);
        // stack a heavy shove on top of the hit's own knockback
        f.kbX += (dx / d) * PUSH_FORCE;
        f.kbZ += (dz / d) * PUSH_FORCE;
      }
      this.spawnHitFx(f.holder.position.x, f.holder.position.y + 1.0, f.holder.position.z, 0.4);
    }
  }

  /** Per-frame magic upkeep: mana regen, spell cooldowns, the barrier bubble,
   *  and blizzard zones (DoT + chill). MUST be ticked from BOTH the on-foot and
   *  boat play paths (same invariant as updateProjectiles/updateBoltDrops). */
  private updateMagic(dt: number) {
    if (this.playMana < MANA_MAX)
      this.playMana = Math.min(MANA_MAX, this.playMana + MANA_REGEN * dt);
    // Weapon skill cooldowns (1–5 / F / R kits)
    if (this.skillCds.size) {
      for (const [id, left] of this.skillCds) {
        const n = left - dt;
        if (n <= 0) this.skillCds.delete(id);
        else this.skillCds.set(id, n);
      }
    }
    for (const id of SPELL_IDS)
      if (this.spellCds[id] > 0) this.spellCds[id] = Math.max(0, this.spellCds[id] - dt);
    // barrier: follow the player, expire by time (or when absorbed out)
    if (this.barrierHp > 0) {
      this.barrierT -= dt;
      if (this.barrierT <= 0) this.barrierHp = 0;
    }
    if (this.barrierMesh) {
      if (this.barrierHp > 0) {
        this.barrierMesh.visible = true;
        this.barrierMesh.position.set(
          this.playPos.x,
          this.playPos.y + 0.95,
          this.playPos.z,
        );
      } else {
        this.barrierMesh.visible = false;
      }
    }
    // blizzard zones: DoT on a 0.5s cadence + continuous chill while inside
    if (this.blizzards.length) {
      const r2 = BLIZZARD_RADIUS * BLIZZARD_RADIUS;
      for (let i = this.blizzards.length - 1; i >= 0; i--) {
        const b = this.blizzards[i];
        b.t -= dt;
        // slow shimmer so the zone reads as active
        b.mesh.rotation.y += dt * 0.6;
        if (b.t <= 0) {
          this.scene.remove(b.mesh);
          this.blizzards.splice(i, 1);
          continue;
        }
        if (b.visual) continue; // remote caster owns the damage
        b.acc += dt;
        const tick = b.acc >= 0.5;
        if (tick) b.acc -= 0.5;
        for (let fi = 0; fi < this.foes.length; fi++) {
          const f = this.foes[fi];
          if (f.state === "dead") continue;
          const dx = f.holder.position.x - b.x;
          const dz = f.holder.position.z - b.z;
          if (dx * dx + dz * dz > r2) continue;
          if (Math.abs(f.holder.position.y - b.y) > 4) continue;
          f.slowT = 0.6; // chilled while inside (and briefly after leaving)
          if (tick) {
            const dealt = Math.max(1, Math.round(BLIZZARD_DPS * 0.5));
            if (this.coopIsPeer) this.onCoopHit?.({ i: fi, dmg: dealt });
            else this.damageFoe(f, dealt);
          }
        }
      }
    }
  }

  /** Remove all live spell effects (blizzard zones + barrier) and reset mana /
   *  cooldowns. Called on exit/respawn/dispose. */
  private clearSpellFx(resetMana: boolean) {
    for (const b of this.blizzards) this.scene.remove(b.mesh);
    this.blizzards = [];
    this.barrierHp = 0;
    this.barrierT = 0;
    if (this.barrierMesh) {
      this.scene.remove(this.barrierMesh);
      this.barrierMesh.geometry.dispose();
      (this.barrierMesh.material as THREE.Material).dispose();
      this.barrierMesh = null;
    }
    if (resetMana) {
      this.playMana = MANA_MAX;
      for (const id of SPELL_IDS) this.spellCds[id] = 0;
    }
  }

  /** Pick + play the right attack one-shot for a foe (weapon style / boss AOE),
   *  stretched to span its wind-up + strike window so the swing reads in time. */
  private playFoeAttack(f: Foe) {
    if (!f.animator) return;
    const pack = foeClipPack(
      f.style === "magic"
        ? "magic"
        : f.style === "bow"
          ? "bow"
          : f.style === "sword"
            ? "sword"
            : "punch",
    );
    const names: string[] = f.aoe
      ? ["MagicArea", "GreatSword", ...pack.strike]
      : pack.strike;
    // windup (+0.18 strike) is the active swing; stretch the clip over a bit more
    // so its follow-through bleeds into the recover state
    const windup =
      f.isBoss && f.stage >= 3
        ? f.windup * 0.5
        : f.isBoss && f.stage >= 2
          ? f.windup * 0.7
          : f.windup;
    f.animator.playOnce(names, { fit: windup + 0.7, fade: 0.08 });
    // TVS / bender spell FX on strike telegraph (wizard fireball, ranger frost, etc.)
    const modelKey =
      (f as { modelKey?: string }).modelKey ||
      f.name ||
      (f.style === "magic" ? "wizard" : f.style === "bow" ? "knight_archer" : "knight");
    this.spawnTvsFoeAttackFx(String(modelKey), f.holder);
  }

  private damageFoe(
    f: Foe,
    dmg: number,
    opts?: { push?: number; blocked?: boolean },
  ) {
    if (f.state === "dead") return;
    f.hp -= dmg;
    f.flashT = 0.18;
    f.stagger += dmg;
    // hit reaction scales with the blow: bigger hits punch harder + knock back
    // further, so stronger crafted weapons read clearly on impact. Bosses are
    // heavy, so they shrug off most of the knockback. Seeker guns pass a large
    // `push` (suppressed when blocked).
    const mag = Math.max(0.18, Math.min(1, dmg / 30));
    f.hitT = 0.16 + mag * 0.14;
    f.hitMag = mag;
    const fdx = f.holder.position.x - this.playPos.x;
    const fdz = f.holder.position.z - this.playPos.z;
    const fd = Math.hypot(fdx, fdz) || 1;
    if (!opts?.blocked) {
      const kb =
        opts?.push != null
          ? (f.isBoss ? opts.push * 0.35 : opts.push)
          : (f.isBoss ? 1.5 : 6) * mag;
      f.kbX = (fdx / fd) * kb;
      f.kbZ = (fdz / fd) * kb;
    }
    // spark burst at roughly torso height, sized to the blow
    this.spawnHitFx(
      f.holder.position.x,
      f.holder.position.y + 1.0,
      f.holder.position.z,
      mag,
    );
    // boss enrages at half health: faster, AOE slams, brief flinch. Creator
    // foes gate how far the enrage ladder goes via maxStage (1 = never).
    if (f.isBoss && f.maxStage >= 2 && f.stage < 2 && f.hp <= f.maxHp * 0.5) {
      f.stage = 2;
      f.flashT = 0.5;
      f.stagger = 0;
    }
    // final enrage at a quarter health: fastest wind-ups + relentless slams
    if (f.isBoss && f.maxStage >= 3 && f.stage < 3 && f.hp <= f.maxHp * 0.25) {
      f.stage = 3;
      f.flashT = 0.5;
      f.stagger = 0;
      f.aoeRadius += 1.5;
    }
    if (f.hp <= 0) {
      f.hp = 0;
      f.state = "dead";
      // give an animated foe long enough to play its Death clip before it sinks
      f.deadT = f.animator ? 2.2 : 1.4;
      f.animator?.playOnce("Death", { hold: true, fade: 0.15 });
      if (f.aoe) this.bossTelegraph?.hide();
      // Creator hooks: drop the authored loot table straight into the bag and
      // report the kill so mission progress can advance.
      if (f.lootTable?.length && this.onLoot)
        this.onLoot(f.lootTable.map((l) => ({ ...l })));
      this.onFoeKilled?.({
        name: f.name,
        isBoss: f.isBoss,
        customId: f.customId ?? null,
      });
      this.emitCombat(true);
      return;
    }
    if (f.stagger >= f.staggerMax) {
      f.stagger = 0;
      f.state = "stagger";
      f.stateT = f.isBoss ? 2.2 : 1.6;
      f.animator?.playOnce("Hit");
    }
    this.emitCombat(true);
  }

  /** F: open a brief parry window. A foe melee blow that lands inside it is
   *  fully negated and staggers the attacker. */
  private tryParry() {
    if (this.mode !== "play" || this.playDead || this.playParryCd > 0) return;
    this.playParryT = PARRY_WINDOW;
    this.playParryCd = PARRY_CD;
    this.emitCombat(true);
  }

  /** Q: stamina-gated dodge-roll with start-up i-frames. */
  private tryDodge() {
    if (this.mode !== "play" || this.playDead || this.playDodgeCd > 0) return;
    if (this.playStamina < DODGE_COST) return;
    this.playStamina -= DODGE_COST;
    this.playDodgeT = DODGE_DUR;
    this.playDodgeCd = DODGE_CD;
    // roll along current input direction, or straight back when standing still
    const fwd = new THREE.Vector3(
      -Math.sin(this.playYaw),
      0,
      -Math.cos(this.playYaw),
    );
    const right = new THREE.Vector3(
      Math.cos(this.playYaw),
      0,
      -Math.sin(this.playYaw),
    );
    const dir = new THREE.Vector3();
    if (this.held("moveForward")) dir.add(fwd);
    if (this.held("moveBack")) dir.sub(fwd);
    if (this.held("moveRight")) dir.add(right);
    if (this.held("moveLeft")) dir.sub(right);
    if (dir.lengthSq() < 0.001) dir.copy(fwd).multiplyScalar(-1);
    dir.normalize();
    this.playDodgeDir.copy(dir);
    this.emitCombat(true);
  }

  private isPlayerInvuln(): boolean {
    return (
      this.playDodgeT > 0 && DODGE_DUR - this.playDodgeT < DODGE_IFRAMES
    );
  }

  private damagePlayer(amount: number) {
    if (this.playDead || this.isPlayerInvuln()) return;
    // an active barrier soaks the blow BEFORE armor; when it breaks the
    // remainder spills through
    if (this.barrierHp > 0) {
      const absorbed = Math.min(this.barrierHp, amount);
      this.barrierHp -= absorbed;
      amount -= absorbed;
      this.spawnHitFx(this.playPos.x, this.playPos.y + 1.2, this.playPos.z, 0.3);
      if (amount <= 0) {
        this.playHurtT = 0.15;
        this.emitCombat(true);
        return;
      }
    }
    // Hold-E block: heavy mitigation (canonical guard)
    if (this.playBlocking && this.held("block")) {
      amount *= 0.35;
    }
    // equipped armor mitigates the blow (shared pure curve with the React HUD)
    const dealt = reduceDamageByDefense(amount, this.playArmorDef);
    this.playHealth = Math.max(0, this.playHealth - dealt);
    this.playHurtT = 0.4;
    if (this.playHealth <= 0) {
      this.playDead = true;
      this.playRespawnT = 2.6;
      this.lockTarget = null;
      this.adsActive = false;
      this.closeParachute();
      this.playerAnimator?.playOnce("Death", { hold: true, fade: 0.15 });
      // dying boots the player out of any boat so death/respawn isn't overridden
      // by the mounted-camera path the next frame
      if (this.mountedBoat) {
        this.mountedBoat = null;
        this.boatSpeed = 0;
        if (this.heldHolder) this.heldHolder.visible = this.camView === "first";
      }
    } else {
      this.playerAnimator?.playOnce("Hit", { fade: 0.1 });
    }
    this.emitCombat(true);
  }

  private respawnPlayer() {
    const sp = this.scene_?.spawn;
    const x = sp ? sp.x : this.genCHUNK / 2;
    const z = sp ? sp.z : this.genCHUNK / 2;
    const y = sp ? sp.y : this.surfaceY(Math.floor(x), Math.floor(z)) + 2;
    this.mountedBoat = null;
    this.boatSpeed = 0;
    this.closeParachute();
    this.airborneT = 0;
    this.playPos.set(x, y, z);
    this.playVel.set(0, 0, 0);
    this.playHealth = this.playMaxHealth;
    this.playStamina = STAMINA_MAX;
    // keep the player's remaining bolts on respawn (no free quiver refill)
    this.playDead = false;
    this.playDodgeT = 0;
    this.playAttackT = 0;
    this.playParryT = 0;
    this.lockTarget = null;
    this.adsActive = false;
    this.clearProjectiles();
    // death dispels active magic and refills mana for the next attempt
    this.clearSpellFx(true);
    this.camDistCur = this.camDist;
    // recover the avatar from a clamped Death pose back to a standing Idle
    this.playerAnimator?.forceBase("Idle");
    void this.buildFoes(); // revive the arena for another attempt
    this.emitCombat(true);
  }

  private tickCombat(dt: number) {
    // stamina regen
    if (this.playStamina < STAMINA_MAX)
      this.playStamina = Math.min(STAMINA_MAX, this.playStamina + STAMINA_REGEN * dt);
    // no passive ammo refill — bolts are a real inventory resource, restocked
    // by recovering spent bolts off the ground (see updateBoltDrops).
    // cooldowns / windows
    if (this.playAttackCd > 0) this.playAttackCd = Math.max(0, this.playAttackCd - dt);
    if (this.playParryCd > 0) this.playParryCd = Math.max(0, this.playParryCd - dt);
    if (this.playParryT > 0) this.playParryT = Math.max(0, this.playParryT - dt);
    if (this.playDodgeCd > 0) this.playDodgeCd = Math.max(0, this.playDodgeCd - dt);
    if (this.playDodgeT > 0) this.playDodgeT = Math.max(0, this.playDodgeT - dt);
    if (this.playHurtT > 0) this.playHurtT = Math.max(0, this.playHurtT - dt);
    // swing: land the blow mid-arc, then start the recovery cooldown
    if (this.playAttackT > 0) {
      this.playAttackT = Math.max(0, this.playAttackT - dt);
      if (!this.playAttackHit && ATTACK_DUR - this.playAttackT >= ATTACK_HIT_AT) {
        this.playAttackHit = true;
        this.applyMeleeHit();
      }
      if (this.playAttackT <= 0) this.playAttackCd = ATTACK_CD;
    }
    // death -> auto-respawn
    if (this.playDead) {
      this.playRespawnT -= dt;
      if (this.playRespawnT <= 0) this.respawnPlayer();
    }
  }

  /** Dual-layer ground-slam telegraph (fill + edge + pulse). progress 0..1. */
  private showBossRing(f: Foe, progress: number) {
    if (!this.bossTelegraph) {
      this.bossTelegraph = createBossTelegraph();
      this.scene.add(this.bossTelegraph.root);
    }
    const y =
      this.surfaceY(
        Math.round(f.holder.position.x),
        Math.round(f.holder.position.z),
      ) + 0.1;
    // Full AOE radius immediately; fill/pulse read *timing* via progress.
    this.bossTelegraph.set(
      f.holder.position.x,
      y,
      f.holder.position.z,
      f.aoeRadius,
      progress,
    );
  }

  private emitCombat(force: boolean, dt = 0) {
    if (!this.onCombat) return;
    if (!force) {
      this.combatEmitAcc += dt;
      if (this.combatEmitAcc < 0.08) return;
    }
    this.combatEmitAcc = 0;
    let boss: CombatBossInfo | null = null;
    // Prefer god-aspect / Namma arena boss bar when danger-room test is live
    const gdHud = this.godDragonArena?.primaryBossHud() ?? null;
    if (gdHud) {
      const focus = this.godDragonArena?.focusId;
      boss = {
        name: gdHud.name,
        hp: gdHud.hp,
        maxHp: gdHud.maxHp,
        stage: gdHud.stage,
        maxStage: gdHud.maxStage,
        slamTelegraph: 0,
        slamIncoming: false,
        hint: focus
          ? `Focus: ${focus.includes("__hz_") ? focus.split("__hz_")[1] : "body"} · LMB MM combo · R cycle hot zones`
          : "R = focus hot zones · LMB = MM lunge/rebound · higher mult on weak points",
      };
    }
    if (!boss)
    for (const f of this.foes) {
      if (!f.isBoss || f.state === "dead") continue;
      // show the boss bar once it's engaged (or the player is in range)
      const dx = this.playPos.x - f.holder.position.x;
      const dz = this.playPos.z - f.holder.position.z;
      if (f.state !== "idle" || dx * dx + dz * dz < f.aggro * f.aggro) {
        const slamIncoming = !!(f.aoe && f.state === "windup");
        const slamTelegraph =
          slamIncoming && f.windup > 0
            ? Math.max(0, Math.min(1, 1 - f.stateT / Math.max(0.05, f.windup)))
            : 0;
        let hint: string | null = null;
        if (slamIncoming) {
          hint =
            slamTelegraph > 0.72
              ? "DODGE NOW — ground slam!"
              : "Ground slam charging — leave the ring";
        } else if (f.stage >= 3) {
          hint = "Enraged — faster attacks, kite pillars";
        } else if (f.stage >= 2) {
          hint = "Stage 2 — watch for ground slams";
        } else {
          hint = "Stage 1 — chip damage, stay mobile";
        }
        boss = {
          name: f.name,
          hp: f.hp,
          maxHp: f.maxHp,
          stage: f.stage,
          maxStage: f.maxStage ?? 3,
          slamTelegraph,
          slamIncoming,
          hint,
        };
        break;
      }
    }
    this.onCombat({
      active: this.mode === "play",
      health: this.playHealth,
      maxHealth: this.playMaxHealth,
      stamina: this.playStamina,
      maxStamina: STAMINA_MAX,
      parryReady: this.playParryCd <= 0,
      parryActive: this.playParryT > 0,
      dodgeReady: this.playDodgeCd <= 0 && this.playStamina >= DODGE_COST,
      blocking: this.playBlocking && this.held("block"),
      sheathed: this.weaponsSheathed,
      hudMode: this.playHudMode,
      allyFocus: this.allyFocusIdx,
      harvestPhase: this.harvestActor.phase,
      harvestLockName: this.harvestActor.lock?.name ?? null,
      harvestCursor: this.harvestCursor,
      attacking: this.playAttackT > 0,
      hurt: this.playHurtT > 0,
      dead: this.playDead,
      respawnIn: this.playDead ? Math.max(0, this.playRespawnT) : 0,
      boss,
      thirdPerson: this.camView === "third",
      aiming: this.aimingFoe,
      lockOn:
        this.lockTarget !== null ||
        !!(this.godDragonArena?.focusId) ||
        this.focusStrafe,
      lockName: this.lockTarget
        ? this.lockTarget.name + (this.focusStrafe ? " · FOCUS" : "")
        : this.godDragonArena?.focusId
          ? (this.godDragonArena.focusId.includes("__hz_")
              ? `Hot zone: ${this.godDragonArena.focusId.split("__hz_")[1]}`
              : "Dragon focus") + (this.focusStrafe ? " · FOCUS" : "")
          : this.focusStrafe
            ? "Focus (no target)"
            : null,
      ads: this.adsActive,
      ranged: this.heldRanged,
      ammo: Math.floor(this.playAmmo),
      arrows: Math.floor(this.playArrows),
      ammoKind: this.heldAmmo,
      rangedReady:
        this.rangedCd <= 0 &&
        (this.heldAmmo === "arrow" ? this.playArrows >= 1 : this.playAmmo >= 1),
      magic: this.heldMagic,
      mana: Math.floor(this.playMana),
      maxMana: MANA_MAX,
      barrier: Math.max(0, Math.round(this.barrierHp)),
      spells: Object.fromEntries(
        SPELL_IDS.map((id) => [
          id,
          {
            ready:
              this.spellCds[id] <= 0 && this.playMana >= SPELL_DEFS[id].cost,
            cd: this.spellCds[id],
          },
        ]),
      ) as Record<SpellId, { ready: boolean; cd: number }>,
      defense: this.playArmorDef,
      allies: this.allies.map((a, i) => ({
        name: a.name,
        role: a.role,
        hp: Math.max(0, Math.round(a.hp)),
        maxHp: a.maxHp,
        dead: a.state === "dead",
        slot: i + 1,
        quickKey: `F${i + 1}`,
        guarding: a.blockT > 0,
        dodging: a.dodgeInvulnT > 0,
      })),
      bossFightActive: this.bossFightActive,
      gunCharge: chargeProgress(this.gunChargeT),
      gun: this.heldGun,
    });
  }

  private solidAtCell(x: number, y: number, z: number): boolean {
    if (!this.getBlockFn) return false;
    const t = this.getBlockFn(x, y, z);
    if (!t) return false;
    if (t === "water" || t === "lava") return false;
    if (t.indexOf("leaves") !== -1) return false;
    return true;
  }

  private collides(px: number, py: number, pz: number): boolean {
    const R = PLAYER_R,
      H = PLAYER_H;
    const x0 = Math.floor(px - R),
      x1 = Math.floor(px + R);
    const y0 = Math.floor(py),
      y1 = Math.floor(py + H - 0.001);
    const z0 = Math.floor(pz - R),
      z1 = Math.floor(pz + R);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++)
          if (this.solidAtCell(x, y, z)) return true;
    if (this.scene_) {
      for (const c of this.scene_.colliders) {
        const hx = c.size.x / 2,
          hy = c.size.y / 2,
          hz = c.size.z / 2;
        if (
          px + R > c.pos.x - hx &&
          px - R < c.pos.x + hx &&
          py + H > c.pos.y - hy &&
          py < c.pos.y + hy &&
          pz + R > c.pos.z - hz &&
          pz - R < c.pos.z + hz
        )
          return true;
      }
    }
    return false;
  }

  private movePlayer(dx: number, dy: number, dz: number) {
    if (dx !== 0) {
      const nx = this.playPos.x + dx;
      if (!this.collides(nx, this.playPos.y, this.playPos.z))
        this.playPos.x = nx;
      else this.playVel.x = 0;
    }
    if (dz !== 0) {
      const nz = this.playPos.z + dz;
      if (!this.collides(this.playPos.x, this.playPos.y, nz))
        this.playPos.z = nz;
      else this.playVel.z = 0;
    }
    if (dy !== 0) {
      const ny = this.playPos.y + dy;
      if (!this.collides(this.playPos.x, ny, this.playPos.z))
        this.playPos.y = ny;
      else {
        if (dy < 0) this.playOnGround = true;
        this.playVel.y = 0;
      }
    }
  }

  /* ---------- triggers ---------- */
  private pointInBox(p: THREE.Vector3, c: Vec3, s: Vec3): boolean {
    return (
      p.x > c.x - s.x / 2 &&
      p.x < c.x + s.x / 2 &&
      p.y > c.y - s.y / 2 &&
      p.y < c.y + s.y / 2 &&
      p.z > c.z - s.z / 2 &&
      p.z < c.z + s.z / 2
    );
  }

  private checkTriggers() {
    if (!this.scene_) return;
    for (const t of this.scene_.triggers) {
      const inside = this.pointInBox(this.playPos, t.pos, t.size);
      const was = this.insideTriggers.has(t.id);
      if (inside && !was) {
        this.insideTriggers.add(t.id);
        if (t.once && this.firedTriggers.has(t.id)) continue;
        if (t.once) this.firedTriggers.add(t.id);
        this.fireTrigger(t);
      } else if (!inside && was) {
        this.insideTriggers.delete(t.id);
      }
    }
  }

  private fireTrigger(t: TriggerObject) {
    if (t.event === "teleport" && t.teleport) {
      this.playPos.set(t.teleport.x, t.teleport.y, t.teleport.z);
      this.playVel.set(0, 0, 0);
      this.syncPlayerCct();
    } else if (t.event === "spawn" && t.spawnModel) {
      // a spawned clone mutates the authored group → rebuild on exit
      this.playDirty = true;
      void this.spawnAuthoredProp({
        id: newId("spawned"),
        kind: "prop",
        model: t.spawnModel,
        pos: { x: t.pos.x, y: t.pos.y, z: t.pos.z },
        yaw: 0,
        scale: 1,
      });
    }
    if (this.onTrigger) this.onTrigger(t);
  }

  /* ---------- movers / patrols ---------- */
  private setupMovers() {
    this.movers = [];
    if (!this.scene_) return;
    const pathById = new Map(this.scene_.paths.map((p) => [p.id, p]));
    const addMover = (
      id: string,
      pathId: string | null | undefined,
      speed: number | undefined,
    ) => {
      if (!pathId) return;
      const path = pathById.get(pathId);
      if (!path || path.waypoints.length < 2) return;
      const node = this.findNode(id);
      if (!node) return;
      this.movers.push({ node, path, t: 0, speed: speed ?? path.speed ?? 2 });
    };
    for (const p of this.scene_.props) addMover(p.id, p.pathId, p.speed);
    for (const n of this.scene_.npcs)
      if (n.behavior === "path") addMover(n.id, n.pathId, n.speed);
  }

  private dist(a: Vec3, b: Vec3): number {
    const dx = a.x - b.x,
      dy = a.y - b.y,
      dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  private samplePath(path: PathObject, dist: number): Vec3 {
    const wps = path.waypoints;
    if (wps.length === 1) return wps[0];
    const segs: number[] = [];
    let total = 0;
    for (let i = 0; i < wps.length - 1; i++) {
      const d = this.dist(wps[i], wps[i + 1]);
      segs.push(d);
      total += d;
    }
    if (path.loop && wps.length > 1) {
      const d = this.dist(wps[wps.length - 1], wps[0]);
      segs.push(d);
      total += d;
    }
    if (total === 0) return wps[0];
    let dd = path.loop
      ? ((dist % total) + total) % total
      : Math.min(dist, total);
    for (let i = 0; i < segs.length; i++) {
      if (dd <= segs[i]) {
        const a = wps[i];
        const b = wps[(i + 1) % wps.length];
        const f = segs[i] === 0 ? 0 : dd / segs[i];
        return {
          x: a.x + (b.x - a.x) * f,
          y: a.y + (b.y - a.y) * f,
          z: a.z + (b.z - a.z) * f,
        };
      }
      dd -= segs[i];
    }
    return wps[wps.length - 1];
  }

  private updateMovers(dt: number) {
    for (const m of this.movers) {
      m.t += dt * m.speed;
      const pos = this.samplePath(m.path, m.t);
      m.node.position.set(pos.x, pos.y, pos.z);
      const ahead = this.samplePath(m.path, m.t + 0.1);
      m.node.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
    }
  }

  private updateAuthoredPatrols(now: number) {
    if (!this.scene_) return;
    const t = now * 0.001;
    for (const n of this.scene_.npcs) {
      if (n.behavior !== "patrol") continue;
      const node = this.findNode(n.id);
      if (!node) continue;
      const r = n.patrolRadius ?? 3,
        sp = n.patrolSpeed ?? 0.5;
      const a = t * sp;
      node.position.x = n.pos.x + Math.cos(a) * r;
      node.position.z = n.pos.z + Math.sin(a) * r;
      node.position.y = n.pos.y;
      node.rotation.y = -a + Math.PI / 2;
    }
  }

  private disposeGroup(group: THREE.Group) {
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as
        | THREE.Material
        | THREE.Material[]
        | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  }

  private disposeAssets() {
    for (const key of Object.keys(this.matCache)) this.matCache[key].dispose();
    for (const key of Object.keys(this.TEXTURES)) this.TEXTURES[key].dispose();
    // cloned per-role humanoid tint materials (never attached to a shared
    // template, so safe to dispose on teardown)
    for (const m of this.tintCache.values()) m.dispose();
    this.tintCache.clear();
    this.matCache = {};
    this.TEXTURES = {};
  }

  dispose() {
    this.disposed = true;
    this.worldPhysics?.dispose(this.scene);
    this.worldPhysics = null;
    this.disposeGrassField();
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener("webglcontextlost", this.onWebGLContextLost);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    window.removeEventListener("pointerup", this.onPointerUp2);
    window.removeEventListener("pointermove", this.onPointerMove2);
    if (document.pointerLockElement === this.canvas)
      document.exitPointerLock?.();
    if (this.bossTelegraph) {
      this.scene.remove(this.bossTelegraph.root);
      this.bossTelegraph.dispose();
      this.bossTelegraph = null;
    }
    if (this.lockMarker) {
      this.lockMarker.geometry.dispose();
      (this.lockMarker.material as THREE.Material).dispose();
      this.lockMarker = null;
    }
    if (this.harvestLockRing) {
      this.scene.remove(this.harvestLockRing);
      this.harvestLockRing.geometry.dispose();
      (this.harvestLockRing.material as THREE.Material).dispose();
      this.harvestLockRing = null;
    }
    this.clearReachMarkers();
    this.clearProjectiles();
    this.clearCoopProjectiles();
    this.projGeo?.dispose();
    this.projMat?.dispose();
    this.projGeo = null;
    this.projMat = null;
    this.clearBoltDrops();
    this.boltGeo?.dispose();
    this.boltMat?.dispose();
    this.boltGeo = null;
    this.boltMat = null;
    this.clearSpellFx(true);
    this.arrowGeo?.dispose();
    this.arrowMat?.dispose();
    this.arrowGeo = null;
    this.arrowMat = null;
    this.blizzardGeo?.dispose();
    this.blizzardMat?.dispose();
    this.blizzardGeo = null;
    this.blizzardMat = null;
    this.fireMat?.dispose();
    this.fireMat = null;
    for (const d of this.crossbowDisposables) d.dispose();
    this.crossbowDisposables = [];
    this.crossbowVM = null;
    for (const d of this.bombDisposables) d.dispose();
    this.bombDisposables = [];
    this.bombVM = null;
    this.bombGeo?.dispose();
    this.bombGeo = null;
    this.bombMat?.dispose();
    this.bombMat = null;
    for (const d of this.armDisposables) d.dispose();
    this.armDisposables = [];
    this.heldArm = null;
    this.heldToolHolder = null;
    this.heldVmMixer = null;
    this.heldVmActive = false;
    this.clearTraps();
    this.trapGeo?.dispose();
    this.trapGeo = null;
    for (const m of Object.values(this.trapMats)) m.dispose();
    this.trapMats = {};
    // impact FX: detach live bits/flashes, then dispose the shared geo + the
    // cached per-color bit materials
    this.clearFx();
    this.fxBitGeo?.dispose();
    this.fxBitGeo = null;
    this.fxFlashGeo?.dispose();
    this.fxFlashGeo = null;
    for (const m of this.fxBitMats.values()) m.dispose();
    this.fxBitMats.clear();
    // audio: close the synthesized-SFX context
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.audioMaster = null;
      this.noiseBuf = null;
    }
    // visual-equipment caches (attachments themselves are detach-only clones)
    for (const g of this.equipGeoCache.values()) g.dispose();
    this.equipGeoCache.clear();
    for (const m of this.equipMatCache.values()) m.dispose();
    this.equipMatCache.clear();
    this.clearPlayerAvatar();
    this.resetRemotePlayers();
    if (this.worldGroup) this.disposeGroup(this.worldGroup);
    this.disposeGroup(this.cloudGroup);
    this.cloudTex?.dispose();
    this.cloudTex = null;
    // model instances share cached templates — detach only, don't dispose
    for (const m of this.authoredMixers) m.stopAllAction();
    this.authoredMixers = [];
    this.clearWorldModels();
    this.disposeAssets();
    if (this.statsEl) {
      this.statsEl.remove();
      this.statsEl = null;
    }
    this.renderer.dispose();
  }
}
