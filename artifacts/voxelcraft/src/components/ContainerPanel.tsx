import { Button } from "@/components/ui/button";
import { useModelIcon } from "@/lib/modelIcon";
import { isBlueprintId } from "@/lib/gridCraft";
import type { LootStack } from "@/lib/items";

type Props = {
  stacks: LootStack[];
  dungeon: boolean;
  onTake: (index: number) => void;
  onTakeAll: () => void;
  onClose: () => void;
};

function LootSlot({ stack, onTake }: { stack: LootStack; onTake: () => void }) {
  const icon = useModelIcon(stack.model);
  const blueprint = isBlueprintId(stack.id);
  return (
    <button
      onClick={onTake}
      title={`Take ${stack.name}`}
      className={`group relative flex flex-col items-center gap-1 rounded-lg border-2 bg-gradient-to-br from-black/10 to-black/40 p-2 transition-all hover:-translate-y-0.5 hover:border-accent/80 active:translate-y-0 ${
        blueprint ? "border-amber-400/60" : "border-black/40"
      }`}
    >
      <span className="flex h-12 w-12 items-center justify-center">
        {icon ? (
          <img
            src={icon}
            alt=""
            className="h-full w-full object-contain transition-transform group-hover:scale-110 [image-rendering:auto]"
          />
        ) : (
          <span className="text-3xl leading-none transition-transform group-hover:scale-110">
            {stack.emoji}
          </span>
        )}
      </span>
      <span className="line-clamp-1 max-w-[5.5rem] text-center font-mono text-[9px] font-bold leading-tight">
        {stack.name}
      </span>
      <span
        className={`font-mono text-[9px] font-black uppercase ${
          blueprint ? "text-amber-400" : "text-emerald-400"
        }`}
      >
        {blueprint ? "Learn" : `×${stack.count}`}
      </span>
    </button>
  );
}

/**
 * Chest container window. Instead of silently auto-looting, an opened chest
 * surfaces its contents as take-able slots — click a slot to take that stack
 * (blueprints get learned; bolts re-sync Play-mode ammo), or Take All to grab
 * everything. Closing resumes Play-mode input.
 */
export function ContainerPanel({
  stacks,
  dungeon,
  onTake,
  onTakeAll,
  onClose,
}: Props) {
  const empty = stacks.length === 0;
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-card-border bg-card/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-card-border p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{dungeon ? "💰" : "📦"}</span>
            <div className="leading-tight">
              <h2 className="font-mono text-lg font-black uppercase tracking-tight">
                {dungeon ? "Dungeon Chest" : "Chest"}
              </h2>
              <p className="font-mono text-[10px] text-muted-foreground">
                {empty ? "Emptied." : "Click an item to take it."}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close chest"
            className="rounded-md px-2 py-1 font-mono text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {empty ? (
            <p className="py-8 text-center font-mono text-sm text-muted-foreground/70">
              Nothing left here.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {stacks.map((s, i) => (
                <LootSlot key={`${s.id}-${i}`} stack={s} onTake={() => onTake(i)} />
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-card-border p-3">
          {!empty && (
            <button
              onClick={onTakeAll}
              className="btn-pop btn-pop-active bg-primary px-4 py-2 font-mono text-[11px] font-black uppercase tracking-wide text-primary-foreground"
            >
              Take All
            </button>
          )}
          <Button variant={empty ? "default" : "secondary"} onClick={onClose}>
            {empty ? "Close" : "Done"}
          </Button>
        </div>
      </div>
    </div>
  );
}
