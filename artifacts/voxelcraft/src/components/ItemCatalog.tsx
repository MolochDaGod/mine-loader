/* Browseable item catalog for the Codex — renders all 550 ingested icons (22
   packs) with their metadata (kind/slot/tier/set/use/crafting/resource/mining).
   Create / Grant wires inventoriable rows through the content SSOT into the
   live inventory (create → assign). Icons via ASSET_BASE. */
import { useMemo, useState } from "react";
import {
  PACK_META,
  ITEM_CATALOG,
  CATALOG_KINDS,
  CATALOG_TIERS,
  filterCatalog,
  itemIconUrl,
  type CatalogItem,
} from "@/lib/itemCatalog";
import { getContent } from "@/lib/content";
import { useGame } from "@/hooks/useGame";

/** Color accent per rarity/tier so legendary/epic pieces read at a glance. */
function tierClass(tier: string): string {
  const t = tier.toLowerCase();
  if (t === "legendary") return "text-amber-400 border-amber-400/40";
  if (t === "epic") return "text-fuchsia-400 border-fuchsia-400/40";
  if (t === "rare") return "text-sky-400 border-sky-400/40";
  if (t === "common") return "text-emerald-400 border-emerald-400/40";
  if (/^t\d$/.test(t)) return "text-cyan-400 border-cyan-400/40";
  return "text-muted-foreground border-card-border";
}

function MetaRow({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 font-mono text-[10px]">
      <dt className="shrink-0 uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="text-right text-foreground/90">{value}</dd>
    </div>
  );
}

export function ItemCatalog({ query }: { query: string }) {
  const [pack, setPack] = useState<string | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  const [tier, setTier] = useState<string | null>(null);

  const items = useMemo(
    () => filterCatalog({ pack, kind, tier, query }),
    [pack, kind, tier, query],
  );

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      {/* Pack rail */}
      <aside className="lg:w-60 lg:shrink-0">
        <p className="mb-1.5 px-1 font-mono text-[9px] uppercase tracking-[0.25em] text-accent">
          Packs
        </p>
        <div className="flex flex-wrap gap-1.5 lg:flex-col">
          <button
            onClick={() => setPack(null)}
            className={`btn-pop px-3 py-1.5 text-left font-mono text-[11px] font-black uppercase tracking-wide ${
              pack === null
                ? "btn-pop-active bg-primary text-primary-foreground"
                : "bg-card text-foreground hover:bg-muted"
            }`}
          >
            🧰 All Packs
            <span className="ml-1 opacity-60">({ITEM_CATALOG.length})</span>
          </button>
          {PACK_META.map((p) => (
            <button
              key={p.id}
              onClick={() => setPack(p.id)}
              className={`btn-pop px-3 py-1.5 text-left font-mono text-[11px] font-black uppercase tracking-wide ${
                pack === p.id
                  ? "btn-pop-active bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-muted"
              }`}
            >
              {p.label}
              <span className="ml-1 opacity-60">({p.count})</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Grid + filter chips */}
      <main className="flex-1">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <FilterChips
            label="Kind"
            options={CATALOG_KINDS}
            value={kind}
            onChange={setKind}
          />
          <span className="mx-1 h-4 w-px bg-card-border" />
          <FilterChips
            label="Tier"
            options={CATALOG_TIERS}
            value={tier}
            onChange={setTier}
          />
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">
            {items.length} item{items.length === 1 ? "" : "s"}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="mt-10 text-center font-mono text-sm text-muted-foreground">
            No catalog items match the current filters.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((it) => (
              <CatalogCard key={it.id} item={it} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function FilterChips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  return (
    <>
      <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
        {label}:
      </span>
      <button
        onClick={() => onChange(null)}
        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
          value === null
            ? "bg-accent text-accent-foreground"
            : "bg-muted text-muted-foreground hover:text-foreground"
        }`}
      >
        All
      </button>
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
            value === o
              ? "bg-accent text-accent-foreground"
              : "bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          {o}
        </button>
      ))}
    </>
  );
}

function CatalogCard({ item }: { item: CatalogItem }) {
  const { grantContent, account } = useGame();
  const [flash, setFlash] = useState<string | null>(null);
  const def = getContent(item.id);
  const canGrant = !!account && !!def?.creatable && !!def?.inventoriable;

  const onGrant = () => {
    if (!canGrant) return;
    const granted = grantContent(item.id, 1);
    setFlash(granted ? `+1 ${granted.name}` : "Not inventoriable");
    window.setTimeout(() => setFlash(null), 1600);
  };

  return (
    <article className="flex flex-col rounded-xl border border-card-border bg-card/85 p-3 shadow-lg backdrop-blur transition hover:border-accent/60">
      <div className="flex items-start gap-3">
        <img
          src={itemIconUrl(item)}
          width={56}
          height={56}
          loading="lazy"
          draggable={false}
          alt={item.name}
          className="h-14 w-14 shrink-0 rounded-lg bg-background/40 object-contain p-0.5"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-mono text-sm font-black leading-tight">
            {item.name}
          </h3>
          <div className="mt-1 flex flex-wrap gap-1">
            {item.category && (
              <span className="rounded-full border border-card-border bg-background/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
                {item.category}
              </span>
            )}
            {item.tier && (
              <span
                className={`rounded-full border bg-background/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${tierClass(
                  item.tier,
                )}`}
              >
                {item.tier}
              </span>
            )}
            {item.slot && (
              <span className="rounded-full border border-card-border bg-background/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
                {item.slot}
              </span>
            )}
            {def?.model && (
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-emerald-300">
                3D
              </span>
            )}
          </div>
        </div>
      </div>

      {item.use && (
        <p className="mt-2 font-mono text-[11px] font-bold text-foreground/90">
          {item.use}
        </p>
      )}

      <dl className="mt-2 space-y-1 rounded-lg border border-card-border bg-background/40 p-2">
        <MetaRow label="Set" value={item.set} />
        <MetaRow label="Role" value={item.craftRole} />
        <MetaRow label="Craft" value={item.crafting} />
        <MetaRow label="Resource" value={item.resourceInfo} />
        <MetaRow label="Mining" value={item.miningInfo} />
        <MetaRow label="Pack" value={item.theme} />
        {def?.combat?.damage != null && (
          <MetaRow label="Dmg" value={String(def.combat.damage)} />
        )}
        {def?.model && <MetaRow label="Model" value={def.model} />}
      </dl>

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          disabled={!canGrant}
          onClick={onGrant}
          title={
            !account
              ? "Sign in to grant items"
              : !canGrant
                ? "Browse-only (not inventoriable)"
                : "Create & add to inventory"
          }
          className={`btn-pop flex-1 px-2 py-1.5 font-mono text-[10px] font-black uppercase tracking-wide ${
            canGrant
              ? "bg-primary text-primary-foreground hover:opacity-90"
              : "cursor-not-allowed bg-muted text-muted-foreground opacity-60"
          }`}
        >
          {canGrant ? "Create / Grant" : "Browse only"}
        </button>
        {flash && (
          <span className="font-mono text-[10px] font-bold text-emerald-400">
            {flash}
          </span>
        )}
      </div>
    </article>
  );
}
