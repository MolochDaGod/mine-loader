/**
 * Mission runtime: pure functions that turn engine events (kills, loot,
 * reaching a spot) into quest-log progress for accepted custom missions.
 * Kept free of engine/React imports so it's headless unit-testable.
 */
import type { CustomMissionDef } from "./customContent";
import type { QuestEntry } from "./gameTypes";

/** An event the game surfaces to the mission tracker. */
export type MissionEvent =
  | { type: "kill"; customId: string | null; isBoss: boolean }
  | { type: "collect"; itemId: string; count: number }
  | { type: "reach"; missionId: string };

/** Total progress needed to finish a mission's objective. */
export function missionGoal(m: CustomMissionDef): number {
  if (m.objective.type === "reach") return 1;
  return Math.max(1, m.objective.count);
}

/** Human-readable one-liner for a mission's objective (quest log subtitle). */
export function missionObjectiveLabel(m: CustomMissionDef): string {
  const o = m.objective;
  if (o.type === "kill") {
    const who =
      o.target === "any" ? "foes" : o.target === "boss" ? "bosses" : "target foes";
    return `Defeat ${o.count} ${who}`;
  }
  if (o.type === "collect")
    return `Collect ${o.count} ${o.itemName || o.itemId}`;
  return `Reach the marked spot (${Math.round(o.x)}, ${Math.round(o.z)})`;
}

/** The quest-log entry created when a player accepts a mission. */
export function questFromMission(m: CustomMissionDef): QuestEntry {
  return {
    id: `mission_${m.id}`,
    npcId: "",
    title: m.title,
    accepted: true,
    completed: false,
    missionId: m.id,
    progress: 0,
    goal: missionGoal(m),
  };
}

/**
 * A progress delta produced by applying one event to the accepted quests.
 * Deliberately carries a DELTA, not an absolute progress value: several
 * events can fire within one render cycle (multi-stack loot, rapid kills),
 * so the authoritative accumulation happens inside the save's functional
 * updater — precomputing absolutes from a snapshot would drop increments.
 */
export interface MissionUpdate {
  questId: string;
  delta: number;
  goal: number;
  mission: CustomMissionDef;
}

/** Does `ev` advance `m`'s objective, and by how much? */
function eventDelta(m: CustomMissionDef, ev: MissionEvent): number {
  const o = m.objective;
  if (ev.type === "kill" && o.type === "kill") {
    if (o.target === "any") return 1;
    if (o.target === "boss") return ev.isBoss ? 1 : 0;
    return ev.customId === o.target ? 1 : 0;
  }
  if (ev.type === "collect" && o.type === "collect") {
    return ev.itemId === o.itemId ? Math.max(0, ev.count) : 0;
  }
  if (ev.type === "reach" && o.type === "reach") {
    return ev.missionId === m.id ? 1 : 0;
  }
  return 0;
}

/**
 * Apply one event to the current quest log. Returns a delta update per
 * affected (accepted, not-yet-completed) mission quest — the caller folds
 * these into the save (accumulating against the LIVE save state, granting
 * rewards on the completion transition).
 */
export function applyMissionEvent(
  missions: CustomMissionDef[],
  quests: QuestEntry[],
  ev: MissionEvent,
): MissionUpdate[] {
  const updates: MissionUpdate[] = [];
  for (const q of quests) {
    if (!q.missionId || q.completed || !q.accepted) continue;
    const mission = missions.find((m) => m.id === q.missionId);
    if (!mission) continue;
    const delta = eventDelta(mission, ev);
    if (delta <= 0) continue;
    updates.push({
      questId: q.id,
      delta,
      goal: missionGoal(mission),
      mission,
    });
  }
  return updates;
}
