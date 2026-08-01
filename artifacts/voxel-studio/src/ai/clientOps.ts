// ---------------------------------------------------------------------------
// Client-side resolution of AI world-builder ops that the bounded engine
// interpreter does not handle: "quest"/"mission" (React quest log), "savefx"
// (persist an effect preset) and "effect" carrying a saved-preset name
// (expanded to the preset's parameters before the engine's effects.spawn).
//
// Extracted from AiAlly.tsx as a pure function so it can be unit-tested with
// hostile payloads: every field is clamped HERE regardless of which path
// (server route or Puter backup) produced the action list — defense in depth
// on top of the shared sanitizer both paths already run.
// ---------------------------------------------------------------------------

import {
  coerceConfig,
  type EffectConfig,
  type EffectPreset,
} from "../effects/presets";

/** A clamped AI-authored mission request forwarded to the RPG quest layer. */
export interface AiQuestRequest {
  title: string;
  summary: string;
  goal: "kill" | "talk";
  target: string;
  count: number;
  xp: number;
}

export const QUEST_TITLE_MAX = 60;
export const QUEST_SUMMARY_MAX = 200;
export const QUEST_TARGET_MAX = 32;
export const QUEST_COUNT_MIN = 1;
export const QUEST_COUNT_MAX = 50;
export const QUEST_XP_MIN = 5;
export const QUEST_XP_MAX = 500;

export interface ResolveClientActionsHandlers {
  /** Saved effect presets the AI may reference / update by name. */
  effectPresets?: EffectPreset[];
  /** Persist an AI-authored effect preset ("savefx" op). */
  onSaveEffectPreset?: (name: string, config: EffectConfig) => void;
  /** Register an AI-authored mission ("quest" op). Returns true if accepted. */
  onQuest?: (q: AiQuestRequest) => boolean;
}

export interface ResolvedClientActions<A> {
  /** Actions to forward to the engine interpreter (client ops consumed). */
  forward: A[];
  /** How many client-resolved ops were applied (quests accepted, presets saved). */
  applied: number;
}

/**
 * Resolve the client-side ops out of an AI action list. Quest and savefx
 * actions are clamped and dispatched to their handlers (never forwarded);
 * "effect" ops referencing a saved preset are expanded with the preset's
 * (already-bounded) parameters. Everything else passes through untouched for
 * the engine interpreter, which clamps again on apply.
 */
export function resolveClientActions<T extends object>(
  actions: T[],
  {
    effectPresets = [],
    onSaveEffectPreset,
    onQuest,
  }: ResolveClientActionsHandlers,
): ResolvedClientActions<T> {
  let applied = 0;
  const forward: T[] = [];
  for (const raw of actions) {
    const a = raw as Record<string, unknown>;
    const op = String(a.op ?? "").toLowerCase();
    if (op === "quest" || op === "mission") {
      // Missions are a React-side concern (quest log lives in useRpg), so
      // clamp + forward here instead of sending to the engine interpreter.
      if (onQuest) {
        const goal =
          String(a.goal ?? "kill").toLowerCase() === "talk"
            ? ("talk" as const)
            : ("kill" as const);
        const rawCount = Number(a.count);
        const rawXp = Number(a.xp);
        const ok = onQuest({
          title:
            (typeof a.title === "string" &&
              a.title.trim().slice(0, QUEST_TITLE_MAX)) ||
            "New Mission",
          summary:
            typeof a.note === "string" ? a.note.slice(0, QUEST_SUMMARY_MAX) : "",
          goal,
          target: String(a.kind ?? (goal === "kill" ? "stalker" : "guide"))
            .toLowerCase()
            .slice(0, QUEST_TARGET_MAX),
          count: Number.isFinite(rawCount)
            ? Math.max(QUEST_COUNT_MIN, Math.min(QUEST_COUNT_MAX, Math.round(rawCount)))
            : 1,
          xp: Number.isFinite(rawXp)
            ? Math.max(QUEST_XP_MIN, Math.min(QUEST_XP_MAX, Math.round(rawXp)))
            : 50,
        });
        if (ok) applied++;
      }
      continue;
    }
    if (op === "savefx" || op === "saveeffect") {
      const name =
        typeof a.note === "string" ? a.note : (a as { name?: unknown }).name;
      if (onSaveEffectPreset && typeof name === "string" && name.trim()) {
        // coerceConfig bounds every field (known effect kind, hex color,
        // clamped scale/count, capped text) regardless of what arrived.
        onSaveEffectPreset(name, coerceConfig(a));
        applied++;
      }
      continue;
    }
    if (op === "effect") {
      const presetName = (a as { preset?: unknown }).preset;
      if (typeof presetName === "string" && presetName.trim()) {
        const p = effectPresets.find(
          (q) => q.name.toLowerCase() === presetName.trim().toLowerCase(),
        );
        if (p) {
          forward.push({
            ...a,
            effect: a.effect ?? p.effect,
            color: a.color ?? p.color,
            scale: a.scale ?? p.scale,
            count: a.count ?? p.count,
            text: a.text ?? p.text,
            crit: a.crit ?? p.crit,
          } as T);
          continue;
        }
      }
    }
    forward.push(raw);
  }
  return { forward, applied };
}
