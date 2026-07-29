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
    // Workers derive Host/SNI from URL hostname — do not set Host manually.
    const res = await fetch(new Request(url, request));
    const cc = cacheControlFor(new URL(request.url).pathname);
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
