/**
 * Suppress known *browser extension* console spam so real Mine-Loader / fleet
 * errors stay visible.
 *
 * The flood of:
 *   inpage.js → Error: Channel secret not available yet
 *   EthereumAdapter / SolanaAdapter / CosmosAdapter / …
 * comes from multi-chain wallet extensions (Phantom, MetaMask, Binance, OKX,
 * etc.) injecting `inpage.js` into every page. It is NOT our game code and
 * cannot be fixed server-side.
 *
 * /api/wallet in this app is Grudge Builder gold/inventory (Railway), not
 * crypto wallets.
 */

const EXT_NOISE =
  /Channel secret not available yet|ExtendedBroadcastMessage|ProvidersManager|EthereumAdapter|SolanaAdapter|CosmosAdapter|BinanceWeb3Provider|TonAdapter|TronAdapter|BitcoinAdapter|inpage\.js/i;

function isExtensionNoise(args: unknown[]): boolean {
  try {
    for (const a of args) {
      if (a == null) continue;
      if (typeof a === "string" && EXT_NOISE.test(a)) return true;
      if (a instanceof Error && EXT_NOISE.test(a.message + (a.stack ?? "")))
        return true;
      if (typeof a === "object") {
        const s = String((a as { message?: string }).message ?? a);
        if (EXT_NOISE.test(s)) return true;
      }
    }
  } catch {
    /* never break logging */
  }
  return false;
}

let installed = false;

/** Call once at boot (before React). Idempotent. */
export function installConsoleNoiseFilter(): void {
  if (installed || typeof console === "undefined") return;
  installed = true;

  const wrap =
    (orig: (...a: unknown[]) => void) =>
    (...args: unknown[]) => {
      if (isExtensionNoise(args)) return;
      orig.apply(console, args as []);
    };

  console.error = wrap(console.error.bind(console));
  console.warn = wrap(console.warn.bind(console));
}

/**
 * One-line fleet connection probe — real app wiring, not crypto wallets.
 * Logs [Mine-Loader] so support can tell noise from product errors.
 */
export async function probeFleetConnections(): Promise<void> {
  const tag = "[Mine-Loader]";
  const checks: { name: string; url: string; ok: boolean; detail: string }[] =
    [];

  async function hit(name: string, url: string, expectAuthFailOk = false) {
    try {
      const r = await fetch(url, {
        credentials: "include",
        signal: AbortSignal.timeout(8000),
      });
      const ok = r.ok || (expectAuthFailOk && (r.status === 401 || r.status === 403));
      checks.push({
        name,
        url,
        ok,
        detail: `${r.status} ${r.statusText}`,
      });
    } catch (e) {
      checks.push({
        name,
        url,
        ok: false,
        detail: e instanceof Error ? e.message : String(e),
      });
    }
  }

  // Never hit /api/me here. Unauthenticated 401 is expected and Chrome always
  // paints it red in Network — that is NOT a login failure. Session is proven
  // only after Grudge ID returns sso_token (useGame handoff).
  await Promise.all([
    hit("Realms health", "/api/healthz"),
    hit("Codex SSOT", "/api/ssot"),
    hit("Blocks catalog", "/api/blocks?limit=1"),
  ]);

  const failed = checks.filter((c) => !c.ok);
  if (failed.length === 0) {
    console.info(`${tag} fleet connections OK — healthz, ssot, blocks`);
  } else {
    console.error(
      `${tag} fleet connection failures (not wallet extension):`,
      failed,
    );
  }

  // Help players who only paste extension / pre-login noise
  console.info(
    `${tag} Note: red /api/me without a login is normal (auth required). ` +
      `"Channel secret" / inpage.js / ethereum redefine = browser wallet extension, not Mine-Loader.`,
  );
}
