/**
 * mine.grudge-studio.com edge proxy → Vercel SPA
 *
 * Vercel serves the static client and rewrites /api/* to Railway world server.
 * Same pattern as open.grudge-studio.com → gameopen.vercel.app.
 *
 * Override origin without redeploying code:
 *   wrangler secret put MINE_ORIGIN_HOST  (optional; defaults below)
 */
const DEFAULT_ORIGIN = "mine-loader.vercel.app";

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
    return fetch(new Request(url, request));
  },
};
