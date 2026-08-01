// ---------------------------------------------------------------------------
// Drift guard: every icon token, equipment slot id, HUD widget type/binding/
// position, setting type, menu kind, genre and UI theme the Game UX Architect
// prompt (GAME_UI_SYSTEM) advertises must actually exist in the client's
// game-ui registries — and everything registered must be advertised (except
// explicitly excluded internals). The op-name/field contract is locked by
// operations.contract.test.ts; THIS test locks the prose-style vocabularies
// (`Weapons: sword, dagger, ...`, `Equipment slot ids: ...`, `theme is one
// of: ...`), which the client silently degrades on when a token is unknown:
// an unknown icon renders the plain crate fallback, an unknown slot/widget/
// position/kind is coerced to a default by operations.ts.
//
// The tokens are parsed OUT of the rendered GAME_UI_SYSTEM text via
// extractNamedLists, so even a hand-edited prompt list is caught here.
// Sibling of engine/ai/promptVocabulary.test.ts (world-builder vocabularies).
// ---------------------------------------------------------------------------

import { describe, expect, it } from "vitest";
import {
  extractNamedLists,
  GAME_UI_SYSTEM,
  type PromptNamedList,
} from "@workspace/ai-prompts";
import { resolveSprite, SPRITE_TOKENS } from "./sprites";
import { THEMES, type ThemeId } from "./themes";
import {
  ALL_SLOTS,
  GENRES,
  type EngineHudValues,
  type HudPosition,
  type HudWidgetType,
  type MenuKind,
  type SettingType,
} from "./types";

/** Compile-time both-ways equality between a string union and a const list. */
type AssertExact<A, B> = [A] extends [B]
  ? [B] extends [A]
    ? true
    : never
  : never;

const lists = extractNamedLists(GAME_UI_SYSTEM);

/** The single list advertised under `label` (fails if absent/ambiguous). */
function listFor(label: string): string[] {
  const found = lists.filter((l: PromptNamedList) => l.label === label);
  expect(
    found,
    `expected exactly one "${label}: a, b, c" vocabulary in GAME_UI_SYSTEM`,
  ).toHaveLength(1);
  return found[0].values;
}

// The prompt groups icon tokens into these labelled category lines.
const ICON_LABELS = [
  "Weapons",
  "Armor",
  "Jewelry",
  "Potions",
  "Food",
  "Materials",
  "Gems",
  "Magic/spells",
  "Elements",
  "Currency",
  "Misc",
] as const;

// Canonical sprites intentionally NOT advertised to the AI.
const NON_PROMPT_ICON_TOKENS: Record<string, string> = {
  box: "the plain-crate fallback itself — advertising it would defeat the 'always pick a real token' instruction",
};

const advertisedIcons = ICON_LABELS.flatMap((label) => listFor(label));

describe("Game UX Architect prompt vocabularies vs game-ui registries", () => {
  it("parses the expected vocabularies out of GAME_UI_SYSTEM", () => {
    const seen = new Set(lists.map((l) => l.label));
    for (const label of [
      ...ICON_LABELS,
      "Equipment slot ids",
      "Genres",
      "HUD widget types",
      "HUD bindings",
      "HUD positions",
      "Setting types",
      "Menu kinds",
      "theme",
    ]) {
      expect(seen.has(label), `prompt lost the "${label}" vocabulary`).toBe(
        true,
      );
    }
  });

  // ---- item icon tokens -----------------------------------------------------

  it("every advertised icon token renders a real sprite (never the crate fallback)", () => {
    const phantom = advertisedIcons.filter(
      (t) => resolveSprite(t) === "box" || !SPRITE_TOKENS.includes(t),
    );
    expect(
      phantom,
      "prompt advertises icon tokens the sprite map cannot render — fix GAME_UI_SYSTEM or add the sprite/alias in game-ui/sprites.ts",
    ).toEqual([]);
  });

  it("advertises each icon token at most once across the category lines", () => {
    const dupes = advertisedIcons.filter(
      (t, i) => advertisedIcons.indexOf(t) !== i,
    );
    expect(dupes, "icon token listed in two categories").toEqual([]);
  });

  it("every canonical sprite is advertised or explicitly excluded", () => {
    const canonical = SPRITE_TOKENS.filter((t) => resolveSprite(t) === t);
    const advertised = new Set(advertisedIcons);
    const excluded = new Set(Object.keys(NON_PROMPT_ICON_TOKENS));
    const missing = canonical.filter(
      (t) => !advertised.has(t) && !excluded.has(t),
    );
    expect(
      missing,
      "authored sprites the AI does not know about — add them to a GAME_UI_SYSTEM icon category (or NON_PROMPT_ICON_TOKENS here with a reason)",
    ).toEqual([]);
    const stale = [...excluded].filter(
      (t) => !SPRITE_TOKENS.includes(t) || resolveSprite(t) !== t,
    );
    expect(stale, "stale NON_PROMPT_ICON_TOKENS entries").toEqual([]);
    const overlap = [...excluded].filter((t) => advertised.has(t));
    expect(overlap, "icon token listed both as advertised and excluded").toEqual(
      [],
    );
  });

  // ---- equipment slots --------------------------------------------------------

  it("the slot line advertises exactly the registered equip slots", () => {
    expect(listFor("Equipment slot ids")).toEqual([...ALL_SLOTS]);
  });

  // ---- genres -----------------------------------------------------------------

  it("the genre line advertises exactly the registered genres", () => {
    expect(listFor("Genres")).toEqual(GENRES.map((g) => g.id));
  });

  // ---- HUD widgets ------------------------------------------------------------

  it("the HUD widget type line matches the HudWidgetType union", () => {
    const WIDGET_TYPES = ["bar", "counter", "text", "timer", "hotbar"] as const;
    const exact: AssertExact<HudWidgetType, (typeof WIDGET_TYPES)[number]> =
      true;
    expect(exact).toBe(true);
    expect(listFor("HUD widget types")).toEqual([...WIDGET_TYPES]);
  });

  it("the HUD binding line matches the EngineHudValues keys", () => {
    const BINDS = [
      "health",
      "score",
      "ammo",
      "targets",
      "blockCount",
      "fps",
    ] as const;
    const exact: AssertExact<keyof EngineHudValues, (typeof BINDS)[number]> =
      true;
    expect(exact).toBe(true);
    expect(listFor("HUD bindings")).toEqual([...BINDS]);
  });

  it("the HUD position line matches the HudPosition union", () => {
    const POSITIONS = [
      "top-left",
      "top-center",
      "top-right",
      "bottom-left",
      "bottom-center",
      "bottom-right",
    ] as const;
    const exact: AssertExact<HudPosition, (typeof POSITIONS)[number]> = true;
    expect(exact).toBe(true);
    expect(listFor("HUD positions")).toEqual([...POSITIONS]);
  });

  // ---- settings & menus ---------------------------------------------------------

  it("the setting type line matches the SettingType union", () => {
    const SETTING_TYPES = ["toggle", "slider", "select"] as const;
    const exact: AssertExact<SettingType, (typeof SETTING_TYPES)[number]> =
      true;
    expect(exact).toBe(true);
    expect(listFor("Setting types")).toEqual([...SETTING_TYPES]);
  });

  it("the menu kind line matches the MenuKind union", () => {
    const MENU_KINDS = ["main", "pause", "settings", "custom"] as const;
    const exact: AssertExact<MenuKind, (typeof MENU_KINDS)[number]> = true;
    expect(exact).toBe(true);
    expect(listFor("Menu kinds")).toEqual([...MENU_KINDS]);
  });

  // ---- UI themes ------------------------------------------------------------------

  it("the setUiTheme line advertises exactly the registered themes", () => {
    const themeIds = THEMES.map((t) => t.id);
    const exact: AssertExact<ThemeId, (typeof THEMES)[number]["id"]> = true;
    expect(exact).toBe(true);
    expect(listFor("theme")).toEqual(themeIds);
  });
});
