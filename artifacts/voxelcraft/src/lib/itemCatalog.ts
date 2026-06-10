/* =====================================================
   ITEM CATALOG HELPERS
   Thin helpers over the generated itemCatalogData (550 ingested icons across 22
   packs). Resolves each item's image URL through ASSET_BASE — the same way
   uiIcons.ts / blockIcons.ts / crosshairs.ts do — so icons follow
   VITE_ASSET_BASE_URL (CDN/R2) too.

   This is a browseable reference catalog only (Codex). Items are NOT yet wired
   into blocks/recipes/inventory — that is a later, opt-in phase.
===================================================== */

import { ASSET_BASE } from "./modelLibrary";
import {
  ITEM_CATALOG,
  PACK_META,
  type CatalogItem,
  type CatalogPack,
} from "./itemCatalogData";

export type { CatalogItem, CatalogPack };
export { ITEM_CATALOG, PACK_META };

const ITEM_ICON_BASE = `${ASSET_BASE}item-icons/`;

/** Resolve the image URL for a catalog item (through the shared asset base). */
export function itemIconUrl(item: Pick<CatalogItem, "pack" | "slug">): string {
  return `${ITEM_ICON_BASE}${item.pack}/${item.slug}.png`;
}

/** Distinct item categories (kind), in first-seen order. */
export const CATALOG_KINDS: string[] = Array.from(
  new Set(ITEM_CATALOG.map((i) => i.category).filter(Boolean)),
);

/** Distinct equipment slots present in the catalog, in first-seen order. */
export const CATALOG_SLOTS: string[] = Array.from(
  new Set(ITEM_CATALOG.map((i) => i.slot).filter(Boolean)),
);

/** Distinct tiers present in the catalog, in first-seen order. */
export const CATALOG_TIERS: string[] = Array.from(
  new Set(ITEM_CATALOG.map((i) => i.tier).filter(Boolean)),
);

export interface CatalogFilters {
  pack?: string | null;
  kind?: string | null;
  tier?: string | null;
  query?: string;
}

/** Filter the catalog by pack / kind / tier + a free-text search. */
export function filterCatalog(filters: CatalogFilters): CatalogItem[] {
  const q = (filters.query ?? "").trim().toLowerCase();
  return ITEM_CATALOG.filter((it) => {
    if (filters.pack && it.pack !== filters.pack) return false;
    if (filters.kind && it.category !== filters.kind) return false;
    if (filters.tier && it.tier !== filters.tier) return false;
    if (!q) return true;
    const hay = (
      it.name +
      " " +
      it.category +
      " " +
      it.set +
      " " +
      it.use +
      " " +
      it.theme +
      " " +
      it.slot +
      " " +
      it.tier
    ).toLowerCase();
    return hay.includes(q);
  });
}
