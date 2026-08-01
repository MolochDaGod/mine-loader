// ---------------------------------------------------------------------------
// Factions — who is friend, foe or stranger.
// ---------------------------------------------------------------------------
// Framework-free (imports NOTHING) so any layer can reason about allegiance
// without pulling in THREE/Engine. A faction is just a stable string id; the
// FactionRegistry holds a SYMMETRIC relationship matrix (ally/neutral/hostile)
// plus a per-faction reputation toward the player in [-100,100] (used by the
// economy + social layers). Every lookup is total: an unknown pair is neutral,
// and a faction is always allied with itself.
//
// This is the data spine the DirectorSystem uses to decide which entities seek,
// fight or ignore one another. Like blocks/creatures it is data-driven — new
// factions/relations are registered, never wired into the engine core.
// ---------------------------------------------------------------------------

/** A faction identity. Plain string so packs can introduce their own. */
export type FactionId = string;

/** How two factions regard one another. */
export type Disposition = "ally" | "neutral" | "hostile";

/** The built-in factions of the sandbox world. */
export const FACTION = {
  /** The player and anything fighting on the player's side (allies/companions). */
  PLAYER: "player",
  /** Townsfolk: friendly to the player, defends itself against monsters. */
  VILLAGE: "village",
  /** Neutral wildlife: skittish, fights no one unless provoked. */
  WILD: "wild",
  /** Hostile monsters/enemies that hunt the player + village. */
  MONSTER: "monster",
  /** Bosses — their own faction so a mode can pit everyone against them. */
  BOSS: "boss",
} as const;

/** Reputation is clamped to this symmetric range. */
export const REPUTATION_MIN = -100;
export const REPUTATION_MAX = 100;

/** Order a pair into a single canonical key so the matrix stays symmetric. */
function relKey(a: FactionId, b: FactionId): string {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

function clampRep(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < REPUTATION_MIN ? REPUTATION_MIN : v > REPUTATION_MAX ? REPUTATION_MAX : v;
}

export class FactionRegistry {
  private relations = new Map<string, Disposition>();
  private reputation = new Map<FactionId, number>();
  private known = new Set<FactionId>();

  /** Declare a faction exists (so listing/iteration sees it). Idempotent. */
  register(id: FactionId): void {
    this.known.add(id);
    if (!this.reputation.has(id)) this.reputation.set(id, 0);
  }

  list(): FactionId[] {
    return [...this.known];
  }

  /** Set the SYMMETRIC disposition between two distinct factions. */
  setRelation(a: FactionId, b: FactionId, d: Disposition): void {
    this.register(a);
    this.register(b);
    if (a === b) return; // a faction's relation to itself is always "ally"
    this.relations.set(relKey(a, b), d);
  }

  /** Total disposition lookup: self => ally, unknown pair => neutral. */
  disposition(a: FactionId, b: FactionId): Disposition {
    if (a === b) return "ally";
    return this.relations.get(relKey(a, b)) ?? "neutral";
  }

  areHostile(a: FactionId, b: FactionId): boolean {
    return this.disposition(a, b) === "hostile";
  }

  areAllied(a: FactionId, b: FactionId): boolean {
    return this.disposition(a, b) === "ally";
  }

  // -- reputation (the player's standing with a faction) ---------------------
  getReputation(id: FactionId): number {
    return this.reputation.get(id) ?? 0;
  }

  setReputation(id: FactionId, value: number): void {
    this.register(id);
    this.reputation.set(id, clampRep(value));
  }

  adjustReputation(id: FactionId, delta: number): number {
    const next = clampRep(this.getReputation(id) + (Number.isFinite(delta) ? delta : 0));
    this.reputation.set(id, next);
    this.known.add(id);
    return next;
  }
}

/**
 * The default sandbox allegiances:
 *   - player + village are allied; both are hostile to monster + boss.
 *   - monster + boss are allied (they share the player as a foe).
 *   - wild is neutral to everyone (skittish wildlife).
 */
export function createDefaultFactions(): FactionRegistry {
  const reg = new FactionRegistry();
  for (const f of Object.values(FACTION)) reg.register(f);

  reg.setRelation(FACTION.PLAYER, FACTION.VILLAGE, "ally");
  reg.setRelation(FACTION.PLAYER, FACTION.MONSTER, "hostile");
  reg.setRelation(FACTION.PLAYER, FACTION.BOSS, "hostile");
  reg.setRelation(FACTION.VILLAGE, FACTION.MONSTER, "hostile");
  reg.setRelation(FACTION.VILLAGE, FACTION.BOSS, "hostile");
  reg.setRelation(FACTION.MONSTER, FACTION.BOSS, "ally");

  // Wild stays neutral to all (the registry default), so no relations needed.
  return reg;
}
