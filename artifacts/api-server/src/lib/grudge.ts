/**
 * Grudge ID session verification for Mine-Loader Realms API.
 *
 * Identity SSOT: https://id.grudge-studio.com  (id-gateway → Railway grudge-api)
 * Characters/account: Builder Postgres via GRUDGE_BUILDER_API (not this DB)
 * Realms worlds: this service's DATABASE_URL (Mine-Loader Postgres only)
 *
 * Browser sends Authorization: Bearer <session JWT from id login / sso_token>.
 * We verify via GET {id|builder}/api/auth/me — never invent a second login.
 */

import crypto from "node:crypto";
import { getConfig } from "../config/env";

/** Canonical identity as returned by Grudge `/api/auth/me`. */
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
const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 5_000;
const FETCH_TIMEOUT_MS = 8_000;

function str(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** Identity verify hosts: id hub first, then Builder Railway. */
function verifyBases(): string[] {
  const cfg = getConfig();
  return [cfg.grudgeIdUrl, cfg.grudgeBuilderApi, cfg.grudgeApiBase]
    .filter((v): v is string => !!v && v.trim() !== "")
    .map((v) => v.replace(/\/+$/, ""))
    .filter((v, i, a) => a.indexOf(v) === i);
}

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
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(token, { user, expiresAt: Date.now() + CACHE_TTL_MS });
}

/**
 * Normalise `/api/auth/me` JSON into GrudgeUser.
 * Accepts flat JWT-ish claims, { user }, { account }, success envelopes.
 */
function normalizeUser(payload: unknown): GrudgeUser | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  const candidate =
    (root.user as Record<string, unknown> | undefined) ??
    (root.account as Record<string, unknown> | undefined) ??
    root;

  const id =
    str(candidate.id) ??
    str(candidate.userId) ??
    str(candidate.user_id) ??
    str(candidate.sub);
  if (!id) return null;

  const grudgeId =
    str(candidate.grudgeId) ??
    str(candidate.grudge_id) ??
    // Some envelopes put grudgeId on root only
    str(root.grudgeId) ??
    str(root.grudge_id) ??
    null;

  return {
    id,
    username: str(candidate.username) ?? str(root.username) ?? null,
    displayName:
      str(candidate.displayName) ??
      str(candidate.username) ??
      str(root.displayName) ??
      grudgeId ??
      id,
    grudgeId,
    role: str(candidate.role) ?? str(root.role) ?? null,
  };
}

/**
 * Optional local JWT decode when SESSION_SECRET / JWT_SECRET matches grudge-api.
 * Avoids network hop when secrets are shared; still falls back to /api/auth/me.
 */
function tryLocalJwt(token: string): GrudgeUser | null {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.JWT_SECRET ||
    process.env.GRUDGE_JWT_SECRET;
  if (!secret) return null;
  try {
    // Minimal HS256 verify without jsonwebtoken dep (3 segments)
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;
    if (!h || !p || !s) return null;
    const data = `${h}.${p}`;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(data)
      .digest("base64url");
    const a = Buffer.from(expected);
    const b = Buffer.from(s.replace(/=+$/, ""));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      const expectedB64 = crypto
        .createHmac("sha256", secret)
        .update(data)
        .digest("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      const b2 = Buffer.from(s.replace(/=+$/, ""));
      const a2 = Buffer.from(expectedB64);
      if (a2.length !== b2.length || !crypto.timingSafeEqual(a2, b2)) return null;
    }
    const json = Buffer.from(p.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(
      "utf8",
    );
    const payload = JSON.parse(json) as Record<string, unknown>;
    if (payload.exp && Number(payload.exp) * 1000 < Date.now() - 30_000) return null;
    if (payload.type === "launch") return null; // must exchange first
    return normalizeUser(payload);
  } catch {
    return null;
  }
}

/**
 * Verify a Grudge session token → canonical user, or null.
 * Order: cache → local JWT (if secret shared) → id.grudge-studio.com/me → Builder /me.
 */
export async function verifyGrudgeSession(
  token: string | null | undefined,
): Promise<GrudgeUser | null> {
  const clean = str(token ?? undefined);
  if (!clean) return null;

  const cached = readCache(clean);
  if (cached) return cached;

  const local = tryLocalJwt(clean);
  if (local) {
    writeCache(clean, local);
    return local;
  }

  for (const base of verifyBases()) {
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
      /* try next host */
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** Pull Bearer or X-Session-Token from request headers. */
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

/** Clear verify cache (tests / secret rotation). */
export function clearGrudgeSessionCache(): void {
  cache.clear();
}
