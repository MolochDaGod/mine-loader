/**
 * Build RMB dropdown actions for a picked interact target.
 * Harvest mode only — combat mode keeps ADS on RMB.
 */

import type {
  InteractAction,
  InteractTarget,
  InteractTargetKind,
} from "./types";

const GROUPS = {
  tasks: "Timed tasks",
  deck: "Deck",
  unit: "RTS unit",
} as const;

function act(
  id: InteractAction["id"],
  label: string,
  emoji: string,
  opts?: Partial<InteractAction>,
): InteractAction {
  return { id, label, emoji, ...opts };
}

/** Catalog of default actions per target kind. */
export function actionsForTarget(target: InteractTarget): InteractAction[] {
  switch (target.kind) {
    case "chest":
      return [
        act("open_chest", "Open chest", "📦"),
        act("view_inventory", "View inventory", "🎒"),
        act("move_item", "Move item", "↔️"),
        act("inspect", "Inspect", "🔍"),
      ];
    case "forge":
    case "workbench":
      return [
        act("open_forge", "Open forge / craft", "⚒️"),
        act("start_job_lumber", "Start lumber task", "🪵", {
          group: GROUPS.tasks,
        }),
        act("start_job_ore", "Start ore refine", "⛏️", { group: GROUPS.tasks }),
        act("start_job_mystic", "Start mystic refine", "✨", {
          group: GROUPS.tasks,
        }),
        act("start_job_cooking", "Start cooking", "🍲", { group: GROUPS.tasks }),
        act("start_job_crafting", "Start crafting", "🔧", {
          group: GROUPS.tasks,
        }),
        act("assign_auto_profession", "Assign unit (auto profession)", "🤖", {
          group: GROUPS.unit,
        }),
        act("view_inventory", "View inventory", "🎒"),
        act("inspect", "Inspect", "🔍"),
      ];
    case "boat":
    case "raft":
      return [
        act("board", "Board / sail", "🛶"),
        act("view_deck", "View deck storage", "🪵", { group: GROUPS.deck }),
        act("build_chest_on_deck", "Build chest on deck", "📦", {
          group: GROUPS.deck,
        }),
        act("place_on_deck", "Place held item on deck", "⬇️", {
          group: GROUPS.deck,
        }),
        act("upgrade_raft", "Upgrade raft (QuickCraft)", "⛵"),
        act("inspect", "Inspect", "🔍"),
      ];
    case "deck":
      return [
        act("view_deck", "View deck storage", "📦"),
        act("build_chest_on_deck", "Build chest here", "🧰"),
        act("place_on_deck", "Place held item", "⬇️"),
        act("move_item", "Move item", "↔️"),
        act("inspect", "Inspect", "🔍"),
      ];
    case "harvest":
      return [
        act("harvest_now", "Harvest now", "🪓"),
        act("assign_auto_harvest", "Assign unit auto-harvest", "🤖", {
          group: GROUPS.unit,
        }),
        act("inspect", "Inspect node", "🔍"),
      ];
    case "building":
    case "prop":
      return [
        act("view_inventory", "View inventory", "🎒"),
        act("move_item", "Move item", "↔️"),
        act("open_forge", "Use station", "⚒️"),
        act("inspect", "Inspect", "🔍"),
      ];
    case "unit":
      return [
        act("assign_auto_harvest", "Auto-harvest nearby", "🪓", {
          group: GROUPS.unit,
        }),
        act("assign_auto_profession", "Auto-profession (stations)", "⚒️", {
          group: GROUPS.unit,
        }),
        act("inspect", "Inspect unit", "🔍"),
      ];
    case "item":
      return [
        act("move_item", "Move item", "↔️"),
        act("view_inventory", "Pick up / inventory", "🎒"),
        act("inspect", "Inspect", "🔍"),
      ];
    default:
      return [act("inspect", "Inspect", "🔍")];
  }
}

/** Group actions for dropdown sections. */
export function groupActions(
  actions: InteractAction[],
): { title: string | null; actions: InteractAction[] }[] {
  const ungrouped: InteractAction[] = [];
  const byGroup = new Map<string, InteractAction[]>();
  for (const a of actions) {
    if (!a.group) {
      ungrouped.push(a);
      continue;
    }
    const list = byGroup.get(a.group) ?? [];
    list.push(a);
    byGroup.set(a.group, list);
  }
  const out: { title: string | null; actions: InteractAction[] }[] = [];
  if (ungrouped.length) out.push({ title: null, actions: ungrouped });
  for (const [title, list] of byGroup) {
    out.push({ title, actions: list });
  }
  return out;
}

/** Map prop model keys → interact kind. */
export function kindFromPropModel(model: string): InteractTargetKind {
  if (model === "chest" || model === "dungeon_chest" || model === "knights_chest")
    return "chest";
  if (
    model === "forge" ||
    model === "anvil" ||
    model === "blast_furnace" ||
    model === "workbench" ||
    model === "workbench_advanced"
  )
    return "workbench";
  if (
    model === "home_raft" ||
    model === "upgraded_raft" ||
    model === "raft" ||
    model.startsWith("raft_")
  )
    return "raft";
  if (model === "boat" || model === "dock_boat" || model === "rowboat")
    return "boat";
  if (
    model === "viking_fisherman_house" ||
    model.includes("fisherman_dock") ||
    model.includes("house") ||
    model.includes("tower") ||
    model.includes("building") ||
    model.includes("barn") ||
    model.includes("shop")
  )
    return "building";
  return "prop";
}

/** Human label for target. */
export function labelForTarget(kind: InteractTargetKind, model?: string): string {
  if (model) {
    return model.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}
