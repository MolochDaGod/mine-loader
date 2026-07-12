/* =====================================================
   PUBLIC ASSET DISTRIBUTION MODEL
   A common, wire-friendly descriptor layered over the per-domain
   catalogs (blocks come from the DB; models/tools/weapons from
   `modelCatalog.ts`). The api-server turns these `AssetSource`
   rows into fully-resolved `DistributableAsset`s (absolute
   download URLs + license) for the public distribution API.
===================================================== */
import {
  CHARACTERS,
  PROPS,
  ANIMALS,
  CREATURES,
  TOOLS,
  WEAPONS,
  type ModelDef,
} from "./modelCatalog";
import assetSizes from "./assetSizes.generated.json" with { type: "json" };

/** Top-level family an asset belongs to. */
export type AssetKind = "block" | "model" | "tool";

/** A model/tool sub-category (also used as a block's category passthrough). */
export type AssetCategory =
  | "character"
  | "creature"
  | "prop"
  | "animal"
  | "tool"
  | "weapon"
  | string;

/**
 * The catalog-side description of a distributable asset, BEFORE the server
 * resolves an absolute download URL / attaches the license. `relPath` is the
 * file's path relative to the assets root (the same key used in the R2/CDN
 * bucket and in `assetSizes.generated.json`).
 */
export interface AssetSource {
  id: string;
  kind: AssetKind;
  category: AssetCategory;
  name: string;
  format: string;
  relPath: string;
  sizeBytes: number | null;
  tags: string[];
}

const sizeMap = assetSizes as Record<string, number>;

/** Byte size of an asset file by its assets-root-relative path, or null. */
export function assetSizeBytes(relPath: string): number | null {
  return Object.prototype.hasOwnProperty.call(sizeMap, relPath) ? sizeMap[relPath] : null;
}

/** "axe_wood" -> "Axe Wood"; "mc_iron_spear" -> "Mc Iron Spear". */
function titleize(key: string): string {
  return key
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function modelToSource(def: ModelDef, kind: AssetKind, category: AssetCategory): AssetSource {
  const relPath = `${def.dir}/${def.file}`;
  return {
    id: `${kind}:${def.key}`,
    kind,
    category,
    name: titleize(def.key),
    format: def.format,
    relPath,
    sizeBytes: assetSizeBytes(relPath),
    tags: [kind, category, def.format],
  };
}

/**
 * Third-party licensed packs (The Voxel Store, itch.io) are fully usable
 * IN-GAME but must not be redistributed as raw files through the public
 * asset API — their store license grants game use, not asset resale.
 */
function isDistributable(def: ModelDef): boolean {
  return !def.dir.startsWith("tvs/");
}

/**
 * Every distributable model/tool/weapon asset as `AssetSource` rows. Blocks are
 * NOT here (they come from the DB); the api-server merges both streams.
 */
export function listModelAssetSources(): AssetSource[] {
  return [
    ...CHARACTERS.filter(isDistributable).map((d) => modelToSource(d, "model", "character")),
    ...CREATURES.filter(isDistributable).map((d) => modelToSource(d, "model", "creature")),
    ...PROPS.filter(isDistributable).map((d) => modelToSource(d, "model", "prop")),
    ...ANIMALS.filter(isDistributable).map((d) => modelToSource(d, "model", "animal")),
    ...TOOLS.filter(isDistributable).map((d) => modelToSource(d, "tool", "tool")),
    ...WEAPONS.filter(isDistributable).map((d) => modelToSource(d, "tool", "weapon")),
  ];
}
