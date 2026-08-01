import { Coins, ArrowRightLeft, Star } from "lucide-react";
import { ItemIcon } from "@/game-ui/icons";
import { RARITY_COLOR } from "@/game-ui/types";
import { VENDORS, type ShopRow, type UseEconomy } from "@/rpg/economy";

// ---------------------------------------------------------------------------
// ShopPanel — the React vendoring UI. Reads live prices/stock from useEconomy
// and applies buy/sell through the shared game-ui inventory. Bounded to a
// single vendor at a time.
// ---------------------------------------------------------------------------

export function ShopPanel({
  vendorId,
  economy,
  onClose,
}: {
  vendorId: string;
  economy: UseEconomy;
  onClose: () => void;
}) {
  const vendor = VENDORS[vendorId];
  if (!vendor) return null;

  const buyRows = economy.vendorRows(vendorId);
  const sellRows = economy.sellRows();
  const repPct = Math.round(economy.sellBonus * 100);

  return (
    <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-4">
      <div className="pointer-events-auto flex h-[32rem] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-2xl backdrop-blur">
        {/* header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
              <ArrowRightLeft size={18} />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">{vendor.name}'s Wares</p>
              <p className="text-[11px] leading-tight text-muted-foreground">{vendor.blurb}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold">
              <Coins size={13} className="text-amber-400" />
              {economy.gold}
            </div>
            <button
              onClick={onClose}
              className="rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
            >
              Done · Esc
            </button>
          </div>
        </div>

        {/* reputation */}
        <div className="flex items-center gap-2 border-b border-border bg-secondary/30 px-4 py-2 text-[11px] text-muted-foreground">
          <Star size={12} className="text-primary" />
          <span>
            Reputation <span className="font-semibold text-foreground">{economy.reputation}</span>
          </span>
          <span className="text-muted-foreground/60">·</span>
          <span>
            Sell bonus <span className="font-semibold text-emerald-400">+{repPct}%</span>
          </span>
        </div>

        {/* two columns: buy / sell */}
        <div className="grid flex-1 grid-cols-2 gap-px overflow-hidden bg-border">
          <ShopColumn
            title="Buy"
            empty="Sold out."
            rows={buyRows}
            cta="Buy"
            ctaDisabled={(r) => economy.gold < r.price}
            onAction={(r) => economy.buy(vendorId, r.def.id)}
          />
          <ShopColumn
            title="Sell"
            empty="Nothing to sell."
            rows={sellRows}
            cta="Sell"
            ctaDisabled={() => false}
            onAction={(r) => economy.sell(vendorId, r.def.id)}
          />
        </div>
      </div>
    </div>
  );
}

function ShopColumn({
  title,
  empty,
  rows,
  cta,
  ctaDisabled,
  onAction,
}: {
  title: string;
  empty: string;
  rows: ShopRow[];
  cta: string;
  ctaDisabled: (row: ShopRow) => boolean;
  onAction: (row: ShopRow) => void;
}) {
  return (
    <div className="flex flex-col overflow-hidden bg-card">
      <div className="border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {rows.length === 0 && (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">{empty}</p>
        )}
        {rows.map((r) => {
          const disabled = ctaDisabled(r);
          return (
            <div
              key={r.def.id}
              className="flex items-center gap-2 rounded-lg bg-secondary/40 px-2 py-1.5"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-background/60">
                <ItemIcon icon={r.def.icon} size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-xs font-medium"
                  style={{ color: RARITY_COLOR[r.def.rarity] }}
                >
                  {r.def.name}
                </p>
                <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Coins size={9} className="text-amber-400" />
                  {r.price}
                  <span className="text-muted-foreground/50">· x{r.qty}</span>
                </p>
              </div>
              <button
                onClick={() => onAction(r)}
                disabled={disabled}
                className="shrink-0 rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
              >
                {cta}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
