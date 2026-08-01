import { sanitizeTrigger, type EffectTrigger } from "@workspace/items";
import { genrePreset } from "./presets";
import { isThemeId } from "./themes";
import {
  type EquipSlot,
  type GameUiState,
  type Genre,
  type HudPosition,
  type HudWidgetType,
  type ItemDef,
  type MenuButton,
  type MenuKind,
  type Rarity,
  type SettingType,
  ALL_SLOTS,
  GENRES,
  HOTBAR_SIZE,
  RARITY_VALUE,
} from "./types";

// A single bounded operation emitted by the Game UX Architect. Mirrors the
// permissive server contract; every field is optional and validated here.
export interface GameUiOp {
  op: string;
  genre?: string | null;
  id?: string | null;
  name?: string | null;
  text?: string | null;
  color?: string | null;
  icon?: string | null;
  slot?: string | null;
  rarity?: string | null;
  description?: string | null;
  key?: string | null;
  label?: string | null;
  bind?: string | null;
  position?: string | null;
  widgetType?: string | null;
  settingType?: string | null;
  kind?: string | null;
  qty?: number | null;
  value?: number | null;
  min?: number | null;
  max?: number | null;
  maxStack?: number | null;
  stackable?: boolean | null;
  stats?: Record<string, number> | null;
  options?: string[] | null;
  buttons?: MenuButton[] | null;
  theme?: string | null;
  triggers?: unknown[] | null;
}

/** Hard cap on declared triggers per item (mirrors the engine processor's
 *  per-event cap) so an AI-authored item can't carry an unbounded effect list. */
const MAX_ITEM_TRIGGERS = 8;

/** Validate a permissive `triggers` array into clean EffectTriggers (dropping
 *  any that fail validation), or undefined when none survive. */
function parseTriggers(raw: unknown): EffectTrigger[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: EffectTrigger[] = [];
  for (const t of raw) {
    if (out.length >= MAX_ITEM_TRIGGERS) break;
    const clean = sanitizeTrigger(t);
    if (clean) out.push(clean);
  }
  return out.length > 0 ? out : undefined;
}

const GENRE_IDS = new Set(GENRES.map((g) => g.id));
const SLOT_SET = new Set<string>(ALL_SLOTS);
const RARITIES = new Set<Rarity>(["common", "uncommon", "rare", "epic", "legendary"]);
const WIDGET_TYPES = new Set<HudWidgetType>(["bar", "counter", "text", "timer", "hotbar"]);
const POSITIONS = new Set<HudPosition>([
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
]);
const SETTING_TYPES = new Set<SettingType>(["toggle", "slider", "select"]);
const MENU_KINDS = new Set<MenuKind>(["main", "pause", "settings", "custom"]);

const hex = (v: unknown, fb: string): string =>
  typeof v === "string" && /^#[0-9a-fA-F]{3,8}$/.test(v.trim()) ? v.trim() : fb;
const str = (v: unknown, fb = ""): string => (typeof v === "string" && v.length > 0 ? v : fb);
const num = (v: unknown, fb: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fb);
const slug = (v: unknown, fb: string): string => {
  const s = str(v, fb).toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  return s || fb;
};

function addToInventory(state: GameUiState, itemId: string, qty: number): void {
  const def = state.items.find((i) => i.id === itemId);
  if (!def) return;
  let remaining = Math.max(1, Math.floor(qty));
  if (def.stackable) {
    for (const s of state.inventory) {
      if (remaining <= 0) break;
      if (s.itemId === itemId && s.qty < def.maxStack) {
        const room = def.maxStack - s.qty;
        const add = Math.min(room, remaining);
        s.qty += add;
        remaining -= add;
      }
    }
  }
  while (remaining > 0) {
    const empty = state.inventory.find((s) => s.itemId === null);
    if (!empty) break;
    const add = def.stackable ? Math.min(def.maxStack, remaining) : 1;
    empty.itemId = itemId;
    empty.qty = add;
    remaining -= add;
  }
}

function purgeItem(state: GameUiState, itemId: string): void {
  state.items = state.items.filter((i) => i.id !== itemId);
  for (const s of state.inventory) {
    if (s.itemId === itemId) {
      s.itemId = null;
      s.qty = 0;
    }
  }
  state.hotbar = state.hotbar.map((h) => (h === itemId ? null : h));
  for (const slot of ALL_SLOTS) {
    if (state.equipment[slot] === itemId) state.equipment[slot] = null;
  }
}

function applyOne(state: GameUiState, op: GameUiOp): boolean {
  switch (op.op) {
    case "setGenre": {
      if (typeof op.genre === "string" && GENRE_IDS.has(op.genre as Genre)) {
        const keepTheme = state.theme;
        const next = genrePreset(op.genre as Genre);
        Object.assign(state, next);
        // A chosen skin survives genre switches; only an explicit theme op or
        // a brand-new state adopts the genre's default theme.
        if (isThemeId(op.theme)) state.theme = op.theme;
        else state.theme = keepTheme;
        return true;
      }
      return false;
    }
    case "reset": {
      const keepTheme = state.theme;
      Object.assign(state, genrePreset(state.genre));
      state.theme = keepTheme;
      return true;
    }
    case "setLevel": {
      state.level = Math.max(1, Math.min(999, Math.floor(num(op.value, state.level))));
      return true;
    }
    case "setTheme": {
      // Sets the accent color and/or the visual theme/skin (either may be given).
      let ok = false;
      if (typeof op.color === "string") {
        state.accent = hex(op.color, state.accent);
        ok = true;
      }
      if (isThemeId(op.theme)) {
        state.theme = op.theme;
        ok = true;
      }
      return ok;
    }
    case "setUiTheme": {
      // Applies the visual skin and, if supplied, a matching accent color
      // (the prompts/contract allow both in one op).
      let ok = false;
      if (isThemeId(op.theme)) {
        state.theme = op.theme;
        ok = true;
      }
      if (typeof op.color === "string") {
        state.accent = hex(op.color, state.accent);
        ok = true;
      }
      return ok;
    }
    case "setTitle": {
      const t = str(op.text ?? op.name);
      if (!t) return false;
      state.title = t;
      return true;
    }
    case "defineItem": {
      const id = slug(op.id ?? op.name, "");
      if (!id) return false;
      const slot =
        typeof op.slot === "string" && SLOT_SET.has(op.slot) ? (op.slot as EquipSlot) : null;
      const rarity = RARITIES.has(op.rarity as Rarity) ? (op.rarity as Rarity) : "common";
      const stats: Record<string, number> = {};
      if (op.stats) {
        for (const [k, v] of Object.entries(op.stats)) {
          if (typeof v === "number" && Number.isFinite(v)) stats[slug(k, "stat")] = v;
        }
      }
      const triggers = parseTriggers(op.triggers);
      const def: ItemDef = {
        id,
        name: str(op.name, id),
        icon: str(op.icon, "box"),
        color: hex(op.color, "#9aa3ad"),
        slot,
        stackable: slot ? false : op.stackable !== false,
        maxStack: slot ? 1 : Math.max(1, num(op.maxStack, 64)),
        rarity,
        description: str(op.description),
        stats,
        value: Math.max(0, Math.floor(num(op.value, RARITY_VALUE[rarity]))),
        ...(triggers ? { triggers } : {}),
      };
      const idx = state.items.findIndex((i) => i.id === id);
      if (idx >= 0) state.items[idx] = def;
      else state.items.push(def);
      return true;
    }
    case "giveItem": {
      const id = slug(op.id, "");
      if (!id || !state.items.some((i) => i.id === id)) return false;
      addToInventory(state, id, num(op.qty, 1));
      return true;
    }
    case "consumeItem": {
      // Atomically remove N of an item from the inventory; fails (no mutation)
      // unless the full quantity is present. Used by vendoring (spend gold / sell
      // goods) so a trade never partially applies.
      const id = slug(op.id, "");
      const want = Math.max(1, Math.floor(num(op.qty, 1)));
      if (!id) return false;
      let have = 0;
      for (const s of state.inventory) if (s.itemId === id) have += s.qty;
      if (have < want) return false;
      let remaining = want;
      for (const s of state.inventory) {
        if (remaining <= 0) break;
        if (s.itemId !== id) continue;
        const take = Math.min(s.qty, remaining);
        s.qty -= take;
        remaining -= take;
        if (s.qty <= 0) {
          s.itemId = null;
          s.qty = 0;
        }
      }
      return true;
    }
    case "removeItem": {
      const id = slug(op.id, "");
      if (!id) return false;
      purgeItem(state, id);
      return true;
    }
    case "equip": {
      const id = slug(op.id, "");
      const def = state.items.find((i) => i.id === id);
      if (!def) return false;
      const slot =
        typeof op.slot === "string" && SLOT_SET.has(op.slot)
          ? (op.slot as EquipSlot)
          : def.slot;
      if (!slot) return false;
      if (!state.equipSlots.includes(slot)) state.equipSlots.push(slot);
      // consume one matching from inventory if present
      const invSlot = state.inventory.find((s) => s.itemId === id);
      if (invSlot) {
        invSlot.qty -= 1;
        if (invSlot.qty <= 0) {
          invSlot.itemId = null;
          invSlot.qty = 0;
        }
      }
      const displaced = state.equipment[slot];
      state.equipment[slot] = id;
      if (displaced) addToInventory(state, displaced, 1);
      return true;
    }
    case "unequip": {
      const slot =
        typeof op.slot === "string" && SLOT_SET.has(op.slot) ? (op.slot as EquipSlot) : null;
      if (!slot) return false;
      const cur = state.equipment[slot];
      if (!cur) return false;
      state.equipment[slot] = null;
      addToInventory(state, cur, 1);
      return true;
    }
    case "addHud": {
      const id = slug(op.id ?? op.label ?? op.bind, "widget");
      const type = WIDGET_TYPES.has(op.widgetType as HudWidgetType)
        ? (op.widgetType as HudWidgetType)
        : "counter";
      const widget = {
        id,
        type,
        label: str(op.label, id),
        bind: typeof op.bind === "string" ? op.bind : null,
        color: hex(op.color, state.accent),
        position: POSITIONS.has(op.position as HudPosition)
          ? (op.position as HudPosition)
          : "top-left",
        value: num(op.value, 0),
        max: num(op.max, type === "bar" ? 100 : 0),
      };
      const idx = state.hud.findIndex((h) => h.id === id);
      if (idx >= 0) state.hud[idx] = widget;
      else state.hud.push(widget);
      return true;
    }
    case "removeHud": {
      const id = slug(op.id, "");
      const before = state.hud.length;
      state.hud = state.hud.filter((h) => h.id !== id);
      return state.hud.length !== before;
    }
    case "clearHud": {
      state.hud = [];
      return true;
    }
    case "addResource": {
      const key = slug(op.key ?? op.id ?? op.label, "");
      if (!key) return false;
      const res = {
        key,
        label: str(op.label, key),
        value: num(op.value, 0),
        max: Math.max(1, num(op.max, 100)),
        color: hex(op.color, state.accent),
      };
      const idx = state.resources.findIndex((r) => r.key === key);
      if (idx >= 0) state.resources[idx] = res;
      else state.resources.push(res);
      return true;
    }
    case "setResource": {
      const key = slug(op.key ?? op.id, "");
      const res = state.resources.find((r) => r.key === key);
      if (!res) return false;
      if (op.max != null) res.max = Math.max(1, num(op.max, res.max));
      if (op.value != null) res.value = Math.max(0, Math.min(res.max, num(op.value, res.value)));
      return true;
    }
    case "removeResource": {
      const key = slug(op.key ?? op.id, "");
      const before = state.resources.length;
      state.resources = state.resources.filter((r) => r.key !== key);
      return state.resources.length !== before;
    }
    case "setMenu": {
      const id = slug(op.id ?? op.kind ?? op.name, "menu");
      const kind = MENU_KINDS.has(op.kind as MenuKind) ? (op.kind as MenuKind) : "custom";
      const buttons = Array.isArray(op.buttons)
        ? op.buttons
            .filter((b) => b && typeof b.label === "string")
            .slice(0, 8)
            .map((b, i) => ({ id: slug(b.id, `btn_${i}`), label: str(b.label, "Button") }))
        : [];
      const menu = { id, kind, name: str(op.name ?? op.text, id), buttons };
      const idx = state.menus.findIndex((m) => m.id === id);
      if (idx >= 0) state.menus[idx] = menu;
      else state.menus.push(menu);
      return true;
    }
    case "removeMenu": {
      const id = slug(op.id, "");
      const before = state.menus.length;
      state.menus = state.menus.filter((m) => m.id !== id);
      return state.menus.length !== before;
    }
    case "addSetting": {
      const id = slug(op.id ?? op.label, "setting");
      const type = SETTING_TYPES.has(op.settingType as SettingType)
        ? (op.settingType as SettingType)
        : "toggle";
      const options = Array.isArray(op.options)
        ? op.options.filter((o) => typeof o === "string").slice(0, 8)
        : [];
      const setting = {
        id,
        label: str(op.label, id),
        type,
        value: num(op.value, 0),
        min: num(op.min, 0),
        max: type === "toggle" ? 1 : num(op.max, type === "select" ? Math.max(0, options.length - 1) : 10),
        options,
      };
      const idx = state.settings.findIndex((s) => s.id === id);
      if (idx >= 0) state.settings[idx] = setting;
      else state.settings.push(setting);
      return true;
    }
    case "setSetting": {
      const id = slug(op.id, "");
      const s = state.settings.find((x) => x.id === id);
      if (!s) return false;
      if (op.value != null) s.value = Math.max(s.min, Math.min(s.max, num(op.value, s.value)));
      return true;
    }
    case "removeSetting": {
      const id = slug(op.id, "");
      const before = state.settings.length;
      state.settings = state.settings.filter((s) => s.id !== id);
      return state.settings.length !== before;
    }
    default:
      return false;
  }
}

export function applyGameUiOps(
  prev: GameUiState,
  ops: GameUiOp[],
): { state: GameUiState; applied: number } {
  const state: GameUiState = structuredClone(prev);
  let applied = 0;
  for (const op of ops) {
    if (op && typeof op.op === "string" && applyOne(state, op)) applied++;
  }
  // keep hotbar length stable
  if (state.hotbar.length < HOTBAR_SIZE) {
    state.hotbar = [
      ...state.hotbar,
      ...Array.from({ length: HOTBAR_SIZE - state.hotbar.length }, () => null),
    ];
  }
  return { state, applied };
}

export function deriveStats(state: GameUiState): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const slot of state.equipSlots) {
    const id = state.equipment[slot];
    if (!id) continue;
    const def = state.items.find((i) => i.id === id);
    if (!def) continue;
    for (const [k, v] of Object.entries(def.stats)) {
      totals[k] = (totals[k] ?? 0) + v;
    }
  }
  // Character level grants flat combat bonuses, so RPG progression feeds the
  // same derived-stats surface the paper-doll already renders. Level 1 adds
  // nothing, so non-RPG genres (which never level up) are unaffected.
  const level = Number.isFinite(state.level) ? Math.max(1, Math.floor(state.level)) : 1;
  if (level > 1) {
    const lv = level - 1;
    totals.attack = (totals.attack ?? 0) + lv * 2;
    totals.defense = (totals.defense ?? 0) + lv * 1;
    totals.health = (totals.health ?? 0) + lv * 10;
    // Progression also nudges the deeper combat-stat surface (matching the
    // engine's CombatStats vocabulary) so equipment/level can drive crit and
    // splash. Crit is kept on a gentle, bounded curve (<= ~0.45).
    totals.crit = Math.min(0.45, (totals.crit ?? 0) + lv * 0.01);
    totals.attackArea = (totals.attackArea ?? 0) + lv * 0.05;
  }
  return totals;
}

export function summarizeGameUi(state: GameUiState): string {
  const equipped = state.equipSlots
    .map((s) => `${s}=${state.equipment[s] ?? "-"}`)
    .join(", ");
  const inv = state.inventory
    .filter((s) => s.itemId)
    .map((s) => `${s.itemId} x${s.qty}`)
    .join(", ");
  return [
    `genre: ${state.genre}`,
    `title: ${state.title}`,
    `accent: ${state.accent}`,
    `theme: ${state.theme}`,
    `equipSlots: ${state.equipSlots.join(", ")}`,
    `equipped: ${equipped || "none"}`,
    `items: ${state.items.map((i) => i.id).join(", ") || "none"}`,
    `inventory: ${inv || "empty"}`,
    `hud: ${state.hud.map((h) => `${h.id}(${h.type}${h.bind ? ":" + h.bind : ""})`).join(", ") || "none"}`,
    `resources: ${state.resources.map((r) => `${r.key} ${r.value}/${r.max}`).join(", ") || "none"}`,
    `menus: ${state.menus.map((m) => m.id).join(", ") || "none"}`,
    `settings: ${state.settings.map((s) => `${s.id}(${s.type})`).join(", ") || "none"}`,
  ].join("\n");
}
