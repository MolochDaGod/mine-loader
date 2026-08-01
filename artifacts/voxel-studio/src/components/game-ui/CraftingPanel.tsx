import { useState } from "react";
import { Hammer, ArrowRight, Check, X } from "lucide-react";
import { ItemGlyph, rarityColor } from "./shared";
import {
  availableRecipes,
  canCraft,
  inventoryCount,
  type RecipeDef,
  type RecipeStack,
} from "@/game-ui/crafting";
import { type GameUiState, type ItemDef } from "@/game-ui/types";

function StackChip({
  def,
  stack,
  have,
}: {
  def: ItemDef | undefined;
  stack: RecipeStack;
  have: number;
}) {
  const enough = have >= stack.qty;
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative h-9 w-9">
        {def ? (
          <ItemGlyph def={def} size={18} />
        ) : (
          <div className="h-full w-full rounded border border-dashed border-border" />
        )}
        <span className="absolute -bottom-1 -right-1 rounded bg-popover px-1 text-[10px] font-semibold tabular-nums text-foreground shadow">
          {stack.qty}
        </span>
      </div>
      <span
        className={`text-[10px] tabular-nums ${enough ? "text-muted-foreground" : "text-destructive"}`}
      >
        {have}/{stack.qty}
      </span>
    </div>
  );
}

function RecipeRow({
  recipe,
  state,
  itemById,
  onCraft,
}: {
  recipe: RecipeDef;
  state: GameUiState;
  itemById: (id: string | null) => ItemDef | undefined;
  onCraft: (id: string) => boolean;
}) {
  const craftable = canCraft(state, recipe);
  const [flash, setFlash] = useState<"ok" | "fail" | null>(null);
  const outDef = itemById(recipe.output.itemId);

  const click = () => {
    const ok = onCraft(recipe.id);
    setFlash(ok ? "ok" : "fail");
    window.setTimeout(() => setFlash(null), 700);
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card/50 p-3">
      <div className="min-w-0">
        <div className="mb-1 truncate text-xs font-semibold text-foreground">{recipe.name}</div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            {recipe.inputs.map((inp) => (
              <StackChip
                key={inp.itemId}
                def={itemById(inp.itemId)}
                stack={inp}
                have={inventoryCount(state, inp.itemId)}
              />
            ))}
          </div>
          <ArrowRight size={14} className="shrink-0 text-muted-foreground" />
          <StackChip
            def={outDef}
            stack={recipe.output}
            have={inventoryCount(state, recipe.output.itemId)}
          />
        </div>
      </div>
      <button
        onClick={click}
        disabled={!craftable}
        title={craftable ? "Craft" : "Missing materials"}
        className={`flex h-9 w-20 shrink-0 items-center justify-center gap-1 rounded-md text-xs font-semibold transition-colors ${
          flash === "ok"
            ? "bg-emerald-600 text-white"
            : flash === "fail"
              ? "bg-destructive text-destructive-foreground"
              : craftable
                ? "bg-primary text-primary-foreground hover:opacity-90"
                : "cursor-not-allowed border border-border bg-card text-muted-foreground/50"
        }`}
        style={
          craftable && !flash && outDef
            ? { background: rarityColor(outDef), color: "#0b0e12" }
            : undefined
        }
      >
        {flash === "ok" ? (
          <>
            <Check size={14} /> Made
          </>
        ) : flash === "fail" ? (
          <>
            <X size={14} /> No
          </>
        ) : (
          <>
            <Hammer size={13} /> Craft
          </>
        )}
      </button>
    </div>
  );
}

export function CraftingPanel({
  state,
  itemById,
  craft,
}: {
  state: GameUiState;
  itemById: (id: string | null) => ItemDef | undefined;
  craft: (recipeId: string) => boolean;
}) {
  const recipes = availableRecipes(state);
  return (
    <div className="w-full">
      <h3 className="mb-2 text-sm font-semibold text-foreground">Crafting</h3>
      {recipes.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">
          No recipes for this game type. Switch to a crafting or survival genre to forge items.
        </p>
      ) : (
        <>
          <p className="mb-3 text-[11px] text-muted-foreground">
            Combine materials into new items. Counts show what you have vs. what each recipe needs.
          </p>
          <div className="flex flex-col gap-2">
            {recipes.map((r) => (
              <RecipeRow
                key={r.id}
                recipe={r}
                state={state}
                itemById={itemById}
                onCraft={craft}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
