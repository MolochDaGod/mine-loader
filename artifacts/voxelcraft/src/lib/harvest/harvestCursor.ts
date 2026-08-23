/**
 * Kenney Cursor Pack (PNG/Basic/Default) — harvest / interact hover UX.
 * Source: D:\kenney-assets\cursor-pack\PNG\Basic\Default (CC0).
 * Served from /assets/ui/kenney-cursors/ (small subset — not the full pack).
 */

import type { ToolFamily } from "./defs";

export type HarvestCursorIntent =
  | "default"
  | "axe"
  | "pickaxe"
  | "hoe"
  | "shovel"
  | "hand"
  | "interact"
  | "door"
  | "talk"
  | "vendor"
  | "combat"
  | "denied"
  | "lock"
  | "target";

export const KENNEY_CURSOR_BASE = "/assets/ui/kenney-cursors";

export const KENNEY_CURSOR_FILES: Record<
  HarvestCursorIntent,
  { file: string; x: number; y: number }
> = {
  default: { file: "pointer_c.png", x: 2, y: 2 },
  axe: { file: "tool_axe.png", x: 4, y: 4 },
  pickaxe: { file: "tool_pickaxe.png", x: 4, y: 4 },
  hoe: { file: "tool_hoe.png", x: 4, y: 4 },
  shovel: { file: "tool_shovel.png", x: 4, y: 4 },
  hand: { file: "hand_point.png", x: 6, y: 2 },
  interact: { file: "hand_open.png", x: 8, y: 2 },
  door: { file: "door_enter.png", x: 8, y: 4 },
  talk: { file: "message_dots_round.png", x: 8, y: 8 },
  vendor: { file: "message_square.png", x: 8, y: 8 },
  combat: { file: "gauntlet_point.png", x: 4, y: 2 },
  denied: { file: "cursor_disabled.png", x: 8, y: 8 },
  lock: { file: "lock.png", x: 8, y: 8 },
  target: { file: "target_round_a.png", x: 16, y: 16 },
};

export function kenneyCursorCss(intent: HarvestCursorIntent): string {
  const spec = KENNEY_CURSOR_FILES[intent] ?? KENNEY_CURSOR_FILES.default;
  return `url(${KENNEY_CURSOR_BASE}/${spec.file}) ${spec.x} ${spec.y}, auto`;
}

export function cursorForTool(family: ToolFamily): HarvestCursorIntent {
  switch (family) {
    case "axe":
      return "axe";
    case "pickaxe":
      return "pickaxe";
    case "hoe":
      return "hoe";
    case "shovel":
      return "shovel";
    case "hand":
    case "knife":
      return "hand";
    case "rod":
      return "target";
    default:
      return "default";
  }
}

export function cursorForInteractKind(
  kind:
    | "chest"
    | "forge"
    | "workbench"
    | "boat"
    | "raft"
    | "vendor"
    | "cannon"
    | "building"
    | "door"
    | "unit"
    | "harvest"
    | "prop"
    | "none",
): HarvestCursorIntent {
  switch (kind) {
    case "door":
    case "building":
      return "door";
    case "vendor":
      return "vendor";
    case "unit":
      return "talk";
    case "chest":
    case "forge":
    case "workbench":
    case "boat":
    case "raft":
    case "cannon":
      return "interact";
    case "harvest":
      return "axe";
    default:
      return "default";
  }
}
