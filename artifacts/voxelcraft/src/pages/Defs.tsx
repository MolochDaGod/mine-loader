import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  useGetDefinitions,
  type DefinitionEntry,
  type DefinitionCategoryMeta,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ItemCatalog } from "@/components/ItemCatalog";
import { BlockCatalog } from "@/components/BlockCatalog";
import { ITEM_CATALOG } from "@/lib/itemCatalog";
import { BLOCK_CATALOG } from "@/lib/blockCatalogData";

type CodexView = "mechanics" | "catalog" | "blocks";

/**
 * In-game "Definitions / Codex" reference. Two views:
 *  - Mechanics: the full game-definitions catalog from the API (GET /api/definitions)
 *    — map generation, blocks, items, physics, movement, modes, rules, etc.
 *  - Catalog: the 550 ingested item icons (22 packs) with their metadata,
 *    browseable/filterable (client-side, see ItemCatalog).
 */
export default function Defs() {
  const [, navigate] = useLocation();
  const { data, isLoading, isError, refetch } = useGetDefinitions();
  const [view, setView] = useState<CodexView>("mechanics");
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const categories: DefinitionCategoryMeta[] = data?.categories ?? [];
  const entries: DefinitionEntry[] = data?.entries ?? [];

  const q = query.trim().toLowerCase();

  const visibleEntries = useMemo(() => {
    return entries.filter((e) => {
      if (activeCat && e.category !== activeCat) return false;
      if (!q) return true;
      const hay = (
        e.name +
        " " +
        e.summary +
        " " +
        e.details +
        " " +
        e.tags.join(" ")
      ).toLowerCase();
      return hay.includes(q);
    });
  }, [entries, activeCat, q]);

  const catName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? id;
  const catIcon = (id: string) =>
    categories.find((c) => c.id === id)?.icon ?? "📘";

  return (
    <div className="flex min-h-screen w-full flex-col bg-gradient-to-b from-[#1a2a4a] via-[#22312a] to-[#141414] text-foreground">
      <div className="pointer-events-none fixed inset-0 opacity-25 [background-image:linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:32px_32px]" />

      {/* Header */}
      <header className="relative z-10 flex flex-wrap items-center gap-3 border-b border-card-border bg-card/80 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="text-2xl">📖</span>
          <div>
            <h1 className="font-mono text-lg font-black uppercase tracking-tight leading-none">
              Codex
            </h1>
            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">
              Voxel Realms Definitions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-background/40 p-0.5">
          <button
            onClick={() => setView("mechanics")}
            className={`btn-pop px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wide ${
              view === "mechanics"
                ? "btn-pop-active bg-primary text-primary-foreground"
                : "text-foreground hover:bg-muted"
            }`}
          >
            📖 Mechanics
          </button>
          <button
            onClick={() => setView("catalog")}
            className={`btn-pop px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wide ${
              view === "catalog"
                ? "btn-pop-active bg-primary text-primary-foreground"
                : "text-foreground hover:bg-muted"
            }`}
          >
            🧰 Catalog
            <span className="ml-1 opacity-60">({ITEM_CATALOG.length})</span>
          </button>
          <button
            onClick={() => setView("blocks")}
            className={`btn-pop px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wide ${
              view === "blocks"
                ? "btn-pop-active bg-primary text-primary-foreground"
                : "text-foreground hover:bg-muted"
            }`}
          >
            🧱 Blocks
            <span className="ml-1 opacity-60">({BLOCK_CATALOG.length})</span>
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              view === "catalog"
                ? "Search catalog…"
                : view === "blocks"
                  ? "Search blocks…"
                  : "Search definitions…"
            }
            className="h-9 w-44 font-mono text-xs sm:w-64"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate("/play")}
            className="font-mono text-[11px] font-black uppercase tracking-wide"
          >
            ← Back
          </Button>
        </div>
      </header>

      {view === "catalog" ? (
        <div className="relative z-10 flex flex-1 flex-col p-4">
          <ItemCatalog query={query} />
        </div>
      ) : view === "blocks" ? (
        <div className="relative z-10 flex flex-1 flex-col p-4">
          <BlockCatalog query={query} />
        </div>
      ) : (
      <div className="relative z-10 flex flex-1 flex-col gap-4 p-4 lg:flex-row">
        {/* Category rail */}
        <aside className="lg:w-60 lg:shrink-0">
          <div className="flex flex-wrap gap-1.5 lg:flex-col">
            <button
              onClick={() => setActiveCat(null)}
              className={`btn-pop px-3 py-1.5 text-left font-mono text-[11px] font-black uppercase tracking-wide ${
                activeCat === null
                  ? "btn-pop-active bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-muted"
              }`}
            >
              <span className="mr-1.5">✨</span>All
              <span className="ml-1 opacity-60">({entries.length})</span>
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveCat(c.id)}
                className={`btn-pop px-3 py-1.5 text-left font-mono text-[11px] font-black uppercase tracking-wide ${
                  activeCat === c.id
                    ? "btn-pop-active bg-primary text-primary-foreground"
                    : "bg-card text-foreground hover:bg-muted"
                }`}
              >
                <span className="mr-1.5">{c.icon}</span>
                {c.name}
                <span className="ml-1 opacity-60">({c.count})</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Entries */}
        <main className="flex-1">
          {isLoading && (
            <div className="flex h-64 items-center justify-center font-mono text-sm text-muted-foreground">
              Loading the codex…
            </div>
          )}

          {isError && (
            <div className="mx-auto mt-10 max-w-md rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-center">
              <p className="font-mono text-sm text-destructive">
                Couldn't load the definitions API.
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
          )}

          {!isLoading && !isError && (
            <>
              {activeCat && (
                <div className="mb-3 flex items-center gap-2">
                  <span className="text-xl">{catIcon(activeCat)}</span>
                  <h2 className="font-mono text-base font-black uppercase tracking-tight">
                    {catName(activeCat)}
                  </h2>
                </div>
              )}

              {visibleEntries.length === 0 ? (
                <p className="mt-10 text-center font-mono text-sm text-muted-foreground">
                  No definitions match “{query}”.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {visibleEntries.map((e) => (
                    <article
                      key={`${e.category}-${e.id}`}
                      className="flex flex-col rounded-xl border border-card-border bg-card/85 p-4 shadow-lg backdrop-blur transition hover:border-accent/60"
                    >
                      <div className="mb-1.5 flex items-start gap-2.5">
                        <span className="text-2xl leading-none">{e.icon}</span>
                        <div className="min-w-0">
                          <h3 className="font-mono text-sm font-black leading-tight">
                            {e.name}
                          </h3>
                          {!activeCat && (
                            <span className="font-mono text-[9px] uppercase tracking-wider text-accent">
                              {catName(e.category)}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="font-mono text-xs font-bold text-foreground/90">
                        {e.summary}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {e.details}
                      </p>

                      {e.properties.length > 0 && (
                        <dl className="mt-3 space-y-1 rounded-lg border border-card-border bg-background/40 p-2.5">
                          {e.properties.map((p, i) => (
                            <div
                              key={i}
                              className="flex items-baseline justify-between gap-3 font-mono text-[11px]"
                            >
                              <dt className="shrink-0 uppercase tracking-wide text-muted-foreground">
                                {p.label}
                              </dt>
                              <dd className="text-right font-bold text-foreground">
                                {p.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}

                      {e.tags.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1">
                          {e.tags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-muted px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-muted-foreground"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </main>
      </div>
      )}
    </div>
  );
}
