/**
 * Creator content: player-authored foe/boss definitions, missions, and
 * movement presets. All of it rides `SceneDoc.custom`, so it persists with the
 * per-user save, exports/imports inside `.world.json` files, flows through
 * share links, and relays to co-op joiners with the rest of the scene.
 *
 * Everything here is pure data + clamped normalizers (mirroring normalizeMap):
 * a hostile or garbage blob can never drive runaway stats, NaN physics, or
 * unbounded arrays into the engine.
 */

/** Structurally identical to items.ts `LootStack` (kept local so this module
 *  stays import-cycle-free: items → gameTypes → editorTypes → here). */
export interface CustomLootStack {
  id: string;
  name: string;
  emoji: string;
  count: number;
  model?: string;
}

/** Which strike animation family a custom foe swings with. "auto" keeps the
 *  rig's own style (sword for armed models, punches otherwise). */
export type FoeStyleChoice = "auto" | "unarmed" | "sword";

/** A player-authored hostile: stats + enrage staging + a loot table. Linked
 *  from an NPC via `customFoeId` when its behavior is enemy/boss. */
export interface CustomFoeDef {
  id: string;
  name: string;
  /** Boss foes drive the boss HUD bar, heavier knockback resistance, and can
   *  multi-stage enrage with AOE slams. */
  boss: boolean;
  hp: number;
  speed: number;
  dmg: number;
  reach: number;
  /** Horizontal engage distance (the vertical band stays engine-fixed). */
  aggro: number;
  /** Attack wind-up in seconds — lower = harder to react to. */
  windup: number;
  /** Enrage stages (bosses only): 1 = never enrages, 2 = enrage at 50% HP,
   *  3 = second enrage at 25% HP. Non-boss foes are always stage 1. */
  stages: number;
  /** AOE slam radius once enraged (bosses only; 0 disables slams). */
  aoeRadius: number;
  style: FoeStyleChoice;
  /** Weapon model key (TOOLS/WEAPONS catalog) shown in the foe's hand; null =
   *  derive from attack style (sword → knight sword, unarmed → nothing). */
  weaponModel: string | null;
  /** Dropped straight into the player's bag when this foe dies. */
  loot: CustomLootStack[];
}

export type MissionObjective =
  | {
      type: "kill";
      /** "any" = every hostile counts, "boss" = boss kills only, otherwise a
       *  custom foe def id — only kills of that authored foe count. */
      target: string;
      count: number;
    }
  | { type: "collect"; itemId: string; itemName: string; count: number }
  | { type: "reach"; x: number; y: number; z: number; radius: number };

/** A player-authored mission: one objective + rewards. Accepting one creates a
 *  quest-log entry that tracks progress and auto-completes. */
export interface CustomMissionDef {
  id: string;
  title: string;
  description: string;
  objective: MissionObjective;
  rewardXp: number;
  rewardItems: CustomLootStack[];
}

/** Play-mode movement tuning. The active preset is applied on entering Play. */
export interface MovementPreset {
  id: string;
  name: string;
  walkSpeed: number;
  sprintSpeed: number;
  jumpPower: number;
  gravity: number;
  swimSpeed: number;
  /** Parachute descent rate (positive; the engine falls at -this). */
  parachuteFall: number;
  /** Parachute forward glide along the look heading. */
  parachuteDrift: number;
}

/** The whole Creator payload carried on `SceneDoc.custom`. */
export interface CustomContent {
  foes: CustomFoeDef[];
  missions: CustomMissionDef[];
  movement: MovementPreset[];
  /** Movement preset applied in Play mode; null/absent = engine defaults. */
  activeMovementId: string | null;
}

/* ------------------------------------------------------------------ */
/* Defaults                                                            */
/* ------------------------------------------------------------------ */

/** SI play locomotion (1 unit = 1 m). Walk ≈ one human-height per second. */
export const SI_WALK_MPS = 1.8;
export const SI_SPRINT_MPS = 4.8;
export const SI_SWIM_MPS = 1.6;

/** Engine-default movement values (mirrors the hardcoded Play-mode physics).
 *  jumpPower ≈ +0.5m apex over the prior 8.5 / g=25 baseline (see gunCombat.boostJumpPower). */
export const DEFAULT_MOVEMENT: Omit<MovementPreset, "id" | "name"> = {
  walkSpeed: SI_WALK_MPS,
  sprintSpeed: SI_SPRINT_MPS,
  jumpPower: 9.86,
  gravity: 25,
  swimSpeed: SI_SWIM_MPS,
  parachuteFall: 2.6,
  parachuteDrift: 2.4,
};

export function emptyCustom(): CustomContent {
  return { foes: [], missions: [], movement: [], activeMovementId: null };
}

export function defaultFoeDef(id: string, boss = false): CustomFoeDef {
  return {
    id,
    name: boss ? "Custom Boss" : "Custom Foe",
    boss,
    hp: boss ? 320 : 60,
    speed: boss ? 3.2 : 2.6,
    dmg: boss ? 5 : 2,
    reach: boss ? 4.2 : 2.2,
    aggro: boss ? 55 : 18,
    windup: boss ? 0.8 : 0.55,
    stages: boss ? 3 : 1,
    aoeRadius: boss ? 6 : 0,
    style: "auto",
    weaponModel: null,
    loot: [],
  };
}

export function defaultMissionDef(id: string): CustomMissionDef {
  return {
    id,
    title: "New Mission",
    description: "",
    objective: { type: "kill", target: "any", count: 3 },
    rewardXp: 50,
    rewardItems: [],
  };
}

export function defaultMovementPreset(id: string): MovementPreset {
  return { id, name: "New Preset", ...DEFAULT_MOVEMENT };
}

/* ------------------------------------------------------------------ */
/* Clamped normalization (untrusted JSON → safe defs)                  */
/* ------------------------------------------------------------------ */

const MAX_DEFS = 32;
const MAX_LOOT = 8;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const num = (v: unknown, d: number, lo: number, hi: number) =>
  clamp(typeof v === "number" && Number.isFinite(v) ? v : d, lo, hi);
const str = (v: unknown, d = "", max = 80) =>
  typeof v === "string" ? v.slice(0, max) : d;

function normalizeLoot(raw: unknown): CustomLootStack[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomLootStack[] = [];
  for (const entry of raw.slice(0, MAX_LOOT)) {
    const l = (entry ?? {}) as Partial<CustomLootStack>;
    const id = str(l.id, "", 64);
    if (!id) continue;
    out.push({
      id,
      name: str(l.name, id, 64),
      emoji: str(l.emoji, "📦", 8),
      count: Math.round(num(l.count, 1, 1, 999)),
      ...(typeof l.model === "string" ? { model: l.model.slice(0, 64) } : {}),
    });
  }
  return out;
}

export function normalizeFoeDef(raw: unknown): CustomFoeDef | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CustomFoeDef>;
  const id = str(r.id, "", 64);
  if (!id) return null;
  const boss = !!r.boss;
  const styleRaw = str(r.style, "auto", 16);
  const style: FoeStyleChoice =
    styleRaw === "unarmed" || styleRaw === "sword" ? styleRaw : "auto";
  return {
    id,
    name: str(r.name, boss ? "Custom Boss" : "Custom Foe", 40) || "Custom Foe",
    boss,
    hp: Math.round(num(r.hp, boss ? 320 : 60, 5, 5000)),
    speed: num(r.speed, boss ? 3.2 : 2.6, 0.5, 12),
    dmg: Math.round(num(r.dmg, boss ? 5 : 2, 0, 200)),
    reach: num(r.reach, boss ? 4.2 : 2.2, 1, 10),
    aggro: num(r.aggro, boss ? 55 : 18, 2, 120),
    windup: num(r.windup, boss ? 0.8 : 0.55, 0.2, 3),
    stages: boss ? Math.round(num(r.stages, 3, 1, 3)) : 1,
    aoeRadius: boss ? num(r.aoeRadius, 6, 0, 20) : 0,
    style,
    weaponModel: str(r.weaponModel ?? "", "", 64) || null,
    loot: normalizeLoot(r.loot),
  };
}

function normalizeObjective(raw: unknown): MissionObjective {
  const o = (raw ?? {}) as { type?: unknown } & Record<string, unknown>;
  if (o.type === "collect") {
    const itemId = str(o.itemId, "", 64);
    return {
      type: "collect",
      itemId,
      itemName: str(o.itemName, itemId, 64),
      count: Math.round(num(o.count, 1, 1, 999)),
    };
  }
  if (o.type === "reach") {
    return {
      type: "reach",
      x: num(o.x, 0, -4096, 4096),
      y: num(o.y, 0, -256, 512),
      z: num(o.z, 0, -4096, 4096),
      radius: num(o.radius, 3, 1, 64),
    };
  }
  return {
    type: "kill",
    target: str((o as { target?: unknown }).target, "any", 64) || "any",
    count: Math.round(num(o.count, 1, 1, 999)),
  };
}

export function normalizeMissionDef(raw: unknown): CustomMissionDef | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CustomMissionDef>;
  const id = str(r.id, "", 64);
  if (!id) return null;
  return {
    id,
    title: str(r.title, "Mission", 60) || "Mission",
    description: str(r.description, "", 240),
    objective: normalizeObjective(r.objective),
    rewardXp: Math.round(num(r.rewardXp, 50, 0, 10000)),
    rewardItems: normalizeLoot(r.rewardItems),
  };
}

export function normalizeMovementPreset(raw: unknown): MovementPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<MovementPreset>;
  const id = str(r.id, "", 64);
  if (!id) return null;
  const d = DEFAULT_MOVEMENT;
  return {
    id,
    name: str(r.name, "Preset", 40) || "Preset",
    walkSpeed: num(r.walkSpeed, d.walkSpeed, 1, 20),
    sprintSpeed: num(r.sprintSpeed, d.sprintSpeed, 1, 30),
    jumpPower: num(r.jumpPower, d.jumpPower, 2, 25),
    gravity: num(r.gravity, d.gravity, 4, 80),
    swimSpeed: num(r.swimSpeed, d.swimSpeed, 1, 12),
    parachuteFall: num(r.parachuteFall, d.parachuteFall, 0.5, 10),
    parachuteDrift: num(r.parachuteDrift, d.parachuteDrift, 0, 12),
  };
}

/** Normalize a possibly-partial/hostile custom blob. Returns null when there's
 *  nothing authored, keeping old scenes byte-identical. */
export function normalizeCustom(raw: unknown): CustomContent | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CustomContent>;
  const dedupe = <T extends { id: string }>(list: T[]): T[] => {
    const seen = new Set<string>();
    return list.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  };
  const foes = dedupe(
    (Array.isArray(r.foes) ? r.foes : [])
      .slice(0, MAX_DEFS)
      .map(normalizeFoeDef)
      .filter((f): f is CustomFoeDef => !!f),
  );
  const missions = dedupe(
    (Array.isArray(r.missions) ? r.missions : [])
      .slice(0, MAX_DEFS)
      .map(normalizeMissionDef)
      .filter((m): m is CustomMissionDef => !!m),
  );
  const movement = dedupe(
    (Array.isArray(r.movement) ? r.movement : [])
      .slice(0, MAX_DEFS)
      .map(normalizeMovementPreset)
      .filter((p): p is MovementPreset => !!p),
  );
  const activeId = str(r.activeMovementId, "", 64);
  const activeMovementId = movement.some((p) => p.id === activeId)
    ? activeId
    : null;
  if (!foes.length && !missions.length && !movement.length) return null;
  return { foes, missions, movement, activeMovementId };
}

/* ------------------------------------------------------------------ */
/* Engine resolution helpers                                           */
/* ------------------------------------------------------------------ */

/** Resolved per-frame movement numbers the engine actually integrates with. */
export interface MovementTuning {
  walkSpeed: number;
  sprintSpeed: number;
  jumpPower: number;
  gravity: number;
  swimSpeed: number;
  parachuteFall: number;
  parachuteDrift: number;
}

/** Pick the active movement preset out of a scene's custom content, falling
 *  back to engine defaults. Values are re-clamped so the engine can trust them
 *  even if a def was mutated after normalization. */
export function resolveMovement(
  custom: CustomContent | null | undefined,
): MovementTuning {
  const d = DEFAULT_MOVEMENT;
  const p =
    custom?.activeMovementId != null
      ? custom.movement.find((m) => m.id === custom.activeMovementId)
      : undefined;
  if (!p) return { ...d };
  return {
    walkSpeed: num(p.walkSpeed, d.walkSpeed, 1, 20),
    sprintSpeed: num(p.sprintSpeed, d.sprintSpeed, 1, 30),
    jumpPower: num(p.jumpPower, d.jumpPower, 2, 25),
    gravity: num(p.gravity, d.gravity, 4, 80),
    swimSpeed: num(p.swimSpeed, d.swimSpeed, 1, 12),
    parachuteFall: num(p.parachuteFall, d.parachuteFall, 0.5, 10),
    parachuteDrift: num(p.parachuteDrift, d.parachuteDrift, 0, 12),
  };
}

/** Stats the engine folds into a Foe built from a custom def. Re-clamped at
 *  the point of use (same reasoning as resolveMovement). */
export interface ResolvedFoeStats {
  name: string;
  isBoss: boolean;
  hp: number;
  speed: number;
  dmg: number;
  reach: number;
  aggro: number;
  windup: number;
  maxStage: number;
  aoeRadius: number;
  style: FoeStyleChoice;
  /** validated at attach time against the model catalog; unknown keys no-op */
  weaponModel: string | null;
  loot: CustomLootStack[];
}

export function resolveFoeStats(def: CustomFoeDef): ResolvedFoeStats {
  const boss = !!def.boss;
  return {
    name: def.name || (boss ? "Boss" : "Enemy"),
    isBoss: boss,
    hp: Math.round(num(def.hp, boss ? 320 : 60, 5, 5000)),
    speed: num(def.speed, boss ? 3.2 : 2.6, 0.5, 12),
    dmg: Math.round(num(def.dmg, boss ? 5 : 2, 0, 200)),
    reach: num(def.reach, boss ? 4.2 : 2.2, 1, 10),
    aggro: num(def.aggro, boss ? 55 : 18, 2, 120),
    windup: num(def.windup, boss ? 0.8 : 0.55, 0.2, 3),
    maxStage: boss ? Math.round(num(def.stages, 3, 1, 3)) : 1,
    aoeRadius: boss ? num(def.aoeRadius, 6, 0, 20) : 0,
    style: def.style === "unarmed" || def.style === "sword" ? def.style : "auto",
    weaponModel:
      typeof def.weaponModel === "string" && def.weaponModel
        ? def.weaponModel.slice(0, 64)
        : null,
    loot: normalizeLoot(def.loot),
  };
}
