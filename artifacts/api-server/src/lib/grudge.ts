/**
 * Grudge ID session verification.
 *
 * Voxel Realms authenticates players against the hosted Grudge ID service
 * (id.grudge-studio.com / grudge-studio.com). The browser obtains a Grudge
 * *session token* (by exchanging a one-time launch token on the Grudge backend)
 * and sends it to us as a bearer token. We verify it server-side by asking the
 * Grudge backend who it belongs to, then trust the canonical identity it returns.
 *
 * Verification results are cached briefly so a burst of authenticated requests
 * from the same player doesn't hammer the Grudge backend.
 */

/**
 * Fleet identity verification hosts (in order).
 * Characters / wallet remain on Builder Postgres; this only validates JWT → user.
 * Realms Postgres `players` is membership cache keyed by that user id — not a second identity SSOT.
 */
const GRUDGE_API_BASES = [
  process.env.GRUDGE_API_BASE,
  "https://grudge-api-production-0d46.up.railway.app",
  "https://id.grudge-studio.com",
]
  .filter((v): v is string => !!v && v.trim() !== "")
  .map((v) => v.replace(/\/+$/, ""))
  .filter((v, i, a) => a.indexOf(v) === i);

/** How long a successful verification is trusted before we re-check. */
const CACHE_TTL_MS = 60_000;
/** Cap the cache so a flood of distinct/garbage tokens can't grow it unbounded. */
const CACHE_MAX = 5_000;
/** Don't wait forever on the upstream identity service. */
const FETCH_TIMEOUT_MS = 8_000;

/** Canonical identity as returned by the Grudge `/api/auth/me` endpoint. */
export interface GrudgeUser {
  id: string;
  username?: string | null;
  displayName?: string | null;
  grudgeId?: string | null;
  role?: string | null;
}

interface CacheEntry {
  user: GrudgeUser;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function readCache(token: string): GrudgeUser | null {
  const entry = cache.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(token);
    return null;
  }
  return entry.user;
}

function writeCache(token: string, user: GrudgeUser): void {
  if (cache.size >= CACHE_MAX) {
    // Cheap eviction: drop the oldest-inserted key.
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(token, { user, expiresAt: Date.now() + CACHE_TTL_MS });
}

function str(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/**
 * Normalise whatever shape `/api/auth/me` returns into a GrudgeUser. The Grudge
 * page wraps the user under a few possible keys, so we look through the common
 * ones and require a stable `id`.
 */
function normalizeUser(payload: unknown): GrudgeUser | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  const candidate =
    (root.user as Record<string, unknown> | undefined) ??
    (root.account as Record<string, unknown> | undefined) ??
    root;

  const id = str(candidate.id) ?? str(candidate.userId) ?? str(candidate.sub);
  if (!id) return null;

  return {
    id,
    username: str(candidate.username) ?? null,
    displayName:
      str(candidate.displayName) ??
      str(candidate.username) ??
      str(candidate.grudgeId) ??
      id,
    grudgeId: str(candidate.grudgeId) ?? null,
    role: str(candidate.role) ?? null,
  };
}

/**
 * Verify a Grudge session token and return the canonical user, or `null` if the
 * token is missing/invalid/expired. We send the token via both the
 * `X-Session-Token` header and `Authorization: Bearer` because the Grudge
 * backend's CORS allow-list advertises both and we don't control which it reads.
 */
export async function verifyGrudgeSession(
  token: string | null | undefined,
): Promise<GrudgeUser | null> {
  const clean = str(token ?? undefined);
  if (!clean) return null;

  const cached = readCache(clean);
  if (cached) return cached;

  for (const base of GRUDGE_API_BASES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(`${base}/api/auth/me`, {
        method: "GET",
        headers: {
          accept: "application/json",
          authorization: `Bearer ${clean}`,
        },
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const body = await res.json().catch(() => null);
      const user = normalizeUser(body);
      if (user) {
        writeCache(clean, user);
        return user;
      }
    } catch {
      // try next host
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** Pull a Grudge session token out of the request's auth headers. */
export function extractSessionToken(headers: {
  authorization?: string;
  "x-session-token"?: string | string[];
}): string | null {
  const bearer = headers.authorization;
  if (bearer && /^Bearer\s+/i.test(bearer)) {
    const token = bearer.replace(/^Bearer\s+/i, "").trim();
    if (token) return token;
  }
  const xst = headers["x-session-token"];
  const raw = Array.isArray(xst) ? xst[0] : xst;
  return str(raw) ?? null;
}
