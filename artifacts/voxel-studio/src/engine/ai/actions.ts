import * as THREE from "three";
import { ChunkWorld } from "../core/ChunkWorld";
import { GeneratorRegistry, GeneratorParams } from "../generators/GeneratorRegistry";
import { EffectsSystem } from "../effects/EffectsSystem";
import { SpellLibrary } from "../effects/SpellLibrary";
import { CombatSystem } from "../combat/CombatSystem";
import { CreatureSystem } from "../creatures/CreatureSystem";
import { NpcSystem } from "../npc/NpcSystem";
import { MAX_ACTIONS, clampXZ, clampY } from "../core/constants";
import { hexToInt, normalizeHex } from "../palette";

// ---------------------------------------------------------------------------
// AI operation layer — the flat action contract the AI ally returns and the
// bounded interpreter that applies it to the modular engine.
// ---------------------------------------------------------------------------
// Keeping actions as a flat `{ op, ...args }` list (rather than executable code)
// makes the contract robust to model output and trivially safe: every op is
// dispatched through the registries, every coordinate is clamped to world
// bounds, and the number of actions per response is capped. New ops map cleanly
// onto generators / effects / combat without widening the engine's surface.
// ---------------------------------------------------------------------------

export interface AiAction {
  op: string;
  x?: number | null;
  y?: number | null;
  z?: number | null;
  x2?: number | null;
  y2?: number | null;
  z2?: number | null;
  radius?: number | null;
  height?: number | null;
  color?: string | null;
  color2?: string | null;
  seed?: number | null;
  /** Effect name for the "effect" op (e.g. "burst", "impact"). */
  effect?: string | null;
  /** Named spell for the "spell" op (e.g. "fireball", "chain_lightning"). */
  spell?: string | null;
  /** Visual scale multiplier for the "spell"/"effect" ops. */
  scale?: number | null;
  /** Floating text for the "effect" op when effect = "popup". */
  text?: string | null;
  /** Critical-hit flag for the "effect" op (bigger/gold variants). */
  crit?: boolean | null;
  /** Creature kind for the "spawncreature"/"spawnswarm" ops. */
  kind?: string | null;
  /** Particle count for effects, or creature count for spawn ops. */
  count?: number | null;
  note?: string | null;
  /** Mood override for spawn ops: "aggressive" or "peaceful". */
  behavior?: string | null;
  /** Quest title for the "quest" op (handled client-side by AiAlly). */
  title?: string | null;
  /** Quest objective kind for the "quest" op: "kill" or "talk". */
  goal?: string | null;
  /** Quest XP reward for the "quest" op. */
  xp?: number | null;
  /** Raid flavour for the "directive" op: "monster" or "boss". */
  faction?: string | null;
}

/** A validated world-flow beat forwarded to the engine's director. */
export interface AiDirective {
  op: "raid" | "merchant" | "reinforce" | "escalate" | "calm";
  strength?: number;
  count?: number;
  faction?: "monster" | "boss";
}

const DIRECTIVE_OPS = new Set(["raid", "merchant", "reinforce", "escalate", "calm"]);

/** Parse the spawn-op mood override; anything unrecognised = no override. */
function moodOf(v: string | null | undefined): "peaceful" | "aggressive" | undefined {
  const s = (v || "").toLowerCase();
  if (s === "aggressive" || s === "hostile") return "aggressive";
  if (s === "peaceful" || s === "passive" || s === "docile") return "peaceful";
  return undefined;
}

/**
 * Minimal camera surface the AI keyframe ops drive. Structural (not the
 * concrete CameraManager) so this module stays decoupled from the camera class.
 */
export interface AiCameraDeps {
  addKeyframeLookAt(
    px: number,
    py: number,
    pz: number,
    tx: number,
    ty: number,
    tz: number,
    fov?: number,
  ): void;
  clearKeyframes(): void;
  playCinematic(duration: number): void;
}

export interface AiDeps {
  world: ChunkWorld;
  generators: GeneratorRegistry;
  effects: EffectsSystem;
  spells: SpellLibrary;
  combat: CombatSystem;
  creatures: CreatureSystem;
  npcs: NpcSystem;
  camera: AiCameraDeps;
  /** Fallback color when an action omits one. */
  defaultColor: string;
  /** Optional world-flow hook: apply one bounded director directive. */
  applyDirective?: (d: AiDirective) => void;
}

/** Most spell VFX a single AI batch may fire (they are heavy composites). */
const MAX_SPELL_CASTS = 8;

function num(v: number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : null;
}

/** Clamp a spell scale multiplier to a sane visual range. */
function clampScale(v: number | null | undefined): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.max(0.25, Math.min(4, n));
}

/**
 * Apply a bounded, capped list of AI actions. Returns the number successfully
 * applied. Malformed actions are skipped rather than throwing.
 */
export function applyAiActions(actions: AiAction[], deps: AiDeps): number {
  const { world, generators, effects, spells, combat, creatures, npcs, camera, defaultColor } =
    deps;
  let applied = 0;
  // Spells are heavy composite VFX — cap how many one AI batch can fire.
  let spellCasts = 0;

  for (const act of actions.slice(0, MAX_ACTIONS)) {
    const op = (act.op || "").toLowerCase();
    const x = num(act.x);
    const y = num(act.y);
    const z = num(act.z);
    const color = hexToInt(normalizeHex(act.color, defaultColor));
    const color2 = hexToInt(normalizeHex(act.color2, defaultColor));

    try {
      if (op === "set" && x !== null && y !== null && z !== null) {
        world.setColor(clampXZ(x), clampY(y), clampXZ(z), color);
      } else if (op === "fill" || op === "box") {
        const params = boxParams(act, x, y, z, color);
        if (params) generators.run("box", world, params);
      } else if (op === "remove") {
        const params = boxParams(act, x, y, z, color);
        if (params) generators.run("removebox", world, params);
      } else if (op === "sphere" && x !== null && y !== null && z !== null) {
        generators.run("sphere", world, { x, y, z, radius: num(act.radius) ?? 3, color });
      } else if (op === "cylinder" && x !== null && y !== null && z !== null) {
        generators.run("cylinder", world, {
          x,
          y,
          z,
          radius: num(act.radius) ?? 2,
          height: num(act.height) ?? 4,
          color,
        });
      } else if (op === "recolor") {
        world.recolor(normalizeHex(act.color, "#737d8c"), normalizeHex(act.color2, defaultColor));
      } else if (op === "terrain") {
        generators.run("terrain", world, {
          seed: num(act.seed) ?? Math.floor(Math.random() * 99999),
          color,
          color2,
        });
      } else if (op === "flat") {
        generators.run("flat", world, { color, radius: num(act.radius) ?? 24 });
      } else if (op === "spawntarget" && x !== null && y !== null && z !== null) {
        combat.spawnTarget(clampXZ(x), clampY(y), clampXZ(z));
      } else if (op === "spawncreature" && x !== null && z !== null) {
        const kind = (act.kind || "critter").toLowerCase();
        if (!creatures.spawn(kind, clampXZ(x), clampXZ(z), { mood: moodOf(act.behavior) }))
          continue;
      } else if (op === "spawnswarm") {
        const kind = (act.kind || "swarmling").toLowerCase();
        const cx = x !== null ? clampXZ(x) : 0;
        const cz = z !== null ? clampXZ(z) : 0;
        const n = Math.max(1, Math.min(120, num(act.count) ?? 30));
        if (creatures.spawnMany(kind, n, cx, cz, 14, { mood: moodOf(act.behavior) }) === 0)
          continue;
      } else if (op === "directive") {
        // World-flow beat: validate the verb against the director's bounded
        // vocabulary and forward. The director clamps strength/count again.
        const verb = (act.kind || "").toLowerCase();
        if (!deps.applyDirective || !DIRECTIVE_OPS.has(verb)) continue;
        const fac = (act.faction || "").toLowerCase();
        deps.applyDirective({
          op: verb as AiDirective["op"],
          strength: Math.max(1, Math.min(3, num(act.count) ?? 1)),
          count: Math.max(1, Math.min(4, num(act.count) ?? 1)),
          faction: fac === "boss" ? "boss" : "monster",
        });
      } else if (op === "spawnnpc" && x !== null && z !== null) {
        const kind = (act.kind || "guide").toLowerCase();
        if (npcs.spawn(kind, clampXZ(x), clampXZ(z)) === null) continue;
      } else if (op === "effect" && x !== null && y !== null && z !== null) {
        const name = (act.effect || "burst").toLowerCase();
        if (
          !effects.spawn(name, {
            position: new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5),
            color,
            count: Math.max(1, Math.min(60, num(act.count) ?? 18)),
            scale: clampScale(act.scale),
            text: typeof act.text === "string" ? act.text.slice(0, 16) : undefined,
            crit: act.crit === true,
          })
        ) {
          continue;
        }
      } else if (op === "spell" && x !== null && y !== null && z !== null) {
        // Bounded named spell VFX: clamp coords + scale, validate the name
        // against the library, and cap how many a single batch can fire.
        if (spellCasts >= MAX_SPELL_CASTS) continue;
        const name = (act.spell || act.effect || "").toLowerCase();
        if (!spells.has(name)) continue;
        const scale = clampScale(act.scale);
        const cast = effects.spawn(name, {
          position: new THREE.Vector3(clampXZ(x) + 0.5, clampY(y) + 0.5, clampXZ(z) + 0.5),
          scale,
        });
        if (!cast) continue;
        spellCasts++;
      } else if (op === "clear") {
        world.clear();
      } else if (op === "keyframe" && x !== null && y !== null && z !== null) {
        // Author a cinematic camera keyframe: position (x,y,z) looking toward
        // the target (x2,y2,z2), defaulting the target to the world origin.
        const tx = num(act.x2);
        const ty = num(act.y2);
        const tz = num(act.z2);
        camera.addKeyframeLookAt(
          clampXZ(x),
          clampY(y),
          clampXZ(z),
          tx !== null ? clampXZ(tx) : 0,
          ty !== null ? clampY(ty) : 0,
          tz !== null ? clampXZ(tz) : 0,
        );
      } else if (op === "clearkeyframes") {
        camera.clearKeyframes();
      } else if (op === "playcamera") {
        const dur = Math.max(2, Math.min(20, num(act.count) ?? 8));
        camera.playCinematic(dur);
      } else {
        continue;
      }
      applied++;
    } catch {
      /* skip malformed action */
    }
  }

  world.flush();
  return applied;
}

function boxParams(
  act: AiAction,
  x: number | null,
  y: number | null,
  z: number | null,
  color: number,
): GeneratorParams | null {
  const x2 = num(act.x2) ?? x;
  const y2 = num(act.y2) ?? y;
  const z2 = num(act.z2) ?? z;
  if (x === null || y === null || z === null || x2 === null || y2 === null || z2 === null) {
    return null;
  }
  return { x, y, z, x2, y2, z2, color };
}
