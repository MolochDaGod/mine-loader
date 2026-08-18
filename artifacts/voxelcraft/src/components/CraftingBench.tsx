import { useMemo, useState } from "react";
import { checkCraftOnServer } from "@/lib/accountRecipes";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { countItem, MATERIALS, TOOL_ITEMS } from "@/lib/items";
import {
  GRID_SIZE,
  emptyGrid,
  gridToRows,
  normalizeShape,
  inspectGrid,
  recipeBook,
  ingredientCounts,
  type Grid,
  type Cell,
  type GridRecipe,
} from "@/lib/gridCraft";
import {
  RECIPES,
  canCraft,
  type Recipe,
  type RecipeCategory,
} from "@/lib/recipes";
import type { ArmorSlot, CosmeticSlot, InventoryItem } from "@/lib/gameTypes";
import { GameIcon } from "@/components/GameIcon";

type Props = {
  onClose: () => void;
  /** Opening from a forge highlights the discovery flavor but the bench is one
   *  unified grid bench regardless of where it was opened from. */
  initialCategory?: string;
};

type BenchTab = "grid" | "book";

const BOOK_CATS: { id: RecipeCategory | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "weapon", label: "Weapons" },
  { id: "forged", label: "Forged" },
  { id: "tool", label: "Tools" },
  { id: "armor", label: "Armor" },
  { id: "trap", label: "Traps" },
];

const ARMOR_SLOTS: { slot: ArmorSlot; label: string; icon: string; iconKey: string }[] = [
  { slot: "helmet", label: "Helmet", icon: "⛑️", iconKey: "safety-helmet" },
  { slot: "chest", label: "Chest", icon: "🦺", iconKey: "safety-gear" },
  { slot: "legs", label: "Legs", icon: "👖", iconKey: "" },
  { slot: "boots", label: "Boots", icon: "🥾", iconKey: "" },
];

const COSMETIC_SLOT_INFO: { slot: CosmeticSlot; label: string; icon: string }[] = [
  { slot: "hat", label: "Hat", icon: "🎩" },
  { slot: "back", label: "Back", icon: "🦸" },
];

/** Resolve a display emoji for a cell/ingredient id from the material + tool
 *  catalogs (falls back to a generic crate). */
function emojiFor(id: string): string {
  if (MATERIALS[id]?.emoji) return MATERIALS[id].emoji;
  const t = TOOL_ITEMS.find((x) => x.id === id);
  if (t?.emoji) return t.emoji;
  return "📦";
}

function nameFor(id: string): string {
  if (MATERIALS[id]?.name) return MATERIALS[id].name;
  const t = TOOL_ITEMS.find((x) => x.id === id);
  return t?.name ?? id;
}

/**
 * The Crafting Bench: a 5x5 SHAPED grid where the arrangement of ingredients
 * matters (Minecraft-style). Most recipes are figured out by experimenting; the
 * recipe book hides anything undiscovered behind "???". Premium recipes stay
 * locked until their blueprint is found as loot. All state flows through useGame
 * so crafted items + discoveries persist per-user.
 */
export function CraftingBench({ onClose, initialCategory }: Props) {
  const {
    inventory,
    discovered,
    bannedRecipeIds,
    currentWorld,
    account,
    craftGrid,
    craftItem,
    equipment,
    totalDefense,
    equipArmor,
    unequipArmor,
    cosmetics,
    equipCosmetic,
    unequipCosmetic,
  } = useGame();

  const [tab, setTab] = useState<BenchTab>(
    initialCategory === "forged" || initialCategory === "weapon" ? "book" : "grid",
  );
  const [bookCat, setBookCat] = useState<RecipeCategory | "all">(
    initialCategory === "forged" ||
      initialCategory === "weapon" ||
      initialCategory === "armor" ||
      initialCategory === "trap" ||
      initialCategory === "tool"
      ? (initialCategory as RecipeCategory)
      : "all",
  );
  const [board, setBoard] = useState<Grid>(() => emptyGrid());
  const [brush, setBrush] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const bookRecipes = useMemo(() => {
    const list =
      bookCat === "all" ? RECIPES : RECIPES.filter((r) => r.category === bookCat);
    return list;
  }, [bookCat]);

  const doBookCraft = (recipe: Recipe) => {
    if (!canCraft(recipe, inventory)) return;
    craftItem(recipe);
    setFlash(`✅ Crafted ${recipe.output.name}`);
    window.setTimeout(() => setFlash(null), 2200);
  };

  // Distinct ingredient ids the player holds (the bench palette). Stable order
  // by inventory position so the tray doesn't jump around.
  const palette = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; count: number }[] = [];
    for (const it of inventory) {
      if (!it || it.count <= 0 || seen.has(it.id)) continue;
      // blueprints/quest items aren't bench ingredients; keep it to materials,
      // logs, sticks, ingots, etc. (anything not a finished tool/weapon/armor
      // or a cosmetic wearable).
      if (
        it.kind === "tool" ||
        it.kind === "weapon" ||
        it.kind === "armor" ||
        it.kind === "cosmetic"
      )
        continue;
      seen.add(it.id);
      out.push({ id: it.id, count: it.count });
    }
    return out;
  }, [inventory]);

  const inspection = useMemo(
    () => inspectGrid(board, inventory, discovered, bannedRecipeIds),
    [board, inventory, discovered, bannedRecipeIds],
  );

  const book = useMemo(
    () => recipeBook(discovered, bannedRecipeIds),
    [discovered, bannedRecipeIds],
  );

  const setCell = (idx: number, value: Cell) => {
    setBoard((b) => {
      const next = b.slice();
      next[idx] = value;
      return next;
    });
  };

  const onCellClick = (idx: number) => {
    // place the active brush, or clear if the cell already holds it
    setCell(idx, board[idx] === brush ? null : brush);
  };

  const clearBoard = () => setBoard(emptyGrid());

  // Center a recipe's authored pattern on the 5x5 board (used by the book to
  // auto-arrange a known recipe for one-click crafting).
  const loadPattern = (recipe: GridRecipe) => {
    const shape = normalizeShape(recipe.pattern);
    const h = shape.length;
    const w = shape[0]?.length ?? 0;
    const rOff = Math.floor((GRID_SIZE - h) / 2);
    const cOff = Math.floor((GRID_SIZE - w) / 2);
    const next = emptyGrid();
    shape.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (cell != null) next[(r + rOff) * GRID_SIZE + (c + cOff)] = cell;
      }),
    );
    setBoard(next);
  };

  const doCraft = () => {
    if (inspection.status !== "ok" || !inspection.recipe) return;
    const recipeId = inspection.recipe.id;
    const finish = () => {
      const res = craftGrid(board);
      if (!res) return;
      setFlash(
        res.newlyDiscovered
          ? `🎉 Discovered: ${res.recipe.output.name}!`
          : `✅ Crafted ${res.recipe.output.name}`,
      );
      setBoard(emptyGrid());
      window.setTimeout(() => setFlash(null), 2600);
    };
    if (account && !account.guest) {
      void checkCraftOnServer(recipeId, currentWorld?.id).then((check) => {
        if (check?.banned) {
          setFlash("Banned on this server.");
          window.setTimeout(() => setFlash(null), 2600);
          return;
        }
        finish();
      });
      return;
    }
    finish();
  };

  // Materials the current board is short on (for the helpful "need more" line).
  const shortages = useMemo(() => {
    if (inspection.status !== "short") return [];
    const need = ingredientCounts(normalizeShape(gridToRows(board)));
    const out: { id: string; have: number; need: number }[] = [];
    for (const [id, n] of need) {
      const have = countItem(inventory, id);
      if (have < n) out.push({ id, have, need: n });
    }
    return out;
  }, [inspection.status, board, inventory]);

  // Armor pieces sitting in the bag that can be equipped.
  const bagArmor = useMemo(
    () => inventory.filter((it) => it.kind === "armor" && it.count > 0),
    [inventory],
  );

  // Cosmetic wearables (hat/cape) sitting in the bag.
  const bagCosmetics = useMemo(
    () => inventory.filter((it) => it.kind === "cosmetic" && it.count > 0),
    [inventory],
  );

  const out = inspection.recipe?.output ?? null;

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-card-border bg-card/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-center justify-between gap-4 border-b border-card-border p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <GameIcon name="item-creator" fallback="⚒️" size={28} />
            <div className="leading-tight">
              <h2 className="font-mono text-lg font-black uppercase tracking-tight sm:text-xl">
                Crafting Bench
              </h2>
              <p className="font-mono text-[10px] text-muted-foreground">
                {tab === "grid"
                  ? "Arrange ingredients — the shape matters. Experiment to discover."
                  : "List recipes: weapons, tools, armor, traps (uses bag materials)."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-card-border bg-black/20 p-0.5">
              {(
                [
                  { id: "grid" as const, label: "Grid" },
                  { id: "book" as const, label: "Book" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md px-3 py-1 font-mono text-[11px] font-black uppercase tracking-wide ${
                    tab === t.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              onClick={onClose}
              aria-label="Close crafting"
              className="rounded-md px-2 py-1 font-mono text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>

        {flash && (
          <div className="border-b border-accent/30 bg-accent/10 px-4 py-2 text-center font-mono text-xs font-bold text-accent">
            {flash}
          </div>
        )}

        {tab === "book" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {BOOK_CATS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBookCat(c.id)}
                  className={`rounded-md px-2.5 py-1 font-mono text-[10px] font-black uppercase tracking-wide ${
                    bookCat === c.id
                      ? "bg-accent text-accent-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {bookRecipes.map((r) => {
                const ok = canCraft(r, inventory);
                return (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-card-border bg-black/20 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xl leading-none">
                          {r.output.emoji}
                        </span>
                        <div className="leading-tight">
                          <div className="font-mono text-sm font-bold text-foreground">
                            {r.output.name}
                            {r.output.count > 1 ? ` ×${r.output.count}` : ""}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {r.blurb}
                          </div>
                        </div>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {r.ingredients.map((g) => {
                          const have = countItem(inventory, g.id);
                          const enough = have >= g.count;
                          return (
                            <span
                              key={g.id}
                              title={`${g.name}: ${have}/${g.count}`}
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                                enough
                                  ? "border-black/40 text-foreground"
                                  : "border-destructive/50 text-destructive"
                              }`}
                            >
                              {g.emoji} {have}/{g.count}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={!ok}
                      onClick={() => doBookCraft(r)}
                      className="shrink-0 font-mono text-[11px] font-black uppercase"
                    >
                      Craft
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 overflow-hidden lg:grid-cols-[1fr_minmax(0,360px)]">
          {/* LEFT: board + palette + craft */}
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:justify-center">
              {/* 5x5 board */}
              <div className="flex flex-col items-center gap-2">
                <span className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Bench Grid
                </span>
                <div
                  className="grid gap-1.5 rounded-xl border border-card-border bg-background/50 p-2"
                  style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, 3rem)` }}
                >
                  {board.map((cell, idx) => (
                    <button
                      key={idx}
                      onClick={() => onCellClick(idx)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setCell(idx, null);
                      }}
                      title={cell ? nameFor(cell) : "Empty — click to place"}
                      className={`flex aspect-square items-center justify-center rounded-md border-2 text-2xl transition-all ${
                        cell
                          ? "border-accent/60 bg-gradient-to-br from-black/10 to-black/40 hover:border-destructive"
                          : "border-black/40 bg-black/20 hover:border-accent/60"
                      }`}
                    >
                      {cell ? emojiFor(cell) : ""}
                    </button>
                  ))}
                </div>
                <button
                  onClick={clearBoard}
                  className="rounded-md bg-muted px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-muted-foreground hover:bg-destructive hover:text-destructive-foreground"
                >
                  Clear grid
                </button>
              </div>

              {/* output + craft */}
              <div className="flex flex-col items-center gap-2 sm:pt-6">
                <span className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Result
                </span>
                <div
                  className={`flex h-20 w-20 flex-col items-center justify-center rounded-xl border-2 text-center transition ${
                    inspection.status === "ok"
                      ? "border-emerald-400/70 bg-emerald-500/10"
                      : inspection.status === "locked"
                        ? "border-amber-400/60 bg-amber-500/10"
                        : "border-black/40 bg-black/20"
                  }`}
                  title={out?.name}
                >
                  {inspection.status === "locked" ? (
                    <span className="text-3xl">🔒</span>
                  ) : out ? (
                    <>
                      <span className="text-3xl leading-none">{out.emoji}</span>
                      {out.count > 1 && (
                        <span className="font-mono text-[10px] font-black text-muted-foreground">
                          ×{out.count}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="font-mono text-[9px] text-muted-foreground/60">
                      arrange
                    </span>
                  )}
                </div>
                <button
                  onClick={doCraft}
                  disabled={inspection.status !== "ok"}
                  className={`btn-pop w-28 px-2 py-2 font-mono text-[11px] font-black uppercase tracking-wide ${
                    inspection.status === "ok"
                      ? "btn-pop-active bg-primary text-primary-foreground"
                      : "cursor-not-allowed bg-muted text-muted-foreground/50"
                  }`}
                >
                  Craft
                </button>
              </div>
            </div>

            {/* status line */}
            <div className="min-h-[1.25rem] text-center font-mono text-[11px]">
              {flash ? (
                <span className="font-bold text-emerald-400">{flash}</span>
              ) : inspection.status === "banned" ? (
                <span className="text-red-400">
                  Banned on this server.
                </span>
              ) : inspection.status === "locked" ? (
                <span className="text-amber-400">
                  🔒 You found the right shape, but need this blueprint first.
                </span>
              ) : inspection.status === "short" ? (
                <span className="text-red-400">
                  Need more:{" "}
                  {shortages
                    .map((s) => `${emojiFor(s.id)} ${s.have}/${s.need}`)
                    .join("  ")}
                </span>
              ) : inspection.status === "ok" && out ? (
                <span className="text-emerald-400">Ready to craft {out.name}.</span>
              ) : (
                <span className="text-muted-foreground/60">
                  Pick an ingredient, then click cells to place it.
                </span>
              )}
            </div>

            {/* palette tray */}
            <div className="rounded-lg border border-card-border bg-background/40 p-3">
              <div className="mb-2 font-mono text-[10px] font-black uppercase tracking-wide text-muted-foreground">
                Your Ingredients{" "}
                {brush && (
                  <span className="text-accent">
                    — placing {emojiFor(brush)} {nameFor(brush)}
                  </span>
                )}
              </div>
              {palette.length === 0 ? (
                <p className="font-mono text-[11px] text-muted-foreground/60">
                  No ingredients yet — gather logs, stone, and loot.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {palette.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setBrush(brush === p.id ? null : p.id)}
                      title={nameFor(p.id)}
                      className={`relative flex h-12 w-12 items-center justify-center rounded-md border-2 text-2xl transition-all ${
                        brush === p.id
                          ? "border-accent shadow-[0_0_0_1px_var(--color-accent),0_0_12px_-2px_var(--color-accent)]"
                          : "border-black/40 bg-gradient-to-br from-black/10 to-black/40 hover:-translate-y-0.5 hover:border-accent/70"
                      }`}
                    >
                      {emojiFor(p.id)}
                      <span className="absolute bottom-0 right-0 rounded-tl-md rounded-br-[3px] bg-black/70 px-1 font-mono text-[10px] font-black leading-tight text-white">
                        {p.count}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* armor loadout */}
            <div className="rounded-lg border border-card-border bg-background/40 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[10px] font-black uppercase tracking-wide text-muted-foreground">
                  Armor Loadout
                </span>
                <span className="font-mono text-[10px] font-bold text-sky-400">
                  🛡️ {totalDefense} defense
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ARMOR_SLOTS.map(({ slot, label, icon, iconKey }) => {
                  const piece = equipment[slot];
                  return (
                    <div
                      key={slot}
                      className="flex flex-col items-center gap-1 rounded-md border border-card-border bg-card/70 p-2 text-center"
                    >
                      <span className="flex items-center justify-center gap-1 font-mono text-[9px] uppercase text-muted-foreground">
                        <GameIcon name={iconKey} fallback={icon} size={14} />
                        {label}
                      </span>
                      {piece ? (
                        <>
                          <span className="font-mono text-[10px] font-bold leading-tight">
                            {piece.emoji} {piece.name}
                          </span>
                          <button
                            onClick={() => unequipArmor(slot)}
                            className="mt-0.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase hover:bg-destructive hover:text-destructive-foreground"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="font-mono text-[10px] text-muted-foreground/60">
                          empty
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              {bagArmor.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {bagArmor.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => equipArmor({ ...a, count: 1 })}
                      className="btn-pop bg-sky-600 px-2 py-1 font-mono text-[9px] font-black uppercase tracking-wide text-white"
                    >
                      Equip {a.emoji} {a.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* cosmetics loadout (purely visual) */}
            <div className="rounded-lg border border-card-border bg-background/40 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[10px] font-black uppercase tracking-wide text-muted-foreground">
                  Cosmetics
                </span>
                <span className="font-mono text-[10px] text-muted-foreground/70">
                  visual only
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {COSMETIC_SLOT_INFO.map(({ slot, label, icon }) => {
                  const piece = cosmetics[slot];
                  return (
                    <div
                      key={slot}
                      className="flex flex-col items-center gap-1 rounded-md border border-card-border bg-card/70 p-2 text-center"
                    >
                      <span className="flex items-center justify-center gap-1 font-mono text-[9px] uppercase text-muted-foreground">
                        <span>{icon}</span>
                        {label}
                      </span>
                      {piece ? (
                        <>
                          <span className="font-mono text-[10px] font-bold leading-tight">
                            {piece.emoji} {piece.name}
                          </span>
                          <button
                            onClick={() => unequipCosmetic(slot)}
                            className="mt-0.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase hover:bg-destructive hover:text-destructive-foreground"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="font-mono text-[10px] text-muted-foreground/60">
                          empty
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              {bagCosmetics.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {bagCosmetics.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => equipCosmetic({ ...c, count: 1 })}
                      className="btn-pop bg-violet-600 px-2 py-1 font-mono text-[9px] font-black uppercase tracking-wide text-white"
                    >
                      Wear {c.emoji} {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: recipe book */}
          <div className="flex min-h-0 flex-col border-t border-card-border lg:border-l lg:border-t-0">
            <div className="flex items-center gap-2 border-b border-card-border px-4 py-3">
              <span className="text-lg">📖</span>
              <span className="font-mono text-xs font-black uppercase tracking-tight">
                Recipe Book
              </span>
              <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                {book.filter((e) => e.known).length}/{book.length} found
              </span>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              {book.map((e) => {
                if (e.banned && e.known) {
                  return (
                    <div
                      key={e.id}
                      className="flex items-center gap-3 rounded-lg border border-red-500/30 bg-red-950/20 p-3"
                    >
                      <span className="text-2xl">{e.recipe?.output.emoji ?? "🚫"}</span>
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-black text-red-300">
                          {e.recipe?.output.name ?? e.id}
                        </div>
                        <div className="font-mono text-[10px] text-red-400/80">
                          Banned on this server.
                        </div>
                      </div>
                    </div>
                  );
                }
                if (!e.known) {
                  return (
                    <div
                      key={e.id}
                      className="flex items-center gap-3 rounded-lg border border-dashed border-card-border bg-background/30 p-3"
                    >
                      <span className="text-2xl opacity-50">
                        {e.blueprint ? "🔒" : "❔"}
                      </span>
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-black tracking-widest text-muted-foreground">
                          ???
                        </div>
                        <div className="font-mono text-[10px] text-muted-foreground/70">
                          {e.hint}
                        </div>
                      </div>
                    </div>
                  );
                }
                const r = e.recipe!;
                return (
                  <button
                    key={e.id}
                    onClick={() => loadPattern(r)}
                    title="Arrange this on the bench"
                    className="flex w-full items-center gap-3 rounded-lg border border-card-border bg-background/40 p-3 text-left transition hover:-translate-y-0.5 hover:border-accent/70"
                  >
                    <span className="text-2xl">{r.output.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-mono text-sm font-black">
                        <span className="truncate">{r.output.name}</span>
                        {r.output.count > 1 && (
                          <span className="text-muted-foreground">
                            ×{r.output.count}
                          </span>
                        )}
                        {e.blueprint && (
                          <span className="rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[8px] font-bold uppercase text-amber-400">
                            blueprint
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {r.hint}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[9px] font-bold uppercase text-accent">
                      arrange →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        )}

        <div className="border-t border-card-border p-3 text-center">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </div>
  );
}
