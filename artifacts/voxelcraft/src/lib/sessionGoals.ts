/**
 * First-session goals → QuestEntry + progress tracking for clear play loop.
 */

import type { QuestEntry } from "./gameTypes";

export type SessionGoalId =
  | "mine_stone"
  | "craft_table"
  | "survive_dusk"
  | "harvest_tree"
  | "defeat_foe";

export interface SessionGoal {
  id: SessionGoalId;
  title: string;
  blurb: string;
  /** Soft target for UI progress (optional) */
  target?: number;
}

/** Survival / overworld first 10 minutes */
export const SURVIVAL_SESSION_GOALS: SessionGoal[] = [
  {
    id: "harvest_tree",
    title: "Gather wood",
    blurb: "Punch or axe a tree until you have 8+ wood.",
    target: 8,
  },
  {
    id: "mine_stone",
    title: "Mine stone",
    blurb: "Break stone underground or on cliffs (need pick).",
    target: 8,
  },
  {
    id: "craft_table",
    title: "Craft a workbench",
    blurb: "Open craft (bench / grid) and place a crafting table.",
    target: 1,
  },
  {
    id: "survive_dusk",
    title: "Survive until night",
    blurb: "Light campfires / torches before the night spike.",
    target: 1,
  },
];

/** Island / sector pads — harvest + fight */
export const ISLAND_SESSION_GOALS: SessionGoal[] = [
  {
    id: "harvest_tree",
    title: "Harvest a node",
    blurb: "Use the right tool on trees, rocks, or ore (harvest kit).",
    target: 3,
  },
  {
    id: "defeat_foe",
    title: "Clear a hostile",
    blurb: "Engage an enemy NPC (pathfind + foe brain).",
    target: 1,
  },
  {
    id: "craft_table",
    title: "Use a station",
    blurb: "E-interact forge, workbench, or chest on the pad.",
    target: 1,
  },
];

export function sessionGoalsForMode(
  mode: "survival" | "island" | "arena" | "unknown",
): SessionGoal[] {
  if (mode === "survival") return SURVIVAL_SESSION_GOALS;
  if (mode === "island" || mode === "arena") return ISLAND_SESSION_GOALS;
  return SURVIVAL_SESSION_GOALS.slice(0, 2);
}

/** One-line boot tip for toast */
export function sessionBootTip(
  mode: "survival" | "island" | "arena" | "unknown",
): string {
  const g = sessionGoalsForMode(mode)[0];
  return g ? `Goal: ${g.title} — ${g.blurb}` : "Explore, harvest, craft, fight.";
}

export const SESSION_QUEST_PREFIX = "session_";

export function sessionQuestId(goalId: SessionGoalId): string {
  return `${SESSION_QUEST_PREFIX}${goalId}`;
}

/** Convert goals → quest log entries (idempotent accept). */
export function goalsToQuestEntries(
  mode: "survival" | "island" | "arena" | "unknown",
): QuestEntry[] {
  return sessionGoalsForMode(mode).map((g) => ({
    id: sessionQuestId(g.id),
    npcId: "session",
    title: g.title,
    accepted: true,
    completed: false,
    progress: 0,
    goal: g.target ?? 1,
  }));
}

export type SessionProgressEvent =
  | { type: "harvest"; defId?: string; woodLike?: boolean }
  | { type: "mine"; block?: string }
  | { type: "craft"; recipeId?: string; openedBench?: boolean }
  | { type: "interact"; kind?: string }
  | { type: "kill" }
  | { type: "night" };

/**
 * Apply a play event to session quests. Returns updated list if anything changed.
 */
export function applySessionProgress(
  quests: QuestEntry[],
  ev: SessionProgressEvent,
): QuestEntry[] | null {
  let changed = false;
  const next = quests.map((q) => {
    if (!q.id.startsWith(SESSION_QUEST_PREFIX) || q.completed) return q;
    const goalId = q.id.slice(SESSION_QUEST_PREFIX.length) as SessionGoalId;
    const goal = q.goal ?? 1;
    let progress = q.progress ?? 0;
    let bump = 0;

    if (goalId === "harvest_tree" && ev.type === "harvest") {
      bump = 1;
    } else if (goalId === "mine_stone" && ev.type === "mine") {
      const b = (ev.block || "").toLowerCase();
      if (!b || b.includes("stone") || b.includes("coal") || b.includes("ore") || b === "deep") {
        bump = 1;
      }
    } else if (
      goalId === "craft_table" &&
      (ev.type === "craft" ||
        (ev.type === "interact" &&
          /forge|workbench|bench|chest|anvil|craft/i.test(ev.kind || "")))
    ) {
      bump = 1;
    } else if (goalId === "defeat_foe" && ev.type === "kill") {
      bump = 1;
    } else if (goalId === "survive_dusk" && ev.type === "night") {
      bump = goal;
    }

    if (bump <= 0) return q;
    progress = Math.min(goal, progress + bump);
    const completed = progress >= goal;
    changed = true;
    return { ...q, progress, completed, accepted: true };
  });
  return changed ? next : null;
}

export function isSessionQuest(id: string): boolean {
  return id.startsWith(SESSION_QUEST_PREFIX);
}
