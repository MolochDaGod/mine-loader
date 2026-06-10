/* =====================================================
   BLOCK ICON CATALOG
   The ten sci-fi/mining block sheets are sliced (build_block_icons.mjs) into
   per-block PNGs under public/assets/block-icons/. This module resolves their
   image URLs through ASSET_BASE — the same way uiIcons.ts / crosshairs.ts do —
   so they follow VITE_ASSET_BASE_URL (CDN/R2) too.
===================================================== */

import { ASSET_BASE } from "./modelLibrary";
import { BLOCK_CATALOG } from "./blockCatalogData";

const BLOCK_ICON_BASE = `${ASSET_BASE}block-icons/`;

const BLOCK_ICON_SET = new Set<string>(BLOCK_CATALOG.map((b) => b.id));

/** Whether a key maps to a real sliced block icon. */
export function isBlockIcon(id: string): boolean {
  return BLOCK_ICON_SET.has(id);
}

/** Resolve the image URL for a block icon id (through the shared asset base). */
export function blockIconUrl(id: string): string {
  return `${BLOCK_ICON_BASE}${id}.png`;
}
