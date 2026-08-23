/**
 * E key resolver — one contextual action, not a second input map.
 * Priority: close open UI → interactable (door/vendor/friendly/chest/…) →
 * harvest-mode harvest prompt stays LMB; combat HUD with nothing nearby = parry.
 */

export type InteractEKind =
  | "close_ui"
  | "open_door"
  | "close_door"
  | "open_chest"
  | "open_forge"
  | "board"
  | "dismount"
  | "fire_cannon"
  | "talk_vendor"
  | "talk_friendly"
  | "parry"
  | "none";

export interface InteractECandidate {
  kind: InteractEKind;
  dist: number;
  label?: string;
}

export interface ResolveInteractEInput {
  uiOpen: boolean;
  mounted: boolean;
  hasDeckGun?: boolean;
  hudMode: "harvest" | "combat";
  candidates: InteractECandidate[];
}

export interface InteractEResult {
  kind: InteractEKind;
  prompt: string | null;
  /** True when E should fire tryParry (combat, nothing to use). */
  parry: boolean;
}

const KIND_PRIORITY: InteractEKind[] = [
  "close_ui",
  "dismount",
  "fire_cannon",
  "open_door",
  "close_door",
  "talk_vendor",
  "talk_friendly",
  "open_forge",
  "open_chest",
  "board",
  "parry",
  "none",
];

const PROMPT: Record<InteractEKind, string | null> = {
  close_ui: "Press E to close",
  open_door: "Press E to open the door",
  close_door: "Press E to close the door",
  open_chest: "Press E to open the chest",
  open_forge: "Press E to use the station",
  board: "Press E to board",
  dismount: "Press E to dismount",
  fire_cannon: "Press E to fire the cannon",
  talk_vendor: "Press E to talk (vendor)",
  talk_friendly: "Press E to talk",
  parry: "Press E to parry",
  none: null,
};

export function promptForInteractE(kind: InteractEKind, label?: string): string | null {
  if (kind === "open_chest" && label) return `Press E to open ${label}`;
  if (kind === "talk_vendor" && label) return `Press E to talk to ${label}`;
  if (kind === "talk_friendly" && label) return `Press E to talk to ${label}`;
  if (kind === "open_forge" && label) return `Press E to use ${label}`;
  if (kind === "dismount" && label === "cannon") {
    return "Press E to fire the cannon · E again to dismount";
  }
  return PROMPT[kind];
}

/** Pick the closest candidate among the highest-priority kinds present. */
export function pickInteractECandidate(
  candidates: InteractECandidate[],
): InteractECandidate | null {
  if (!candidates.length) return null;
  let best: InteractECandidate | null = null;
  let bestPri = KIND_PRIORITY.length;
  for (const c of candidates) {
    const pri = KIND_PRIORITY.indexOf(c.kind);
    if (pri < 0) continue;
    if (
      !best ||
      pri < bestPri ||
      (pri === bestPri && c.dist < best.dist)
    ) {
      best = c;
      bestPri = pri;
    }
  }
  return best;
}

export function resolveInteractE(input: ResolveInteractEInput): InteractEResult {
  if (input.uiOpen) {
    return { kind: "close_ui", prompt: PROMPT.close_ui, parry: false };
  }
  if (input.mounted) {
    if (input.hasDeckGun) {
      return {
        kind: "fire_cannon",
        prompt: "Press E to fire the cannon · E again to dismount",
        parry: false,
      };
    }
    return { kind: "dismount", prompt: PROMPT.dismount, parry: false };
  }
  const pick = pickInteractECandidate(input.candidates);
  if (pick) {
    return {
      kind: pick.kind,
      prompt: promptForInteractE(pick.kind, pick.label),
      parry: false,
    };
  }
  if (input.hudMode === "combat") {
    return { kind: "parry", prompt: "Press E to parry", parry: true };
  }
  return { kind: "none", prompt: null, parry: false };
}
