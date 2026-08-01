import { hexToInt } from "../palette";
import type { ClipOverrides } from "../animation/AnimationSystem";
import { namedModelUrl, type ModelName } from "../assets/modelCatalog";
import { FACTION, type FactionId } from "../director/Factions";
import type { AttackProfile } from "../combat/AttackProfile";

// ---------------------------------------------------------------------------
// Creature registry — data-driven living-entity types.
// ---------------------------------------------------------------------------
// Like blocks/generators/tools/effects, creatures are described by data, not by
// editing the engine. A CreatureDef captures everything the CreatureSystem
// needs to simulate (speed, perception, mood) and render (color, size). New
// creatures are added by registering another def — the FSM/steering/flocking
// code in CreatureSystem is generic over these fields. Keep ids stable.
// ---------------------------------------------------------------------------

export type CreatureMood = "peaceful" | "aggressive";

/** Optional skinned model used in place of the procedural capsule. When absent
 *  (or when loading fails) the creature renders as its capsule — see
 *  CreatureSystem. The animation layer auto-fits the model to `bodyHeight`. */
export interface CreatureModelDef {
  /** URL relative to the artifact base (build with `assetUrl`). */
  url: string;
  /** Extra yaw (radians) so the model faces its +Z heading. */
  yawOffset?: number;
  /** Model-specific clip-name candidates merged ahead of the defaults. */
  clips?: ClipOverrides;
  /**
   * Optional packed-RGB tint multiplied onto the model's materials (per-instance,
   * non-destructive). Lets stat/color variants of the SAME source GLB read as
   * distinct creatures without shipping separate assets.
   */
  tint?: number;
  /**
   * Flock-only: when set, the bucket's merged geometry drops every triangle that
   * sits entirely below this NORMALIZED height (0..1, feet at 0). Used to hide a
   * model's feet (e.g. the chicken) on flyers that should read as airborne.
   */
  hideFeetBelow?: number;
  /**
   * Flock-only: animate the model's side-protruding "wing" geometry up/down via a
   * vertex shader (rotated about the body's forward axis at a side hinge). The
   * single instanced draw call is unchanged — the flap is pure GPU math.
   */
  flapWings?: boolean;
}

export interface CreatureDef {
  id: string;
  label: string;
  /** Body color as packed RGB int. */
  color: number;
  /** Tint used when fleeing or hurt. */
  fleeColor: number;
  /** Collision/visual half-extents (voxels). */
  bodyRadius: number;
  bodyHeight: number;
  /**
   * Optional explicit hit-proxy footprint (voxels) for non-humanoid bodies.
   * When either is set, the raycast hit-proxy becomes a box matching the visible
   * silhouette (X = width sideways, Z = length along the heading, Y = the usual
   * `bodyHeight + bodyRadius*2`) instead of the default vertical capsule, so
   * shots land across the whole body of long/wide creatures (e.g. the Pig) and
   * not just a narrow center pill. The box is oriented with the model, so
   * `bodyLength` runs front-to-back. Upright humanoids omit these and keep the
   * capsule. Each defaults to the capsule diameter (`bodyRadius * 2`).
   */
  bodyWidth?: number;
  bodyLength?: number;
  /** Movement, in voxels/second. */
  maxSpeed: number;
  /** Steering acceleration cap (voxels/sec^2). */
  maxForce: number;
  /** Perception radius for spotting the player (voxels). */
  sight: number;
  hp: number;
  // --- Optional defensive layers (omitted = no block/armour) ------------------
  /** Shield pool absorbed before the block breaks. */
  blockHealth?: number;
  /** Fraction (0..0.9) of each hit the block cuts while it holds. */
  blockToughness?: number;
  /** Armour durability pool absorbed before the armour breaks. */
  armourHealth?: number;
  /** Fraction (0..0.9) of each hit the armour cuts while it holds. */
  armourToughness?: number;
  /** aggressive => chase + deal contact damage; peaceful => flee when seen. */
  mood: CreatureMood;
  /**
   * Allegiance for the DirectorSystem. When omitted it defaults from `mood`:
   * aggressive => MONSTER (hunts player + village), peaceful => WILD (neutral).
   * Set explicitly for bosses or pack-introduced sides.
   */
  faction?: FactionId;
  /** Flyers hover above terrain; walkers stick to the surface. */
  fly: boolean;
  /**
   * Aquatic creatures swim within the water column: they spawn in the ocean,
   * hold a depth band between the seabed and the sea surface, move freely in Y,
   * and are confined to wet columns (never beach). Mutually exclusive with `fly`.
   */
  aquatic?: boolean;
  /** Part of a boid swarm: rendered via InstancedMesh and flocks with its kind. */
  flock: boolean;
  /** Damage per second dealt to the player on contact (aggressive only). */
  touchDamage: number;
  /**
   * How this creature strikes OTHER combatants (creature-vs-creature, vs NPCs/
   * allies) via the DirectorSystem broker. When omitted, aggressive creatures
   * get a default melee profile derived from `touchDamage` (see creatureAttack);
   * peaceful creatures get none. Player contact damage still uses `touchDamage`.
   */
  attack?: AttackProfile;
  /**
   * Optional skinned model for SOLO creatures, rendered + animated by the
   * AnimationSystem; falls back to the capsule when absent/failed. Flock
   * creatures ignore this — they share one merged instanced invaderling mesh.
   */
  model?: CreatureModelDef;
}

/** Resolve a creature's faction: explicit `faction`, else derived from `mood`
 *  (aggressive => MONSTER, peaceful => WILD). Single source of truth so the
 *  CreatureSystem and any tooling agree on allegiance. */
export function creatureFaction(def: CreatureDef): FactionId {
  if (def.faction) return def.faction;
  return def.mood === "aggressive" ? FACTION.MONSTER : FACTION.WILD;
}

/** Resolve how a creature attacks OTHER combatants. Explicit `attack` wins; an
 *  aggressive creature otherwise gets a default melee profile derived from its
 *  legacy per-second `touchDamage` (a discrete strike every ~1.1s landing a bit
 *  more than one second of contact). Peaceful creatures never attack (null). */
export function creatureAttack(def: CreatureDef): AttackProfile | null {
  if (def.attack) return def.attack;
  if (def.mood !== "aggressive") return null;
  const dps = def.touchDamage > 0 ? def.touchDamage : 6;
  return {
    kind: "melee",
    range: def.bodyRadius + 1.2,
    damage: dps * 1.4,
    cooldown: 1.1,
  };
}

// Skinned voxel creatures from the Cube World pack (skins=1, clean clip names:
// Idle/Walk/Run/Attack|Headbutt/Death/HitRecieve). Served from public/assets.
//
// Facing: these character GLBs face -Z in model space. The engine orients a
// creature with `rotation.y = atan2(vel.x, vel.z)`, which points the model's
// local +Z along its heading, so CreatureSystem applies a default
// `yawOffset: Math.PI` (turning -Z to face forward). Leave `yawOffset` unset to
// take that default; only set an explicit `yawOffset` to override a model that
// genuinely faces a different way.
//
// Size: CreatureSystem fits each model's height to its hit proxy
// (`bodyHeight + bodyRadius*2`) and grounds the feet, so the visible model
// lines up with the invisible raycast proxy. Tune visual scale by adjusting a
// def's body dimensions (which move the proxy too) — never the model alone,
// or shots would miss/hit empty space above the model.
//
// Footprint: humanoids use a vertical capsule (radius `bodyRadius`). Long/wide
// non-humanoids set `bodyWidth`/`bodyLength` to swap the proxy for a box that
// matches the silhouette (length runs along the heading), so shots register
// across the whole visible body instead of a narrow center pill.
const CW = (name: string) => `assets/creature/cube-world/${name}.gltf`;

// Bouldersaurus: a node-animated (non-skinned) Sketchfab GLB quadruped dino. Its
// clip names are misspelled in the source (idel/wolk/attack/eating) so each def
// supplies clip overrides. The rig faces -Z (head at -Z, tail at +Z), so it needs
// `yawOffset: Math.PI` to walk head-first along its +Z heading. Variants reuse the
// same GLB with a per-instance tint + scaled body box for distinct silhouettes.
const DINO =
  namedModelUrl("dinoBouldersaurus") ?? "assets/creature/dino/bouldersaurus.glb";
const DINO_CLIPS: ClipOverrides = {
  idle: ["idel", "eating"],
  walk: ["wolk"],
  attack: ["attack"],
};

// Sea animals — static (un-rigged) voxel GLBs from the MagicaVoxel sea pack.
// They have no skeleton/clips, so the AnimationSystem just renders them in place
// while the CreatureSystem swims them through the water column (no clips to play).
// URLs must resolve to the preloaded requiredModelUrls() entries (namedModelUrl)
// so the model decodes; the BASE_URL-prefixed asset path is the fallback.
const SEA = (key: ModelName, file: string): string =>
  namedModelUrl(key) ?? `assets/creature/sea/${file}.glb`;

// Mob pack — loose attached GLBs imported via scripts/src/bake-mobs.mjs (skeleton
// + cheetah were spec-gloss, converted to metallic-roughness so three.js can
// render them). Loaded ON DEMAND by direct path (like CW) — NOT eagerly
// preloaded — so these large GLBs don't bloat startup. Each source uses its own
// non-standard clip names, so every def supplies explicit clip overrides. Facing
// takes the CreatureSystem default (`yawOffset: Math.PI`, i.e. these rigs face
// -Z); set an explicit yawOffset only to override a model that faces otherwise.
const MOB = (name: string) => `assets/creature/mobs/${name}.glb`;

// Frontier wave — loose attached GLBs + the Call of Yucatan pack, baked by
// scripts/src/bake-frontier.mjs (Yucatan characters were SPLIT out of one scene
// GLB, each keeping only its own clips, recentered at origin). Loaded ON DEMAND
// by direct path (like MOB) — NOT eagerly preloaded. Clip names are bespoke per
// source, so every def supplies explicit overrides. Facing takes the
// CreatureSystem default (`yawOffset: Math.PI`).
const FRONTIER = (name: string) => `assets/creature/frontier/${name}.glb`;

// Invader legion — the invaderling family + orc/pirate rendered as SOLO, fully
// ANIMATED enemies (mobs / enemy army), distinct from the merged static
// instanced flock and strategy units. Each source GLB ships rich node-animation
// clips that the merged-geometry path NEVER plays; here the AnimationSystem
// drives them. Their models live in MODELS so requiredModelUrls() preloads them
// and namedModelUrl resolves. Facing takes the CreatureSystem default
// (`yawOffset: Math.PI`, these rigs face -Z); set an explicit yawOffset only to
// override a model that faces otherwise. Bespoke source clip names →
// FSM states via explicit overrides (the GLBs have no standard Idle/Walk).
const INV = (name: ModelName): string => namedModelUrl(name) ?? "";
const INV_SOLDIER_CLIPS: ClipOverrides = {
  idle: ["stand by animation"],
  walk: ["charge animation"],
  run: ["charge animation"],
  attack: ["attack animation", "command recived animation"],
};
const INV_ARCHER_CLIPS: ClipOverrides = {
  // No true idle clip — hold the combat-ready stance instead of a frozen pose.
  idle: ["close combat"],
  walk: ["running"],
  run: ["running"],
  attack: ["shooting", "close combat"],
};
const INV_BRUTE_CLIPS: ClipOverrides = {
  idle: ["Ready"],
  walk: ["Charging"],
  run: ["Charging"],
  attack: ["Attacking"],
  hit: ["Arrow protection"],
};
const INV_RIDER_CLIPS: ClipOverrides = {
  idle: ["sleeping"],
  walk: ["Running"],
  run: ["Running"],
  attack: ["Attacking"],
};
const ORC_CLIPS: ClipOverrides = {
  idle: ["idle"],
  walk: ["walk"],
  run: ["walk"],
  attack: ["attack"],
  hit: ["hurt"],
};
const WAR_CLIPS: ClipOverrides = {
  // Procedural manual-rig clips baked by scripts/bake-war.ts.
  idle: ["idle"],
  walk: ["walk"],
  run: ["walk"],
  attack: ["attack"],
};
const PIRATE_CLIPS: ClipOverrides = {
  // Pirate Captain GLB — a full clip set (static/walk/attack/superattack/death,
  // all suffixed ".new" by the source exporter).
  idle: ["pirate.static.new"],
  walk: ["pirate.walk.new"],
  run: ["pirate.walk.new"],
  attack: ["pirate.attack.new", "pirate.superattack.new"],
  die: ["pirate.death.new"],
};

const DEFS: CreatureDef[] = [
  {
    id: "critter",
    label: "Critter",
    color: hexToInt("#6fbf5f"),
    fleeColor: hexToInt("#d7e86f"),
    bodyRadius: 0.32,
    bodyHeight: 0.8,
    // The Pig is a long, low quadruped: a narrow vertical capsule would miss the
    // visible snout/tail, so give it a box footprint that runs front-to-back.
    bodyWidth: 0.7,
    bodyLength: 1.8,
    maxSpeed: 3.2,
    maxForce: 9,
    sight: 9,
    hp: 3,
    mood: "peaceful",
    fly: false,
    flock: false,
    touchDamage: 0,
    // Quadruped: no Attack/Hit clips (Headbutt stands in); auto-falls back.
    // Unlike the -Z-facing CW humanoid creature rigs, the Pig rig faces +Z
    // (its Front legs sit at +Z in the bind pose), so it must override the
    // CreatureSystem Math.PI default or it trots around backwards.
    model: { url: CW("Pig"), yawOffset: 0 },
  },
  {
    id: "stalker",
    label: "Stalker",
    color: hexToInt("#c43b4f"),
    fleeColor: hexToInt("#ff8c5a"),
    bodyRadius: 0.4,
    bodyHeight: 1.4,
    maxSpeed: 4.4,
    maxForce: 14,
    sight: 18,
    hp: 5,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 9,
    model: { url: CW("Goblin") },
  },
  {
    id: "swarmling",
    label: "Swarmling",
    color: hexToInt("#b5326b"),
    fleeColor: hexToInt("#ff5b7a"),
    bodyRadius: 0.22,
    bodyHeight: 0.44,
    maxSpeed: 6.5,
    maxForce: 20,
    sight: 22,
    hp: 1,
    mood: "aggressive",
    fly: true,
    flock: true,
    touchDamage: 4,
  },
  {
    id: "bird",
    label: "Bird",
    color: hexToInt("#7fd8ff"),
    fleeColor: hexToInt("#e8f6ff"),
    bodyRadius: 0.2,
    bodyHeight: 0.4,
    maxSpeed: 7.5,
    maxForce: 18,
    sight: 14,
    hp: 1,
    mood: "peaceful",
    fly: true,
    flock: true,
    touchDamage: 0,
    // Birds render as a real chicken model in their flock bucket. The URL must
    // equal a preloaded requiredModelUrls() entry so the merged geometry resolves
    // (namedModelUrl == assetUrl, BASE_URL-prefixed) — NOT the raw CW() path.
    // Hide the chicken's feet (bottom of the mesh) and flap its side wing geometry
    // so the flock reads as airborne birds rather than walking chickens.
    model: {
      url: namedModelUrl("chicken") ?? CW("Chicken"),
      hideFeetBelow: 0.22,
      flapWings: true,
    },
  },
  {
    // Skywing — a peaceful winged flock that wheels through the sky as ambient
    // wildlife (like the birds, but a separate species/model). Renders via its
    // own merged flock bucket; the paired robo_wings GLB spans ±x so the
    // flapWings shader animates the wings as it flies.
    id: "skywing",
    label: "Skywing",
    color: hexToInt("#cdd6ff"),
    fleeColor: hexToInt("#ffffff"),
    bodyRadius: 0.3,
    bodyHeight: 0.5,
    maxSpeed: 8.5,
    maxForce: 18,
    sight: 16,
    hp: 1,
    mood: "peaceful",
    fly: true,
    flock: true,
    touchDamage: 0,
    // The URL must equal a preloaded requiredModelUrls() entry so the merged
    // flock geometry resolves (namedModelUrl == assetUrl) — see MODELS.skywing.
    model: {
      url: namedModelUrl("skywing") ?? "",
      flapWings: true,
    },
  },
  {
    // Heavy melee bruiser — slow but tanky; used by PvE/boss waves for variety.
    id: "brute",
    label: "Brute",
    color: hexToInt("#8a3326"),
    fleeColor: hexToInt("#ff7a4a"),
    bodyRadius: 0.7,
    bodyHeight: 2.0,
    maxSpeed: 3.0,
    maxForce: 10,
    sight: 22,
    hp: 24,
    // Plated bruiser: a chunky armour layer makes early shots chip before they
    // bite, so players feel the difference vs a bare-HP critter.
    armourHealth: 30,
    armourToughness: 0.45,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 14,
    model: { url: CW("Yeti") },
  },
  {
    // Multi-phase boss: one large, high-HP individual driven by the boss-fight
    // mode (telegraphed slams + weak-point cores layered on top of the FSM).
    id: "boss",
    label: "Boss",
    color: hexToInt("#7a1530"),
    fleeColor: hexToInt("#ff3b5e"),
    faction: FACTION.BOSS,
    bodyRadius: 1.6,
    bodyHeight: 3.6,
    maxSpeed: 3.6,
    maxForce: 12,
    sight: 48,
    hp: 110,
    // The boss carries both a regenerating-feel block and heavy armour so its
    // bulk reads as a wall the player must grind through.
    blockHealth: 40,
    blockToughness: 0.5,
    armourHealth: 80,
    armourToughness: 0.5,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 20,
    model: { url: CW("Demon") },
  },
  {
    // Shootable weak-point "core" the boss exposes each phase. Low HP, drifts
    // slowly; destroying a phase's cores staggers the boss for big damage.
    id: "boss-node",
    label: "Weak Core",
    color: hexToInt("#ffd24a"),
    fleeColor: hexToInt("#fff2b8"),
    bodyRadius: 0.42,
    bodyHeight: 0.84,
    maxSpeed: 1.2,
    maxForce: 5,
    sight: 0,
    hp: 4,
    mood: "peaceful",
    fly: false,
    flock: false,
    touchDamage: 0,
  },
  {
    // Bouldersaurus — heavy quadruped dino enemy. Long, low body box so shots
    // land along the whole silhouette. Natural stone color (no tint).
    id: "dino",
    label: "Bouldersaurus",
    color: hexToInt("#8d8378"),
    fleeColor: hexToInt("#d8b48a"),
    bodyRadius: 0.6,
    bodyHeight: 1.5,
    bodyWidth: 1.4,
    bodyLength: 3.0,
    maxSpeed: 3.4,
    maxForce: 11,
    sight: 24,
    hp: 32,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 15,
    model: { url: DINO, yawOffset: Math.PI, clips: DINO_CLIPS },
  },
  {
    // Juvenile variant — smaller, faster, weaker; mossy-green tint.
    id: "dino-juvenile",
    label: "Pebbling",
    color: hexToInt("#6f8f5a"),
    fleeColor: hexToInt("#c4e08a"),
    bodyRadius: 0.42,
    bodyHeight: 1.0,
    bodyWidth: 0.95,
    bodyLength: 2.1,
    maxSpeed: 4.6,
    maxForce: 15,
    sight: 22,
    hp: 14,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 8,
    model: {
      url: DINO,
      yawOffset: Math.PI,
      clips: DINO_CLIPS,
      tint: hexToInt("#8fd66a"),
    },
  },
  {
    // Alpha variant — larger, tankier, hardest hitting; smoldering-red tint.
    id: "dino-alpha",
    label: "Boulder Tyrant",
    color: hexToInt("#a4453a"),
    fleeColor: hexToInt("#ff8a5a"),
    bodyRadius: 0.85,
    bodyHeight: 2.1,
    bodyWidth: 1.9,
    bodyLength: 4.0,
    maxSpeed: 3.0,
    maxForce: 10,
    sight: 30,
    hp: 70,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 24,
    model: {
      url: DINO,
      yawOffset: Math.PI,
      clips: DINO_CLIPS,
      tint: hexToInt("#ff7a5a"),
    },
  },

  // ------------------------------------------------------------- mob pack
  // Imported GLB creatures (scripts/src/bake-mobs.mjs). Solo, model-backed; each
  // supplies explicit clip overrides because its source clip names are bespoke.
  {
    // Iron Golem — slow, tanky armoured guardian. Only one (idle-ish) clip, so
    // it holds that pose while moving (no walk clip in the source).
    id: "golem",
    label: "Iron Golem",
    color: hexToInt("#b9b1a0"),
    fleeColor: hexToInt("#d8d0bf"),
    bodyRadius: 0.7,
    bodyHeight: 2.6,
    maxSpeed: 2.6,
    maxForce: 9,
    sight: 20,
    hp: 48,
    armourHealth: 40,
    armourToughness: 0.5,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 16,
    model: {
      url: MOB("iron_golem"),
      clips: { idle: ["animation.geometry.irongolem.rigged"] },
    },
  },
  {
    // Werewolf — fast aggressive bruiser; roar/howl stand in for the attack clip.
    id: "werewolf",
    label: "Werewolf",
    color: hexToInt("#6b5a48"),
    fleeColor: hexToInt("#a08a6f"),
    bodyRadius: 0.5,
    bodyHeight: 2.0,
    maxSpeed: 5.6,
    maxForce: 18,
    sight: 26,
    hp: 24,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 14,
    model: {
      url: MOB("werewolf"),
      clips: {
        idle: ["idle"],
        walk: ["walk"],
        run: ["run"],
        attack: ["roar", "howl", "jump"],
      },
    },
  },
  {
    // Crocodile — long, low aquatic-looking reptile (kept land-walking). Box
    // footprint runs front-to-back so shots land along the body.
    id: "crocodile",
    label: "Crocodile",
    color: hexToInt("#4f6b3a"),
    fleeColor: hexToInt("#8fb06a"),
    bodyRadius: 0.5,
    bodyHeight: 0.8,
    bodyWidth: 1.0,
    bodyLength: 3.2,
    maxSpeed: 3.6,
    maxForce: 12,
    sight: 20,
    hp: 18,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 12,
    model: {
      url: MOB("crocodile"),
      clips: {
        idle: ["animation.Crocodile.idle"],
        walk: ["animation.Crocodile.walk"],
        attack: ["animation.Crocodile.attack"],
      },
    },
  },
  {
    // Karate Boss — large humanoid boss with a deep attack/spell move set.
    id: "karate-boss",
    label: "Karate Boss",
    color: hexToInt("#c0392b"),
    fleeColor: hexToInt("#ff7a5a"),
    faction: FACTION.BOSS,
    bodyRadius: 1.0,
    bodyHeight: 5.0,
    maxSpeed: 3.4,
    maxForce: 12,
    sight: 40,
    hp: 90,
    armourHealth: 50,
    armourToughness: 0.4,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 20,
    model: {
      url: MOB("karate_boss"),
      clips: {
        idle: ["idle"],
        walk: ["walk"],
        attack: ["normal_attack", "Darklaser", "IceBolt"],
      },
    },
  },
  {
    // Leathern Drake — flying dragon; breath-fire stands in for the attack clip.
    id: "drake",
    label: "Leathern Drake",
    color: hexToInt("#7a5230"),
    fleeColor: hexToInt("#c4915a"),
    bodyRadius: 0.8,
    bodyHeight: 1.6,
    bodyWidth: 1.4,
    bodyLength: 1.8,
    maxSpeed: 5.0,
    maxForce: 14,
    sight: 28,
    hp: 30,
    mood: "aggressive",
    fly: true,
    flock: false,
    touchDamage: 14,
    model: {
      url: MOB("leathern_drake"),
      clips: {
        idle: ["idle"],
        walk: ["walk"],
        run: ["run"],
        attack: ["breathfire", "breathfirestart"],
      },
    },
  },
  {
    // Mini Dragon — small flyer; source ships only a static "pose" clip.
    id: "mini-dragon",
    label: "Mini Dragon",
    color: hexToInt("#3a8f5a"),
    fleeColor: hexToInt("#7ad69a"),
    bodyRadius: 0.4,
    bodyHeight: 1.0,
    maxSpeed: 5.2,
    maxForce: 16,
    sight: 22,
    hp: 8,
    mood: "aggressive",
    fly: true,
    flock: false,
    touchDamage: 6,
    model: { url: MOB("mini_dragon"), clips: { idle: ["pose"] } },
  },
  {
    // Owl — peaceful flyer; source ships a single "rotata" clip.
    id: "owl",
    label: "Owl",
    color: hexToInt("#8a7a5f"),
    fleeColor: hexToInt("#c8b890"),
    bodyRadius: 0.4,
    bodyHeight: 0.9,
    maxSpeed: 6.2,
    maxForce: 16,
    sight: 16,
    hp: 4,
    mood: "peaceful",
    fly: true,
    flock: false,
    touchDamage: 0,
    model: { url: MOB("owl"), clips: { idle: ["rotata"] } },
  },
  {
    // Ender Dragon — large flying boss; flight/swoop drive locomotion.
    id: "ender-dragon",
    label: "Ender Dragon",
    color: hexToInt("#2a1a3a"),
    fleeColor: hexToInt("#6a4a8a"),
    bodyRadius: 1.5,
    bodyHeight: 2.5,
    bodyWidth: 6.0,
    bodyLength: 6.0,
    maxSpeed: 5.5,
    maxForce: 14,
    sight: 48,
    hp: 120,
    mood: "aggressive",
    fly: true,
    flock: false,
    touchDamage: 22,
    model: {
      url: MOB("ender_dragon"),
      clips: {
        idle: ["dragon_idle"],
        walk: ["dragon_flying"],
        run: ["dragon_swoop"],
        attack: ["dragon_swoop"],
      },
    },
  },
  {
    // Rhinoceros — heavy charging quadruped. Box footprint runs front-to-back.
    id: "rhino",
    label: "Rhinoceros",
    color: hexToInt("#8a8a8f"),
    fleeColor: hexToInt("#c0c0c8"),
    bodyRadius: 0.6,
    bodyHeight: 1.3,
    bodyWidth: 1.0,
    bodyLength: 2.4,
    maxSpeed: 4.4,
    maxForce: 13,
    sight: 22,
    hp: 30,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 16,
    model: {
      url: MOB("rhinoceros"),
      clips: { idle: ["Idle"], walk: ["Walk"] },
    },
  },
  {
    // Skeleton Warrior — armed humanoid; "Combat Run" stands in for walk.
    id: "skeleton",
    label: "Skeleton Warrior",
    color: hexToInt("#d8d2c0"),
    fleeColor: hexToInt("#fff4d8"),
    bodyRadius: 0.4,
    bodyHeight: 1.9,
    maxSpeed: 4.2,
    maxForce: 15,
    sight: 24,
    hp: 16,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 11,
    model: {
      url: MOB("skeleton_warrior"),
      clips: {
        idle: ["Idle 01"],
        walk: ["Combat Run 01"],
        run: ["Combat Run 01"],
        attack: ["Warrior Heavy Attack Sword 01", "Heavy Charged Attack 01"],
        hit: ["Warrior Stunned 01", "Stunned 01"],
        die: ["Death 01"],
      },
    },
  },
  {
    // Cheetah — very fast predator; the lone "jump" clip drives locomotion.
    id: "cheetah",
    label: "Cheetah",
    color: hexToInt("#d8a23a"),
    fleeColor: hexToInt("#ffd27a"),
    bodyRadius: 0.35,
    bodyHeight: 0.7,
    bodyWidth: 0.6,
    bodyLength: 1.8,
    maxSpeed: 8.0,
    maxForce: 22,
    sight: 26,
    hp: 8,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 8,
    model: {
      url: MOB("cheetah"),
      // Source ships a single clip; reuse it for idle/walk/run so the cheetah
      // never falls back to a frozen bind pose when standing still.
      clips: {
        idle: ["animation.cheetah.jump"],
        walk: ["animation.cheetah.jump"],
        run: ["animation.cheetah.jump"],
      },
    },
  },

  {
    // End Enforcer — armoured Enderman-like boss with a deep move set. The
    // "circling" clip is its constant idle; sword/punch/minishots stand in for
    // attacks; explicit walk phases drive locomotion.
    id: "end-enforcer",
    label: "End Enforcer",
    color: hexToInt("#2b1f3a"),
    fleeColor: hexToInt("#7a5aa8"),
    bodyRadius: 0.7,
    bodyHeight: 3.4,
    maxSpeed: 4.0,
    maxForce: 13,
    sight: 40,
    hp: 110,
    armourHealth: 50,
    armourToughness: 0.45,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 20,
    model: {
      url: MOB("end_enforcer"),
      clips: {
        idle: ["circling (always playing)"],
        walk: ["walking phase 1", "walking phase 2"],
        run: ["walking phase 2"],
        attack: ["sword strike", "punch", "minishots"],
        die: ["death"],
      },
    },
  },
  {
    // Tusker Demon — aggressive horned bruiser with a clean idle/walk/run set.
    id: "tusker-demon",
    label: "Tusker Demon",
    color: hexToInt("#7a2e2e"),
    fleeColor: hexToInt("#c45a5a"),
    bodyRadius: 0.6,
    bodyHeight: 2.6,
    maxSpeed: 4.6,
    maxForce: 16,
    sight: 28,
    hp: 30,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 14,
    model: {
      url: MOB("tusker_demon"),
      clips: { idle: ["idle"], walk: ["walk"], run: ["run"] },
    },
  },
  {
    // Sentry Turret — slow, tanky emplacement enemy. Near-stationary (low speed);
    // its shoot-loop reads as a menacing idle/tracking pose.
    id: "tf2-sentry",
    label: "Sentry Turret",
    color: hexToInt("#b06a32"),
    fleeColor: hexToInt("#e0a060"),
    bodyRadius: 0.8,
    bodyHeight: 2.6,
    maxSpeed: 1.0,
    maxForce: 8,
    sight: 34,
    hp: 44,
    armourHealth: 30,
    armourToughness: 0.5,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 12,
    model: {
      url: MOB("tf2_sentry"),
      clips: {
        idle: ["tf2.sentrylvl1.lookshoot"],
        walk: ["tf2.sentrylvl1.shootloop"],
        attack: ["tf2.sentrylvl1.shootloop"],
      },
    },
  },
  {
    // Javion Dragonkin — fast, deadly draconid boss with a rich attack set.
    id: "javion",
    label: "Javion Dragonkin",
    color: hexToInt("#2e6b4a"),
    fleeColor: hexToInt("#6ad69a"),
    faction: FACTION.BOSS,
    bodyRadius: 0.6,
    bodyHeight: 3.8,
    maxSpeed: 5.2,
    maxForce: 17,
    sight: 38,
    hp: 90,
    armourHealth: 30,
    armourToughness: 0.35,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 18,
    model: {
      url: MOB("javion"),
      clips: {
        idle: ["animation.javion.idle"],
        walk: ["animation.javion.walk"],
        run: ["animation.javion.run"],
        attack: [
          "animation.javion.attack.type1",
          "animation.javion.attack.type2",
          "animation.javion.attack.type3",
        ],
      },
    },
  },

  // ------------------------------------------------------------ invader legion
  // The invaderling family as SOLO animated foes (the "enemy army"). Same source
  // GLBs the flock/strategy draw as static merged geometry — here they walk,
  // charge, and attack with their own clips. Tints give each rank a distinct
  // faction read while keeping the shared texture detail.
  {
    // Line infantry — the backbone of the legion. Balanced melee rusher.
    id: "invader-soldier",
    label: "Invader Soldier",
    color: hexToInt("#9aa6b8"),
    fleeColor: hexToInt("#cfe0ff"),
    bodyRadius: 0.4,
    bodyHeight: 1.7,
    maxSpeed: 4.2,
    maxForce: 14,
    sight: 22,
    hp: 10,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 10,
    model: { url: INV("invaderlingSoldier"), clips: INV_SOLDIER_CLIPS },
  },
  {
    // Skirmisher — quicker, lighter; "shooting" stance reads as a ranged trooper
    // (creature combat is contact-only, so it still closes to strike).
    id: "invader-archer",
    label: "Invader Archer",
    color: hexToInt("#7fb86a"),
    fleeColor: hexToInt("#d7f0b0"),
    bodyRadius: 0.38,
    bodyHeight: 1.6,
    maxSpeed: 4.8,
    maxForce: 15,
    sight: 26,
    hp: 7,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 8,
    model: {
      url: INV("invaderlingArchers"),
      clips: INV_ARCHER_CLIPS,
      tint: hexToInt("#bfe6a0"),
    },
  },
  {
    // Heavy shock trooper — slow, plated, hard-hitting. Distinct from the Yeti
    // "brute" wildlife; this is the legion's armoured vanguard.
    id: "invader-brute",
    label: "Invader Brute",
    color: hexToInt("#b35a3a"),
    fleeColor: hexToInt("#ff9a6a"),
    bodyRadius: 0.6,
    bodyHeight: 2.1,
    maxSpeed: 3.0,
    maxForce: 10,
    sight: 22,
    hp: 26,
    armourHealth: 24,
    armourToughness: 0.4,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 15,
    model: {
      url: INV("invaderlingBrute"),
      clips: INV_BRUTE_CLIPS,
      tint: hexToInt("#ff9a6a"),
    },
  },
  {
    // Cavalry — fastest legionnaire (rides a mount), longer footprint so shots
    // land across rider + steed.
    id: "invader-rider",
    label: "Invader Rider",
    color: hexToInt("#8d6fc4"),
    fleeColor: hexToInt("#c9b6ff"),
    bodyRadius: 0.5,
    bodyHeight: 1.9,
    bodyWidth: 0.9,
    bodyLength: 2.0,
    maxSpeed: 5.4,
    maxForce: 16,
    sight: 26,
    hp: 16,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 13,
    model: {
      url: INV("invaderlingRider"),
      clips: INV_RIDER_CLIPS,
      tint: hexToInt("#b59cff"),
    },
  },
  {
    // Orc — clean idle/walk/hurt/attack clips; a sturdy green humanoid bruiser.
    id: "orc",
    label: "Orc",
    color: hexToInt("#5f8f4a"),
    fleeColor: hexToInt("#a8d68a"),
    bodyRadius: 0.45,
    bodyHeight: 1.8,
    maxSpeed: 4.0,
    maxForce: 13,
    sight: 22,
    hp: 14,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 12,
    model: { url: INV("orc"), clips: ORC_CLIPS },
  },
  {
    // Pirate Captain — fully-animated raider (idle/walk/attack/super/death).
    id: "pirate",
    label: "Pirate",
    color: hexToInt("#9a6b3f"),
    fleeColor: hexToInt("#d8a86a"),
    bodyRadius: 0.4,
    bodyHeight: 1.7,
    maxSpeed: 3.8,
    maxForce: 12,
    sight: 18,
    hp: 9,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 9,
    // The pirate-captain rig faces +Z (its Right_leg sits on the -X side),
    // unlike the -Z-facing cube-world rigs — override the Math.PI default or
    // the pirates patrol the harbor walking backwards.
    model: { url: INV("pirateMob"), clips: PIRATE_CLIPS, yawOffset: 0 },
  },

  // ------------------------------------------------------- war characters
  // The 4 "Warcraft heads" voxel characters, split from one Sketchfab GLB and
  // re-rigged with the manual biped skeleton + procedural idle/walk/attack
  // clips (artifacts/voxel-studio/scripts/bake-war.ts). Peaceful by default —
  // registered for in-app review; retune stats/mood before real use.
  ...(["war1", "war2", "war3", "war4"] as const).map((key, i) => ({
    id: key,
    label: `War Character ${i + 1}`,
    color: hexToInt("#8a7d5c"),
    fleeColor: hexToInt("#c2b48c"),
    bodyRadius: 0.4,
    bodyHeight: 1.7,
    maxSpeed: 3.5,
    maxForce: 12,
    sight: 16,
    hp: 10,
    mood: "peaceful" as const,
    fly: false,
    flock: false,
    touchDamage: 0,
    model: { url: INV(key), clips: WAR_CLIPS },
  })),

  // ---------------------------------------------------------------- sea life
  // Static voxel GLBs swum through the ocean by the aquatic behavior. Peaceful
  // fish flee; sharks and the orca hunt and deal contact damage in the water.
  {
    id: "shark",
    label: "Shark",
    color: hexToInt("#5f7787"),
    fleeColor: hexToInt("#8fb0c2"),
    bodyRadius: 0.7,
    bodyHeight: 1.4,
    bodyWidth: 1.1,
    bodyLength: 4.2,
    maxSpeed: 5.0,
    maxForce: 14,
    sight: 26,
    hp: 18,
    mood: "aggressive",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 14,
    model: { url: SEA("shark", "shark") },
  },
  {
    id: "hammershark",
    label: "Hammerhead",
    color: hexToInt("#6b8493"),
    fleeColor: hexToInt("#9cb9c8"),
    bodyRadius: 0.7,
    bodyHeight: 1.3,
    bodyWidth: 1.6,
    bodyLength: 4.0,
    maxSpeed: 4.7,
    maxForce: 13,
    sight: 26,
    hp: 18,
    mood: "aggressive",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 13,
    model: { url: SEA("hammershark", "hammershark") },
  },
  {
    id: "orca",
    label: "Orca",
    color: hexToInt("#2c2f36"),
    fleeColor: hexToInt("#6f7480"),
    bodyRadius: 0.85,
    bodyHeight: 1.9,
    bodyWidth: 1.5,
    bodyLength: 5.2,
    maxSpeed: 4.6,
    maxForce: 13,
    sight: 28,
    hp: 34,
    mood: "aggressive",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 16,
    model: { url: SEA("orca", "orca") },
  },
  {
    id: "whale",
    label: "Whale",
    color: hexToInt("#4a5b6b"),
    fleeColor: hexToInt("#7f93a3"),
    bodyRadius: 1.2,
    bodyHeight: 3.0,
    bodyWidth: 2.4,
    bodyLength: 8.0,
    maxSpeed: 3.0,
    maxForce: 9,
    sight: 24,
    hp: 60,
    mood: "peaceful",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 0,
    model: { url: SEA("whale", "whale") },
  },
  {
    id: "ray",
    label: "Manta Ray",
    color: hexToInt("#574e44"),
    fleeColor: hexToInt("#9a8c78"),
    bodyRadius: 0.9,
    bodyHeight: 0.6,
    bodyWidth: 2.4,
    bodyLength: 2.6,
    maxSpeed: 3.2,
    maxForce: 10,
    sight: 20,
    hp: 8,
    mood: "peaceful",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 0,
    model: { url: SEA("ray", "ray-0") },
  },
  {
    id: "squid",
    label: "Squid",
    color: hexToInt("#9c5f7a"),
    fleeColor: hexToInt("#d49cb6"),
    bodyRadius: 0.6,
    bodyHeight: 1.6,
    bodyWidth: 1.0,
    bodyLength: 2.2,
    maxSpeed: 3.6,
    maxForce: 11,
    sight: 20,
    hp: 8,
    mood: "peaceful",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 0,
    model: { url: SEA("squid", "squid") },
  },
  {
    id: "jellyfish",
    label: "Jellyfish",
    color: hexToInt("#b58fd6"),
    fleeColor: hexToInt("#dcc4f0"),
    bodyRadius: 0.6,
    bodyHeight: 1.2,
    maxSpeed: 1.6,
    maxForce: 6,
    sight: 14,
    hp: 4,
    mood: "peaceful",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 0,
    model: { url: SEA("jellyfish", "jellyfish") },
  },
  {
    id: "clownfish",
    label: "Clownfish",
    color: hexToInt("#e08a3a"),
    fleeColor: hexToInt("#ffc27a"),
    bodyRadius: 0.25,
    bodyHeight: 0.4,
    bodyWidth: 0.4,
    bodyLength: 0.8,
    maxSpeed: 4.2,
    maxForce: 14,
    sight: 16,
    hp: 2,
    mood: "peaceful",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 0,
    model: { url: SEA("clownfish", "clownfish") },
  },
  {
    id: "bluefish",
    label: "Blue Tang",
    color: hexToInt("#3a6fe0"),
    fleeColor: hexToInt("#7aa6ff"),
    bodyRadius: 0.28,
    bodyHeight: 0.45,
    bodyWidth: 0.4,
    bodyLength: 0.9,
    maxSpeed: 4.5,
    maxForce: 14,
    sight: 16,
    hp: 2,
    mood: "peaceful",
    fly: false,
    aquatic: true,
    flock: false,
    touchDamage: 0,
    model: { url: SEA("bluefish", "bluefish-0") },
  },
  // --- Frontier wave ---------------------------------------------------------
  {
    // Fire Dragon — large flying boss. Ships a single fly clip; the boss-fight
    // layer adds its spline fire-breath VFX + ground-slam AoE (see modes/).
    id: "fire-dragon",
    label: "Fire Dragon",
    color: hexToInt("#b03a1e"),
    fleeColor: hexToInt("#e8814f"),
    faction: FACTION.BOSS,
    bodyRadius: 1.4,
    bodyHeight: 2.4,
    bodyWidth: 5.0,
    bodyLength: 5.5,
    maxSpeed: 5.8,
    maxForce: 14,
    sight: 48,
    hp: 140,
    armourHealth: 40,
    armourToughness: 0.3,
    mood: "aggressive",
    fly: true,
    flock: false,
    touchDamage: 24,
    model: {
      url: FRONTIER("fire_dragon"),
      clips: {
        idle: ["animation.dragon.fly"],
        walk: ["animation.dragon.fly"],
        run: ["animation.dragon.fly"],
        attack: ["animation.dragon.fly"],
      },
    },
  },
  {
    // Deer — skittish huntable wildlife (drops meat + leather via the RPG layer).
    id: "deer",
    label: "Deer",
    color: hexToInt("#9a6b42"),
    fleeColor: hexToInt("#d8a878"),
    bodyRadius: 0.5,
    bodyHeight: 1.4,
    bodyWidth: 0.7,
    bodyLength: 1.6,
    maxSpeed: 6.4,
    maxForce: 18,
    sight: 24,
    hp: 8,
    mood: "peaceful",
    fly: false,
    flock: false,
    touchDamage: 0,
    model: {
      url: FRONTIER("deer"),
      clips: {
        idle: ["idle", "idle2"],
        walk: ["walk"],
        run: ["running"],
        attack: ["attack"],
        hit: ["warning"],
        die: ["death"],
      },
    },
  },
  {
    // Evil Wolf — fast feral pack hunter.
    id: "evil-wolf",
    label: "Evil Wolf",
    color: hexToInt("#3a3a44"),
    fleeColor: hexToInt("#7a7a8a"),
    bodyRadius: 0.5,
    bodyHeight: 1.2,
    bodyWidth: 0.8,
    bodyLength: 1.7,
    maxSpeed: 6.0,
    maxForce: 17,
    sight: 26,
    hp: 14,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 10,
    model: {
      url: FRONTIER("evil_wolf"),
      clips: {
        idle: ["idle"],
        walk: ["walk"],
        run: ["walk2", "walk"],
        attack: ["attack"],
        hit: ["warning"],
        die: ["death"],
      },
    },
  },
  {
    // Feral Deer — corrupted deer that charges instead of fleeing.
    id: "feral-deer",
    label: "Feral Deer",
    color: hexToInt("#6b4a3a"),
    fleeColor: hexToInt("#a88468"),
    bodyRadius: 0.5,
    bodyHeight: 1.5,
    bodyWidth: 0.7,
    bodyLength: 1.7,
    maxSpeed: 5.8,
    maxForce: 16,
    sight: 24,
    hp: 12,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 9,
    model: {
      url: FRONTIER("feral_deer"),
      clips: {
        idle: ["Idle"],
        walk: ["Walk"],
        run: ["Walk"],
        attack: ["Attack2", "Show"],
      },
    },
  },
  {
    // Forest Wolf — lean night prowler; source ships a single "rotata" clip.
    id: "forest-wolf",
    label: "Forest Wolf",
    color: hexToInt("#5a5348"),
    fleeColor: hexToInt("#948a78"),
    bodyRadius: 0.45,
    bodyHeight: 1.1,
    bodyWidth: 0.7,
    bodyLength: 1.5,
    maxSpeed: 5.6,
    maxForce: 16,
    sight: 24,
    hp: 10,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 8,
    model: { url: FRONTIER("forest_wolf"), clips: { idle: ["rotata"] } },
  },
  {
    // Bee — peaceful pollinator; harvesting it yields honey (RPG layer).
    id: "bee",
    label: "Bee",
    color: hexToInt("#e0b83a"),
    fleeColor: hexToInt("#ffe08a"),
    bodyRadius: 0.3,
    bodyHeight: 0.6,
    maxSpeed: 5.0,
    maxForce: 16,
    sight: 12,
    hp: 2,
    mood: "peaceful",
    fly: true,
    flock: false,
    touchDamage: 0,
    model: { url: FRONTIER("bee"), clips: { idle: ["IdleAnim"] } },
  },
  {
    // Mutant Iron Golem — hulking armoured bruiser.
    id: "mutant-golem",
    label: "Mutant Iron Golem",
    color: hexToInt("#8a9298"),
    fleeColor: hexToInt("#c4ccd2"),
    bodyRadius: 0.8,
    bodyHeight: 2.6,
    maxSpeed: 3.2,
    maxForce: 10,
    sight: 24,
    hp: 60,
    armourHealth: 40,
    armourToughness: 0.4,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 18,
    model: {
      url: FRONTIER("mutant_golem"),
      clips: {
        idle: ["animation.golmeeee.flower"],
        walk: ["animation.golmeeee.walking_arms_only"],
        run: ["animation.golmeeee.running_arms_only"],
        attack: [
          "animation.golmeeee.swing_attack",
          "animation.golmeeee.punch_attack",
          "animation.golmeeee.throw_attack",
        ],
        die: ["animation.golmeeee.death"],
      },
    },
  },
  {
    // Astro Creeper — eerie static skin model (no clips); slides after the
    // player like a haunted statue.
    id: "astro-creeper",
    label: "Astro Creeper",
    color: hexToInt("#3a8a6a"),
    fleeColor: hexToInt("#7ac8a8"),
    bodyRadius: 0.4,
    bodyHeight: 1.8,
    maxSpeed: 4.0,
    maxForce: 14,
    sight: 22,
    hp: 12,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 9,
    model: { url: FRONTIER("astro_creeper") },
  },
  // --- Call of Yucatan pack (split per character by bake-frontier.mjs) --------
  {
    // Ah Puch — Mayan death god; shockwave slams (boss-grade stats).
    id: "ah-puch",
    label: "Ah Puch",
    color: hexToInt("#5a4a2a"),
    fleeColor: hexToInt("#988458"),
    bodyRadius: 0.7,
    bodyHeight: 2.4,
    maxSpeed: 3.6,
    maxForce: 12,
    sight: 30,
    hp: 90,
    armourHealth: 30,
    armourToughness: 0.35,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 20,
    model: {
      url: FRONTIER("ah_puch"),
      clips: {
        idle: ["IDLE"],
        walk: ["IDLE"],
        attack: ["SHOCKWAVE", "BIG_SHOCKWAVE"],
      },
    },
  },
  {
    // Kukulkan — feathered serpent god; spinning strikes, melts on death.
    id: "kukulkan",
    label: "Kukulkan",
    color: hexToInt("#2a8a5a"),
    fleeColor: hexToInt("#6ac89a"),
    bodyRadius: 0.7,
    bodyHeight: 2.2,
    bodyWidth: 1.2,
    bodyLength: 2.6,
    maxSpeed: 4.6,
    maxForce: 14,
    sight: 30,
    hp: 70,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 16,
    model: {
      url: FRONTIER("kukulkan"),
      clips: {
        idle: ["IDLE3"],
        walk: ["IDLE3"],
        attack: ["ATTACK4", "SPIN"],
        die: ["MELT"],
      },
    },
  },
  {
    // Ahaw — Mayan sun lord footsoldier.
    id: "ahaw",
    label: "Ahaw",
    color: hexToInt("#c8963a"),
    fleeColor: hexToInt("#f0c87a"),
    bodyRadius: 0.45,
    bodyHeight: 1.9,
    maxSpeed: 4.2,
    maxForce: 14,
    sight: 24,
    hp: 16,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 10,
    model: {
      url: FRONTIER("ahaw"),
      clips: { idle: ["WALK"], walk: ["WALK"], attack: ["ATTACK2"] },
    },
  },
  {
    // Huracan — storm god skirmisher with a ranged shoot pose.
    id: "huracan",
    label: "Huracan",
    color: hexToInt("#3a5a9a"),
    fleeColor: hexToInt("#7a9ad8"),
    bodyRadius: 0.5,
    bodyHeight: 2.0,
    maxSpeed: 4.4,
    maxForce: 14,
    sight: 28,
    hp: 20,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 11,
    attack: { kind: "ranged", range: 14, damage: 8, cooldown: 1.6 },
    model: {
      url: FRONTIER("huracan"),
      clips: { idle: ["IDLE2"], walk: ["animation"], attack: ["SHOOT"] },
    },
  },
  {
    // Mayan Warrior — spear-and-shield line infantry.
    id: "mayan-warrior",
    label: "Mayan Warrior",
    color: hexToInt("#a04a2a"),
    fleeColor: hexToInt("#d8926a"),
    bodyRadius: 0.45,
    bodyHeight: 1.9,
    maxSpeed: 4.3,
    maxForce: 15,
    sight: 24,
    hp: 18,
    blockHealth: 12,
    blockToughness: 0.4,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 11,
    model: {
      url: FRONTIER("mayan_warrior"),
      clips: {
        idle: ["animation2"],
        walk: ["animation2"],
        attack: ["ATTACK3", "PUSH"],
      },
    },
  },
  {
    // Monke — temple monkey; quick, weak, annoying.
    id: "monke",
    label: "Monke",
    color: hexToInt("#7a5a3a"),
    fleeColor: hexToInt("#b8956a"),
    bodyRadius: 0.35,
    bodyHeight: 1.1,
    maxSpeed: 6.2,
    maxForce: 18,
    sight: 20,
    hp: 6,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 5,
    model: {
      url: FRONTIER("monke"),
      clips: { idle: ["IDLE4"], walk: ["WALK2"], run: ["WALK2"], hit: ["SPAWN"] },
    },
  },
  {
    // Golden Guard — gilded temple sentinel; heavy armour.
    id: "golden-guard",
    label: "Golden Guard",
    color: hexToInt("#d8b02a"),
    fleeColor: hexToInt("#f8dc7a"),
    bodyRadius: 0.5,
    bodyHeight: 2.1,
    maxSpeed: 3.8,
    maxForce: 13,
    sight: 24,
    hp: 26,
    armourHealth: 25,
    armourToughness: 0.45,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 13,
    model: {
      url: FRONTIER("golden_guard"),
      clips: { idle: ["WALK3"], walk: ["WALK3"], attack: ["ATTACK5"] },
    },
  },
  {
    // Chaac — rain god berserker; fast rushdown.
    id: "chaac",
    label: "Chaac",
    color: hexToInt("#2a7a8a"),
    fleeColor: hexToInt("#6ab8c8"),
    bodyRadius: 0.5,
    bodyHeight: 2.0,
    maxSpeed: 5.2,
    maxForce: 16,
    sight: 26,
    hp: 22,
    mood: "aggressive",
    fly: false,
    flock: false,
    touchDamage: 12,
    model: {
      url: FRONTIER("chaac"),
      clips: {
        idle: ["WALK4"],
        walk: ["WALK4"],
        run: ["RUN"],
        attack: ["SHAKE"],
      },
    },
  },
];

export class CreatureRegistry {
  private map = new Map<string, CreatureDef>();

  register(def: CreatureDef): void {
    this.map.set(def.id.toLowerCase(), def);
  }

  get(id: string): CreatureDef | undefined {
    return this.map.get(id.toLowerCase());
  }

  has(id: string): boolean {
    return this.map.has(id.toLowerCase());
  }

  list(): CreatureDef[] {
    return [...this.map.values()];
  }
}

/** Registry pre-populated with the built-in creatures. */
export function createDefaultCreatures(): CreatureRegistry {
  const reg = new CreatureRegistry();
  for (const d of DEFS) reg.register(d);
  return reg;
}
