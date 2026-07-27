/* =====================================================
   PLAY-MODE KEYBINDINGS — canonical Grudge combat map
   SSOT intent matches shared/definitions/canonicalCombatControls
   (GrudgeBuilder) + Voxel Realms play mode.

   Hold Q = harvest/combat radial · Tap Q = weapon/tool swap
   E block · C parry · F class · R ultimate · 1–5 skills
   AA/DD dodge · X roll · RMB focus · Tab soft-lock
   UI (not engine binds): I = Main Panel · O = Settings · V = camera
===================================================== */

import { HOTBAR_SIZE } from "./items";

/** Every rebindable Play-mode action. */
export const GAME_ACTIONS = [
  "moveForward",
  "moveBack",
  "moveLeft",
  "moveRight",
  "jump",
  "sink",
  "sprint",
  "interact",
  "leaveDungeon",
  "block",
  "parry",
  "dodge",
  "roll",
  "classAbility",
  "ultimate",
  "sheath",
  "lockon",
  "lockonPrev",
  "allyTarget",
  "modeHold",
  "weaponSwap",
  "camera",
  "parachute",
  "attack",
  "aim",
  "spellFireball",
  "spellBlizzard",
  "spellHeal",
  "spellBarrier",
  "spellPush",
  "ally1",
  "ally2",
  "ally3",
  "hotbar1",
  "hotbar2",
  "hotbar3",
  "hotbar4",
  "hotbar5",
  "hotbar6",
  "hotbar7",
  "hotbar8",
  "hotbar9",
] as const;

export type GameAction = (typeof GAME_ACTIONS)[number];

export type Bindings = Record<GameAction, string>;

export interface ActionDef {
  id: GameAction;
  label: string;
  group: string;
  hint?: string;
}

/** Action catalog grouped for the Controls panel (display order). */
export const ACTION_DEFS: ActionDef[] = [
  { id: "moveForward", label: "Move Forward", group: "Movement", hint: "Walk forward" },
  { id: "moveBack", label: "Move Back", group: "Movement", hint: "Walk backward" },
  { id: "moveLeft", label: "Strafe / Turn Left", group: "Movement", hint: "Double-tap = dodge left" },
  { id: "moveRight", label: "Strafe / Turn Right", group: "Movement", hint: "Double-tap = dodge right" },
  { id: "jump", label: "Jump / Swim Up / Wall Grab", group: "Movement", hint: "Jump; air + near wall = climb" },
  { id: "sink", label: "Dive / Swim Down", group: "Movement", hint: "Sink in water/lava" },
  { id: "sprint", label: "Sprint", group: "Movement", hint: "Hold to run faster" },

  { id: "modeHold", label: "Mode Radial (Hold)", group: "Mode", hint: "Hold Q: Combat / Harvest radial" },
  { id: "weaponSwap", label: "Weapon / Tool Swap (Tap)", group: "Mode", hint: "Tap Q: swap primary ↔ secondary" },

  { id: "attack", label: "Standard Attack", group: "Combat", hint: "Slot 1 / LMB — basic attack" },
  {
    id: "aim",
    label: "Focus / Aim (RMB)",
    group: "Combat",
    hint: "Short RMB = hard focus; hold RMB = ADS. Not R (R is ultimate).",
  },
  { id: "block", label: "Block", group: "Combat", hint: "Hold T to guard (E is interact)" },
  {
    id: "parry",
    label: "Parry",
    group: "Combat",
    hint: "Tap C for parry (C is not settings / not main panel)",
  },
  { id: "dodge", label: "Dodge (fallback)", group: "Combat", hint: "Optional single-key dodge; prefer AA/DD" },
  { id: "roll", label: "Roll Back", group: "Combat", hint: "X = roll back; +A/D for side rolls" },
  { id: "classAbility", label: "Class Ability 0", group: "Combat", hint: "F — class skill" },
  {
    id: "ultimate",
    label: "Ultimate / Relic",
    group: "Combat",
    hint: "R — ultimate only (soft-lock is Tab; focus is RMB)",
  },
  { id: "sheath", label: "Sheath Weapons", group: "Combat", hint: "Z — hide / draw weapons" },
  {
    id: "lockon",
    label: "Soft-Lock Next",
    group: "Combat",
    hint: "Tab — cycle soft-lock / dragon hot zones",
  },
  { id: "lockonPrev", label: "Soft-Lock Previous", group: "Combat", hint: "Ctrl+Tab — previous soft-lock" },
  { id: "allyTarget", label: "Ally Target Cycle", group: "Combat", hint: "Shift+Tab — allies + self for heals" },

  { id: "hotbar1", label: "Skill / Hotbar 1 (Standard)", group: "Skills", hint: "Standard attack" },
  { id: "hotbar2", label: "Skill / Hotbar 2 (Combo/CC)", group: "Skills", hint: "Combo / control" },
  { id: "hotbar3", label: "Skill / Hotbar 3 (Move)", group: "Skills", hint: "Movement / strategic" },
  { id: "hotbar4", label: "Skill / Hotbar 4 (Unique A)", group: "Skills", hint: "Weapon unique" },
  { id: "hotbar5", label: "Skill / Hotbar 5 (Unique B)", group: "Skills", hint: "Weapon unique" },
  { id: "hotbar6", label: "Hotbar Slot 6", group: "Hotbar" },
  { id: "hotbar7", label: "Hotbar Slot 7", group: "Hotbar" },
  { id: "hotbar8", label: "Hotbar Slot 8", group: "Hotbar" },
  { id: "hotbar9", label: "Hotbar Slot 9", group: "Hotbar" },

  { id: "spellFireball", label: "Cast Fireball", group: "Magic", hint: "Legacy magic bind" },
  { id: "spellBlizzard", label: "Cast Blizzard", group: "Magic" },
  { id: "spellHeal", label: "Cast Heal", group: "Magic" },
  { id: "spellBarrier", label: "Cast Barrier", group: "Magic" },
  { id: "spellPush", label: "Force Push", group: "Magic" },
  { id: "ally1", label: "Ally Command 1", group: "Party", hint: "F1" },
  { id: "ally2", label: "Ally Command 2", group: "Party", hint: "F2" },
  { id: "ally3", label: "Ally Command 3", group: "Party", hint: "F3" },

  {
    id: "interact",
    label: "Interact",
    group: "Interaction",
    hint: "E — chests, forges, vendors, boats, doors (contextual)",
  },
  { id: "leaveDungeon", label: "Leave Dungeon", group: "Interaction", hint: "L near entrance" },
  { id: "camera", label: "Toggle Camera", group: "Interaction", hint: "First / third-person" },
  { id: "parachute", label: "Parachute", group: "Interaction" },
];

/**
 * Canonical default scheme (fleet-wide).
 * E = interact (vendors / stations / boats) · T = block · C = parry · F class · R ult.
 * Matches Mine-Loader UI prompts and water-taiga lobby playtests.
 */
export const DEFAULT_BINDINGS: Bindings = {
  moveForward: "w",
  moveBack: "s",
  moveLeft: "a",
  moveRight: "d",
  jump: " ",
  sink: "control",
  sprint: "shift",
  interact: "e",
  leaveDungeon: "l",
  block: "t",
  parry: "c",
  dodge: "capslock", // prefer AA/DD; keep a rare single-key fallback
  roll: "x",
  classAbility: "f",
  ultimate: "r",
  sheath: "z",
  lockon: "tab",
  lockonPrev: "tab", // engine uses Ctrl+Tab specially
  allyTarget: "tab", // engine uses Shift+Tab specially
  modeHold: "q",
  weaponSwap: "q", // engine uses hold vs tap
  camera: "v",
  parachute: "p",
  attack: "mouse0",
  aim: "mouse2",
  spellFireball: "b",
  spellBlizzard: "n",
  spellHeal: "h",
  spellBarrier: "j",
  spellPush: "g",
  ally1: "f1",
  ally2: "f2",
  ally3: "f3",
  hotbar1: "1",
  hotbar2: "2",
  hotbar3: "3",
  hotbar4: "4",
  hotbar5: "5",
  hotbar6: "6",
  hotbar7: "7",
  hotbar8: "8",
  hotbar9: "9",
};

/** Input token from a keyboard event (lowercased key). */
export function keyToken(e: KeyboardEvent): string {
  return e.key.toLowerCase();
}

/** Input token from a mouse button index (0=left,1=middle,2=right,3=back,4=fwd). */
export function mouseToken(button: number): string {
  return `mouse${button}`;
}

/** Coerce an untrusted/legacy value into a valid binding map. */
export function normalizeBindings(raw: unknown): Bindings {
  const r = (raw ?? {}) as Partial<Record<GameAction, unknown>>;
  const out = {} as Bindings;
  for (const a of GAME_ACTIONS) {
    const v = r[a];
    out[a] = typeof v === "string" && v.length > 0 ? v.toLowerCase() : DEFAULT_BINDINGS[a];
  }
  return out;
}

/** All actions currently bound to the given input token (≥2 ⇒ a conflict). */
export function actionsForToken(token: string, bindings: Bindings): GameAction[] {
  const t = token.toLowerCase();
  return GAME_ACTIONS.filter((a) => bindings[a] === t);
}

/** token → list of actions, only for tokens bound to more than one action. */
export function findConflicts(bindings: Bindings): Map<string, GameAction[]> {
  const byToken = new Map<string, GameAction[]>();
  for (const a of GAME_ACTIONS) {
    const t = bindings[a];
    const list = byToken.get(t);
    if (list) list.push(a);
    else byToken.set(t, [a]);
  }
  const conflicts = new Map<string, GameAction[]>();
  // Q is intentionally shared (hold mode / tap swap) — not a conflict
  for (const [t, list] of byToken) {
    if (list.length > 1 && t !== "q" && t !== "tab") conflicts.set(t, list);
  }
  return conflicts;
}

/** The hotbar slot index (0-based) bound to a token, or null. */
export function hotbarSlotForToken(token: string, bindings: Bindings): number | null {
  const t = token.toLowerCase();
  for (let i = 1; i <= HOTBAR_SIZE; i++) {
    const action = `hotbar${i}` as GameAction;
    if (bindings[action] === t) return i - 1;
  }
  return null;
}

const MOUSE_LABELS: Record<string, string> = {
  mouse0: "LMB",
  mouse1: "MB3",
  mouse2: "RMB",
  mouse3: "MB4",
  mouse4: "MB5",
};

const NAMED_KEY_LABELS: Record<string, string> = {
  " ": "Space",
  shift: "Shift",
  control: "Ctrl",
  alt: "Alt",
  meta: "Meta",
  enter: "Enter",
  tab: "Tab",
  escape: "Esc",
  backspace: "Back",
  capslock: "Caps",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
};

/** Human-readable label for an input token (for the Controls panel). */
export function inputLabel(token: string): string {
  if (!token) return "—";
  const t = token.toLowerCase();
  if (MOUSE_LABELS[t]) return MOUSE_LABELS[t];
  if (NAMED_KEY_LABELS[t]) return NAMED_KEY_LABELS[t];
  if (t.length === 1) return t.toUpperCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Short help lines for Play HUD / Help overlay */
export function canonicalPlayHelpLines(): string[] {
  return [
    "Hold Q = Combat/Harvest · Tap Q = weapon/tool swap",
    "1 standard · 2 combo/CC · 3 move · 4–5 weapon unique",
    "F class · R ultimate · E block · C parry · Z sheath",
    "AA/DD dodge · X roll (XA/XD side) · RMB focus aim",
    "Tab soft-lock · Ctrl+Tab prev · Shift+Tab allies",
    "T interact · Air+Space wall grab · X release climb",
  ];
}
