import { resolveAssetUrl } from "./cdn";

// ---------------------------------------------------------------------------
// Asset library types — the typed contract for the imported asset manifest.
// ---------------------------------------------------------------------------
// This describes the shared asset library catalogued in `manifest.ts`. The
// runtime loader/instancing layer (a separate task) consumes these entries;
// this module only models the data. Asset files live under the artifact's
// `public/assets/<category>/<pack>/` tree and are referenced by `file`
// (relative to the Vite base URL — see `assetUrl`).
// ---------------------------------------------------------------------------

/**
 * In-game use category. The core vocabulary from the asset-inventory task is
 * tool / weapon / harvest / block / potion / character / creature / vfx /
 * reference; `prop` and `environment` are added to faithfully classify the
 * furniture, vehicles, decor and large scenes that also shipped.
 */
export type AssetCategory =
  | "tool"
  | "weapon"
  | "harvest"
  | "block"
  | "potion"
  | "character"
  | "creature"
  | "prop"
  | "environment"
  | "vfx"
  | "reference";

/** Canonical runtime file format chosen per asset (one per asset). */
export type AssetFormat = "gltf" | "glb" | "obj" | "fbx" | "json" | "png";

export interface AssetEntry {
  /** Stable unique id, derived from the asset's file path. */
  id: string;
  /** Human-readable display name. */
  name: string;
  category: AssetCategory;
  /** Free-form descriptors (e.g. "voxel", "enemy", "animation", "4k-texture"). */
  tags: string[];
  format: AssetFormat;
  /** Path relative to the artifact base URL, e.g. "assets/weapon/cube-world/Sword_Wood.gltf". */
  file: string;
  /** Size of the primary file in bytes. */
  bytes: number;
  /** Count of sibling dependency files (.mtl/.png/textures) kept alongside the primary file. */
  deps: number;
  /** Originating pack/archive the asset was extracted from. */
  sourcePack: string;
  /** Original path of the asset inside its source pack. */
  sourcePath: string;
  /** License note (per source pack; verify before commercial use). */
  license: string;
  note?: string;
}

/** An asset that arrived empty/corrupt and needs re-upload. */
export interface MissingAsset {
  file: string;
  reason: string;
  wantedCategory?: AssetCategory;
}

/** An asset present in the source but too large to ship in the runtime bundle. */
export interface OversizedAsset {
  name: string;
  file: string;
  bytes: number;
  category: AssetCategory;
  reason: string;
}

/** Design-reference-only material (prototypes, demos) — not shipped to runtime. */
export interface ReferenceAsset {
  name: string;
  kind: string;
  /** Path under `design-reference/` when copied locally, else null (left in attached_assets). */
  file: string | null;
  sourcePack: string;
  note: string;
}

/**
 * Resolve an asset's URL against the Vite base URL (works under path routing),
 * or against the asset CDN when VITE_ASSET_CDN is configured.
 */
export function assetUrl(entry: AssetEntry): string {
  return resolveAssetUrl(import.meta.env.BASE_URL + entry.file);
}
