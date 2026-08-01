// ---------------------------------------------------------------------------
// Keybindings — pure data layer for the hotkey helper + setter.
//
// The engine's input logic stays keyed on CANONICAL `KeyboardEvent.code`
// values (KeyW, Space, Digit1, ...). The only thing the user remaps is which
// PHYSICAL key produces each canonical code; `buildRemap()` turns a binding map
// into a physical->canonical lookup that the engine applies at the keydown/keyup
// entry points. That keeps the whole mode-branched input switch untouched.
//
// This module must NEVER import Engine.ts (one-way dependency).
// ---------------------------------------------------------------------------

export type BindableAction =
  | "moveForward"
  | "moveBack"
  | "moveLeft"
  | "moveRight"
  | "jump"
  | "flyCamera"
  | "dodge"
  | "reload"
  | "interact"
  | "throwCube"
  | "cycleCamera"
  | "stance"
  | "lastWeapon"
  | "lockOn"
  | "slot1"
  | "slot2"
  | "slot3"
  | "slot4"
  | "slot5"
  | "slot6"
  | "slot7"
  | "slot8"
  | "slot9"
  | "slot10"
  | "slot11"
  | "slot12";

export type ActionGroup = "Movement" | "Combat & Actions" | "Ability / Weapon Slots";

export interface ActionDef {
  id: BindableAction;
  label: string;
  group: ActionGroup;
  hint: string;
  /** Canonical KeyboardEvent.code the engine reacts to (also the factory default). */
  code: string;
}

/**
 * The rebindable gameplay actions. `code` is BOTH the canonical code the engine
 * dispatches on AND the factory-default physical key. Order drives UI grouping.
 */
export const ACTION_DEFS: readonly ActionDef[] = [
  { id: "moveForward", label: "Move Forward", group: "Movement", hint: "Walk forward", code: "KeyW" },
  { id: "moveBack", label: "Move Back", group: "Movement", hint: "Walk backward", code: "KeyS" },
  { id: "moveLeft", label: "Strafe Left", group: "Movement", hint: "Step left", code: "KeyA" },
  { id: "moveRight", label: "Strafe Right", group: "Movement", hint: "Step right", code: "KeyD" },
  { id: "jump", label: "Jump / Swim Up", group: "Movement", hint: "Jump, or rise while in water", code: "Space" },
  { id: "flyCamera", label: "Fly Camera", group: "Movement", hint: "Toggle the free-fly editor camera (WASD + Space/Shift, scroll = speed)", code: "KeyY" },
  { id: "dodge", label: "Dodge Roll", group: "Combat & Actions", hint: "Quick dash in your move direction", code: "ShiftLeft" },
  { id: "reload", label: "Reload", group: "Combat & Actions", hint: "Reload the active weapon", code: "KeyR" },
  { id: "interact", label: "Interact / Talk", group: "Combat & Actions", hint: "Talk to a nearby NPC", code: "KeyE" },
  { id: "throwCube", label: "Throw Cube", group: "Combat & Actions", hint: "Throw a physics cube", code: "KeyG" },
  { id: "cycleCamera", label: "Cycle Camera", group: "Combat & Actions", hint: "First / third / strategic view", code: "KeyV" },
  { id: "stance", label: "Combat / Harvest", group: "Combat & Actions", hint: "Toggle between combat and harvest stance (harvest mines blocks)", code: "KeyQ" },
  { id: "lastWeapon", label: "Last Weapon", group: "Combat & Actions", hint: "Swap to the previous weapon", code: "KeyX" },
  { id: "lockOn", label: "Lock On", group: "Combat & Actions", hint: "Hard-lock the focused enemy (camera tracks it)", code: "KeyF" },
  { id: "slot1", label: "Skill 1", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 1", code: "Digit1" },
  { id: "slot2", label: "Skill 2", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 2", code: "Digit2" },
  { id: "slot3", label: "Skill 3", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 3", code: "Digit3" },
  { id: "slot4", label: "Skill 4", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 4", code: "Digit4" },
  { id: "slot5", label: "Skill 5", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 5", code: "Digit5" },
  { id: "slot6", label: "Skill 6", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 6", code: "Digit6" },
  { id: "slot7", label: "Skill 7", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 7", code: "Digit7" },
  { id: "slot8", label: "Skill 8", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 8", code: "Digit8" },
  { id: "slot9", label: "Skill 9", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 9", code: "Digit9" },
  { id: "slot10", label: "Skill 10", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 10", code: "Digit0" },
  { id: "slot11", label: "Skill 11", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 11", code: "Minus" },
  { id: "slot12", label: "Skill 12", group: "Ability / Weapon Slots", hint: "Cast skill-bar slot 12", code: "Equal" },
];

export const ACTION_GROUPS: readonly ActionGroup[] = [
  "Movement",
  "Combat & Actions",
  "Ability / Weapon Slots",
];

/** Map of action -> the physical KeyboardEvent.code the player chose. */
export type KeyBindings = Record<BindableAction, string>;

const ACTION_BY_ID: Record<BindableAction, ActionDef> = Object.fromEntries(
  ACTION_DEFS.map((a) => [a.id, a]),
) as Record<BindableAction, ActionDef>;

export function actionDef(id: BindableAction): ActionDef {
  return ACTION_BY_ID[id];
}

/** Factory bindings: every action mapped to its canonical/default code. */
export function defaultBindings(): KeyBindings {
  const out = {} as KeyBindings;
  for (const a of ACTION_DEFS) out[a.id] = a.code;
  return out;
}

/**
 * Build the physical -> canonical lookup the engine applies on every key event.
 * Only entries that actually differ from the canonical mapping matter, but we
 * include all (identity entries are harmless) so the table is exhaustive.
 */
export function buildRemap(bindings: KeyBindings): Map<string, string> {
  const remap = new Map<string, string>();
  for (const a of ACTION_DEFS) {
    const physical = bindings[a.id] ?? a.code;
    remap.set(physical, a.code);
  }
  return remap;
}

/** Actions whose chosen key collides with another action's chosen key. */
export function findConflicts(bindings: KeyBindings): Set<BindableAction> {
  const byCode = new Map<string, BindableAction[]>();
  for (const a of ACTION_DEFS) {
    const code = bindings[a.id] ?? a.code;
    const arr = byCode.get(code) ?? [];
    arr.push(a.id);
    byCode.set(code, arr);
  }
  const conflicts = new Set<BindableAction>();
  for (const arr of byCode.values()) {
    if (arr.length > 1) for (const id of arr) conflicts.add(id);
  }
  return conflicts;
}

/** Sanitize a parsed/loaded binding map: keep only known actions + string codes,
 * fall back to defaults for anything missing or malformed. */
export function sanitizeBindings(input: unknown): KeyBindings {
  const out = defaultBindings();
  if (!input || typeof input !== "object") return out;
  const rec = input as Record<string, unknown>;
  for (const a of ACTION_DEFS) {
    const v = rec[a.id];
    if (typeof v === "string" && v.length > 0 && v.length < 40) out[a.id] = v;
  }
  // Legacy migration: saves from before the stance toggle existed have
  // lastWeapon on KeyQ (its old default). Stance now owns Q, so move the
  // untouched legacy binding to the new default (KeyX) to avoid a collision.
  if (!("stance" in rec) && out.lastWeapon === "KeyQ" && out.stance === "KeyQ") {
    out.lastWeapon = "KeyX";
  }
  return out;
}

// --- UI helpers ------------------------------------------------------------

/** A friendly, short label for any KeyboardEvent.code (for the visual keyboard). */
export function keyDisplay(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "N" + code.slice(6);
  const named: Record<string, string> = {
    Space: "SPACE",
    ShiftLeft: "SHIFT",
    ShiftRight: "SHIFT",
    ControlLeft: "CTRL",
    ControlRight: "CTRL",
    AltLeft: "ALT",
    AltRight: "ALT",
    MetaLeft: "WIN",
    MetaRight: "WIN",
    Enter: "ENTER",
    Backspace: "BACK",
    Tab: "TAB",
    CapsLock: "CAPS",
    Escape: "ESC",
    Backquote: "`",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    ContextMenu: "MENU",
  };
  return named[code] ?? code;
}

export interface KeyCap {
  code: string;
  /** Flex weight controlling the key's relative width. */
  w?: number;
}

/** A compact-but-complete keyboard layout for the visual binder. */
export const KEYBOARD_ROWS: readonly KeyCap[][] = [
  [
    { code: "Backquote" }, { code: "Digit1" }, { code: "Digit2" }, { code: "Digit3" },
    { code: "Digit4" }, { code: "Digit5" }, { code: "Digit6" }, { code: "Digit7" },
    { code: "Digit8" }, { code: "Digit9" }, { code: "Digit0" }, { code: "Minus" },
    { code: "Equal" }, { code: "Backspace", w: 2 },
  ],
  [
    { code: "Tab", w: 1.5 }, { code: "KeyQ" }, { code: "KeyW" }, { code: "KeyE" },
    { code: "KeyR" }, { code: "KeyT" }, { code: "KeyY" }, { code: "KeyU" },
    { code: "KeyI" }, { code: "KeyO" }, { code: "KeyP" }, { code: "BracketLeft" },
    { code: "BracketRight" }, { code: "Backslash", w: 1.5 },
  ],
  [
    { code: "CapsLock", w: 1.8 }, { code: "KeyA" }, { code: "KeyS" }, { code: "KeyD" },
    { code: "KeyF" }, { code: "KeyG" }, { code: "KeyH" }, { code: "KeyJ" },
    { code: "KeyK" }, { code: "KeyL" }, { code: "Semicolon" }, { code: "Quote" },
    { code: "Enter", w: 2.2 },
  ],
  [
    { code: "ShiftLeft", w: 2.4 }, { code: "KeyZ" }, { code: "KeyX" }, { code: "KeyC" },
    { code: "KeyV" }, { code: "KeyB" }, { code: "KeyN" }, { code: "KeyM" },
    { code: "Comma" }, { code: "Period" }, { code: "Slash" }, { code: "ShiftRight", w: 2.6 },
  ],
  [
    { code: "ControlLeft", w: 1.6 }, { code: "AltLeft", w: 1.4 },
    { code: "Space", w: 6 }, { code: "AltRight", w: 1.4 }, { code: "ControlRight", w: 1.6 },
  ],
];

export interface MouseRef {
  label: string;
  action: string;
}

/** Reference-only mouse map shown in the helper (mouse is not rebindable). */
export const MOUSE_REFERENCE: readonly MouseRef[] = [
  { label: "Left Click", action: "Shoot / Place / Select" },
  { label: "Right Click", action: "Aim (ADS) / Delete / Command" },
  { label: "Middle / Wheel", action: "Cycle weapon / Zoom / Orbit" },
];

export const KEYBINDS_STORAGE_KEY = "voxelforge.keybinds.v1";
