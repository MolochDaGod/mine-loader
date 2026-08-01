import * as THREE from "three";
import { ChunkWorld } from "../core/ChunkWorld";
import { BOUND_XZ, BOUND_Y } from "../core/constants";
import { mulberry32 } from "../generators/GeneratorRegistry";
import {
  type AnimatedCharacter,
  type AnimationSystem,
} from "../animation/AnimationSystem";
import {
  NpcRegistry,
  personaOf,
  type NpcDef,
  type NpcPersona,
} from "./NpcRegistry";
import { NavPathfinder } from "../nav/NavPathfinder";
import { STEP_UP, STEP_DOWN } from "../nav/NavField";
import {
  spawnNpcBrain,
  stepNpcBrain,
  npcState,
  type NpcBrain,
  type NpcEvent,
} from "../ai/NpcBrain";
import { SteeringAgent } from "../ai/steering";
import { selectAlertTargets } from "../ai/alert";
import { EffectsSystem } from "../effects/EffectsSystem";
import { type AudioSystem } from "../audio/AudioSystem";
import { FACTION, type FactionId } from "../director/Factions";
import { type DirectorSystem, type TargetRef } from "../director/DirectorSystem";
import { attackInstance, type AttackProfile } from "../combat/AttackProfile";
import {
  type CombatStats,
  type DamageInstance,
  type DamageOutcome,
  defaultCombatStats,
  resolveDamage,
} from "../combat/stats";

// ---------------------------------------------------------------------------
// NPC system — placeable, talkable characters that live in the world.
// ---------------------------------------------------------------------------
// Parallels the CreatureSystem (deterministic wander on top of voxel collision
// and ground-snapping) but adds a persona and a "talking" state instead of
// combat/flocking. There is no LLM in this loop: NPCs simply roam near their
// spawn point until the player engages them, at which point they pause and turn
// to face the player. The conversation itself is driven by the server endpoint;
// this system only anchors the character in the world.
//
// Like the other subsystems it is data-driven via the NpcRegistry and composed
// by the Engine — it never reaches back into Engine.ts or the mesher.
// ---------------------------------------------------------------------------

export type NpcState = "idle" | "wander" | "work" | "flee" | "engage" | "talking";

const MAX_NPCS = 24;
// Match the creature system: scan the full buildable height so the surfaceTop
// fallback grounds correctly on tall terrain instead of a stale 56-block cap
// (the NavField primary path already scans to 96).
const COLUMN_SCAN = BOUND_Y;
const WANDER_RADIUS = 7; // how far an NPC drifts from its spawn anchor
const MAX_SPEED = 1.8;
const FLEE_SPEED = 3.0; // panicked villagers sprint away from raids
const MAX_FORCE = 6;
const WAYPOINT_REACH = 0.7; // XZ distance at which a waypoint counts as reached
const STUCK_LIMIT = 1.2; // seconds of no progress before abandoning a path
const NPC_HP = 120; // townsfolk are sturdier than wildlife so raids read as a threat
const DEATH_HOLD = 2.4; // max seconds a death clip plays before the NPC is removed
// How far an NPC perceives a raid. Guards have keener watch and engage; ordinary
// townsfolk notice a little later and flee. Both feed the same director query.
const ALARM_RADIUS = 9; // ordinary villager panic range
const GUARD_SIGHT = 16; // watch captains spot threats from farther off

// Village alarm propagation: an NPC that personally perceives a raid calls out so
// nearby kin react too — guards rally toward the last-known point, townsfolk
// scatter from it — even before the threat enters their own (smaller) sight. It
// reuses the existing ENGAGE/FLEE brain events; only the spread is new. Bounded
// by a per-NPC broadcast COOLDOWN, a RADIUS, and a FAN-OUT cap so one shout can
// never alarm an unbounded crowd. A woken NPC follows the last-known point for
// NPC_ALERT_TTL seconds, after which its own perception (or calm) takes over.
export const NPC_ALERT_RADIUS = 12; // how far a shout carries (XZ voxels)
export const NPC_ALERT_FANOUT = 5; // max kin one broadcast may alarm
const NPC_ALERT_COOLDOWN = 2.0; // seconds before an NPC may shout again
const NPC_ALERT_TTL = 5.0; // seconds a woken NPC reacts to the last-known point
const WORK_RADIUS = 4; // how far a "work" station sits from the home anchor
const MAX_FOLLOWERS = 3; // follower-slot cap (Grudge-style recruit cap)
const FOLLOW_STOP = 2.6; // how close a companion trails the player before holding
// Default melee profile for a recruited companion that has none of its own.
const ALLY_ATTACK: AttackProfile = {
  kind: "melee",
  range: 1.8,
  damage: 22,
  cooldown: 1.0,
  swingEffect: "swing",
  impactEffect: "hit",
};
// Default melee profile handed to a guard NPC that declares no explicit attack.
const GUARD_ATTACK: AttackProfile = {
  kind: "melee",
  range: 1.8, // body radius (~0.34) plus a short reach
  damage: 24,
  cooldown: 1.0,
  swingEffect: "swing",
  impactEffect: "hit",
};

/** A live NPC. `pos` is the feet position (walkers stick to the surface). */
interface Npc {
  uid: number;
  def: NpcDef;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  state: NpcState;
  /** Behavior FSM (XState) — the single source of truth for `state`; `state`
   *  mirrors `npcState(brain)` so all existing readers keep working. Every former
   *  `n.state = "..."` assignment now sends a named event through this machine. */
  brain: NpcBrain;
  /** Yuka steering force producer (seek/flee). The system keeps NavField pathing,
   *  voxel move() + ground-snap, caps, and the bespoke wander/brake forces. */
  agent: SteeringAgent;
  wander: THREE.Vector3;
  think: number;
  home: THREE.Vector3;
  /** A nearby walkable "work" station the NPC periodically visits + lingers at. */
  work: THREE.Vector3;
  /** Current path waypoints (world XZ centres) and cursor into them. */
  path: THREE.Vector3[];
  pathIdx: number;
  /** Seconds since the NPC last made progress toward its waypoint. */
  stuck: number;
  /** Last XZ distance to the active waypoint (to detect progress). */
  lastDist: number;
  group: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  tag: THREE.Sprite;
  /** Animated GLB character, when the def declares a model. */
  anim?: AnimatedCharacter;
  /** True once the model is ready and the capsule fallback has been hidden. */
  modelShown?: boolean;
  /** Locomotion clip currently playing on the animated model. */
  animState?: "idle" | "walk";
  /** Allegiance for the DirectorSystem (defaults to VILLAGE). */
  factionId: FactionId;
  /** Full combat sheet so brokered hits resolve like any other combatant. */
  stats: CombatStats;
  /** Guards engage raids; everyone else flees. */
  guard: boolean;
  /** Recruited companion: trails the player (instead of home) and fights for them. */
  ally: boolean;
  /** How a guard strikes (null for non-combatant townsfolk). */
  attack: AttackProfile | null;
  /** Seconds until the next attack is allowed. */
  atkCd: number;
  /** Seconds a one-shot clip (attack/hit) owns the model before locomotion resumes. */
  animLock: number;
  /** True while a raid threat is in range (so the routine path is dropped once). */
  alarmed: boolean;
  /** Seconds until this NPC may broadcast another village alarm. */
  alertCd: number;
  /** Seconds left reacting to a packmate's alarm before standing down (0 = not
   *  alerted). Drives the rally/scatter toward/from the shared last-known point
   *  until the NPC perceives the threat itself or the window lapses. */
  alertTtl: number;
  /** Last-known threat point handed over by a neighbour's alarm (cloned, not a
   *  live ref) — used while `alertTtl > 0`. */
  alertPos?: THREE.Vector3;
  /** Seconds left in a death animation before removal (undefined = alive). */
  dying?: number;
  /** True once disposed and dropped from the list (skipped by the update loop). */
  dead?: boolean;
}

/** What `nearest()` reports about the closest interactable NPC. */
export interface NpcContact {
  uid: number;
  persona: NpcPersona;
  distance: number;
}

const BODY_HEIGHT = 1.1;
const BODY_RADIUS = 0.34;

export class NpcSystem {
  readonly group = new THREE.Group();
  private npcs: Npc[] = [];
  private nextUid = 1;
  private rng = mulberry32(0x5eed);

  private readonly tmpA = new THREE.Vector3();
  private readonly tmpSteer = new THREE.Vector3();
  private readonly tmpAim = new THREE.Vector3();
  /** Set each frame by update() so death handlers can clear threat tables. */
  private director: DirectorSystem | null = null;

  constructor(
    scene: THREE.Scene,
    private world: ChunkWorld,
    private registry: NpcRegistry,
    private nav: NavPathfinder,
    private effects: EffectsSystem,
    private animation?: AnimationSystem,
    private audio?: AudioSystem,
  ) {
    this.group.name = "npcs";
    scene.add(this.group);
  }

  get count(): number {
    return this.npcs.length;
  }

  // ------------------------------------------------------------ spawning
  /** Spawn one NPC of `defId` near (x,z); y is resolved to the surface.
   *  Returns its runtime uid, or null if it could not be placed. */
  spawn(defId: string, x: number, z: number): number | null {
    const def = this.registry.get(defId);
    if (!def) return null;
    if (this.npcs.length >= MAX_NPCS) return null;

    let cx = clamp(Math.round(x), -BOUND_XZ, BOUND_XZ);
    let cz = clamp(Math.round(z), -BOUND_XZ, BOUND_XZ);
    // Townsfolk always stand on dry land, never on the water surface. Relocate
    // to the nearest dry column; if there is no dry land nearby, don't place
    // them at all ("on land or gone").
    const dry = this.world.nearestDry(cx, cz, 12);
    cx = clamp(dry.x, -BOUND_XZ, BOUND_XZ);
    cz = clamp(dry.z, -BOUND_XZ, BOUND_XZ);
    // Prefer the nav layer's ground answer: it resolves to the LOWEST walkable
    // surface, so an anchor inside a building lands on the shop floor instead
    // of the roof (surfaceTop = highest solid). Fall back to the raw surface
    // for columns the nav layer can't answer (e.g. water-adjacent edges).
    const navG = this.nav.groundY(cx, cz);
    const top = this.world.surfaceTop(cx, cz, COLUMN_SCAN);
    if ((navG < 0 && top < 0) || this.world.isWet(cx, cz)) return null;
    const ground = navG >= 0 ? navG : Math.max(0, top + 1);

    const pos = new THREE.Vector3(cx + 0.5, ground, cz + 0.5);
    const { group, body, head } = this.makeBody(def);
    const tag = this.makeTag(def.name, def.role);
    group.add(tag);

    // When the def declares a model (and we have an animation system), render a
    // real animated humanoid. The capsule/head stay as a fallback that is hidden
    // once the model finishes loading (see reveal in `simulate`). If the model
    // never loads, the capsule shows — so the NPC is always visible.
    let anim: AnimatedCharacter | undefined;
    if (def.model && this.animation) {
      anim = this.animation.create({
        url: def.model,
        fitHeight: BODY_HEIGHT + BODY_RADIUS * 2,
        // Facing is per-def. The Cube World *character* humanoids these townsfolk
        // use face +Z in model space, so they need NO turn (default 0) to lead
        // with their front along the heading — a hard-coded Math.PI made them
        // walk backwards. (The Cube World *creature* rigs face -Z and keep their
        // own Math.PI default in CreatureSystem; the two packs face opposite ways.)
        yawOffset: def.yawOffset ?? 0,
        castShadow: true,
      });
      group.add(anim.group);
      anim.play("idle");
    }

    const npc: Npc = {
      uid: this.nextUid++,
      def,
      pos,
      vel: new THREE.Vector3(),
      state: "wander",
      brain: spawnNpcBrain(),
      // NPCs don't flock, so the neighborhood radius is unused; seek/flee only.
      agent: new SteeringAgent(MAX_SPEED, MAX_FORCE, 1),
      wander: randomHeading(this.rng),
      think: Math.floor(this.rng() * 6),
      home: pos.clone(),
      work: this.pickWorkStation(pos),
      path: [],
      pathIdx: 0,
      stuck: 0,
      lastDist: Infinity,
      group,
      body,
      head,
      tag,
      anim,
      animState: "idle",
      factionId: def.faction ?? FACTION.VILLAGE,
      stats: defaultCombatStats({ maxHealth: NPC_HP, health: NPC_HP }),
      guard: def.guard ?? false,
      ally: false,
      attack: def.attack ?? (def.guard ? GUARD_ATTACK : null),
      atkCd: 0,
      animLock: 0,
      alarmed: false,
      alertCd: 0,
      alertTtl: 0,
    };
    this.applyTransform(npc);
    this.group.add(group);
    this.npcs.push(npc);
    return npc.uid;
  }

  private makeBody(def: NpcDef): {
    group: THREE.Group;
    body: THREE.Mesh;
    head: THREE.Mesh;
  } {
    const group = new THREE.Group();

    const bodyGeo = new THREE.CapsuleGeometry(BODY_RADIUS, BODY_HEIGHT, 6, 12);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: 0.7,
      metalness: 0.05,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.position.y = BODY_HEIGHT * 0.5 + BODY_RADIUS;
    group.add(body);

    const headGeo = new THREE.SphereGeometry(BODY_RADIUS * 0.85, 12, 10);
    const headMat = new THREE.MeshStandardMaterial({
      color: def.accent,
      roughness: 0.6,
      metalness: 0.05,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.castShadow = true;
    head.position.y = BODY_HEIGHT + BODY_RADIUS * 1.6;
    // A small "nose" cone marks the facing direction (+z) so turning reads.
    const noseGeo = new THREE.ConeGeometry(BODY_RADIUS * 0.3, BODY_RADIUS * 0.6, 8);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, headMat);
    nose.position.set(0, 0, BODY_RADIUS * 0.85);
    head.add(nose);
    group.add(head);

    return { group, body, head };
  }

  /** Build a billboarded name-tag sprite (auto-faces the camera). */
  private makeTag(name: string, role: string): THREE.Sprite {
    const pad = 24;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(12,16,26,0.78)";
      roundRect(ctx, 6, 6, canvas.width - 12, canvas.height - 12, 26);
      ctx.fill();
      ctx.strokeStyle = "rgba(180,210,255,0.45)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 60px system-ui, sans-serif";
      ctx.fillText(name, canvas.width / 2, 70, canvas.width - pad * 2);
      ctx.fillStyle = "#9fb6d6";
      ctx.font = "34px system-ui, sans-serif";
      ctx.fillText(role, canvas.width / 2, 120, canvas.width - pad * 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.2, 0.69, 1);
    sprite.position.y = BODY_HEIGHT + BODY_RADIUS * 3.4;
    sprite.renderOrder = 999;
    return sprite;
  }

  // ------------------------------------------------------------ interaction
  /** The closest non-talking NPC within `range` of `playerPos`, or null. */
  nearest(playerPos: THREE.Vector3, range: number): NpcContact | null {
    let best: Npc | null = null;
    let bestD = range;
    for (const n of this.npcs) {
      if (n.state === "talking") continue;
      const d = n.pos.distanceTo(playerPos);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (!best) return null;
    return { uid: best.uid, persona: personaOf(best.def), distance: bestD };
  }

  persona(uid: number): NpcPersona | null {
    const n = this.npcs.find((x) => x.uid === uid);
    return n ? personaOf(n.def) : null;
  }

  /** Drive an NPC's behavior FSM by one event and mirror the resulting state
   *  back onto `n.state`. An event with no legal transition from the current
   *  state is ignored (state unchanged), matching the old guarded assignments. */
  private setState(n: Npc, event: NpcEvent): void {
    n.brain = stepNpcBrain(n.brain, event);
    n.state = npcState(n.brain);
  }

  /** Begin/end a conversation: a talking NPC stops moving and faces the player. */
  setTalking(uid: number, talking: boolean): void {
    const n = this.npcs.find((x) => x.uid === uid);
    if (!n) return;
    if (talking) {
      this.setState(n, { type: "TALK_START" });
      n.vel.set(0, 0, 0);
      n.path = [];
      n.pathIdx = 0;
    } else if (n.state === "talking") {
      this.setState(n, { type: "TALK_END" });
      n.wander = randomHeading(this.rng);
    }
  }

  // ------------------------------------------------------------ companions
  /** How many companions are currently recruited (alive). */
  followerCount(): number {
    return this.npcs.reduce((c, n) => c + (n.ally && !n.dead ? 1 : 0), 0);
  }

  /** The follower-slot cap (Grudge-style recruit cap). */
  get followerCap(): number {
    return MAX_FOLLOWERS;
  }

  /** True when there is at least one free follower slot. */
  canRecruit(): boolean {
    return this.followerCount() < MAX_FOLLOWERS;
  }

  isAlly(uid: number): boolean {
    return this.npcs.find((x) => x.uid === uid)?.ally ?? false;
  }

  /** Recruit an NPC as a player-faction companion: it switches sides, gains a
   *  combat profile if it lacks one, and starts trailing + fighting for the
   *  player. Returns false when already an ally, dead, or the cap is full. */
  recruit(uid: number): boolean {
    const n = this.npcs.find((x) => x.uid === uid);
    if (!n || n.dead || n.dying !== undefined) return false;
    if (n.ally) return true;
    if (!this.canRecruit()) return false;
    n.ally = true;
    n.guard = true; // companions engage foes for the player
    n.factionId = FACTION.PLAYER;
    if (!n.attack) n.attack = ALLY_ATTACK;
    n.alarmed = false;
    n.brain = spawnNpcBrain(); // hard reset behavior to the default ("wander")
    n.state = npcState(n.brain);
    n.think = 0;
    n.path = [];
    n.pathIdx = 0;
    return true;
  }

  /** Dismiss a companion back to its home faction + default behavior. */
  dismiss(uid: number): boolean {
    const n = this.npcs.find((x) => x.uid === uid);
    if (!n || !n.ally) return false;
    n.ally = false;
    n.factionId = n.def.faction ?? FACTION.VILLAGE;
    n.guard = n.def.guard ?? false;
    n.attack = n.def.attack ?? (n.def.guard ? GUARD_ATTACK : null);
    n.alarmed = false;
    n.brain = spawnNpcBrain(); // hard reset behavior to the default ("wander")
    n.state = npcState(n.brain);
    n.think = 0;
    n.path = [];
    n.pathIdx = 0;
    return true;
  }

  // ------------------------------------------------------------ combat
  /** Register every live NPC with the orchestrator for this frame so monsters
   *  can target + damage them (and, later, allies can be aided). Called by the
   *  Engine BEFORE creatures.update(), after director.beginFrame(). */
  collectCombatants(director: DirectorSystem): void {
    for (const n of this.npcs) {
      if (n.dead) continue;
      director.addCombatant({
        id: combatantId(n),
        factionId: n.factionId,
        pos: n.pos,
        alive: n.dying === undefined,
        hurt: (dmg, point) => this.damage(n, dmg, point),
      });
    }
  }

  /** Apply a brokered hit to an NPC, MUTATING its stat pools and driving the
   *  hit/death reaction. Returns the resolved outcome (null when already dying). */
  private damage(n: Npc, dmg: DamageInstance, point: THREE.Vector3): DamageOutcome | null {
    if (n.dying !== undefined || n.dead) return null;
    const out = resolveDamage(n.stats, dmg);
    this.effects.spawn("flash", { position: point.clone(), color: n.def.accent });
    this.audio?.play("hit", { position: n.pos });
    if (out.lethal) {
      this.kill(n, point);
    } else {
      // Directional awareness: the impact point sits on the attacker-facing
      // side of the body, so turn toward it — the flinch reads as reacting to
      // where the blow came from (reactToThreat then keeps/updates the facing).
      this.tmpA.set(point.x - n.pos.x, 0, point.z - n.pos.z);
      if (this.tmpA.lengthSq() > 1e-6) {
        n.group.rotation.y = Math.atan2(this.tmpA.x, this.tmpA.z);
      }
      if (n.anim && n.anim.ready && n.anim.has("hit")) {
        const d = n.anim.play("hit", { loop: false, fade: 0.1 });
        n.animLock = d > 0 ? d * 0.8 : 0.3; // hold locomotion until the flinch ends
      }
    }
    return out;
  }

  private kill(n: Npc, point: THREE.Vector3): void {
    this.effects.spawn("impact", { position: point.clone(), color: n.def.color, count: 16 });
    this.effects.spawn("burst", { position: point.clone(), color: n.def.accent, count: 12 });
    this.audio?.play("death", { position: n.pos });
    this.director?.forget(combatantId(n));
    n.vel.set(0, 0, 0);
    n.tag.visible = false;
    if (n.anim && n.anim.ready && n.anim.has("die")) {
      const d = n.anim.play("die", { loop: false, clampWhenFinished: true, fade: 0.12 });
      n.dying = d > 0 ? Math.min(DEATH_HOLD, d + 0.2) : DEATH_HOLD;
      return;
    }
    this.removeNpc(n);
  }

  /** Dispose an NPC and drop it from the list. Safe to call mid-iteration: it
   *  reassigns `npcs` to a filtered copy, leaving the in-progress loop's array. */
  private removeNpc(n: Npc): void {
    if (n.dead) return;
    n.dead = true;
    this.disposeNpc(n);
    this.npcs = this.npcs.filter((x) => x !== n);
  }

  // ------------------------------------------------------------ simulation
  update(
    dt: number,
    playerPos: THREE.Vector3 | null,
    director: DirectorSystem | null = null,
  ): void {
    this.director = director;
    if (this.npcs.length === 0) return;
    for (const n of this.npcs) {
      if (n.dead) continue;
      this.simulate(n, dt, playerPos);
      if (!n.dead && n.dying === undefined) this.syncAnim(n);
    }
  }

  /** Reveal the animated model once loaded (hiding the capsule fallback) and
   *  pick an idle/walk clip from the NPC's current speed. The model's mixer is
   *  ticked centrally by the shared AnimationSystem. */
  private syncAnim(n: Npc): void {
    const anim = n.anim;
    if (!anim || !anim.ready) return;
    if (!n.modelShown) {
      // Hide the capsule fallback's whole subtree; the model takes over.
      n.body.visible = false;
      n.head.visible = false;
      n.modelShown = true;
    }
    // A one-shot clip (attack/hit) owns the model until it ends; don't fight it.
    if (n.animLock > 0) return;
    const moving = n.state !== "talking" && n.vel.lengthSq() > 0.0625;
    const next: "idle" | "walk" = moving ? "walk" : "idle";
    if (next !== n.animState) {
      anim.play(next, { fade: 0.18 });
      n.animState = next;
    }
  }

  private simulate(n: Npc, dt: number, playerPos: THREE.Vector3 | null): void {
    if (n.dying !== undefined) {
      // Frozen mid-death: count down then remove (the die clip plays centrally).
      n.dying -= dt;
      if (n.dying <= 0) this.removeNpc(n);
      return;
    }
    if (n.state === "talking") {
      // Stand still and turn to face the player.
      if (playerPos) this.face(n, playerPos);
      return;
    }

    if (n.atkCd > 0) n.atkCd = Math.max(0, n.atkCd - dt);
    if (n.animLock > 0) n.animLock = Math.max(0, n.animLock - dt);
    if (n.alertCd > 0) n.alertCd = Math.max(0, n.alertCd - dt);
    if (n.alertTtl > 0) n.alertTtl = Math.max(0, n.alertTtl - dt);

    const steer = this.tmpSteer.set(0, 0, 0);
    // Raid reaction takes priority over the daily routine: ordinary townsfolk
    // flee the nearest hostile; guards close in and strike. Both perceive the
    // raid through the same director query (faction-gated to real foes). An NPC
    // that sees the raid itself also calls out, so kin react to the alarm even
    // before the threat reaches their own (smaller) sight.
    const threat = this.alarmTarget(n);
    if (threat) {
      if (!n.alarmed) {
        n.alarmed = true; // drop the routine path once on first alarm
        n.path = [];
        n.pathIdx = 0;
      }
      this.reactToThreat(n, threat, steer);
      this.broadcastAlarm(n, threat);
    } else if (n.alertTtl > 0) {
      // No direct sight, but a neighbour raised the alarm — rally to / scatter
      // from the shared last-known point until the window lapses or we see it.
      this.reactToAlert(n, steer);
    } else {
      if (n.alarmed) {
        n.alarmed = false; // raid over — resume the routine promptly
        this.setState(n, { type: "CALM" });
        n.think = 0;
      }
      this.routine(n, dt, steer, playerPos);
    }

    clampLength(steer, MAX_FORCE);
    n.vel.addScaledVector(steer, dt);
    n.vel.y = 0;
    clampLength(n.vel, n.state === "flee" ? FLEE_SPEED : MAX_SPEED);

    this.tmpA.copy(n.vel).multiplyScalar(dt);
    this.move(n, this.tmpA);
    // A guard mid-strike keeps facing its target (set in reactToThreat); everyone
    // else turns to face their travel direction.
    if (n.state !== "engage" && n.vel.lengthSq() > 1e-4) {
      n.group.rotation.y = Math.atan2(n.vel.x, n.vel.z);
    }
    this.applyTransform(n);
  }

  /** The ordinary daily routine: wander near home, rest, or walk to a work
   *  station and linger there. Builds a steering force into `steer`. */
  private routine(
    n: Npc,
    dt: number,
    steer: THREE.Vector3,
    playerPos: THREE.Vector3 | null,
  ): void {
    // Companions ignore the village routine and trail the player instead, holding
    // a short distance once close so they don't shove into them.
    if (n.ally) {
      if (!playerPos) {
        steer.addScaledVector(n.vel, -2);
        return;
      }
      const to = this.tmpA.copy(playerPos).sub(n.pos);
      to.y = 0;
      if (to.length() > FOLLOW_STOP) {
        this.setState(n, { type: "WANDER" });
        this.seekForce(n, playerPos, MAX_SPEED, steer); // trail the player
      } else {
        this.setState(n, { type: "REST" });
        steer.addScaledVector(n.vel, -2);
        this.face(n, playerPos);
      }
      return;
    }

    n.think -= 1;
    if (n.think <= 0) {
      n.think = 30 + Math.floor(this.rng() * 60);
      const roll = this.rng();
      // Pause to rest, head to the work station, or pick a fresh wander goal and
      // route to it (so NPCs walk roads/doorways around walls, not into them).
      if (roll < 0.25) {
        this.setState(n, { type: "REST" });
        n.path = [];
        n.pathIdx = 0;
      } else if (roll < 0.55) {
        this.routeTo(n, n.work, "work");
      } else if (n.path.length === 0) {
        this.repath(n);
      }
    }

    if (n.state === "idle") {
      steer.addScaledVector(n.vel, -2);
    } else if (!this.followPath(n, dt, steer)) {
      // Arrived at the work station: linger (rest) there instead of being tugged
      // home, so the routine reads as "go to work, stay a while".
      if (n.state === "work" && n.pos.distanceTo(n.work) < WANDER_RADIUS) {
        steer.addScaledVector(n.vel, -2);
        return;
      }
      // No active route — drift gently, pulled back toward the spawn anchor so
      // NPCs never stray far even when a path can't be found.
      const toHome = this.tmpA.copy(n.home).sub(n.pos);
      toHome.y = 0;
      const drift = randomHeading(this.rng);
      const pull = n.pos.distanceTo(n.home) > WANDER_RADIUS ? 1.2 : 0.25;
      n.wander.copy(drift).addScaledVector(toHome.normalize(), pull).normalize();
      this.tmpA.copy(n.wander).multiplyScalar(MAX_SPEED).sub(n.vel);
      steer.add(this.tmpA);
    }
  }

  /** The nearest hostile in alarm range, or null. Guards watch farther. */
  private alarmTarget(n: Npc): TargetRef | null {
    if (!this.director) return null;
    return this.director.acquireTarget({
      id: combatantId(n),
      factionId: n.factionId,
      pos: n.pos,
      sight: n.guard ? GUARD_SIGHT : ALARM_RADIUS,
    });
  }

  /** Build the steering response to a perceived raid: guards engage + strike,
   *  ordinary townsfolk flee directly away from the threat. */
  private reactToThreat(n: Npc, threat: TargetRef, steer: THREE.Vector3): void {
    if (n.guard && n.attack) {
      this.setState(n, { type: "ENGAGE" });
      this.face(n, threat.pos);
      const to = this.tmpA.copy(threat.pos).sub(n.pos);
      to.y = 0;
      const dist = to.length();
      if (dist <= n.attack.range) {
        steer.addScaledVector(n.vel, -2); // plant + strike
        if (n.atkCd <= 0) this.npcAttack(n, threat);
      } else {
        this.seekForce(n, threat.pos, MAX_SPEED, steer); // close on the threat
      }
      return;
    }
    // Flee: steer directly away from the threat at panic speed.
    this.setState(n, { type: "FLEE" });
    this.fleeForce(n, threat.pos, FLEE_SPEED, steer);
  }

  /** React to a neighbour's alarm when this NPC can't see the threat itself.
   *  Guards rally toward the shared last-known point (no brokered strike — there
   *  is no live target id); townsfolk scatter from it. Reuses the existing
   *  ENGAGE/FLEE brain events, so it is the same behavior the NPC would show on
   *  direct perception, just driven toward a cloned point until alertTtl lapses
   *  or alarmTarget() acquires the real foe. */
  private reactToAlert(n: Npc, steer: THREE.Vector3): void {
    const at = n.alertPos;
    if (!at) return;
    if (n.guard && n.attack) {
      this.setState(n, { type: "ENGAGE" });
      this.face(n, at);
      if (n.pos.distanceTo(at) > 1.5) {
        this.seekForce(n, at, MAX_SPEED, steer); // close on the last-known point
      } else {
        steer.addScaledVector(n.vel, -2); // arrived — hold and watch
      }
      return;
    }
    this.setState(n, { type: "FLEE" });
    this.fleeForce(n, at, FLEE_SPEED, steer);
  }

  /** Call out a perceived raid so nearby kin react before they see it. Bounded:
   *  rate-limited per broadcaster (NPC_ALERT_COOLDOWN), reaches NPC_ALERT_RADIUS,
   *  and wakes at most NPC_ALERT_FANOUT same-faction kin that aren't already
   *  reacting. Woken kin store a CLONE of the threat point (never the director's
   *  live, frame-owned ref) and a fresh react window. */
  private broadcastAlarm(n: Npc, threat: TargetRef): void {
    if (n.alertCd > 0) return;
    const woken = selectAlertTargets(
      n.pos,
      this.npcs,
      npcPos,
      (o) =>
        o !== n &&
        !o.dead &&
        o.dying === undefined &&
        o.state !== "talking" &&
        o.factionId === n.factionId &&
        !o.alarmed &&
        o.alertTtl <= 0,
      NPC_ALERT_RADIUS,
      NPC_ALERT_FANOUT,
    );
    if (woken.length === 0) return;
    n.alertCd = NPC_ALERT_COOLDOWN;
    // One positional shout per broadcast (the AudioSystem throttle + voice cap
    // keep a crowd waking at once from machine-gunning the mixer).
    this.audio?.play("alarm", { position: n.pos });
    for (const r of woken) {
      r.alertPos = (r.alertPos ?? new THREE.Vector3()).copy(threat.pos);
      r.alertTtl = NPC_ALERT_TTL;
      r.alarmed = true; // so CALM resets the routine cleanly when the window ends
      r.path = [];
      r.pathIdx = 0;
      r.think = 0; // react on the next tick, not after the routine think delay
      // Brief overhead "!" so the player can see this kin just got alerted. The
      // fanout cap bounds the markers per shout; EffectsSystem caps the total.
      this.alertMarker(r);
    }
  }

  /** Spawn the overhead "!" alert marker above a woken NPC's head. */
  private alertMarker(n: Npc): void {
    this.tmpAim.copy(n.pos);
    this.tmpAim.y += BODY_HEIGHT + BODY_RADIUS * 2 + 0.35;
    this.effects.spawn("alert", { position: this.tmpAim.clone(), color: n.def.accent });
  }

  /** A guard's brokered melee strike: plays the attack clip, spawns swing +
   *  impact effects, and routes damage through the director (faction-gated). */
  private npcAttack(n: Npc, threat: TargetRef): void {
    if (!n.attack || !this.director) return;
    n.atkCd = n.attack.cooldown;
    if (n.anim && n.anim.ready && n.anim.has("attack")) {
      const d = n.anim.play("attack", { loop: false, fade: 0.12 });
      n.animLock = d > 0 ? d * 0.8 : 0.3;
    }
    this.effects.spawn(n.attack.swingEffect ?? "swing", { position: n.pos.clone() });
    this.audio?.play("attack", { position: n.pos });
    const at = threat.pos.clone();
    at.y += 0.8;
    const dmg = attackInstance(n.attack, n.stats, this.rng);
    const out = this.director.damage(combatantId(n), n.factionId, threat.id, dmg, at);
    if (out) {
      this.effects.spawn(n.attack.impactEffect ?? "hit", {
        position: at,
        color: n.def.color,
        crit: out.crit,
      });
    }
  }

  /** Route the NPC to `goal` (a walkable target), entering `state`. Falls back to
   *  a plain repath when no route is found so the NPC never freezes. */
  private routeTo(n: Npc, goal: THREE.Vector3, state: NpcState): void {
    const path = this.nav.findPath(n.pos, goal);
    if (path.length === 0) {
      this.repath(n);
      return;
    }
    this.setState(n, state === "work" ? { type: "WORK" } : { type: "WANDER" });
    n.path = path;
    n.pathIdx = 0;
    n.stuck = 0;
    n.lastDist = Infinity;
  }

  /** Pick a walkable "work" station a few blocks from `home` (fallback: home). */
  private pickWorkStation(home: THREE.Vector3): THREE.Vector3 {
    for (let attempt = 0; attempt < 6; attempt++) {
      const a = this.rng() * Math.PI * 2;
      const r = 2 + this.rng() * WORK_RADIUS;
      const gx = Math.round(home.x + Math.cos(a) * r);
      const gz = Math.round(home.z + Math.sin(a) * r);
      if (!this.nav.walkable(gx, gz)) continue;
      const g = this.nav.groundY(gx, gz);
      if (g < 0) continue;
      return new THREE.Vector3(gx + 0.5, g, gz + 0.5);
    }
    return home.clone();
  }

  /** Pick a walkable wander goal near home and route to it via the navmesh. */
  private repath(n: Npc): void {
    this.setState(n, { type: "WANDER" });
    n.path = [];
    n.pathIdx = 0;
    n.stuck = 0;
    n.lastDist = Infinity;
    for (let attempt = 0; attempt < 5; attempt++) {
      const a = this.rng() * Math.PI * 2;
      const r = 2 + this.rng() * WANDER_RADIUS;
      const gx = Math.round(n.home.x + Math.cos(a) * r);
      const gz = Math.round(n.home.z + Math.sin(a) * r);
      if (!this.nav.walkable(gx, gz)) continue;
      this.tmpA.set(gx + 0.5, 0, gz + 0.5);
      const path = this.nav.findPath(n.pos, this.tmpA);
      if (path.length > 0) {
        n.path = path;
        n.pathIdx = 0;
        return;
      }
    }
  }

  /** Seek the current waypoint. Returns false when there is no active path. */
  private followPath(n: Npc, dt: number, steer: THREE.Vector3): boolean {
    if (n.pathIdx >= n.path.length) {
      n.path = [];
      return false;
    }
    const wp = n.path[n.pathIdx];
    const dx = wp.x - n.pos.x;
    const dz = wp.z - n.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < WAYPOINT_REACH) {
      n.pathIdx++;
      n.stuck = 0;
      n.lastDist = Infinity;
      if (n.pathIdx >= n.path.length) {
        n.path = [];
        return false;
      }
      return this.followPath(n, dt, steer);
    }
    // Abandon the path if no progress is being made (blocked by a fresh edit).
    if (dist >= n.lastDist - 1e-3) n.stuck += dt;
    else n.stuck = 0;
    n.lastDist = dist;
    if (n.stuck > STUCK_LIMIT) {
      n.path = [];
      return false;
    }
    this.seekForce(n, wp, MAX_SPEED, steer); // arrive at the current waypoint
    return true;
  }

  private face(n: Npc, playerPos: THREE.Vector3): void {
    this.tmpA.copy(playerPos).sub(n.pos);
    if (this.tmpA.lengthSq() < 1e-4) return;
    n.group.rotation.y = Math.atan2(this.tmpA.x, this.tmpA.z);
  }

  /** Yuka seek force toward `target` at `speed`, flattened to the NPC's own plane
   *  (walkers steer horizontally; vertical motion is owned by move()/ground-snap).
   *  Mathematically identical to the old `(dir*speed - vel)` seek, with the same
   *  maxForce cap applied by Yuka's accumulator (the caller still re-clamps). */
  private seekForce(n: Npc, target: THREE.Vector3, speed: number, steer: THREE.Vector3): void {
    n.agent.sync(n.pos, n.vel, speed, MAX_FORCE);
    this.tmpAim.set(target.x, n.pos.y, target.z);
    steer.add(n.agent.force({ seek: this.tmpAim }, 0));
  }

  /** Yuka flee force directly away from `from` at `speed` (flattened). Preserves
   *  the original degenerate-overlap fallback: when the NPC is exactly on top of
   *  the threat, flee along a random heading (Yuka alone would yield zero force).
   *  The panic-distance cutoff is disabled in SteeringAgent so flee is unconditional. */
  private fleeForce(n: Npc, from: THREE.Vector3, speed: number, steer: THREE.Vector3): void {
    n.agent.sync(n.pos, n.vel, speed, MAX_FORCE);
    const dx = n.pos.x - from.x;
    const dz = n.pos.z - from.z;
    if (dx * dx + dz * dz < 1e-4) {
      // Overlapping: synthesize a threat point behind a random heading so the
      // flee force pushes the NPC along that heading.
      const h = randomHeading(this.rng);
      this.tmpAim.set(n.pos.x - h.x, n.pos.y, n.pos.z - h.z);
    } else {
      this.tmpAim.set(from.x, n.pos.y, from.z);
    }
    steer.add(n.agent.force({ flee: this.tmpAim }, 0));
  }

  /**
   * Move by `delta`, per-axis, enforcing the navmesh's step rule: an NPC may
   * enter a neighbouring column only if its ground is walkable (dry, standable)
   * and at most STEP_UP blocks above the NPC's feet. That single check turns
   * walls/cliffs/water into barriers AND implements "can't walk up more than two
   * blocks without jumping" — doorways and gentle slopes stay passable. The NPC
   * then snaps to that column's ground-floor surface (never a roof).
   */
  private move(n: Npc, delta: THREE.Vector3): void {
    const p = n.pos;

    p.x += delta.x;
    if (this.blocked(p.x, p.z, p.y)) {
      p.x -= delta.x;
      n.vel.x *= -0.3;
    }
    p.z += delta.z;
    if (this.blocked(p.x, p.z, p.y)) {
      p.z -= delta.z;
      n.vel.z *= -0.3;
    }

    // Ground-snap to the lowest walkable surface (the navmesh ground floor),
    // falling back to the raw surface if the column has no nav answer.
    let g = this.nav.groundY(Math.floor(p.x), Math.floor(p.z));
    if (g < 0) {
      const top = this.world.surfaceTop(Math.floor(p.x), Math.floor(p.z), COLUMN_SCAN);
      g = top + 1;
    }
    p.y = Math.max(0, g);

    p.x = clamp(p.x, -BOUND_XZ, BOUND_XZ);
    p.z = clamp(p.z, -BOUND_XZ, BOUND_XZ);
    p.y = clamp(p.y, 0, BOUND_Y);
  }

  /** True when the column at (x,z) can't be entered from feet height `fromY`. */
  private blocked(x: number, z: number, fromY: number): boolean {
    const g = this.nav.groundY(Math.floor(x), Math.floor(z));
    if (g < 0) return true; // void or water
    if (g - fromY > STEP_UP) return true; // too high to climb without jumping
    return fromY - g > STEP_DOWN; // too far to drop in one step (matches A*)
  }

  private applyTransform(n: Npc): void {
    n.group.position.set(n.pos.x, n.pos.y, n.pos.z);
  }

  // ------------------------------------------------------------ lifecycle
  clear(): void {
    for (const n of this.npcs) this.disposeNpc(n);
    this.npcs = [];
  }

  private disposeNpc(n: Npc): void {
    if (n.anim && this.animation) this.animation.remove(n.anim);
    this.group.remove(n.group);
    n.body.geometry.dispose();
    (n.body.material as THREE.Material).dispose();
    n.head.geometry.dispose();
    (n.head.material as THREE.Material).dispose();
    n.head.traverse((o) => {
      const m = o as Partial<THREE.Mesh> & { geometry?: THREE.BufferGeometry };
      m.geometry?.dispose?.();
    });
    const tagMat = n.tag.material as THREE.SpriteMaterial;
    tagMat.map?.dispose();
    tagMat.dispose();
  }

  dispose(): void {
    this.clear();
  }
}

// --------------------------------------------------------------- helpers
/** Director combatant id for an NPC: `n<uid>`, distinct from creatures (`c…`). */
function combatantId(n: Npc): string {
  return `n${n.uid}`;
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

/** Position accessor for the alarm-propagation helper (stable module-level fn so
 *  the broadcast pass allocates no closure for it). */
function npcPos(n: Npc): THREE.Vector3 {
  return n.pos;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
