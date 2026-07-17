/* Browseable block catalog for the Codex — renders all 250 catalog blocks from
   the API (GET /api/blocks) with their rich, production-valid metadata
   (job/stats/resources/rpg/mission). Block images are the real sliced PNGs
   served from Cloudflare R2 (imageUrl), with a graceful fallback to the bundled
   local icon if the CDN image fails to load. Grant creates `cat:<id>` stacks. */
import { useMemo, useState } from "react";
import { useGetBlocks, type BlockDef } from "@workspace/api-client-react";
import { blockIconUrl } from "@/lib/blockIcons";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";

/** Color accent per rarity so legendary/epic blocks read at a glance. */
function rarityClass(rarity: string): string {
  const r = rarity.toLowerCase();
  if (r === "legendary") return "text-amber-400 border-amber-400/40";
  if (r === "epic") return "text-fuchsia-400 border-fuchsia-400/40";
  if (r === "rare") return "text-sky-400 border-sky-400/40";
  if (r === "uncommon") return "text-emerald-400 border-emerald-400/40";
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

export function BlockCatalog({ query }: { query: string }) {
  const { data, isLoading, isError, refetch } = useGetBlocks();
  const [category, setCategory] = useState<string | null>(null);
  const [rarity, setRarity] = useState<string | null>(null);

  const blocks = data?.blocks ?? [];
  const categories = data?.categories ?? [];
  const rarities = data?.rarities ?? [];

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => {
    return blocks.filter((b) => {
      if (category && b.category !== category) return false;
      if (rarity && b.rpg.rarity !== rarity) return false;
      if (!q) return true;
      const hay = (
        b.name +
        " " +
        b.summary +
        " " +
        b.job +
        " " +
        b.tags.join(" ")
      ).toLowerCase();
      return hay.includes(q);
    });
  }, [blocks, category, rarity, q]);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center font-mono text-sm text-muted-foreground">
        Loading the block catalog…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-center">
        <p className="font-mono text-sm text-destructive">
          Couldn't load the blocks API.
        </p>
        <Button
          size="sm"
          variant="secondary"
          className="mt-4 font-mono"
          onClick={() => refetch()}
        >
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      {/* Category rail */}
      <aside className="lg:w-60 lg:shrink-0">
        <p className="mb-1.5 px-1 font-mono text-[9px] uppercase tracking-[0.25em] text-accent">
          Categories
        </p>
        <div className="flex flex-wrap gap-1.5 lg:flex-col">
          <button
            onClick={() => setCategory(null)}
            className={`btn-pop px-3 py-1.5 text-left font-mono text-[11px] font-black uppercase tracking-wide ${
              category === null
                ? "btn-pop-active bg-primary text-primary-foreground"
                : "bg-card text-foreground hover:bg-muted"
            }`}
          >
            🧱 All Blocks
            <span className="ml-1 opacity-60">({blocks.length})</span>
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`btn-pop px-3 py-1.5 text-left font-mono text-[11px] font-black uppercase tracking-wide ${
                category === c
                  ? "btn-pop-active bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-muted"
              }`}
            >
              {c}
              <span className="ml-1 opacity-60">
                ({blocks.filter((b) => b.category === c).length})
              </span>
            </button>
          ))}
        </div>
      </aside>

      {/* Grid + rarity filter */}
      <main className="flex-1">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
            Rarity:
          </span>
          <button
            onClick={() => setRarity(null)}
            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
              rarity === null
                ? "bg-accent text-accent-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            All
          </button>
          {rarities.map((r) => (
            <button
              key={r}
              onClick={() => setRarity(r)}
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
                rarity === r
                  ? "bg-accent text-accent-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {r}
            </button>
          ))}
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">
            {visible.length} block{visible.length === 1 ? "" : "s"}
          </span>
        </div>

        {visible.length === 0 ? (
          <p className="mt-10 text-center font-mono text-sm text-muted-foreground">
            No blocks match the current filters.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((b) => (
              <BlockCard key={b.id} block={b} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function BlockCard({ block: b }: { block: BlockDef }) {
  const { grantContent, account } = useGame();
  const [flash, setFlash] = useState<string | null>(null);
  // API BlockDef.id is a uuid; inventoriable place id is always cat:<slug>.
  const contentId = `cat:${b.slug}`;
  const canGrant = !!account;

  const onGrant = () => {
    if (!canGrant) return;
    const granted = grantContent(contentId, 16);
    setFlash(granted ? `+${granted.count} ${granted.name}` : "Grant failed");
    window.setTimeout(() => setFlash(null), 1600);
  };

  return (
    <article className="flex flex-col rounded-xl border border-card-border bg-card/85 p-3 shadow-lg backdrop-blur transition hover:border-accent/60">
      <div className="flex items-start gap-3">
        <img
          src={b.imageUrl}
          width={56}
          height={56}
          loading="lazy"
          draggable={false}
          alt={b.name}
          onError={(e) => {
            const img = e.currentTarget;
            const fallback = blockIconUrl(b.slug);
            if (img.src !== fallback) img.src = fallback;
          }}
          className="h-14 w-14 shrink-0 rounded-lg bg-background/40 object-contain p-0.5 [image-rendering:pixelated]"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-mono text-sm font-black leading-tight">{b.name}</h3>
          <div className="mt-1 flex flex-wrap gap-1">
            <span className="rounded-full border border-card-border bg-background/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
              {b.category}
            </span>
            <span
              className={`rounded-full border bg-background/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${rarityClass(
                b.rpg.rarity,
              )}`}
            >
              {b.rpg.rarity}
            </span>
            <span className="rounded-full border border-card-border bg-background/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
              {b.rpg.role}
            </span>
          </div>
        </div>
      </div>

      <p className="mt-2 font-mono text-[11px] font-bold text-foreground/90">
        {b.summary}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        {b.job}
      </p>

      <dl className="mt-2 space-y-1 rounded-lg border border-card-border bg-background/40 p-2">
        <MetaRow label="Hardness" value={String(b.stats.hardness)} />
        <MetaRow label="Tool" value={b.stats.toolTier} />
        <MetaRow label="Blast" value={String(b.stats.blastResistance)} />
        {b.stats.luminance > 0 && (
          <MetaRow label="Light" value={String(b.stats.luminance)} />
        )}
        <MetaRow label="Value" value={`${b.rpg.value}g`} />
        <MetaRow label="XP" value={String(b.rpg.xp)} />
        <MetaRow
          label="Drops"
          value={b.resources.drops.map((d) => d.item.replace(/^cat:/, "")).join(", ")}
        />
        {b.resources.smeltsTo && (
          <MetaRow label="Smelts to" value={b.resources.smeltsTo} />
        )}
        <MetaRow label="Quest" value={b.mission.objective} />
      </dl>

      {b.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {b.tags.map((t) => (
            <span
              key={t}
              className="rounded-full bg-muted px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-muted-foreground"
            >
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          disabled={!canGrant}
          onClick={onGrant}
          title={
            canGrant
              ? `Grant 16× ${contentId} to inventory`
              : "Sign in to grant blocks"
          }
          className={`btn-pop flex-1 px-2 py-1.5 font-mono text-[10px] font-black uppercase tracking-wide ${
            canGrant
              ? "bg-primary text-primary-foreground hover:opacity-90"
              : "cursor-not-allowed bg-muted text-muted-foreground opacity-60"
          }`}
        >
          {canGrant ? "Create / Grant ×16" : "Sign in to grant"}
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
