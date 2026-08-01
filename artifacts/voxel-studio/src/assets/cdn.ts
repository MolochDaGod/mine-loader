// ---------------------------------------------------------------------------
// Optional asset CDN (Cloudflare R2) — resolveAssetUrl().
// ---------------------------------------------------------------------------
// The full public/assets tree is mirrored to the R2 bucket `voxelforge-assets`
// under the same `assets/<category>/...` keys and served from its public
// domain. Set VITE_ASSET_CDN (e.g. "https://pub-….r2.dev") to serve static
// game assets from the CDN instead of the app origin; leave it unset for
// fully-local serving (dev default — single-player must work offline).
//
// Only our own static asset paths ("assets/..." with or without the Vite base
// prefix) are rewritten; absolute/data/blob URLs pass through untouched, as do
// the few assets too large for the mirror (LOCAL_ONLY).
// ---------------------------------------------------------------------------

const RAW = (import.meta.env.VITE_ASSET_CDN as string | undefined)?.trim();

/** CDN origin without trailing slash, or null when serving locally. */
export const ASSET_CDN: string | null = RAW ? RAW.replace(/\/+$/, "") : null;

/** Assets not mirrored to the CDN (too large for the upload path). */
const LOCAL_ONLY = new Set<string>(["assets/character/voxelforge/paladin_armor.glb"]);

/**
 * Map a static asset URL to the CDN when VITE_ASSET_CDN is set, else return it
 * unchanged. Accepts both raw-relative ("assets/x.glb") and BASE_URL-prefixed
 * paths, so it can sit at the loader choke points.
 */
export function resolveAssetUrl(url: string): string {
  if (!ASSET_CDN) return url;
  if (/^(?:https?:)?\/\//.test(url) || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }
  const base = import.meta.env.BASE_URL;
  const rel = url.startsWith(base) ? url.slice(base.length) : url.replace(/^\/+/, "");
  if (!rel.startsWith("assets/") || LOCAL_ONLY.has(rel)) return url;
  return `${ASSET_CDN}/${rel}`;
}
