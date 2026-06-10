/* =====================================================
   BLOCK CATALOG HELPERS
   Thin helpers over the generated blockCatalogData (250 sliced blocks): the
   distinct categories, per-category lookup, and the engine place-type encoding.

   Catalog blocks are placed in the world as `cat:<id>` — voxelEngine.getTexKey
   maps that prefix to the per-block face texture built from catalog_atlas.png
   (falling back to "stone" if the texture is missing).
===================================================== */

import { BLOCK_CATALOG, type CatalogBlock } from "./blockCatalogData";

export type { CatalogBlock };
export { BLOCK_CATALOG };

/** Distinct categories, in first-seen (sheet) order. */
export const CATALOG_CATEGORIES: string[] = Array.from(
  new Set(BLOCK_CATALOG.map((b) => b.category)),
);

/** Blocks belonging to a given category. */
export function catalogByCategory(category: string): CatalogBlock[] {
  return BLOCK_CATALOG.filter((b) => b.category === category);
}

/** Engine place-type prefix for catalog blocks. */
export const CATALOG_PLACE_PREFIX = "cat:";

/** Encode a catalog block id as the engine place/edit type. */
export function catalogPlaceType(id: string): string {
  return `${CATALOG_PLACE_PREFIX}${id}`;
}
