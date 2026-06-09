import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { countItem } from "@/lib/items";
import {
  recipesByCategory,
  canCraft,
  maxCrafts,
  type Recipe,
  type RecipeCategory,
} from "@/lib/recipes";
import type { ArmorSlot, InventoryItem } from "@/lib/gameTypes";

type Props = {
  onClose: () => void;
  /** Tab to open on (forge interaction opens straight to "forged"). */
  initialCategory?: RecipeCategory;
};

const CATEGORIES: { id: RecipeCategory; label: string; icon: string }[] = [
  { id: "weapon", label: "Weapons", icon: "🗡️" },
  { id: "forged", label: "Forged", icon: "🔥" },
  { id: "armor", label: "Armor", icon: "🛡️" },
  { id: "trap", label: "Traps", icon: "🪤" },
  { id: "tool", label: "Tools", icon: "⛏️" },
];

const ARMOR_SLOTS: { slot: ArmorSlot; label: string; icon: string }[] = [
  { slot: "helmet", label: "Helmet", icon: "⛑️" },
  { slot: "chest", label: "Chest", icon: "🦺" },
  { slot: "legs", label: "Legs", icon: "👖" },
  { slot: "boots", label: "Boots", icon: "🥾" },
];

/**
 * Recipe-driven Crafting Bench. Groups RECIPES by category, shows ingredient
 * availability against the live inventory, and crafts via the pure applyCraft
 * helper. The Armor tab also exposes an equip/unequip loadout that drives the
 * Play-mode defense (damage reduction). All state flows through useGame so
 * crafted items + equipped armor persist per-user.
 */
export function CraftingBench({ onClose, initialCategory = "weapon" }: Props) {
  const { inventory, craftItem, equipment, totalDefense, equipArmor, unequipArmor } =
    useGame();
  const [cat, setCat] = useState<RecipeCategory>(initialCategory);

  const recipes = useMemo(() => recipesByCategory(cat), [cat]);

  const craft = (recipe: Recipe) => {
    craftItem(recipe);
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-card-border bg-card/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-start justify-between gap-4 border-b border-card-border p-5">
          <div className="flex items-center gap-2">
            <span className="text-xl">⚒️</span>
            <h2 className="font-mono text-lg font-black uppercase tracking-tight">
              Crafting Bench
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close crafting"
            className="rounded-md px-2 py-1 font-mono text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            ✕
          </button>
        </div>

        {/* category tabs */}
        <div className="flex gap-2 border-b border-card-border p-3">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`btn-pop flex-1 px-2 py-2 font-mono text-[11px] font-black uppercase tracking-wide ${
                cat === c.id
                  ? "btn-pop-active bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-muted"
              }`}
            >
              <span className="mr-1">{c.icon}</span>
              <span className="hidden sm:inline">{c.label}</span>
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {/* armor loadout panel (armor tab only) */}
          {cat === "armor" && (
            <div className="mb-4 rounded-lg border border-card-border bg-background/40 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs font-black uppercase tracking-wide">
                  Loadout
                </span>
                <span className="font-mono text-xs font-bold text-sky-400">
                  🛡️ {totalDefense} defense
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ARMOR_SLOTS.map(({ slot, label, icon }) => {
                  const piece = equipment[slot];
                  return (
                    <div
                      key={slot}
                      className="flex flex-col items-center gap-1 rounded-md border border-card-border bg-card/70 p-2 text-center"
                    >
                      <span className="font-mono text-[9px] uppercase text-muted-foreground">
                        {icon} {label}
                      </span>
                      {piece ? (
                        <>
                          <span className="font-mono text-[10px] font-bold leading-tight">
                            {piece.emoji} {piece.name}
                          </span>
                          <span className="font-mono text-[9px] text-sky-400">
                            +{piece.defense}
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
            </div>
          )}

          {/* recipe list */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recipes.map((r) => (
              <RecipeCard
                key={r.id}
                recipe={r}
                inventory={inventory}
                owned={countItem(inventory, r.output.id)}
                onCraft={() => craft(r)}
                onEquip={
                  r.category === "armor"
                    ? () => equipArmor({ ...r.output })
                    : undefined
                }
                canEquip={
                  r.category === "armor" &&
                  countItem(inventory, r.output.id) > 0
                }
              />
            ))}
          </div>
        </div>

        <div className="border-t border-card-border p-3 text-center">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </div>
  );
}

function RecipeCard({
  recipe,
  inventory,
  owned,
  onCraft,
  onEquip,
  canEquip,
}: {
  recipe: Recipe;
  inventory: InventoryItem[];
  owned: number;
  onCraft: () => void;
  onEquip?: () => void;
  canEquip?: boolean;
}) {
  const craftable = canCraft(recipe, inventory);
  const max = maxCrafts(recipe, inventory);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-card-border bg-background/40 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-sm font-black">
            <span className="text-base">{recipe.output.emoji}</span>
            <span className="truncate">{recipe.output.name}</span>
            {recipe.output.count > 1 && (
              <span className="text-muted-foreground">×{recipe.output.count}</span>
            )}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
            {recipe.blurb}
          </div>
        </div>
        {owned > 0 && (
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-muted-foreground">
            have {owned}
          </span>
        )}
      </div>

      {/* ingredient chips */}
      <div className="flex flex-wrap gap-1">
        {recipe.ingredients.map((g) => {
          const have = countItem(inventory, g.id);
          const ok = have >= g.count;
          return (
            <span
              key={g.id}
              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                ok
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-red-500/15 text-red-400"
              }`}
              title={`${g.name}: have ${have}, need ${g.count}`}
            >
              {g.emoji} {have}/{g.count}
            </span>
          );
        })}
      </div>

      <div className="mt-auto flex items-center gap-2">
        <button
          onClick={onCraft}
          disabled={!craftable}
          className={`btn-pop flex-1 px-2 py-1.5 font-mono text-[10px] font-black uppercase tracking-wide ${
            craftable
              ? "bg-primary text-primary-foreground"
              : "cursor-not-allowed bg-muted text-muted-foreground/50"
          }`}
        >
          Craft{craftable && max > 1 ? ` (×${max})` : ""}
        </button>
        {onEquip && (
          <button
            onClick={onEquip}
            disabled={!canEquip}
            className={`btn-pop px-2 py-1.5 font-mono text-[10px] font-black uppercase tracking-wide ${
              canEquip
                ? "bg-sky-600 text-white"
                : "cursor-not-allowed bg-muted text-muted-foreground/50"
            }`}
          >
            Equip
          </button>
        )}
      </div>
    </div>
  );
}
