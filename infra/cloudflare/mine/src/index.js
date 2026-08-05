/**
 * mine.grudge-studio.com edge proxy → Vercel SPA
 *
 * Vercel serves the static client and rewrites /api/* to Railway world server.
 * Same pattern as open.grudge-studio.com → gameopen.vercel.app.
 *
 * Cache policy (world shells vs hashed bundles):
 *   - /assets/islands/*  short TTL so redeployed shells refresh
 *   - /assets/*.glb      1h + SWR
 *   - /assets/*.json     2m + SWR (manifest / deploy stamp)
 *   - HTML /            revalidate always
 *
 * Override origin without redeploying code:
 *   wrangler secret put MINE_ORIGIN_HOST  (optional; defaults below)
 */
const DEFAULT_ORIGIN = "mine-loader.vercel.app";

/**
 * @param {string} pathname
 * @returns {string | null} Cache-Control override, or null to keep origin
 */
function cacheControlFor(pathname) {
  if (pathname === "/" || pathname === "/index.html" || pathname.endsWith(".html")) {
    return "public, max-age=0, must-revalidate";
  }
  if (pathname.startsWith("/assets/islands/")) {
    return "public, max-age=300, stale-while-revalidate=86400";
  }
  if (pathname.endsWith(".glb") || pathname.endsWith(".gltf")) {
    return "public, max-age=3600, stale-while-revalidate=86400";
  }
  if (pathname.endsWith(".json") && pathname.startsWith("/assets/")) {
    return "public, max-age=120, stale-while-revalidate=3600";
  }
  return null;
}

export default {
  /**
   * @param {Request} request
   * @param {{ MINE_ORIGIN_HOST?: string }} env
   */
  async fetch(request, env) {
    const originHost = (env && env.MINE_ORIGIN_HOST) || DEFAULT_ORIGIN;
    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = originHost;
    url.port = "";
    const pathname = new URL(request.url).pathname;
    // Avatar Explorer portraits are tiny + redeploy often — never edge-cache 404s.
    const bustCache =
      pathname.includes("/avatarbaseraces/") ||
      (pathname.endsWith(".png") && pathname.startsWith("/assets/models/"));
    // Drop stale CF edge entries (e.g. 404 HIT before SPA shipped portraits).
    if (bustCache) {
      try {
        await caches.default.delete(request);
        await caches.default.delete(new Request(url.toString(), { method: "GET" }));
      } catch {
        /* ignore */
      }
    }
    // Workers derive Host/SNI from URL hostname — do not set Host manually.
    const res = await fetch(new Request(url.toString(), request), {
      cf: bustCache
        ? { cacheTtl: 0, cacheEverything: false }
        : undefined,
    });
    // Never cache misses — prior 404 HIT blocked avatarbaseraces after SPA ship.
    if (res.status === 404 || res.status === 403) {
      const headers = new Headers(res.headers);
      headers.set("Cache-Control", "private, no-store, max-age=0");
      headers.set("X-Grudge-Cache-Policy", "mine-edge-no-store-miss");
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    }
    const cc = bustCache
      ? "public, max-age=60, stale-while-revalidate=600"
      : cacheControlFor(pathname);
    if (!cc) return res;
    const headers = new Headers(res.headers);
    headers.set("Cache-Control", cc);
    headers.set("X-Grudge-Cache-Policy", "mine-edge");
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  },
};
