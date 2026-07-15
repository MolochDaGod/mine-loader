/** Top-level family an asset belongs to. */
export type AssetKind = "block" | "model" | "tool";
/** A model/tool sub-category (also used as a block's category passthrough). */
export type AssetCategory = "character" | "creature" | "prop" | "animal" | "tool" | "weapon" | string;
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
/** Byte size of an asset file by its assets-root-relative path, or null. */
export declare function assetSizeBytes(relPath: string): number | null;
/**
 * Every distributable model/tool/weapon asset as `AssetSource` rows. Blocks are
 * NOT here (they come from the DB); the api-server merges both streams.
 */
export declare function listModelAssetSources(): AssetSource[];
//# sourceMappingURL=distribution.d.ts.map