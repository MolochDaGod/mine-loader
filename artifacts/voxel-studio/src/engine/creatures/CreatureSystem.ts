import * as THREE from "three";
import { ChunkWorld } from "../core/ChunkWorld";
import { EffectsSystem } from "../effects/EffectsSystem";
import { BOUND_XZ, BOUND_Y } from "../core/constants";
import { TERRAIN } from "../worldgen/Terrain";
import { mulberry32 } from "../generators/GeneratorRegistry";
import {
  CreatureRegistry,
  type CreatureDef,
  type CreatureModelDef,
  creatureFaction,
  creatureAttack,
} from "./CreatureRegistry";
import { attackInstance, type AttackProfile } from "../combat/AttackProfile";
import { PLAYER_ID, type DirectorSystem, type TargetRef } from "../director/DirectorSystem";
import { FACTION, type FactionId } from "../director/Factions";
import { EntityModels } from "../assets/EntityModels";
import { ConvexColliderCache } from "../ai/convexColliders";
import { namedModelUrl } from "../assets/modelCatalog";
import { STEP_UP } from "../nav/NavField";
import type { AnimationSystem, AnimatedCharacter, AnimState } from "../animation/AnimationSystem";
import type { AudioSystem } from "../audio/AudioSystem";
import { LimbHitProxies } from "../animation/LimbHitProxies";
import {
  spawnCreatureBrain,
  stepCreatureBrain,
  creatureState,
  type CreatureBrain,
} from "../ai/CreatureBrain";
import { SteeringAgent, type SteerRequest } from "../ai/steering";
import { recognize, canSee } from "../ai/perception";
import { selectAlertTargets } from "../ai/alert";
import {
  makeSightMemory,
  noteSighting,
  decaySightMemory,
  searchPoint,
  type SightMemory,
} from "../ai/memory";
import {
  type CombatStats,
  type DamageInstance,
  type DamageOutcome,
  basicInstance,
  defaultCombatStats,
  resolveDamage,
} from "../combat/stats";

// ---------------------------------------------------------------------------
// Creature system — deterministic, per-frame NPC behavior.
// ---------------------------------------------------------------------------
// Brings the world to life with roaming creatures and enemies. There is no LLM
// in the loop: each creature runs a tiny finite state machine (idle/patrol ->
// chase/flee) on top of Reynolds steering. Swarm creatures additionally flock
// (separation/alignment/cohesion) and render through a single InstancedMesh so
// hundreds stay cheap; distant or off-screen agents throttle their thinking.
//
// Like the other subsystems it is data-driven via the CreatureRegistry and
// composed by the Engine — it never reaches back into Engine.ts or the mesher.
// All movement honors voxel collision through ChunkWorld and hits/deaths reuse
// the shared EffectsSystem.
// ---------------------------------------------------------------------------

export type CreatureState = "idle" | "patrol" | "chase" | "flee";

/** Max blocks a land walker will voluntarily step DOWN in one move — taller
 *  ledges are cliffs it turns back from instead of strolling off the edge. */
const MAX_DROP = 4;

const MAX_INDIVIDUALS = 48;
const FLOCK_CAP = 220;
const THROTTLE_DIST = 36; // beyond this (or off-screen) agents think less often
const FLOCK_CELL = 6; // spatial-hash cell size for neighbor queries

// Group alert ("call to arms"): an individual that already has a foe (chase) or
// is bolting (flee) wakes nearby kin so a pack converges / a herd stampedes
// before each member personally sees the threat. Bounded on every axis — a
// per-creature broadcast COOLDOWN, a RADIUS, and a FAN-OUT cap on how many allies
// one shout can wake — so propagation can never become an unbounded cascade. Only
// individuals participate; flocks already coordinate through boids.
export const ALERT_RADIUS = 14; // how far a shout carries (XZ voxels)
export const ALERT_FANOUT = 6; // max kin one broadcast may wake
const HIT_KNOCKBACK = 4; // impulse (voxels/s) shoving a hurt creature away from the blow
const HIT_FACE_LOCK_S = 0.5; // seconds a hurt creature faces its attacker over its heading
const ALERT_COOLDOWN = 1.5; // seconds before a creature may shout again
const ALERT_TTL = 4; // seconds a woken creature investigates the last-known point
const MEMORY_TTL = 6; // seconds a pursuer hunts its foe's last-seen spot after losing sight
// Surface scan must reach the full buildable height: the large default world's
// mountains peak well above the old 56 ceiling, so a low cap made creatures
// mis-ground (bury/tunnel) on tall terrain. Scanning to BOUND_Y stays bounded
// (constant, early-out at the first solid voxel) while grounding correctly on
// terrain peaks, trees, and player-built structures alike.
const COLUMN_SCAN = BOUND_Y;

// Procedural wing-beat baked into each flock instance's matrix so the swarm
// reads as flapping/flying rather than a cloud of static boxes — all pure math
// per instance, so the single instanced draw call (and its cost) is unchanged.
const FLAP_SPEED = 11; // base wing-beat angular speed (rad/s)
// Body motion stays SUBTLE — the visible wing beat comes from the vertex
// shader in makeFlapMaterial. A heavy roll/squash here reads as the whole
// bird swaying side-to-side, which drowns out the wing flap.
const FLAP_ROLL = 0.22; // banking roll amplitude about the heading (rad)
const FLAP_BOB = 0.14; // vertical bob amplitude (voxels)
const WING_SPREAD = 0.06; // horizontal squash/stretch across the wing-beat

/** A live creature. Position is the feet (walkers) or body center (flyers). */
interface Creature {
  def: CreatureDef;
  /** Stable per-spawn id used by the DirectorSystem (threat tables/targeting). */
  id: string;
  /** Allegiance (from creatureFaction(def)). */
  factionId: FactionId;
  /** Current director-chosen foe (aggressive creatures only; null = none). */
  target?: TargetRef | null;
  /** How this creature strikes other combatants (null = never attacks). */
  attack: AttackProfile | null;
  /** Seconds until this creature may attack again (ticks down every frame). */
  atkCd: number;
  /** Seconds until this creature may broadcast another group alert. */
  alertCd: number;
  /** Seconds left investigating an ally's call-to-arms before standing down
   *  (0 = not alerted). Lets a woken creature keep moving toward the last-known
   *  point until it acquires its own foe or the timer lapses. */
  alertTtl: number;
  /** Last-known point handed over by a packmate's alert (cloned, not a live
   *  ref) — the woken creature steers to it while `alertTtl > 0`. */
  alertPos?: THREE.Vector3;
  /** This creature's OWN recollection of where it last saw its foe. Armed each
   *  time it recognizes a target; once sight is lost it keeps the last-known
   *  point alive for a bounded window so the creature searches there before
   *  giving up (distinct from `alertPos`, which is a packmate's call-to-arms). */
  memory: SightMemory;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  state: CreatureState;
  /** Behavior FSM (XState) — the single source of truth for `state`; `state`
   *  mirrors `creatureState(brain)` so existing readers keep working. */
  brain: CreatureBrain;
  /** Yuka steering force producer (seek/flee/wander + boids). The engine still
   *  owns integration, caps, altitude bands, voxel collision and grounding. */
  agent: SteeringAgent;
  hp: number; // mirrors stats.health for existing readers (trackKind etc.)
  stats: CombatStats; // full combat sheet (health + optional block/armour)
  wander: THREE.Vector3; // current wander heading
  think: number; // frames until the next perception/steer update
  mesh?: THREE.Mesh; // individuals only — visible capsule fallback + raycast hit-proxy
  anim?: AnimatedCharacter; // skinned model, when the def has one
  /** Directional hit reaction: yaw (radians) to face while `faceLock > 0` —
   *  the creature turns toward its attacker instead of its velocity heading. */
  faceYaw?: number;
  /** Seconds remaining that `faceYaw` overrides velocity-based facing. */
  faceLock?: number;
  limbs?: LimbHitProxies; // secondary arm/weapon hit-proxies tracking the live pose
  animState?: AnimState; // current logical clip state
  animLock?: number; // seconds remaining a one-shot (attack/hit) holds locomotion
  dying?: number; // seconds left in the death animation before removal
  proxyHidden?: boolean; // capsule material hidden once the model is showing
  hulled?: boolean; // hit-proxy geometry upgraded from capsule/box to model hull
  phase: number; // wing-beat phase offset so flock members aren't synchronized
  flapRate: number; // per-creature wing-beat rate jitter (multiplier)
}

/** A creature death recorded for downstream systems (e.g. RPG loot drops). */
export interface CreatureDeath {
  kind: string;
  x: number;
  y: number;
  z: number;
}

/** Seconds a dying individual holds its death animation before removal. */
const DEATH_HOLD = 1.1;

/** A target the CombatSystem can raycast against and damage. */
export interface Hittable {
  object: THREE.Object3D;
  /** Stable identity of the entity this hittable belongs to. One entity may
   *  expose SEVERAL hittables (body + limb proxies), so area-of-effect damage
   *  must dedupe by `owner` (not by `object`) to avoid hitting one creature many
   *  times per explosion. */
  owner?: unknown;
  /** Called when this object is the nearest hit. Resolves the incoming
   *  DamageInstance against this object's stats and returns the full outcome
   *  (for popups/effects), or null if nothing was hit (e.g. a flock instance
   *  that no longer maps to a live creature). */
  onHit(
    point: THREE.Vector3,
    instanceId: number | undefined,
    damage: DamageInstance,
  ): DamageOutcome | null;
}

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * One instanced draw bucket per flock MODEL. Birds (chicken) and swarmlings
 * (invaderling) merge into different geometries, so each model URL gets its own
 * InstancedMesh. `order` mirrors the instance layout (instanceId → creature) for
 * the last render, so a flock raycast hit maps back to the right creature.
 */
interface FlockBucket {
  url: string;
  mesh: THREE.InstancedMesh;
  /** The tiny placeholder geometry, swapped for the merged model once loaded. */
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  order: Creature[];
  /** True once the placeholder geometry was swapped for the real model geometry. */
  geoReady: boolean;
  /** True when `geo` is EntityModels' shared merged geometry (which the bucket
   *  does NOT own and must not dispose). For flap buckets the bucket builds its
   *  OWN processed clone, so this stays false and it disposes it on teardown. */
  geoBorrowed: boolean;
  /** Wing-flap config (birds): trim feet + animate side geometry up/down. */
  flap: boolean;
  /** Drop triangles entirely below this normalized height (feet at 0). */
  hideFeetBelow: number;
  /** Shader time uniform driving the wing flap (only set on flap buckets). */
  flapUniforms?: { uTime: { value: number } };
}

export class CreatureSystem {
  readonly group = new THREE.Group();
  private individuals: Creature[] = [];
  private flock: Creature[] = [];
  /** One instanced draw bucket per distinct flock model URL. */
  private buckets = new Map<string, FlockBucket>();
  /** Default merged geometry for flock creatures without an explicit model. */
  private readonly defaultFlockUrl: string | null;

  private rng = mulberry32(0xc0ffee);
  /** Monotonic per-spawn id source for director threat/targeting. */
  private nextId = 1;
  /** The orchestrator, set each frame in update(); null when running solo. */
  private director: DirectorSystem | null = null;
  private pendingPlayerDamage = 0;
  /** Bounded queue of recent deaths (kind + position), drained by takeDeaths(). */
  private deaths: CreatureDeath[] = [];
  private static readonly MAX_DEATHS = 256;

  // scratch objects reused every frame (no per-frame allocation)
  private readonly frustum = new THREE.Frustum();
  private readonly projScreen = new THREE.Matrix4();
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpSteer = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpQuat2 = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  // Persistent spatial-hash for the flock, rebuilt in place each frame (numeric
  // cell keys + a pool of reused buckets) so boids queries allocate nothing.
  private readonly grid = new Map<number, Creature[]>();
  private readonly gridPool: Creature[][] = [];

  /** Monotonic clock driving the flock's procedural wing-beat. */
  private time = 0;

  /** Per-model convex-hull cache for solo-creature hit proxies. Hulls are
   *  derived from the same merged geometry EntityModels bakes and shared across
   *  every creature using a model — freed only on dispose(). */
  private readonly colliders: ConvexColliderCache;

  constructor(
    scene: THREE.Scene,
    private effects: EffectsSystem,
    private world: ChunkWorld,
    private registry: CreatureRegistry,
    private models: EntityModels,
    private animation?: AnimationSystem,
    private audio?: AudioSystem,
  ) {
    this.group.name = "creatures";
    scene.add(this.group);
    this.colliders = new ConvexColliderCache(this.models);

    // Flock creatures render through per-model InstancedMesh buckets (created
    // lazily on first render). Swarmlings default to the invaderling geometry;
    // birds carry their own model URL (chicken). Each bucket is one draw call.
    this.defaultFlockUrl = namedModelUrl("invaderlingSoldier");
  }

  /** The merged-geometry model URL for a flock creature: its own model if set,
   *  else the shared invaderling default. Must equal a preloaded
   *  requiredModelUrls() entry so buildMergedGeometry can resolve it. */
  private flockUrlFor(def: CreatureDef): string | null {
    return def.model?.url ?? this.defaultFlockUrl;
  }

  /** Get (or lazily create) the instanced draw bucket for a flock model URL.
   *  `model` (the first creature's CreatureModelDef for this URL) seeds optional
   *  flap/feet-trim behavior — every creature sharing a URL shares the bucket. */
  private bucketFor(url: string, model?: CreatureModelDef): FlockBucket {
    let b = this.buckets.get(url);
    if (b) return b;
    // Placeholder geometry (feet at y=0), swapped for the merged model in
    // ensureBucketGeo once EntityModels has finished loading the source GLB.
    const geo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
    geo.translate(0, 0.35, 0);
    const flap = model?.flapWings === true;
    let flapUniforms: { uTime: { value: number } } | undefined;
    let mat: THREE.MeshStandardMaterial;
    if (flap) {
      const built = this.makeFlapMaterial();
      mat = built.mat;
      flapUniforms = built.uniforms;
    } else {
      mat = new THREE.MeshStandardMaterial({
        vertexColors: false,
        roughness: 0.5,
        metalness: 0.05,
        emissiveIntensity: 0.4,
      });
    }
    const mesh = new THREE.InstancedMesh(geo, mat, FLOCK_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    b = {
      url,
      mesh,
      geo,
      mat,
      order: [],
      geoReady: false,
      geoBorrowed: false,
      flap,
      hideFeetBelow: model?.hideFeetBelow ?? 0,
      flapUniforms,
    };
    this.buckets.set(url, b);
    return b;
  }

  /**
   * A MeshStandardMaterial that rotates the model's side-protruding "wing"
   * geometry up/down in the vertex shader (about the body's forward Z axis at a
   * side hinge). Both wings rise together, driven by a shared `uTime`. Works with
   * InstancedMesh: the displacement is in object space, BEFORE the instance matrix
   * (so per-instance roll/bob/squash from renderFlock still layers on top). The
   * wing region is derived from |x| at runtime — no extra vertex attribute needed.
   */
  private makeFlapMaterial(): {
    mat: THREE.MeshStandardMaterial;
    uniforms: { uTime: { value: number } };
  } {
    const uTime = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: false,
      roughness: 0.5,
      metalness: 0.05,
      emissiveIntensity: 0.4,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      // Normalized-geometry constants (unit height, centered in x): the body
      // half-width hinge and mid-body pivot height. WING_FLAP_AMP is the max
      // wing angle (radians); WING_FLAP_SPEED the beat rate.
      shader.vertexShader =
        `uniform float uTime;\n` +
        `const float WING_HINGE_X = 0.10;\n` +
        `const float WING_PIVOT_Y = 0.55;\n` +
        // Only the mid-body band flaps — verts above WING_TOP_Y (the head/neck)
        // and below WING_BOTTOM_Y stay rigid, so the bird's head isn't dragged
        // along by the wing beat.
        `const float WING_TOP_Y = 0.72;\n` +
        `const float WING_BOTTOM_Y = 0.30;\n` +
        `const float WING_FLAP_AMP = 1.15;\n` +
        `const float WING_FLAP_SPEED = 13.0;\n` +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n` +
          `{\n` +
          `  float side = sign(transformed.x);\n` +
          `  float past = abs(transformed.x) - WING_HINGE_X;\n` +
          `  bool inBand = transformed.y > WING_BOTTOM_Y && transformed.y < WING_TOP_Y;\n` +
          `  if (past > 0.0 && inBand) {\n` +
          // Per-instance phase (WebGL2 gl_InstanceID) so the flock shimmers
          // instead of beating in perfect lockstep — lockstep reads as a static
          // shape swaying, not birds flapping.
          `    float wingPhase = 0.0;\n` +
          `    #ifdef USE_INSTANCING\n` +
          `    wingPhase = float(gl_InstanceID) * 1.91;\n` +
          `    #endif\n` +
          // Bird-like beat: a fast biased sine holds the wings raised most of
          // the cycle with a snappy full-range downstroke (asin keeps the shape
          // inside ±1 before scaling by the max wing angle).
          `    float beat = sin(uTime * WING_FLAP_SPEED + wingPhase);\n` +
          `    float shaped = asin(clamp(beat * 1.35, -1.0, 1.0)) * 0.6366;\n` +
          `    float ang = WING_FLAP_AMP * (0.25 + shaped) * side;\n` +
          `    float hx = side * WING_HINGE_X;\n` +
          `    float dx = transformed.x - hx;\n` +
          `    float dy = transformed.y - WING_PIVOT_Y;\n` +
          `    float ca = cos(ang); float sa = sin(ang);\n` +
          `    transformed.x = hx + dx * ca - dy * sa;\n` +
          `    transformed.y = WING_PIVOT_Y + dx * sa + dy * ca;\n` +
          `  }\n` +
          `}\n`,
      );
    };
    return { mat, uniforms: { uTime } };
  }

  /**
   * Build a flap bucket's geometry from the merged (unit-height) model geometry:
   * drop every triangle that sits entirely below `cut` (feet removal). Returns a
   * NEW geometry the bucket owns (and must dispose). Falls back to a clone if the
   * merged geometry has no positions.
   */
  private buildBirdGeometry(merged: THREE.BufferGeometry, cut: number): THREE.BufferGeometry {
    const src = merged.getAttribute("position");
    const nrm = merged.getAttribute("normal");
    const out: number[] = [];
    const outN: number[] = [];
    for (let t = 0; t + 2 < src.count; t += 3) {
      const y0 = src.getY(t);
      const y1 = src.getY(t + 1);
      const y2 = src.getY(t + 2);
      // Keep the triangle unless it lies entirely below the feet cut.
      if (y0 < cut && y1 < cut && y2 < cut) continue;
      for (let k = 0; k < 3; k++) {
        out.push(src.getX(t + k), src.getY(t + k), src.getZ(t + k));
        if (nrm) outN.push(nrm.getX(t + k), nrm.getY(t + k), nrm.getZ(t + k));
      }
    }
    const geo = new THREE.BufferGeometry();
    if (out.length === 0) {
      // Nothing survived the cut — fall back to the untrimmed clone.
      return merged.clone();
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    if (outN.length) geo.setAttribute("normal", new THREE.Float32BufferAttribute(outN, 3));
    else geo.computeVertexNormals();
    return geo;
  }

  get count(): number {
    return this.individuals.length + this.flock.length;
  }

  // ------------------------------------------------------------ spawning
  /** Spawn one creature of `kind` near (x,z); y is resolved to the surface.
   *  `opts.mood` overrides the registry mood for THIS instance only (the def is
   *  shallow-cloned, never mutated), so the AI can spawn e.g. an aggressive
   *  critter or a docile stalker: brain seed, faction, and contact attack all
   *  derive from the effective mood. */
  spawn(
    kind: string,
    x: number,
    z: number,
    opts?: { mood?: "peaceful" | "aggressive" },
  ): boolean {
    const base = this.registry.get(kind);
    if (!base) return false;
    const def = opts?.mood && opts.mood !== base.mood ? { ...base, mood: opts.mood } : base;
    if (def.flock) {
      if (this.flock.length >= FLOCK_CAP) return false;
    } else if (this.individuals.length >= MAX_INDIVIDUALS) {
      return false;
    }

    let cx = clamp(Math.round(x), -BOUND_XZ, BOUND_XZ);
    let cz = clamp(Math.round(z), -BOUND_XZ, BOUND_XZ);
    let y: number;
    if (def.aquatic) {
      // Aquatic life lives in the ocean: relocate to the nearest WET column with
      // real depth (seabed below the waterline) and drop the creature into the
      // mid-water band so it neither beaches nor breaches.
      const wet = this.nearestWet(cx, cz, 28);
      if (!wet) return false;
      cx = clamp(wet.x, -BOUND_XZ, BOUND_XZ);
      cz = clamp(wet.z, -BOUND_XZ, BOUND_XZ);
      const seabed = this.world.surfaceTop(cx, cz, COLUMN_SCAN);
      const lo = Math.max(0, seabed + 1);
      const hi = TERRAIN.sea - 0.3;
      if (seabed < 0 || lo >= hi) return false; // too shallow / not real ocean
      y = lo + this.rng() * (hi - lo);
    } else {
      // Every land/air entity must end up over dry land so nothing spawns on or
      // above the sea. Relocate to the nearest dry column within a generous
      // radius; if there is no dry land nearby, skip the spawn ("on land or
      // gone"). Fliers keep their altitude above that dry column.
      const dry = this.world.nearestDry(cx, cz, 12);
      cx = clamp(dry.x, -BOUND_XZ, BOUND_XZ);
      cz = clamp(dry.z, -BOUND_XZ, BOUND_XZ);
      const top = this.world.surfaceTop(cx, cz, COLUMN_SCAN);
      if (top < 0 || this.world.isWet(cx, cz)) return false;
      const ground = Math.max(0, top + 1);
      y = def.fly ? Math.min(BOUND_Y, ground + 5 + this.rng() * 3) : ground;
    }

    const c: Creature = {
      def,
      id: `c${this.nextId++}`,
      factionId: creatureFaction(def),
      target: null,
      attack: creatureAttack(def),
      atkCd: 0,
      alertCd: 0,
      alertTtl: 0,
      memory: makeSightMemory(),
      pos: new THREE.Vector3(cx + 0.5, y, cz + 0.5),
      vel: new THREE.Vector3((this.rng() - 0.5) * def.maxSpeed, 0, (this.rng() - 0.5) * def.maxSpeed),
      state: "patrol",
      brain: spawnCreatureBrain(def.mood),
      // Neighborhood radius matches the boids perception range (flock cell ×1.5).
      agent: new SteeringAgent(def.maxSpeed, def.maxForce, FLOCK_CELL * 1.5),
      hp: def.hp,
      stats: defaultCombatStats({
        maxHealth: def.hp,
        health: def.hp,
        blockHealth: def.blockHealth ?? 0,
        blockToughness: def.blockToughness ?? 0,
        armourHealth: def.armourHealth ?? 0,
        armourToughness: def.armourToughness ?? 0,
      }),
      wander: randomHeading(this.rng),
      think: Math.floor(this.rng() * 6),
      phase: this.rng() * Math.PI * 2,
      flapRate: 0.85 + this.rng() * 0.4,
    };

    if (def.flock) {
      this.flock.push(c);
    } else {
      // The capsule is both the visible fallback AND the raycast hit-proxy.
      // When a skinned model is ready it becomes invisible (material.visible =
      // false) but stays raycastable, so combat keeps its non-recursive hit
      // contract while the animated model is purely cosmetic.
      c.mesh = this.makeMesh(def);
      this.group.add(c.mesh);
      if (def.model && this.animation) {
        c.anim = this.animation.create({
          url: def.model.url,
          fitHeight: def.bodyHeight + def.bodyRadius * 2,
          // Most character GLBs here face -Z in model space (e.g. the DINO
          // pack) so default to Math.PI; +Z-forward rigs like the pirate
          // captain override with an explicit yawOffset: 0 in their def.
          yawOffset: def.model.yawOffset ?? Math.PI,
          clips: def.model.clips,
          tint: def.model.tint,
        });
        this.group.add(c.anim.group);
        c.animState = "idle";
        c.anim.play("idle");
      }
      this.individuals.push(c);
    }
    return true;
  }

  /** Spawn `count` creatures scattered around a center cell. */
  spawnMany(
    kind: string,
    count: number,
    cx = 0,
    cz = 0,
    spread = 14,
    opts?: { mood?: "peaceful" | "aggressive" },
  ): number {
    let made = 0;
    const n = Math.max(1, Math.min(FLOCK_CAP, Math.round(count)));
    const def = this.registry.get(kind);
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      if (def?.aquatic) {
        // Aquatic life ignores the land center and scatters around the ocean
        // ring; spawn() then snaps each to the nearest wet column.
        const r = BOUND_XZ * (0.78 + this.rng() * 0.18);
        if (this.spawn(kind, Math.cos(a) * r, Math.sin(a) * r, opts)) made++;
      } else {
        const r = this.rng() * spread;
        if (this.spawn(kind, cx + Math.cos(a) * r, cz + Math.sin(a) * r, opts)) made++;
      }
    }
    return made;
  }

  /** Nearest WET column to (x,z) within `maxR` (square-ring scan), or null. */
  private nearestWet(x: number, z: number, maxR = 24): { x: number; z: number } | null {
    if (this.world.isWet(x, z)) return { x, z };
    for (let r = 1; r <= maxR; r++) {
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; // ring only
          const nx = x + dx;
          const nz = z + dz;
          if (this.world.isWet(nx, nz)) return { x: nx, z: nz };
        }
    }
    return null;
  }

  /**
   * Build a solo creature's transform root: an invisible-but-raycastable hit
   * proxy matching the body bounds. It is both the visible fallback (a solid
   * colored mesh) and the raycast hit-proxy; once a skinned model is ready the
   * material is hidden but the mesh stays raycastable. The animated model, if
   * any, is created + driven separately by the AnimationSystem.
   *
   * Upright humanoids use a vertical capsule. Long/wide non-humanoids (a def
   * that sets `bodyWidth`/`bodyLength`) use a box footprint instead, so shots
   * register across the whole visible body. Either geometry is centered on its
   * own origin — `applyTransform` lifts and rotates it to the heading, so a
   * box's length axis lines up front-to-back with the model.
   */
  private makeMesh(def: CreatureDef): THREE.Mesh {
    const geo = makeProxyGeometry(def);
    const mat = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: 0.6,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  }

  // ------------------------------------------------------------ combat hooks
  /** Objects the CombatSystem should also raycast against. */
  hittables(): Hittable[] {
    const list: Hittable[] = [];
    for (const c of this.individuals) {
      // The torso capsule/box plus any animation-coupled arm/weapon proxies all
      // route a hit to the same creature, so a shot landing on a swung limb
      // damages it just like a body shot.
      list.push({ object: c.mesh!, owner: c, onHit: (point, _id, dmg) => this.damage(c, dmg, point) });
      if (c.limbs) {
        for (const m of c.limbs.meshes) {
          list.push({ object: m, owner: c, onHit: (point, _id, dmg) => this.damage(c, dmg, point) });
        }
      }
    }
    // One raycast target per live flock bucket; the instanceId maps back through
    // that bucket's last-render order to the creature it hit.
    for (const b of this.buckets.values()) {
      if (b.mesh.count === 0) continue;
      list.push({
        object: b.mesh,
        owner: b,
        onHit: (point, id, dmg) => {
          const c = id !== undefined ? b.order[id] : undefined;
          return c ? this.damage(c, dmg, point) : null;
        },
      });
    }
    return list;
  }

  /** Live targeting candidates for the play-mode focus/lock-on layer. Same
   *  `owner` identity as this creature's Hittables, so a lock acquired here can
   *  be matched against strike/shot results. Dying creatures are excluded. */
  targetables(): {
    owner: unknown;
    pos: THREE.Vector3;
    height: number;
    name: string;
    hp01: number;
  }[] {
    const out: {
      owner: unknown;
      pos: THREE.Vector3;
      height: number;
      name: string;
      hp01: number;
    }[] = [];
    const push = (c: Creature) => {
      if (c.dying !== undefined || c.hp <= 0) return;
      out.push({
        owner: c,
        pos: c.pos,
        height: c.def.bodyHeight + c.def.bodyRadius * 2,
        name: c.def.label,
        hp01: Math.max(0, Math.min(1, c.stats.health / Math.max(1, c.stats.maxHealth))),
      });
    };
    for (const c of this.individuals) push(c);
    for (const c of this.flock) push(c);
    return out;
  }

  /** Resolve one DamageInstance against a creature's stats, MUTATING its pools,
   *  driving the hit/death reaction, and returning the full outcome (or null if
   *  the creature is already mid-death). `c.hp` is kept mirrored to stats.health
   *  so existing readers (trackKind, HUD) keep working. */
  private damage(
    c: Creature,
    dmg: DamageInstance,
    point: THREE.Vector3,
  ): DamageOutcome | null {
    if (c.dying !== undefined) return null; // already dead, mid-death-animation
    const outcome = resolveDamage(c.stats, dmg);
    c.hp = c.stats.health;
    if (outcome.lethal) {
      this.kill(c, point);
      return outcome;
    }
    // Hurt creatures react: peaceful ones flee, aggressive ones press the attack.
    // Route through the brain (single source of truth) so the reaction persists
    // through the next think tick instead of being overwritten from a stale snapshot.
    c.brain = stepCreatureBrain(c.brain, { type: "HURT" });
    c.state = creatureState(c.brain);
    this.effects.spawn("flash", { position: point.clone(), color: c.def.fleeColor });
    // Directional awareness: the impact point sits on the attacker-facing side
    // of the body, so (center − point) is "away from the attacker". Shove the
    // creature that way and briefly turn it TOWARD the hit so the flinch reads
    // as reacting to where the blow came from, not a canned generic twitch.
    const away = new THREE.Vector3(c.pos.x - point.x, 0, c.pos.z - point.z);
    if (away.lengthSq() > 1e-6) {
      away.normalize();
      c.vel.addScaledVector(away, HIT_KNOCKBACK); // integrator applies + damps it
      c.faceYaw = Math.atan2(-away.x, -away.z); // face the attacker
      c.faceLock = HIT_FACE_LOCK_S;
    }
    // Play a brief hit-react clip (if the model has one) that holds locomotion.
    if (c.anim && c.anim.has("hit")) {
      const d = c.anim.play("hit", { loop: false, fade: 0.1 });
      c.animState = "hit";
      c.animLock = Math.max(c.animLock ?? 0, d > 0 ? d * 0.8 : 0.3);
    }
    return outcome;
  }

  private kill(c: Creature, point: THREE.Vector3): void {
    this.effects.spawn("impact", { position: point.clone(), color: c.def.color, count: 20 });
    this.effects.spawn("burst", { position: point.clone(), color: c.def.fleeColor, count: 14 });
    if (this.deaths.length < CreatureSystem.MAX_DEATHS) {
      // Record the death at the creature's feet so loot lands on the ground.
      this.deaths.push({ kind: c.def.id, x: c.pos.x, y: c.pos.y, z: c.pos.z });
    }
    this.director?.forget(c.id);
    if (c.def.flock) {
      this.flock = this.flock.filter((x) => x !== c);
      return;
    }
    // Individuals with a death clip play it out before removal; the capsule
    // proxy is hidden immediately so they can't be shot again mid-death.
    if (c.anim && c.anim.has("die")) {
      const d = c.anim.play("die", { loop: false, clampWhenFinished: true, fade: 0.12 });
      c.animState = "die";
      c.dying = d > 0 ? Math.min(DEATH_HOLD, d + 0.2) : DEATH_HOLD;
      c.vel.set(0, 0, 0);
      if (c.mesh) c.mesh.visible = false; // remove the hit-proxy from raycasts
      c.limbs?.dispose(); // drop the limb proxies too while the death plays out
      return;
    }
    this.removeIndividual(c);
  }

  /** Free an individual's mesh + animated model and drop it from the list. */
  private removeIndividual(c: Creature): void {
    if (c.mesh) {
      this.group.remove(c.mesh);
      c.mesh.geometry.dispose();
      (c.mesh.material as THREE.Material).dispose();
    }
    c.limbs?.dispose();
    if (c.anim) this.animation?.remove(c.anim);
    this.individuals = this.individuals.filter((x) => x !== c);
  }

  /** Damage the player has accrued from contact since the last read (and reset). */
  takePlayerDamage(): number {
    const d = this.pendingPlayerDamage;
    this.pendingPlayerDamage = 0;
    return d;
  }

  /** Drain creature deaths recorded since the last read (kind + death position). */
  takeDeaths(): CreatureDeath[] {
    if (this.deaths.length === 0) return [];
    const out = this.deaths;
    this.deaths = [];
    return out;
  }

  /**
   * Aggregate live state of every creature of `kind` — used by scripted modes
   * (e.g. boss fights) to drive a health bar, phase logic and telegraph origins
   * without reaching into the private creature list. `pos` is the first match.
   */
  trackKind(kind: string): {
    count: number;
    hp: number;
    maxHp: number;
    pos: THREE.Vector3 | null;
  } {
    const k = kind.toLowerCase();
    let count = 0;
    let hp = 0;
    let maxHp = 0;
    let pos: THREE.Vector3 | null = null;
    const scan = (c: Creature) => {
      if (c.def.id.toLowerCase() !== k) return;
      count++;
      hp += Math.max(0, c.hp);
      maxHp += c.def.hp;
      if (!pos) pos = c.pos.clone();
    };
    for (const c of this.individuals) scan(c);
    for (const c of this.flock) scan(c);
    return { count, hp, maxHp, pos };
  }

  /**
   * Apply `amount` damage to every live creature of `kind` (scripted/AoE source,
   * e.g. clearing a boss's weak-point cores). Returns how many died. Bounded so
   * a misbehaving mode can't deal runaway damage.
   */
  damageKind(kind: string, amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const dmg = Math.min(1e6, amount);
    const k = kind.toLowerCase();
    const targets = [
      ...this.individuals.filter((c) => c.def.id.toLowerCase() === k),
      ...this.flock.filter((c) => c.def.id.toLowerCase() === k),
    ];
    let kills = 0;
    for (const c of targets) {
      // Scripted/AoE source: bypass block/armour with `true` damage so a mode's
      // intended damage lands exactly as specified.
      const outcome = this.damage(c, basicInstance(dmg, { type: "true" }), c.pos.clone());
      if (outcome?.lethal) kills++;
    }
    return kills;
  }

  /** Register every live creature with the orchestrator for this frame, so the
   *  director can score them as targets/allies. Called by the Engine BEFORE
   *  update(), after director.beginFrame(). */
  collectCombatants(director: DirectorSystem): void {
    for (const c of this.individuals) {
      director.addCombatant({
        id: c.id,
        factionId: c.factionId,
        pos: c.pos,
        alive: c.dying === undefined,
        hurt: (dmg, point) => this.damage(c, dmg, point),
      });
    }
    for (const c of this.flock) {
      director.addCombatant({
        id: c.id,
        factionId: c.factionId,
        pos: c.pos,
        alive: c.dying === undefined,
        hurt: (dmg, point) => this.damage(c, dmg, point),
      });
    }
  }

  // ------------------------------------------------------------ simulation
  update(
    dt: number,
    camera: THREE.Camera,
    playerPos: THREE.Vector3 | null,
    director: DirectorSystem | null = null,
  ): void {
    this.director = director;
    if (this.count === 0) return;

    this.time += dt;
    camera.updateMatrixWorld();
    this.projScreen.multiplyMatrices(
      camera.projectionMatrix,
      this.tmpMat.copy(camera.matrixWorld).invert(),
    );
    this.frustum.setFromProjectionMatrix(this.projScreen);

    // Spatial hash of flock members for O(neighbors) boids queries.
    const grid = this.flock.length > 0 ? this.buildGrid() : null;
    // Pre-sync every flock agent's Yuka vehicle to its authoritative state BEFORE
    // any of them steer, so neighbor-based boids (separation/alignment/cohesion)
    // read consistent positions/velocities regardless of iteration order.
    if (grid) {
      for (const c of this.flock) {
        c.agent.sync(c.pos, c.vel, c.def.maxSpeed, c.def.maxForce);
      }
    }

    for (const c of this.individuals) this.simulate(c, dt, playerPos, null);
    for (const c of this.flock) this.simulate(c, dt, playerPos, grid);

    // Group alert pass: let creatures that found a foe rally their kin. Runs once
    // per frame over the (capped) individuals list and is itself rate-limited, so
    // it is cheap and bounded; see propagateAlerts.
    this.propagateAlerts(dt);

    this.renderFlock();
  }

  /**
   * Spread a "call to arms" through nearby kin. Any individual that is actively
   * engaged (aggressive + chasing a real foe) or panicking (peaceful + fleeing)
   * shouts to same-faction, same-mood allies that are still calm (idle/patrol),
   * waking them via the brain's ALERT event so a pack converges or a herd
   * stampedes before each member personally sees the threat.
   *
   * Fully bounded: a broadcaster shouts at most once per ALERT_COOLDOWN, reaches
   * only ALERT_RADIUS, and wakes at most ALERT_FANOUT kin per shout. The
   * candidate list is the already-capped individuals array, so the inner scan is
   * cheap. Woken allies inherit the broadcaster's foe (aggressive) and a short
   * ALERT_TTL window during which they steer to the last-known point; their own
   * perception then takes over (or the timer lapses and they stand down).
   */
  private propagateAlerts(dt: number): void {
    const list = this.individuals;
    if (list.length < 2) return;
    for (const b of list) {
      if (b.alertCd > 0) {
        b.alertCd = Math.max(0, b.alertCd - dt);
        continue;
      }
      if (b.dying !== undefined) continue;
      const aggressive = b.def.mood === "aggressive";
      const broadcasting =
        (aggressive && b.state === "chase" && !!b.target) ||
        (!aggressive && b.state === "flee");
      if (!broadcasting) continue;

      const woken = selectAlertTargets(
        b.pos,
        list,
        creaturePos,
        (o) =>
          o !== b &&
          o.dying === undefined &&
          o.factionId === b.factionId &&
          o.def.mood === b.def.mood &&
          (o.state === "idle" || o.state === "patrol"),
        ALERT_RADIUS,
        ALERT_FANOUT,
      );
      if (woken.length === 0) continue;

      b.alertCd = ALERT_COOLDOWN;
      // One positional shout per broadcast; the AudioSystem throttle + voice cap
      // keep a whole pack waking at once from flooding the mixer.
      this.audio?.play("alarm", { position: b.pos });
      for (const r of woken) {
        r.brain = stepCreatureBrain(r.brain, { type: "ALERT" });
        r.state = creatureState(r.brain);
        r.alertTtl = ALERT_TTL;
        if (aggressive && b.target) {
          // Inherit the foe (live ref this frame) AND a cloned last-known point so
          // the woken creature keeps closing even after the ref goes stale.
          r.target = b.target;
          r.alertPos = (r.alertPos ?? new THREE.Vector3()).copy(b.target.pos);
        }
        r.think = 0; // act on the alert next frame, not after its throttle window
        // Brief overhead "!" so the player sees this kin just got alerted. Fanout
        // caps the markers per shout; EffectsSystem caps the total concurrently.
        this.alertMarker(r);
      }
    }
  }

  /** Spawn the overhead "!" alert marker above a woken creature's head. */
  private alertMarker(c: Creature): void {
    const top = c.def.bodyHeight + c.def.bodyRadius * 2 + 0.35;
    this.tmpA.copy(c.pos);
    this.tmpA.y += top;
    this.effects.spawn("alert", { position: this.tmpA.clone(), color: c.def.fleeColor });
  }

  private buildGrid(): Map<number, Creature[]> {
    const grid = this.grid;
    grid.clear();
    const cell = FLOCK_CELL;
    let used = 0;
    for (const c of this.flock) {
      const key = cellHash(
        Math.floor(c.pos.x / cell),
        Math.floor(c.pos.y / cell),
        Math.floor(c.pos.z / cell),
      );
      let bucket = grid.get(key);
      if (!bucket) {
        // Reuse a pooled array (cleared) for this distinct cell; the pool grows
        // to the max number of occupied cells ever seen, bounded by flock size.
        bucket = this.gridPool[used] ?? (this.gridPool[used] = []);
        bucket.length = 0;
        used++;
        grid.set(key, bucket);
      }
      bucket.push(c);
    }
    return grid;
  }

  private simulate(
    c: Creature,
    dt: number,
    playerPos: THREE.Vector3 | null,
    grid: Map<number, Creature[]> | null,
  ): void {
    const def = c.def;

    // Dying individuals freeze in place and play out their death clip, then go.
    if (c.dying !== undefined) {
      c.dying -= dt;
      this.syncModel(c);
      if (c.dying <= 0) this.removeIndividual(c);
      return;
    }

    // An ally's alert decays every frame (not just on think ticks) so a woken
    // creature stands down on schedule even while throttled.
    if (c.alertTtl > 0) c.alertTtl = Math.max(0, c.alertTtl - dt);
    // Self-sourced sight memory decays every frame too (even while throttled) so
    // a pursuer abandons a stale last-known point on schedule.
    decaySightMemory(c.memory, dt);

    const distToPlayer = playerPos ? c.pos.distanceTo(playerPos) : Infinity;
    const throttled = distToPlayer > THROTTLE_DIST || !this.frustum.containsPoint(c.pos);

    c.think -= 1;
    const thinking = c.think <= 0;
    if (thinking) {
      c.think = throttled ? 8 : 1;
      this.decideState(c, playerPos, distToPlayer);
      // Throttled agents reuse their last heading; only active ones re-steer.
      if (!throttled || c.state === "chase" || c.state === "flee") {
        this.steer(c, dt, playerPos, grid);
      }
    } else if (!throttled) {
      this.steer(c, dt, playerPos, grid);
    }

    // Integrate velocity, clamped to max speed.
    clampLength(c.vel, def.maxSpeed);
    this.tmpA.copy(c.vel).multiplyScalar(dt);
    this.move(c, this.tmpA);

    // Contact damage to the player (aggressive creatures only).
    if (
      playerPos &&
      def.mood === "aggressive" &&
      def.touchDamage > 0 &&
      distToPlayer < def.bodyRadius + 1.0
    ) {
      this.pendingPlayerDamage += def.touchDamage * dt;
      // Swing an attack clip in range (if free and the model has one).
      if (c.anim && c.anim.has("attack") && (c.animLock ?? 0) <= 0) {
        const d = c.anim.play("attack", { loop: false, fade: 0.12 });
        c.animState = "attack";
        c.animLock = d > 0 ? d * 0.9 : 0.4;
      }
    }

    // Strike a director-assigned NON-player target (creature-vs-creature, vs
    // villagers/allies). The player keeps the continuous contact path above; this
    // brokered path is faction-gated friendly fire and feeds retaliation threat.
    if (c.atkCd > 0) c.atkCd -= dt;
    const foe = c.target;
    if (foe && !foe.isPlayer && c.attack && c.atkCd <= 0 && this.director) {
      if (c.pos.distanceTo(foe.pos) <= c.attack.range) this.executeAttack(c, foe);
    }

    this.applyTransform(c, dt);
  }

  /** Deliver one swing/shot of `c`'s AttackProfile at `foe` through the director
   *  broker (which enforces hostility + applies the hit). Plays the attack clip
   *  and spawns the swing + impact effects. No-op if the broker reports no hit. */
  private executeAttack(c: Creature, foe: TargetRef): void {
    const profile = c.attack;
    if (!profile || !this.director) return;
    c.atkCd = profile.cooldown;
    if (c.anim && c.anim.has("attack") && (c.animLock ?? 0) <= 0) {
      const d = c.anim.play("attack", { loop: false, fade: 0.12 });
      c.animState = "attack";
      c.animLock = d > 0 ? d * 0.9 : 0.4;
    }
    const at = foe.pos.clone();
    at.y += 0.8; // aim at chest height for readable impacts
    if (profile.kind === "ranged") {
      this.effects.spawn(profile.swingEffect ?? "muzzle", { position: c.pos.clone() });
      this.effects.spawn("tracer", { from: c.pos.clone(), to: at.clone(), color: c.def.color });
    } else {
      this.effects.spawn(profile.swingEffect ?? "swing", { position: c.pos.clone() });
    }
    const dmg = attackInstance(profile, c.stats, this.rng);
    const out = this.director.damage(c.id, c.factionId, foe.id, dmg, at);
    if (out) {
      this.effects.spawn(profile.impactEffect ?? "hit", { position: at.clone(), color: c.def.color });
    }
  }

  private decideState(c: Creature, playerPos: THREE.Vector3 | null, dist: number): void {
    const def = c.def;
    // Gather the perception inputs the brain transitions on. This is the SAME
    // information decideState always computed (a director/player candidate for
    // aggressive minds, player-in-sight for peaceful ones, the idle<->patrol
    // toggle roll) — now additionally gated through line-of-sight "recognition"
    // so a foe is only acquired/feared when actually visible (or in contact),
    // instead of straight through solid walls.
    let hasTarget = false;
    let inSight = false;
    if (def.mood === "aggressive") {
      // Faction/threat-driven targeting via the orchestrator. Without a director
      // (solo runs) fall back to the legacy player-only chase so behavior holds.
      const candidate: TargetRef | null = this.director
        ? this.director.acquireTarget({
            id: c.id,
            factionId: c.factionId,
            pos: c.pos,
            sight: def.sight,
          })
        : playerPos && dist < def.sight
          ? { id: PLAYER_ID, pos: playerPos, factionId: FACTION.PLAYER, isPlayer: true }
          : null;
      // A fresh candidate needs LOS; the current foe is kept through brief cover;
      // a point-blank foe is always seen.
      c.target = recognize(this.world, c.pos, candidate, c.target?.id ?? null);
      if (c.target) {
        // A real, recognized foe supersedes any inherited alert.
        hasTarget = true;
        c.alertTtl = 0;
        // Refresh "last-seen" memory ONLY on a true sighting. recognize() keeps
        // an ID-tracked foe through brief cover, so gating on canSee (strict
        // contact-or-LOS) stops an occluded foe from refreshing the remembered
        // point — memory then holds the last spot we genuinely SAW it, and the
        // creature investigates there once it slips fully out of sight.
        if (canSee(this.world, c.pos, c.target.pos)) {
          noteSighting(c.memory, c.target.pos, MEMORY_TTL);
        }
      } else if (c.alertTtl > 0) {
        // No foe of our own yet, but a packmate's call is still live — keep
        // chasing toward the last-known point until it lapses or we acquire one.
        hasTarget = true;
      } else if (searchPoint(c.memory)) {
        // Foe out of sight, no packmate call — but we still remember where it
        // was. Stay engaged and investigate that spot until the memory lapses
        // (then SENSE with hasTarget=false drops us back to patrol: we give up).
        hasTarget = true;
      }
    } else {
      // Peaceful creatures stay player-skittish: flee on sight, else wander.
      // Run the same recognition gate so they don't bolt from a player hidden
      // behind a wall (peaceful minds keep no sticky target, so currentId=null).
      c.target = null;
      if (playerPos && dist < def.sight) {
        const seen = recognize(
          this.world,
          c.pos,
          { id: PLAYER_ID, pos: playerPos, factionId: FACTION.PLAYER, isPlayer: true },
          null,
        );
        inSight = !!seen;
      }
      // A herd-mate's panic keeps this creature bolting through its alert window
      // even if it can't currently see the player itself.
      if (!inSight && c.alertTtl > 0) inSight = true;
    }

    // Advance the FSM and mirror its state back. Re-roll the wander heading
    // whenever the resolved state is patrol — this reproduces every wander-reset
    // side-effect of the old branch logic (chase/flee -> patrol, idle->patrol
    // toggle, and a patrol tick that stays patrol).
    c.brain = stepCreatureBrain(c.brain, { type: "SENSE", hasTarget, inSight, roll: this.rng() });
    c.state = creatureState(c.brain);
    if (c.state === "patrol") c.wander = randomHeading(this.rng);
  }

  private steer(
    c: Creature,
    _dt: number,
    playerPos: THREE.Vector3 | null,
    grid: Map<number, Creature[]> | null,
  ): void {
    const def = c.def;
    const steer = this.tmpSteer.set(0, 0, 0);

    // Keep the agent's Yuka vehicle aligned with our authoritative state, then
    // ask it for a combined steering force. The engine remains fully in charge of
    // integration, caps, altitude bands and voxel collision below — Yuka only
    // produces the force vector.
    c.agent.sync(c.pos, c.vel, def.maxSpeed, def.maxForce);
    const req: SteerRequest = {};
    const weights: NonNullable<SteerRequest["weights"]> = {};

    const alertAim = c.alertTtl > 0 ? c.alertPos : null;
    const searchAim = searchPoint(c.memory); // our own last-seen spot while live
    if (c.state === "chase" && (c.target || alertAim || searchAim || playerPos)) {
      // Chase the director-chosen foe (its pos is a live reference); when woken by
      // a packmate but with no foe of our own yet, close on the shared last-known
      // point; else investigate our own remembered last-seen spot; fall back to
      // the player when running solo.
      req.seek = this.aimPoint(c, c.target?.pos ?? alertAim ?? searchAim ?? playerPos!);
    } else if (c.state === "flee" && playerPos) {
      req.flee = this.aimPoint(c, playerPos);
      weights.flee = 1.2; // flee a touch faster than walk, as before
    } else if (c.state === "idle") {
      // ease to a near stop (a brake, not a Reynolds behavior)
      steer.add(this.tmpA.copy(c.vel).multiplyScalar(-1.5));
    } else {
      // patrol: smooth random-walk drift
      req.wander = true;
    }

    // Flocking for swarm creatures: populate Yuka neighbors from the spatial
    // hash, then enable the three boids behaviors with the original weights.
    if (def.flock && grid && c.state !== "idle") {
      if (this.gatherFlockNeighbors(c, grid)) {
        req.flock = true;
        weights.separation = def.maxForce * 1.4;
        weights.alignment = 0.6;
        weights.cohesion = 0.5;
      }
    }

    if (req.seek || req.flee || req.wander || req.flock) {
      req.weights = weights;
      steer.add(c.agent.force(req, _dt));
    }

    // Flyers hold an altitude band above the terrain.
    if (def.fly) {
      const top = this.world.columnTop(Math.floor(c.pos.x), Math.floor(c.pos.z), COLUMN_SCAN);
      const targetY = Math.max(2, top + 1) + 6;
      steer.y += (targetY - c.pos.y) * 1.5 - c.vel.y;
    } else if (def.aquatic) {
      // Aquatic life holds a depth band between the seabed and just under the
      // waterline, easing toward mid-water so it drifts up and down but never
      // beaches or breaches the surface.
      const seabed = this.world.surfaceTop(Math.floor(c.pos.x), Math.floor(c.pos.z), COLUMN_SCAN);
      const lo = Math.max(0, seabed + 1);
      const hi = TERRAIN.sea - 0.3;
      const mid = lo >= hi ? lo : (lo + hi) * 0.5;
      steer.y += (mid - c.pos.y) * 0.8 - c.vel.y * 0.5;
    }

    clampLength(steer, def.maxForce);
    c.vel.addScaledVector(steer, _dt);
    if (!def.fly && !def.aquatic) c.vel.y = 0;
  }

  /** The point a steering behavior should aim at. Walkers/grounded creatures
   *  flatten the target to their own height so the horizontal seek/flee force
   *  isn't diluted by a vertical component (the altitude/depth bands and the
   *  y-zeroing below own vertical motion); fliers/aquatic life aim in full 3D. */
  private aimPoint(c: Creature, target: THREE.Vector3): THREE.Vector3 {
    if (c.def.fly || c.def.aquatic) return this.tmpA.copy(target);
    return this.tmpA.set(target.x, c.pos.y, target.z);
  }

  /** Populate `c.agent`'s boids neighbor list from the flock spatial hash (the
   *  same 3×3×3 cell walk + perception-radius cutoff as before), streaming each
   *  in-range neighbor's pre-synced Yuka vehicle straight in. Returns true when
   *  at least one neighbor was found (so the caller enables the boids behaviors).
   *  Neighbor vehicles were synced to their authoritative pos/vel in update(). */
  private gatherFlockNeighbors(c: Creature, grid: Map<number, Creature[]>): boolean {
    c.agent.beginNeighbors();
    const cell = FLOCK_CELL;
    const bx = Math.floor(c.pos.x / cell);
    const by = Math.floor(c.pos.y / cell);
    const bz = Math.floor(c.pos.z / cell);
    const perceptSq = (cell * 1.5) * (cell * 1.5);

    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(cellHash(bx + dx, by + dy, bz + dz));
          if (!bucket) continue;
          for (const o of bucket) {
            if (o === c) continue;
            const d2 = c.pos.distanceToSquared(o.pos);
            if (d2 > perceptSq || d2 < 1e-5) continue;
            c.agent.addNeighbor(o.agent);
          }
        }

    return c.agent.neighborCount() > 0;
  }

  /** Move by `delta`, resolving voxel collision per-axis and snapping to ground. */
  private move(c: Creature, delta: THREE.Vector3): void {
    const def = c.def;
    const p = c.pos;
    const midY = def.fly || def.aquatic ? Math.floor(p.y) : Math.floor(p.y + def.bodyHeight * 0.5);
    // Aquatic life is confined to the water body: a non-wet (land/shore) column
    // is a wall, so fish turn back instead of swimming up onto the beach.
    // Walkers, however, must respect terrain *height*: a column is only a wall
    // when its ground sits more than STEP_UP blocks above the creature's feet —
    // anything shorter is a step it climbs (the ground-snap below lifts it up),
    // so creatures no longer bounce off every single-block ledge.
    const blocked = (x: number, z: number): boolean => {
      if (def.aquatic) {
        return this.solidAt(x, midY, z) || !this.world.isWet(Math.floor(x), Math.floor(z));
      }
      if (def.fly) return this.solidAt(x, midY, z);
      // Land walkers treat water and bottomless columns as walls — otherwise a
      // wandering animal strolls straight off the shore and "walks on nothing"
      // over the ocean (the water column's ground is the seabed, far below, so
      // the old height-only check never blocked it).
      const cx = Math.floor(x);
      const cz = Math.floor(z);
      if (this.world.isWet(cx, cz)) return true;
      const top = this.world.surfaceTop(cx, cz, COLUMN_SCAN);
      if (top < 0) return true; // void — no ground to stand on
      const targetGround = top + 1;
      if (targetGround - p.y > STEP_UP) return true; // too high to climb
      return p.y - targetGround > MAX_DROP; // cliff — turn back, don't plummet
    };

    p.x += delta.x;
    if (blocked(p.x, p.z)) {
      p.x -= delta.x;
      c.vel.x *= -0.4;
    }
    p.z += delta.z;
    if (blocked(p.x, p.z)) {
      p.z -= delta.z;
      c.vel.z *= -0.4;
    }

    if (def.aquatic) {
      // Free vertical movement, clamped into the water column (seabed → surface).
      p.y += delta.y;
      const seabed = this.world.surfaceTop(Math.floor(p.x), Math.floor(p.z), COLUMN_SCAN);
      const lo = Math.max(0, seabed + 1);
      const hi = TERRAIN.sea - 0.2;
      if (this.solidAt(p.x, Math.floor(p.y), p.z)) {
        p.y -= delta.y;
        c.vel.y *= -0.4;
      }
      p.y = clamp(p.y, lo, Math.max(lo, hi));
    } else if (def.fly) {
      p.y += delta.y;
      if (this.solidAt(p.x, Math.floor(p.y), p.z)) {
        p.y -= delta.y;
        c.vel.y = Math.abs(c.vel.y) * 0.5; // bounce upward off terrain
      }
    } else {
      // Walkers stick to the dry ground beneath them (skipping water) so they
      // never end up perched on the sea/river surface.
      const top = this.world.surfaceTop(Math.floor(p.x), Math.floor(p.z), COLUMN_SCAN);
      p.y = Math.max(0, top + 1);
    }

    // Stay inside the simulated world bounds.
    p.x = clamp(p.x, -BOUND_XZ, BOUND_XZ);
    p.z = clamp(p.z, -BOUND_XZ, BOUND_XZ);
    p.y = clamp(p.y, 0, BOUND_Y);

    // Turn around at the edge so agents don't pile up on the boundary.
    if (Math.abs(p.x) >= BOUND_XZ) c.vel.x *= -1;
    if (Math.abs(p.z) >= BOUND_XZ) c.vel.z *= -1;
  }

  private solidAt(x: number, y: number, z: number): boolean {
    return this.world.isSolid(Math.floor(x), y, Math.floor(z));
  }

  // ------------------------------------------------------------ rendering
  private applyTransform(c: Creature, dt: number): void {
    if (c.def.flock) return; // flock written in renderFlock
    const mesh = c.mesh;
    if (!mesh) return;
    const def = c.def;
    // The capsule geometry is centered on its own origin; lift it so the feet
    // sit at the creature's position, then face it along its heading. Aquatic
    // life is positioned by its body CENTER (mid-water), so it takes no lift.
    const yOff = def.aquatic ? 0 : def.bodyHeight * 0.5 + def.bodyRadius;
    mesh.position.set(c.pos.x, c.pos.y + yOff, c.pos.z);
    // Directional hit reaction: while faceLock runs, face the attacker instead
    // of the (knockback-contaminated) velocity heading.
    if (c.faceLock !== undefined && c.faceLock > 0) {
      c.faceLock -= dt;
      mesh.rotation.y = c.faceYaw ?? mesh.rotation.y;
    } else if (c.vel.lengthSq() > 1e-4) {
      mesh.rotation.y = Math.atan2(c.vel.x, c.vel.z);
    }
    const hurt = c.state === "flee" || c.hp < c.def.hp;
    (mesh.material as THREE.MeshStandardMaterial).color.set(hurt ? c.def.fleeColor : c.def.color);

    // Advance one-shot lock, drive the locomotion state, then place the model.
    if (c.animLock !== undefined && c.animLock > 0) {
      c.animLock -= dt;
      if (c.animLock <= 0) c.animLock = 0;
    }
    this.driveLocomotion(c);
    this.syncModel(c);
  }

  /** Swap a bucket's placeholder geometry for its merged model mesh once loaded. */
  private ensureBucketGeo(b: FlockBucket): void {
    if (b.geoReady) return;
    const merged = this.models.buildMergedGeometry(b.url);
    if (!merged) return;
    const old = b.mesh.geometry;
    if (b.flap) {
      // Flap buckets own a trimmed (feet-removed) CLONE so the wing shader can
      // displace it without touching the shared merged geometry cache.
      b.mesh.geometry = this.buildBirdGeometry(merged, b.hideFeetBelow);
      old.dispose();
      b.geoBorrowed = false;
    } else {
      b.mesh.geometry = merged;
      old.dispose();
      b.geoBorrowed = true;
    }
    b.geoReady = true;
  }

  /** Place a creature's skinned model at its feet and reveal it once ready. */
  private syncModel(c: Creature): void {
    const anim = c.anim;
    if (!anim) return;
    // Models are fitted feet-at-origin; aquatic creatures are tracked by their
    // body center, so drop the model half a body so it centers on mid-water.
    const yOff = c.def.aquatic ? -(c.def.bodyHeight * 0.5 + c.def.bodyRadius) : 0;
    anim.group.position.set(c.pos.x, c.pos.y + yOff, c.pos.z);
    if (c.faceLock !== undefined && c.faceLock > 0) {
      anim.group.rotation.y = c.faceYaw ?? anim.group.rotation.y;
    } else if (c.vel.lengthSq() > 1e-4) {
      anim.group.rotation.y = Math.atan2(c.vel.x, c.vel.z);
    }
    // Hide the capsule proxy's material once the model has loaded (the mesh
    // stays in the scene so Mesh.raycast — which ignores material.visible —
    // can still register hits). If the model never loads, the capsule shows.
    if (!c.proxyHidden && anim.ready && c.mesh) {
      (c.mesh.material as THREE.MeshStandardMaterial).visible = false;
      c.proxyHidden = true;
    }
    // Upgrade the crude capsule/box hit-proxy to a tight convex hull derived
    // from the model's actual silhouette, once that model's merged geometry is
    // available. The cached hull is unit-height and recentred on its own body
    // centre, so a uniform scale by the fitted model height lines it up with the
    // visible model (the mesh is already placed at the body centre in
    // applyTransform). Retried each frame until the merged geometry resolves;
    // a degenerate model keeps the capsule fallback. Aquatic bodies keep their
    // box (tracked by centre with their own offset).
    if (!c.hulled && anim.ready && c.mesh && c.def.model && !c.def.aquatic) {
      const hull = this.colliders.hull(c.def.model.url);
      if (hull) {
        const scaled = hull.clone();
        const fit = c.def.bodyHeight + c.def.bodyRadius * 2;
        scaled.scale(fit, fit, fit);
        const old = c.mesh.geometry;
        c.mesh.geometry = scaled; // per-entity clone — freed when the creature is removed
        old.dispose();
        c.hulled = true;
      }
    }
    // Secondary arm/weapon hit-proxies tracking the live animated limbs, so a
    // shot landing on a swung arm registers (no phantom hitbox when tucked).
    // Built once the model is ready; not maintained while dying (the dying
    // guard in damage() already blocks re-hits).
    if (anim.ready && c.dying === undefined) {
      if (!c.limbs) c.limbs = new LimbHitProxies(this.group, anim);
      c.limbs.ensure();
      c.limbs.update();
    }
  }

  /** Pick idle/walk/run from velocity unless a one-shot clip is holding. */
  private driveLocomotion(c: Creature): void {
    if (!c.anim || c.dying !== undefined) return;
    if (c.animLock !== undefined && c.animLock > 0) return; // attack/hit playing
    const speed = c.vel.length();
    const runAt = c.def.maxSpeed * 0.6;
    const walkAt = 0.4;
    let next: AnimState = speed > runAt ? "run" : speed > walkAt ? "walk" : "idle";
    // Collapse to the nearest pose the rig actually has: many model packs ship
    // walk-but-no-run (rhino/croc/dino/karate boss) or idle-only (golem/owl/mini
    // dragon). Without this, play() of an absent state is a silent no-op that
    // leaves the model frozen on its PREVIOUS clip — e.g. a creature that
    // accelerates straight from idle past runAt keeps playing idle while it
    // sprints. Stepping run->walk->idle to the first available clip keeps the
    // motion legible. (One-clip rigs intentionally map idle==walk==run, so this
    // never strands them.)
    if (next === "run" && !c.anim.has("run")) next = "walk";
    if (next === "walk" && !c.anim.has("walk")) next = "idle";
    if (next !== c.animState) {
      c.anim.play(next, { fade: 0.18 });
      c.animState = next;
    }
  }

  private renderFlock(): void {
    // Partition the flock into its per-model buckets for this frame, preserving
    // a stable instanceId → creature mapping (`order`) per bucket for raycasts.
    for (const b of this.buckets.values()) b.order.length = 0;
    for (const c of this.flock) {
      const url = this.flockUrlFor(c.def);
      if (!url) continue;
      this.bucketFor(url, c.def.model).order.push(c);
    }

    for (const b of this.buckets.values()) {
      this.ensureBucketGeo(b);
      if (b.flapUniforms) b.flapUniforms.uTime.value = this.time;
      const mesh = b.mesh;
      let i = 0;
      for (const c of b.order) {
        this.orient(c, this.tmpQuat);
        // Procedural wing-beat: a sine drives a bank (roll about the heading), a
        // vertical bob and a subtle wing-spread squash so the instanced flock
        // reads as flapping/flying. Each member has its own phase + rate so the
        // swarm shimmers instead of pulsing in unison.
        const flap = Math.sin(this.time * FLAP_SPEED * c.flapRate + c.phase);
        this.tmpQuat2.setFromAxisAngle(FORWARD, flap * FLAP_ROLL);
        this.tmpQuat.multiply(this.tmpQuat2);
        // Merged/placeholder geo is unit-height with feet at y=0, so scale to the
        // body size (squashed/stretched by the beat) and place the origin at the
        // creature's feet, bobbed up and down with the wing-beat.
        const s = c.def.bodyHeight + c.def.bodyRadius * 2;
        this.tmpScale.set(s * (1 + flap * WING_SPREAD), s * (1 - flap * WING_SPREAD * 0.5), s);
        this.tmpA.copy(c.pos);
        this.tmpA.y += flap * FLAP_BOB;
        this.tmpMat.compose(this.tmpA, this.tmpQuat, this.tmpScale);
        mesh.setMatrixAt(i, this.tmpMat);
        const hurt = c.state === "flee" || c.hp < c.def.hp;
        this.tmpColor.set(hurt ? c.def.fleeColor : c.def.color);
        mesh.setColorAt(i, this.tmpColor);
        i++;
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private orient(c: Creature, q: THREE.Quaternion): void {
    if (c.vel.lengthSq() < 1e-4) {
      q.identity();
      return;
    }
    this.tmpA.copy(c.vel).normalize();
    q.setFromUnitVectors(FORWARD, this.tmpA);
    // keep wings roughly level
    this.tmpB.copy(UP);
  }

  // ------------------------------------------------------------ lifecycle
  clear(): void {
    for (const c of this.individuals) {
      if (c.mesh) {
        this.group.remove(c.mesh);
        c.mesh.geometry.dispose();
        (c.mesh.material as THREE.Material).dispose();
      }
      c.limbs?.dispose();
      if (c.anim) this.animation?.remove(c.anim);
    }
    this.individuals = [];
    this.flock = [];
    // Buckets are reused across mode swaps (cheap merged-geo reuse); just blank
    // their instance counts + order maps.
    for (const b of this.buckets.values()) {
      b.mesh.count = 0;
      b.order.length = 0;
    }
    this.pendingPlayerDamage = 0;
    this.deaths = [];
  }

  dispose(): void {
    this.clear();
    for (const b of this.buckets.values()) {
      if (!b.geoReady) {
        // Placeholder geometry was never swapped out — free it.
        b.geo.dispose();
      } else if (!b.geoBorrowed) {
        // Flap buckets own their trimmed clone (current mesh geometry) — free it.
        // (Borrowed merged geometry belongs to EntityModels; leave it alone.)
        b.mesh.geometry.dispose();
      }
      b.mat.dispose();
      b.mesh.dispose();
      this.group.remove(b.mesh);
    }
    this.buckets.clear();
    this.colliders.dispose();
  }
}

// --------------------------------------------------------------- helpers
/**
 * Hit-proxy geometry for a solo creature, centered on its own origin (the body
 * center). Humanoids get a vertical capsule; a def that declares a footprint
 * (`bodyWidth`/`bodyLength`) gets a box of width × height × length so long/wide
 * non-humanoids register hits across their whole visible body. Height is the
 * usual `bodyHeight + bodyRadius*2` (matching the fitted model), and each
 * footprint dimension defaults to the capsule diameter (`bodyRadius * 2`).
 */
function makeProxyGeometry(def: CreatureDef): THREE.BufferGeometry {
  if (def.bodyWidth === undefined && def.bodyLength === undefined) {
    return new THREE.CapsuleGeometry(def.bodyRadius, def.bodyHeight, 4, 8);
  }
  const diameter = def.bodyRadius * 2;
  const width = def.bodyWidth ?? diameter;
  const length = def.bodyLength ?? diameter;
  const height = def.bodyHeight + diameter;
  return new THREE.BoxGeometry(width, height, length);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function clampLength(v: THREE.Vector3, max: number): void {
  const l2 = v.lengthSq();
  if (l2 > max * max) v.multiplyScalar(max / Math.sqrt(l2));
}

function randomHeading(rng: () => number): THREE.Vector3 {
  const a = rng() * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
}

/** Position accessor for the alert-propagation helper (stable module-level fn so
 *  the per-frame pass allocates no closure for it). */
function creaturePos(c: Creature): THREE.Vector3 {
  return c.pos;
}

// Pack integer cell coordinates into a single numeric key (no per-frame string
// allocation). The offset/span comfortably cover the world bound — coords land
// well inside ±1024 cells — and the product stays within Number's safe range.
const CELL_OFFSET = 1024;
const CELL_SPAN = 2048;
function cellHash(cx: number, cy: number, cz: number): number {
  return ((cx + CELL_OFFSET) * CELL_SPAN + (cy + CELL_OFFSET)) * CELL_SPAN + (cz + CELL_OFFSET);
}
