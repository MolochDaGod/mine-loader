/* =====================================================
   PLAY-MODE KEYBINDINGS
   Maps abstract game actions (move/jump/attack/hotbar slots…) to input tokens
   so every Play-mode control is remappable. An input token is either a
   lowercased keyboard key (`e.key.toLowerCase()`, e.g. "w", " ", "shift") or a
   mouse button token ("mouse0".."mouse4"). The engine routes its hardcoded input
   checks through this map; the Controls panel edits it; the save persists it.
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
  "dodge",
  "parry",
  "lockon",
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
  /** short description of what the action does */
  hint?: string;
}

/** Action catalog grouped for the Controls panel (display order). */
export const ACTION_DEFS: ActionDef[] = [
  { id: "moveForward", label: "Move Forward", group: "Movement", hint: "Walk forward" },
  { id: "moveBack", label: "Move Back", group: "Movement", hint: "Walk backward" },
  { id: "moveLeft", label: "Strafe Left", group: "Movement" },
  { id: "moveRight", label: "Strafe Right", group: "Movement" },
  { id: "jump", label: "Jump / Swim Up", group: "Movement", hint: "Jump, or rise in water/lava" },
  { id: "sink", label: "Dive / Swim Down", group: "Movement", hint: "Sink in water/lava" },
  { id: "sprint", label: "Sprint", group: "Movement", hint: "Hold to run faster" },
  { id: "attack", label: "Attack / Fire", group: "Combat", hint: "Melee swing, fire ranged, or place a trap" },
  { id: "aim", label: "Aim (ADS)", group: "Combat", hint: "Hold to zoom and aim ranged weapons" },
  { id: "parry", label: "Parry", group: "Combat", hint: "Time a block to negate damage" },
  { id: "dodge", label: "Dodge Roll", group: "Combat", hint: "Roll with brief invulnerability" },
  { id: "lockon", label: "Lock On", group: "Combat", hint: "Target the nearest foe" },
  { id: "spellFireball", label: "Cast Fireball", group: "Magic", hint: "Hurl an exploding fireball (needs a magic weapon + mana)" },
  { id: "spellBlizzard", label: "Cast Blizzard", group: "Magic", hint: "Freeze an area — chills and damages foes inside" },
  { id: "spellHeal", label: "Cast Heal", group: "Magic", hint: "Restore your own health" },
  { id: "spellBarrier", label: "Cast Barrier", group: "Magic", hint: "Raise a shield that absorbs incoming damage" },
  { id: "spellPush", label: "Force Push", group: "Magic", hint: "Blast foes in front of you away" },
  { id: "ally1", label: "Ally Command 1", group: "Party", hint: "Focus / command first ally (F1)" },
  { id: "ally2", label: "Ally Command 2", group: "Party", hint: "Focus / command second ally (F2)" },
  { id: "ally3", label: "Ally Command 3", group: "Party", hint: "Focus / command third ally (F3)" },
  { id: "interact", label: "Interact", group: "Interaction", hint: "Open doors/chests, use forges, fire cannons, board boats" },
  { id: "leaveDungeon", label: "Leave Dungeon", group: "Interaction", hint: "Exit the dungeon near the entrance (L — not E)" },
  { id: "camera", label: "Toggle Camera", group: "Interaction", hint: "First / third-person view" },
  { id: "parachute", label: "Parachute", group: "Interaction", hint: "Deploy / cut away while falling" },
  { id: "hotbar1", label: "Hotbar Slot 1", group: "Hotbar" },
  { id: "hotbar2", label: "Hotbar Slot 2", group: "Hotbar" },
  { id: "hotbar3", label: "Hotbar Slot 3", group: "Hotbar" },
  { id: "hotbar4", label: "Hotbar Slot 4", group: "Hotbar" },
  { id: "hotbar5", label: "Hotbar Slot 5", group: "Hotbar" },
  { id: "hotbar6", label: "Hotbar Slot 6", group: "Hotbar" },
  { id: "hotbar7", label: "Hotbar Slot 7", group: "Hotbar" },
  { id: "hotbar8", label: "Hotbar Slot 8", group: "Hotbar" },
  { id: "hotbar9", label: "Hotbar Slot 9", group: "Hotbar" },
];

/** The original hardcoded control scheme. */
export const DEFAULT_BINDINGS: Bindings = {
  moveForward: "w",
  moveBack: "s",
  moveLeft: "a",
  moveRight: "d",
  jump: " ",
  sink: "c",
  sprint: "shift",
  interact: "e",
  leaveDungeon: "l",
  dodge: "q",
  parry: "f",
  lockon: "r",
  camera: "v",
  parachute: "p",
  attack: "mouse0",
  aim: "mouse2",
  spellFireball: "z",
  spellBlizzard: "x",
  spellHeal: "h",
  spellBarrier: "b",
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

/** Coerce an untrusted/legacy value into a valid binding map (back-compat: any
 *  missing or non-string action falls back to its default). */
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
  for (const [t, list] of byToken) if (list.length > 1) conflicts.set(t, list);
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
