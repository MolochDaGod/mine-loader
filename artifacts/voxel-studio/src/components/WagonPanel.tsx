import { Package, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { ItemIcon } from "@/game-ui/icons";
import { RARITY_COLOR } from "@/game-ui/types";
import type { GameUiApi } from "@/game-ui/useGameUi";
import { WAGON_CAPACITY, type UseWagonStash } from "@/rpg/wagonStash";

// ---------------------------------------------------------------------------
// WagonPanel — the storage UI for the towable wagon. Mirrors ShopPanel's
// two-column layout: stash on the left (withdraw), inventory on the right
// (deposit). All mutations flow through useWagonStash's atomic transfer ops.
// ---------------------------------------------------------------------------

export function WagonPanel({
  wagon,
  gameUi,
  onClose,
}: {
  wagon: UseWagonStash;
  gameUi: GameUiApi;
  onClose: () => void;
}) {
  // Aggregate the player's stashable inventory (everything with an item id).
  const invCounts: Record<string, number> = {};
  for (const s of gameUi.state.inventory) {
    if (!s.itemId) continue;
    invCounts[s.itemId] = (invCounts[s.itemId] ?? 0) + s.qty;
  }

  const stashRows = Object.entries(wagon.stash)
    .map(([itemId, qty]) => ({ def: gameUi.itemById(itemId), itemId, qty }))
    .filter((r) => r.def)
    .sort((a, b) => a.def!.name.localeCompare(b.def!.name));
  const invRows = Object.entries(invCounts)
    .map(([itemId, qty]) => ({ def: gameUi.itemById(itemId), itemId, qty }))
    .filter((r) => r.def)
    .sort((a, b) => a.def!.name.localeCompare(b.def!.name));

  const full = wagon.total >= WAGON_CAPACITY;

  return (
    <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-4">
      <div className="pointer-events-auto flex h-[28rem] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-2xl backdrop-blur">
        {/* header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
              <Package size={18} />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">Storage Wagon</p>
              <p className="text-[11px] leading-tight text-muted-foreground">
                {wagon.total} / {WAGON_CAPACITY} stored — it rolls wherever you tow it.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            Done · Esc
          </button>
        </div>

        {/* two columns: stash / inventory */}
        <div className="grid flex-1 grid-cols-2 gap-px overflow-hidden bg-border">
          <Column
            title="In the wagon"
            empty="The wagon bed is empty."
            rows={stashRows}
            cta="Take"
            icon={<ArrowUpFromLine size={12} />}
            disabled={() => false}
            onAction={(id) => wagon.withdraw(id)}
          />
          <Column
            title="Your inventory"
            empty="Nothing to stow."
            rows={invRows}
            cta="Stow"
            icon={<ArrowDownToLine size={12} />}
            disabled={() => full}
            onAction={(id) => wagon.deposit(id)}
          />
        </div>
      </div>
    </div>
  );
}

function Column({
  title,
  empty,
  rows,
  cta,
  icon,
  disabled,
  onAction,
}: {
  title: string;
  empty: string;
  rows: { def: ReturnType<GameUiApi["itemById"]>; itemId: string; qty: number }[];
  cta: string;
  icon: React.ReactNode;
  disabled: (itemId: string) => boolean;
  onAction: (itemId: string) => void;
}) {
  return (
    <div className="flex flex-col overflow-hidden bg-card">
      <p className="border-b border-border px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div className="flex-1 overflow-y-auto p-2">
        {rows.length === 0 && (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">{empty}</p>
        )}
        {rows.map((r) => (
          <div
            key={r.itemId}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-secondary/60"
          >
            <ItemIcon icon={r.def!.icon} size={28} />
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-xs font-medium"
                style={{ color: RARITY_COLOR[r.def!.rarity] }}
              >
                {r.def!.name}
              </p>
              <p className="text-[10px] text-muted-foreground">×{r.qty}</p>
            </div>
            <button
              onClick={() => onAction(r.itemId)}
              disabled={disabled(r.itemId)}
              className="flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-[11px] font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              {icon}
              {cta}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
