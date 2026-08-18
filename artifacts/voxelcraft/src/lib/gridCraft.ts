import type { InventoryItem } from "./gameTypes";
import { TOOL_ITEMS } from "./items";
import { MATERIALS, addItem, countItem, removeItem } from "./items";

/* =====================================================
   5x5 SHAPED-GRID CRAFTING (pure, data-driven, testable)

   The bench is a 5x5 board. A recipe is a SHAPE: the arrangement of items
   matters (like Minecraft), not just which items you have. Matching trims the
   empty border of both the recipe pattern and the board, so a small recipe can
   be placed anywhere on the 5x5 board and still match.

   Discovery: most recipes are "experiment" recipes — players figure them out by
   trial and error; the first successful craft reveals them in the recipe book.
   "Blueprint" recipes start hidden (???) and can ONLY be crafted after their
   blueprint is found or dropped as loot.

   Everything here is pure: no React, no engine, no storage.
===================================================== */

export const GRID_SIZE = 5;
export const GRID_CELLS = GRID_SIZE * GRID_SIZE;

/** A board / pattern: row-major array of cell ids (a material/item id) or null
 *  for an empty cell. The board is always length GRID_CELLS; recipe patterns may
 *  be authored smaller and are normalized on load. */
export type Cell = string | null;
export type Grid = Cell[]; // length GRID_CELLS (the live board)

/** An empty 5x5 board. */
export function emptyGrid(): Grid {
  return Array<Cell>(GRID_CELLS).fill(null);
}

export interface GridRecipe {
  id: string;
  /** the produced stack (count = yield) */
  output: InventoryItem;
  /** the authored shape: array of rows, each row an array of cell ids/null */
  pattern: Cell[][];
  /** blueprint-locked: hidden in the book and un-craftable until discovered via
   *  a found/dropped blueprint (experiment recipes are discovered by crafting) */
  blueprint?: boolean;
  /** short hint shown in the recipe book */
  hint: string;
}

/* ---------- output helpers ---------- */

const toolOut = (id: string): InventoryItem => {
  const t = TOOL_ITEMS.find((x) => x.id === id);
  if (!t) throw new Error(`gridCraft: unknown tool id ${id}`);
  return { ...t, kind: "tool", count: 1 };
};

const matOut = (id: string, count: number): InventoryItem => {
  const m = MATERIALS[id] ?? { name: id, emoji: "📦" };
  return { id, name: m.name, emoji: m.emoji, count, kind: "material" };
};

// Cell tokens (ids that can be placed on the board). These mirror real
// inventory/material ids so the bench consumes what the player actually holds.
const LOG = "oak_log";
const STK = "stick";
const STN = "stone";
const IRON = "iron_ingot";
const GOLD = "gold_ingot";
const DIA = "diamond";
const FLINT = "flint";
const FEATHER = "feather";
const STRING = "string";
const LEATHER = "leather";
const COAL = "coal";
const RAW_IRON = "raw_iron";
const COBBLE = "cobblestone";
const _ = null;

/* ---------- the catalog ---------- */

export const GRID_RECIPES: GridRecipe[] = [
  // --- intermediates (easy, experiment) ---
  {
    id: "sticks",
    output: matOut(STK, 4),
    pattern: [[LOG], [LOG]],
    hint: "Two logs, stacked.",
  },
  {
    id: "planks",
    output: matOut("planks", 4),
    pattern: [[LOG]],
    hint: "One log → four planks (MC-style).",
  },
  {
    id: "torches",
    output: { id: "torch", name: "Torch", emoji: "🔦", count: 4, kind: "material" },
    pattern: [[FLINT], [STK]],
    hint: "A spark over a handle lights the dark.",
  },
  {
    id: "torches_coal",
    output: { id: "torch", name: "Torch", emoji: "🔦", count: 4, kind: "material" },
    pattern: [[COAL], [STK]],
    hint: "Coal on a stick (clone resource loop).",
  },
  {
    id: "smelt_iron_grid",
    output: matOut(IRON, 1),
    pattern: [[RAW_IRON], [COAL]],
    hint: "Raw iron over coal — forge heat in the grid.",
  },
  {
    id: "furnace_stone",
    output: {
      id: "furnace",
      name: "Stone Furnace",
      emoji: "🔥",
      count: 1,
      kind: "material",
    },
    pattern: [
      [COBBLE, COBBLE, COBBLE],
      [COBBLE, _, COBBLE],
      [COBBLE, COBBLE, COBBLE],
    ],
    hint: "Ring of cobble for a furnace (craft stations).",
  },
  {
    id: "bolts",
    output: { id: "bolt", name: "Crossbow Bolt", emoji: "➳", count: 6 },
    pattern: [[FLINT], [STK], [FEATHER]],
    hint: "Tip, shaft, and fletching in a line.",
  },

  // --- wooden tools (experiment) ---
  {
    id: "axe_wood",
    output: toolOut("axe_wood"),
    pattern: [
      [LOG, LOG],
      [LOG, STK],
      [_, STK],
    ],
    hint: "A heavy head on a handle.",
  },
  {
    id: "pickaxe_wood",
    output: toolOut("pickaxe_wood"),
    pattern: [
      [LOG, LOG, LOG],
      [_, STK, _],
      [_, STK, _],
    ],
    hint: "A wide head, a long handle.",
  },
  {
    id: "shovel_wood",
    output: toolOut("shovel_wood"),
    pattern: [[LOG], [STK], [STK]],
    hint: "One scoop, a long handle.",
  },
  {
    id: "sword_wood",
    output: toolOut("sword_wood"),
    pattern: [[LOG], [LOG], [STK]],
    hint: "A blade above a grip.",
  },

  // --- stone tools (experiment) ---
  {
    id: "axe_stone",
    output: toolOut("axe_stone"),
    pattern: [
      [STN, STN],
      [STN, STK],
      [_, STK],
    ],
    hint: "The wooden shape, but in stone.",
  },
  {
    id: "pickaxe_stone",
    output: toolOut("pickaxe_stone"),
    pattern: [
      [STN, STN, STN],
      [_, STK, _],
      [_, STK, _],
    ],
    hint: "The wooden shape, but in stone.",
  },
  {
    id: "sword_stone",
    output: toolOut("sword_stone"),
    pattern: [[STN], [STN], [STK]],
    hint: "The wooden shape, but in stone.",
  },

  // --- blueprint-locked premium gear (found / dropped) ---
  {
    id: "sword_gold",
    output: toolOut("sword_gold"),
    pattern: [[GOLD], [GOLD], [STK]],
    blueprint: true,
    hint: "Gilded steel — needs the smith's blueprint.",
  },
  {
    id: "sword_diamond",
    output: toolOut("sword_diamond"),
    pattern: [[DIA], [DIA], [STK]],
    blueprint: true,
    hint: "A diamond edge — needs an ancient blueprint.",
  },
  {
    id: "pickaxe_diamond",
    output: toolOut("pickaxe_diamond"),
    pattern: [
      [DIA, DIA, DIA],
      [_, STK, _],
      [_, STK, _],
    ],
    blueprint: true,
    hint: "Cleaves deep stone — needs an ancient blueprint.",
  },
  {
    id: "crossbow",
    output: { ...toolOut("crossbow"), ranged: true },
    pattern: [
      [IRON, STRING, IRON],
      [STK, STK, STK],
      [_, IRON, _],
    ],
    blueprint: true,
    hint: "A ranged engine of war — needs a hunter's blueprint.",
  },
  {
    id: "iron_chestplate",
    output: {
      id: "iron_chestplate",
      name: "Iron Chestplate",
      emoji: "🦺",
      count: 1,
      kind: "armor",
      armorSlot: "chest",
      defense: 6,
      tier: "iron",
    },
    pattern: [
      [IRON, _, IRON],
      [IRON, IRON, IRON],
      [IRON, IRON, IRON],
    ],
    blueprint: true,
    hint: "Sturdy plate — needs the armorer's blueprint.",
  },

  // --- Advanced voxel workbench (Minecraft-style station) ---
  {
    id: "workbench_advanced",
    output: {
      id: "workbench_advanced",
      name: "Advanced Workbench",
      emoji: "🪚",
      count: 1,
      kind: "material",
      model: "workbench_advanced",
    },
    pattern: [
      [LOG, LOG, LOG],
      [LOG, STN, LOG],
      [STK, STK, STK],
    ],
    hint: "Planks over stone legs — full crafting & timed jobs.",
  },

  // --- Home-island raft upgrades (QuickCraft chain → upgradedraft visual) ---
  {
    id: "raft_upgrade_sails",
    output: {
      id: "raft_sails",
      name: "Raft Sails Kit",
      emoji: "⛵",
      count: 1,
      kind: "material",
      model: "home_raft",
    },
    pattern: [
      [LOG, STRING, LOG],
      [LOG, STK, LOG],
      [_, STK, _],
    ],
    hint: "Logs and cordage make canvas sails for the dock raft.",
  },
  {
    id: "raft_upgrade_chest",
    output: {
      id: "raft_chest",
      name: "Raft Cargo Kit",
      emoji: "📦",
      count: 1,
      kind: "material",
      model: "home_raft",
    },
    pattern: [
      [LOG, LOG, LOG],
      [LOG, IRON, LOG],
      [LOG, LOG, LOG],
    ],
    hint: "A deck chest bolted to the raft frame.",
  },
  {
    id: "raft_upgrade_cannon",
    output: {
      id: "raft_cannon",
      name: "Raft Cannon Kit",
      emoji: "💣",
      count: 1,
      kind: "material",
      model: "home_raft",
    },
    pattern: [
      [IRON, IRON, IRON],
      [STN, IRON, STN],
      [STN, STN, STN],
    ],
    hint: "Iron tube and stone ballast — one deck cannon.",
  },
  {
    id: "raft_upgrade_full",
    output: {
      id: "upgraded_raft",
      name: "Upgraded Raft",
      emoji: "🚢",
      count: 1,
      kind: "material",
      model: "upgraded_raft",
    },
    pattern: [
      [LOG, STRING, LOG],
      [IRON, GOLD, IRON],
      [LOG, IRON, LOG],
    ],
    hint: "Full rebuild — sails, chest, cannon (upgradedraft.glb).",
  },
];

export const GRID_RECIPE_IDS: string[] = GRID_RECIPES.map((r) => r.id);

export function getGridRecipe(id: string): GridRecipe | undefined {
  return GRID_RECIPES.find((r) => r.id === id);
}

/* =====================================================
   SHAPE MATCHING (placement-invariant)
===================================================== */

/** Trim fully-empty border rows/columns, returning the minimal bounding grid of
 *  ids/null. An all-empty input returns an empty array. */
export function normalizeShape(rows: Cell[][]): Cell[][] {
  let top = rows.length,
    bottom = -1,
    left = Infinity,
    right = -1;
  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell != null) {
        if (r < top) top = r;
        if (r > bottom) bottom = r;
        if (c < left) left = c;
        if (c > right) right = c;
      }
    });
  });
  if (bottom < 0) return []; // empty
  const out: Cell[][] = [];
  for (let r = top; r <= bottom; r++) {
    const row: Cell[] = [];
    for (let c = left; c <= right; c++) row.push(rows[r]?.[c] ?? null);
    out.push(row);
  }
  return out;
}

/** Convert the flat board into 2D rows. */
export function gridToRows(grid: Grid): Cell[][] {
  const rows: Cell[][] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    rows.push(grid.slice(r * GRID_SIZE, r * GRID_SIZE + GRID_SIZE));
  }
  return rows;
}

function shapeKey(rows: Cell[][]): string {
  return rows.map((row) => row.map((c) => c ?? "").join(",")).join("|");
}

function shapesEqual(a: Cell[][], b: Cell[][]): boolean {
  return shapeKey(a) === shapeKey(b);
}

/** Find the recipe whose shape matches the current board (placement-invariant).
 *  Returns the recipe even if it is blueprint-locked/undiscovered — gating is a
 *  separate concern (so the bench can tell "right shape, locked" apart). */
export function matchGrid(grid: Grid): GridRecipe | null {
  const board = normalizeShape(gridToRows(grid));
  if (board.length === 0) return null;
  for (const r of GRID_RECIPES) {
    if (shapesEqual(board, normalizeShape(r.pattern))) return r;
  }
  return null;
}

/* =====================================================
   DISCOVERY + CRAFTING
===================================================== */

/** A recipe is craftable when the shape matches AND (it is an experiment recipe
 *  OR a blueprint recipe the player has discovered) AND the player owns enough
 *  of each ingredient the board calls for. */
export function isUnlocked(recipe: GridRecipe, discovered: string[]): boolean {
  return !recipe.blueprint || discovered.includes(recipe.id);
}

export function isBannedOnServer(recipeId: string, banned: string[] = []): boolean {
  return banned.includes(recipeId);
}

/** Per-id ingredient counts a board (or pattern) requires. */
export function ingredientCounts(rows: Cell[][]): Map<string, number> {
  const need = new Map<string, number>();
  for (const row of rows) {
    for (const cell of row) {
      if (cell != null) need.set(cell, (need.get(cell) ?? 0) + 1);
    }
  }
  return need;
}

export interface GridCraftResult {
  recipe: GridRecipe;
  /** true when this craft revealed an experiment recipe for the first time */
  newlyDiscovered: boolean;
}

/** What the current board would produce, with the reason it can/can't be made.
 *  `status`:
 *   - "ok": matches an unlocked recipe and ingredients are present
 *   - "short": right shape + unlocked, but not enough materials
 *   - "locked": right shape, but blueprint not yet discovered
 *   - "banned": known or matching, but this server forbids the recipe
 *   - "none": no matching shape
 */
export function inspectGrid(
  grid: Grid,
  inv: InventoryItem[],
  discovered: string[],
  banned: string[] = [],
): { status: "ok" | "short" | "locked" | "none" | "banned"; recipe: GridRecipe | null } {
  const recipe = matchGrid(grid);
  if (!recipe) return { status: "none", recipe: null };
  if (isBannedOnServer(recipe.id, banned)) return { status: "banned", recipe };
  if (!isUnlocked(recipe, discovered)) return { status: "locked", recipe };
  const need = ingredientCounts(normalizeShape(gridToRows(grid)));
  for (const [id, n] of need) {
    if (countItem(inv, id) < n) return { status: "short", recipe };
  }
  return { status: "ok", recipe };
}

/** Attempt to craft from the board. Returns the new inventory + result, or null
 *  if the board can't be crafted right now (no match / locked / short). The
 *  caller is responsible for persisting `discovered` when `newlyDiscovered`. */
export function craftFromGrid(
  grid: Grid,
  inv: InventoryItem[],
  discovered: string[],
  banned: string[] = [],
): { inv: InventoryItem[]; result: GridCraftResult } | null {
  const { status, recipe } = inspectGrid(grid, inv, discovered, banned);
  if (status !== "ok" || !recipe) return null;
  const need = ingredientCounts(normalizeShape(gridToRows(grid)));
  let next = inv;
  for (const [id, n] of need) next = removeItem(next, id, n);
  next = addItem(next, { ...recipe.output });
  return {
    inv: next,
    result: {
      recipe,
      newlyDiscovered: !recipe.blueprint && !discovered.includes(recipe.id),
    },
  };
}

/* =====================================================
   RECIPE BOOK (UI projection)
===================================================== */

export interface BookEntry {
  id: string;
  known: boolean;
  blueprint: boolean;
  /** this server forbids the recipe; account may still know it */
  banned: boolean;
  /** revealed recipe (only when known); null while still ??? */
  recipe: GridRecipe | null;
  /** hint to show — recipe.hint when known, a discovery nudge while ??? */
  hint: string;
}

/** Project the catalog into book entries for the given discovery state. Known
 *  entries (experiment-discovered or blueprint-found) reveal their recipe; the
 *  rest show as ??? with a nudge toward how to learn them. */
export function recipeBook(discovered: string[], banned: string[] = []): BookEntry[] {
  return GRID_RECIPES.map((r) => {
    const known = discovered.includes(r.id);
    const isBanned = banned.includes(r.id);
    return {
      id: r.id,
      known,
      blueprint: !!r.blueprint,
      banned: isBanned,
      recipe: known ? r : null,
      hint: isBanned
        ? "Banned on this server."
        : known
          ? r.hint
          : r.blueprint
            ? "Find or loot this blueprint to learn it."
            : "Experiment on the bench to discover this.",
    };
  });
}

/* =====================================================
   BLUEPRINTS AS LOOT
   A blueprint is an item id `blueprint:<recipeId>`. When the player obtains one
   (chest/container), it teaches the recipe instead of stacking in the bag.
===================================================== */

export const BLUEPRINT_PREFIX = "blueprint:";

export function isBlueprintId(id: string): boolean {
  return id.startsWith(BLUEPRINT_PREFIX);
}

/** The recipe id a blueprint item teaches, or null if it isn't a blueprint. */
export function blueprintRecipeId(id: string): string | null {
  return isBlueprintId(id) ? id.slice(BLUEPRINT_PREFIX.length) : null;
}

/** A loot stack representing the blueprint for a recipe. */
export function blueprintLoot(recipeId: string): {
  id: string;
  name: string;
  emoji: string;
  count: number;
} {
  const r = getGridRecipe(recipeId);
  return {
    id: `${BLUEPRINT_PREFIX}${recipeId}`,
    name: `Blueprint: ${r?.output.name ?? recipeId}`,
    emoji: "📜",
    count: 1,
  };
}

/** The recipe ids that are blueprint-locked (eligible to drop as blueprints). */
export const BLUEPRINT_RECIPE_IDS: string[] = GRID_RECIPES.filter(
  (r) => r.blueprint,
).map((r) => r.id);
