import * as THREE from "three";
import { FactionRegistry, FACTION, type FactionId, createDefaultFactions } from "./Factions";
import { ThreatSystem } from "./ThreatSystem";
import type { DamageInstance, DamageOutcome } from "../combat/stats";

// ---------------------------------------------------------------------------
// DirectorSystem — the NPC orchestrator's deterministic core.
// ---------------------------------------------------------------------------
// A bounded, framework-light coordinator that every living-entity subsystem
// (creatures, NPCs, allies, bosses) consults to decide WHO to fight. It owns:
//   - the FactionRegistry (allegiances + player reputation), and
//   - the ThreatSystem (per-entity aggro tables).
//
// Each frame the Engine: beginFrame(dt) -> setPlayer(pos) -> subsystems register
// their live combatants -> subsystems call acquireTarget(seeker) to pick a foe.
// The combatant index is rebuilt every frame (no retained references to dead
// entities). Target scoring is `threat * THREAT_BIAS - distance`, so an entity
// chases its strongest grudge but still prefers a closer foe of equal threat.
//
// Like the other subsystems it NEVER imports Engine.ts; the Engine composes it
// and pushes the player position in. The optional AI directive layer (T008)
// sits ON TOP of this deterministic core and only nudges high-level beats.
// ---------------------------------------------------------------------------

/** The reserved id of the player within threat tables + targeting. */
export const PLAYER_ID = "player";

/** A live entity the director can reason about this frame. `pos` is a LIVE
 *  reference owned by the registering subsystem — never retained past the frame. */
export interface CombatantRef {
  id: string;
  factionId: FactionId;
  /** Live world position (feet/center). Read-only from the director's side. */
  pos: THREE.Vector3;
  alive: boolean;
  /** Apply incoming damage to this combatant's owning subsystem. Omitted = the
   *  director can target it but the broker can't hurt it (handled elsewhere,
   *  e.g. the player's HP lives in the Engine). Returns the resolved outcome. */
  hurt?: (dmg: DamageInstance, point: THREE.Vector3) => DamageOutcome | null;
}

/** A seeker asking the director "who should I fight?" */
export interface SeekerQuery {
  id: string;
  factionId: FactionId;
  pos: THREE.Vector3;
  /** How far the seeker can perceive foes. */
  sight: number;
}

/** The chosen foe. `pos` is a live reference (player or another combatant). */
export interface TargetRef {
  id: string;
  pos: THREE.Vector3;
  factionId: FactionId;
  isPlayer: boolean;
}

/** Threat weight in target scoring: score = threat * BIAS - distance. */
const THREAT_BIAS = 0.6;
/** Most combatants indexed per frame (defensive cap). */
const MAX_COMBATANTS = 1024;

// ---------------------------------------------------------------------------
// Orchestrator beat layer (T008): the hybrid "brain".
// ---------------------------------------------------------------------------
// On top of the per-frame faction/threat core sits a slow, high-level beat
// scheduler that paces world events (raids, a travelling merchant, friendly
// reinforcements) and an escalation dial. The DETERMINISTIC core runs entirely
// offline. An optional AI layer can hand in a short, validated list of the SAME
// bounded directives via `applyDirectives` — it only nudges the beats, never
// replaces the engine. Effectful beats run through injected `DirectorHooks` so
// the system still never imports Engine.ts.
// ---------------------------------------------------------------------------

/** The closed vocabulary of high-level beats the director (or the AI) may call. */
export type DirectiveOp = "raid" | "merchant" | "reinforce" | "escalate" | "calm";

/** One validated, bounded high-level beat. */
export interface Directive {
  op: DirectiveOp;
  /** Raid intensity, 1..3 (clamped). */
  strength?: number;
  /** Reinforcement count, 1..4 (clamped). */
  count?: number;
  /** Raid flavour: a regular monster wave or a heavier boss-faction push. */
  faction?: "monster" | "boss";
}

/** Effectful beat handlers the Engine injects (keeps Director engine-free). */
export interface DirectorHooks {
  /** Spawn a hostile wave near the player/village. */
  raid(strength: number, faction: "monster" | "boss"): void;
  /** Drop a travelling merchant the player can trade with. */
  spawnMerchant(): void;
  /** Summon `count` friendly defenders for the player's side. */
  reinforce(count: number): void;
}

/** One narrated beat in the world-events feed (newest entries last). */
export interface DirectorEvent {
  /** Short human label of the beat (same text shown live in `beat`). */
  message: string;
  /** Whether this beat came from the deterministic core or the AI layer. */
  source: "deterministic" | "ai";
  /** Wall-clock time the beat fired (ms since epoch), for display only. */
  t: number;
}

/** Serializable director snapshot surfaced to React (one-way, like RpgEvents). */
export interface DirectorStatus {
  /** True while world orchestration is enabled. */
  active: boolean;
  /** Current escalation dial, 0..5 (higher = faster, heavier beats). */
  escalation: number;
  /** Short human label of the most recent beat. */
  beat: string;
  /** Whether the last beat came from the deterministic core or the AI layer. */
  source: "deterministic" | "ai";
  /** Seconds until the next deterministic beat fires. */
  nextBeatIn: number;
  /** Recent narrated beats (oldest first), capped to the last `MAX_LOG`. */
  log: readonly DirectorEvent[];
}

const MAX_ESCALATION = 5;
/** Base seconds between deterministic beats (tightened by escalation). */
const BEAT_BASE_INTERVAL = 50;
/** Below this many live hostiles a beat prefers to spawn a raid. */
const RAID_FLOOR = 3;
/** At most this many directives applied from one AI reply. */
const MAX_AI_DIRECTIVES = 6;
/** Most recent beats kept in the world-events feed. */
const MAX_LOG = 8;

export class DirectorSystem {
  readonly factions: FactionRegistry;
  readonly threat = new ThreatSystem();

  private combatants = new Map<string, CombatantRef>();
  private playerPos: THREE.Vector3 | null = null;
  private playerFaction: FactionId = FACTION.PLAYER;

  private readonly tmp = new THREE.Vector3();

  // ----------------------------------------------------------- beat layer
  private hooks: DirectorHooks | null = null;
  private orchestrating = false;
  private escalation = 0;
  private beatTimer = BEAT_BASE_INTERVAL;
  private beatCount = 0;
  private lastBeat = "Quiet";
  private beatSource: "deterministic" | "ai" = "deterministic";
  private log: DirectorEvent[] = [];

  constructor(factions: FactionRegistry = createDefaultFactions()) {
    this.factions = factions;
  }

  /** Wire the effectful beat handlers (called once by the composing Engine). */
  setHooks(hooks: DirectorHooks): void {
    this.hooks = hooks;
  }

  // -------------------------------------------------------------- per frame
  /** Start a fresh frame: clear the combatant index and age threat. */
  beginFrame(dt: number): void {
    this.combatants.clear();
    this.playerPos = null;
    this.threat.decay(dt);
  }

  /** Register the player's position for this frame (null when not embodied). */
  setPlayer(pos: THREE.Vector3 | null): void {
    this.playerPos = pos;
  }

  /** Register one live combatant for this frame. */
  addCombatant(ref: CombatantRef): void {
    if (!ref.alive) return;
    if (this.combatants.size >= MAX_COMBATANTS && !this.combatants.has(ref.id)) return;
    this.combatants.set(ref.id, ref);
  }

  // -------------------------------------------------------------- targeting
  /**
   * Pick the best hostile target for `seeker` this frame: the player (if hostile
   * + in sight) and every registered combatant of a hostile faction are scored
   * by `threat * BIAS - distance`; the highest wins. Returns null if nothing
   * hostile is in range.
   */
  acquireTarget(seeker: SeekerQuery): TargetRef | null {
    let best: TargetRef | null = null;
    let bestScore = -Infinity;
    const sightSq = seeker.sight * seeker.sight;

    // The player as a candidate foe.
    if (this.playerPos && this.factions.areHostile(seeker.factionId, this.playerFaction)) {
      const d2 = seeker.pos.distanceToSquared(this.playerPos);
      if (d2 <= sightSq) {
        const score = this.threat.get(seeker.id, PLAYER_ID) * THREAT_BIAS - Math.sqrt(d2);
        if (score > bestScore) {
          bestScore = score;
          best = {
            id: PLAYER_ID,
            pos: this.playerPos,
            factionId: this.playerFaction,
            isPlayer: true,
          };
        }
      }
    }

    // Every other live combatant of a hostile faction.
    for (const o of this.combatants.values()) {
      if (o.id === seeker.id || !o.alive) continue;
      if (!this.factions.areHostile(seeker.factionId, o.factionId)) continue;
      const d2 = seeker.pos.distanceToSquared(o.pos);
      if (d2 > sightSq) continue;
      const score = this.threat.get(seeker.id, o.id) * THREAT_BIAS - Math.sqrt(d2);
      if (score > bestScore) {
        bestScore = score;
        best = { id: o.id, pos: o.pos, factionId: o.factionId, isPlayer: false };
      }
    }

    return best;
  }

  /** Find the nearest ALLY of `factionId` within `range` (e.g. village defends
   *  its own). Excludes `excludeId`. Returns null if none. */
  nearestAlly(
    factionId: FactionId,
    pos: THREE.Vector3,
    range: number,
    excludeId?: string,
  ): CombatantRef | null {
    let best: CombatantRef | null = null;
    let bestD2 = range * range;
    for (const o of this.combatants.values()) {
      if (o.id === excludeId || !o.alive) continue;
      if (!this.factions.areAllied(factionId, o.factionId)) continue;
      const d2 = pos.distanceToSquared(o.pos);
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = o;
      }
    }
    return best;
  }

  /** Record that `targetId` provoked `seekerId` (drives aggro). */
  addThreat(seekerId: string, targetId: string, amount: number): void {
    this.threat.add(seekerId, targetId, amount);
  }

  /**
   * Broker an attack: `attackerId` (of `attackerFaction`) strikes `targetId`.
   * The hit only lands if the target is registered this frame, alive, hurt-able,
   * and HOSTILE to the attacker — that single check enforces faction-gated
   * friendly fire so allies never damage one another. A landed hit feeds
   * retaliation threat back onto the attacker so victims fight back. Returns the
   * resolved outcome, or null if nothing landed.
   */
  damage(
    attackerId: string,
    attackerFaction: FactionId,
    targetId: string,
    dmg: DamageInstance,
    point: THREE.Vector3,
  ): DamageOutcome | null {
    const t = this.combatants.get(targetId);
    if (!t || !t.alive || !t.hurt) return null;
    if (!this.factions.areHostile(attackerFaction, t.factionId)) return null;
    const out = t.hurt(dmg, point);
    if (out && out.final > 0) this.threat.add(targetId, attackerId, out.final);
    return out;
  }

  /** Drop a dead entity from all threat tables. */
  forget(id: string): void {
    this.threat.forget(id);
    this.combatants.delete(id);
  }

  // ----------------------------------------------------------- beat layer
  /** Enable/disable world orchestration. Disabling parks the scheduler but
   *  keeps escalation, so re-enabling resumes where it left off. */
  setOrchestrating(on: boolean): void {
    if (on === this.orchestrating) return;
    this.orchestrating = on;
    if (on) {
      this.beatTimer = this.beatInterval();
      if (this.lastBeat === "Quiet") this.lastBeat = "The world stirs…";
    }
  }

  /** Seconds between deterministic beats, tightened as escalation climbs. */
  private beatInterval(): number {
    return Math.max(18, BEAT_BASE_INTERVAL - this.escalation * 6);
  }

  private nudgeEscalation(delta: number): void {
    this.escalation = Math.max(0, Math.min(MAX_ESCALATION, this.escalation + delta));
  }

  /**
   * Advance the deterministic beat clock. Called by the Engine only during free
   * play (no bounded game mode active). `enemies` is the current live-hostile
   * count so the offline brain can decide whether the world needs more pressure.
   * Runs fully without any AI; the AI layer only augments via applyDirectives.
   */
  tickDirector(dt: number, enemies: number): void {
    if (!this.orchestrating || !this.hooks) return;
    this.beatTimer -= dt;
    if (this.beatTimer > 0) return;
    this.beatTimer = this.beatInterval();
    this.beatCount += 1;

    // Deterministic rotation so the cadence is reproducible (no RNG dependence):
    // mostly raids when the field is quiet, an occasional merchant, and a slow
    // escalation creep that heavier raids relax via the boss-faction push.
    if (enemies < RAID_FLOOR) {
      const strength = 1 + Math.min(2, Math.floor(this.escalation / 2));
      const boss = this.escalation >= 4 && this.beatCount % 4 === 0;
      this.runBeat(
        { op: "raid", strength, faction: boss ? "boss" : "monster" },
        "deterministic",
      );
      this.nudgeEscalation(boss ? -1 : 1);
    } else if (this.beatCount % 3 === 0) {
      this.runBeat({ op: "merchant" }, "deterministic");
    } else {
      this.runBeat({ op: "reinforce", count: 1 + (this.beatCount % 2) }, "deterministic");
      this.nudgeEscalation(1);
    }
  }

  /**
   * Apply a short, already-shaped list of AI directives. Each is clamped to the
   * bounded vocabulary before running; unknown ops are dropped. The AI only
   * nudges — it shares the exact same beat handlers as the deterministic core
   * and can never reach the engine directly. Returns how many beats ran.
   */
  applyDirectives(list: Directive[]): number {
    if (!this.orchestrating || !this.hooks) return 0;
    let ran = 0;
    for (const d of list.slice(0, MAX_AI_DIRECTIVES)) {
      if (this.runBeat(d, "ai")) ran += 1;
    }
    // A fresh AI beat resets the deterministic clock so the two don't double up.
    if (ran > 0) this.beatTimer = this.beatInterval();
    return ran;
  }

  /** Validate + execute one beat through the injected hooks. */
  private runBeat(d: Directive, source: "deterministic" | "ai"): boolean {
    const h = this.hooks;
    if (!h) return false;
    switch (d.op) {
      case "raid": {
        const strength = clampInt(d.strength, 1, 3, 1);
        const faction = d.faction === "boss" ? "boss" : "monster";
        h.raid(strength, faction);
        this.mark(faction === "boss" ? "A boss-led raid descends!" : "A raid approaches!", source);
        return true;
      }
      case "merchant":
        h.spawnMerchant();
        this.mark("A travelling merchant arrives.", source);
        return true;
      case "reinforce": {
        const count = clampInt(d.count, 1, 4, 1);
        h.reinforce(count);
        this.mark("Friendly reinforcements rally.", source);
        return true;
      }
      case "escalate":
        this.nudgeEscalation(1);
        this.mark("Tensions escalate.", source);
        return true;
      case "calm":
        this.nudgeEscalation(-1);
        this.mark("The land grows calmer.", source);
        return true;
      default:
        return false;
    }
  }

  private mark(beat: string, source: "deterministic" | "ai"): void {
    this.lastBeat = beat;
    this.beatSource = source;
    this.log.push({ message: beat, source, t: Date.now() });
    if (this.log.length > MAX_LOG) this.log.splice(0, this.log.length - MAX_LOG);
  }

  /** Serializable snapshot for the React "Director" surface. */
  status(): DirectorStatus {
    return {
      active: this.orchestrating,
      escalation: this.escalation,
      beat: this.lastBeat,
      source: this.beatSource,
      nextBeatIn: this.orchestrating ? Math.max(0, Math.ceil(this.beatTimer)) : 0,
      log: this.log.slice(),
    };
  }

  /** Full reset between worlds/modes (threat only; reputation persists). The
   *  beat scheduler is transient world state, so it resets too. */
  reset(): void {
    this.threat.clear();
    this.combatants.clear();
    this.playerPos = null;
    this.escalation = 0;
    this.beatTimer = this.beatInterval();
    this.beatCount = 0;
    this.lastBeat = "Quiet";
    this.beatSource = "deterministic";
    this.log = [];
  }
}

/** Clamp `v` to an integer in [lo, hi]; non-numbers fall back to `dflt`. */
function clampInt(v: unknown, lo: number, hi: number, dflt: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : dflt;
  return Math.max(lo, Math.min(hi, n));
}

// Re-export the faction vocabulary so callers can import everything director
// from one place.
export { FACTION, type FactionId } from "./Factions";
