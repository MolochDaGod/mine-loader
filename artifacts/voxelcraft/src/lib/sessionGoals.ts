/**
 * First-session goals so play has a clear loop (not just open sand).
 * Pure helpers — wire to toasts / quest accept in Game.tsx.
 */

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
  },
  {
    id: "survive_dusk",
    title: "Survive until night",
    blurb: "Light campfires / torches before the night spike.",
  },
];

/** Island / sector pads — harvest + fight */
export const ISLAND_SESSION_GOALS: SessionGoal[] = [
  {
    id: "harvest_tree",
    title: "Harvest a node",
    blurb: "Use the right tool on trees, rocks, or ore (harvest kit).",
  },
  {
    id: "defeat_foe",
    title: "Clear a hostile",
    blurb: "Engage an enemy NPC (pathfind + foe brain).",
  },
  {
    id: "craft_table",
    title: "Use a station",
    blurb: "E-interact forge, workbench, or chest on the pad.",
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
