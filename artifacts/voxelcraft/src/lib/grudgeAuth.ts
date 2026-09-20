/**
 * Grudge ID sign-in for Mine-Loader / Grudox Realms.
 *
 * Fleet best practices (aligned with open.grudge-studio.com + GRUDGE_AUTH_CONNECT):
 *  1. Full-page redirect to id.grudge-studio.com/**login** (not popup-first).
 *  2. Dual-write return params: redirect_uri, redirect, return, return_to, origin, app.
 *  3. Prefer **sso_token** (full session JWT) over short **grudge_token** launch tokens.
 *  4. Read tokens from query **and** hash; strip after capture.
 *  5. Bearer-only identity (no custom CORS-triggering headers on game APIs).
 *  6. Persist under app key + fleet fleet token keys (stay logged in).
 *
 * Hash-router note: return_uri is origin-only
 * (`https://mineloader.grudge-studio.com/` preferred; falls back to window.origin).
 * The intended in-app route (`#/join/...`, `#/lobby`, `#/play`) is stashed in
 * sessionStorage before redirect and restored after handoff.
 *
 * Play modes (Open → Realms): mode=harvest | mode=drc | mapId | baseId=explorer
 * — see playHandoff.ts
 */

const GRUDGE_ID_URL = (
  import.meta.env.VITE_GRUDGE_ID_URL ?? "https://id.grudge-studio.com"
)
  .toString()
  .replace(/\/+$/, "");

/** Builder Postgres / auth API (Railway). */
export const BUILDER_API_ORIGIN = (
  import.meta.env.VITE_GRUDGE_API_BASE ??
  "https://grudge-api-production-0d46.up.railway.app"
)
  .toString()
  .replace(/\/+$/, "");

/** Realms world API authority (blocks, me, lobby, worlds). */
export const REALMS_API_ORIGIN = (
  import.meta.env.VITE_MINELOADER_API ??
  "https://mine-loader-api-production.up.railway.app"
)
  .toString()
  .replace(/\/+$/, "");

/**
 * True when this tab is Replit publish / always-on (no Vercel fleet rewrites).
 * Same-origin `/api/auth/*` and `/api/characters` 404 here — use absolute fleet hosts.
 */
export function isReplitHost(hostname?: string): boolean {
  const h = (hostname ?? (typeof window !== "undefined" ? window.location.hostname : "")).toLowerCase();
  return (
    h.endsWith(".replit.app") ||
    h.endsWith(".replit.dev") ||
    h.endsWith(".repl.co") ||
    h === "mine-loader.replit.app"
  );
}

/**
 * True when same-origin Vercel/edge rewrites to Builder + ID are expected.
 * Replit publish is NOT a fleet rewrite host.
 */
export function hasFleetSameOriginRewrites(): boolean {
  if (typeof window === "undefined") return true;
  if (isReplitHost()) return false;
  const h = window.location.hostname.toLowerCase();
  return (
    h.endsWith(".vercel.app") ||
    h.endsWith(".grudge-studio.com") ||
    h === "localhost" ||
    h === "127.0.0.1"
  );
}

/**
 * Auth hosts — **id.grudge-studio.com is SSOT** (id-gateway → Railway).
 * Same-origin rewrite is optional convenience; never apex grudge-studio.com.
 */
function buildGrudgeApiFallbacks(): string[] {
  const ID = GRUDGE_ID_URL; // https://id.grudge-studio.com
  // id hub first for me/exchange/bridge; Railway only as implementation fallback
  const abs = [ID, BUILDER_API_ORIGIN];
  if (hasFleetSameOriginRewrites()) {
    // Prefer absolute id hub even when rewrites exist (rewrites should also point at id)
    return [ID, "", BUILDER_API_ORIGIN].filter((v, i, a) => a.indexOf(v) === i);
  }
  return abs.filter((v, i, a) => a.indexOf(v) === i);
}

const GRUDGE_API_FALLBACKS: string[] = buildGrudgeApiFallbacks();

const APP_ID = "mine-loader";
const STORAGE_KEY = "voxelrealms.grudge";
/** Where to send the player after login (hash path, e.g. /lobby or /join/abc). */
const AUTH_RETURN_KEY = "voxelrealms.authReturn";
/**
 * Fleet JWT keys — write all, read any.
 * Includes Open's key so Open ↔ Realms share one login without re-auth.
 */
const FLEET_TOKEN_KEYS = [
  "grudge_auth_token",
  "grudge_session_token",
  "grudge.token",
  "sso_token",
  "grudge_token",
  "grudge.open.token",
] as const;
/** Active fleet character (Builder Postgres UUID) — shared with Open. */
const SELECTED_CHAR_KEYS = [
  "grudge.open.selectedCharacterId",
  "voxelrealms.selectedCharacterId",
] as const;

export interface GrudgeUser {
  id: string;
  username?: string | null;
  displayName?: string | null;
  grudgeId?: string | null;
  role?: string | null;
  needsProfile?: boolean;
  isNew?: boolean;
}

export interface GrudgeSession {
  user: GrudgeUser;
  /** Durable session JWT for Bearer API calls. */
  sessionToken: string | null;
}

export class GrudgeAuthError extends Error {
  constructor(
    message: string,
    readonly code:
      | "cancelled"
      | "popup_blocked"
      | "exchange_failed"
      | "timeout"
      | "unknown" = "unknown",
  ) {
    super(message);
    this.name = "GrudgeAuthError";
  }
}

function str(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function normalizeUser(raw: unknown): GrudgeUser | null {
  if (!raw || typeof raw !== "object") return null;
  const root = raw as Record<string, unknown>;
  const c =
    (root.user as Record<string, unknown> | undefined) ??
    (root.account as Record<string, unknown> | undefined) ??
    root;
  // Grudge session JWT uses userId (not id/sub) — all ID methods mint that shape.
  const id =
    str(c.id) ??
    str(c.userId) ??
    str(c.user_id) ??
    str(c.sub) ??
    str(c.accountId) ??
    str(c.grudgeId) ??
    str(c.grudge_id) ??
    str(root.userId) ??
    str(root.user_id) ??
    str(root.grudgeId) ??
    str(root.grudge_id);
  if (!id) return null;
  return {
    id,
    username: str(c.username) ?? str(root.username) ?? null,
    displayName:
      str(c.displayName) ??
      str(root.displayName) ??
      str(c.username) ??
      str(c.grudgeId) ??
      str(root.grudgeId) ??
      id,
    grudgeId:
      str(c.grudgeId) ??
      str(c.grudge_id) ??
      str(root.grudgeId) ??
      str(root.grudge_id) ??
      null,
    role: str(c.role) ?? str(root.role) ?? null,
    needsProfile: c.needsProfile === true,
    isNew: c.isNew === true,
  };
}

/** Decode user from a session JWT payload (userId/grudgeId/username). */
function userFromJwt(token: string): GrudgeUser | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(json) as Record<string, unknown>;
    if (payload.type === "launch") return null;
    return normalizeUser(payload);
  } catch {
    return null;
  }
}

/** Pull a session token out of an exchange/login response body, field tolerant. */
function detectSessionToken(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const nested = (d.session as Record<string, unknown> | undefined) ?? undefined;
  const candidates = [
    d.sessionToken,
    d.sso_token,
    d.token,
    d.access_token,
    d.accessToken,
    d.sid,
    nested?.token,
    nested?.id,
  ];
  for (const cand of candidates) {
    const s = str(cand);
    if (s) return s;
  }
  return null;
}

/** JWT-ish with three segments and reasonable length (session vs short launch). */
function looksLikeSessionJwt(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  if (token.length < 80) return false;
  try {
    const json = atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(json) as {
      exp?: number;
      type?: string;
      userId?: string;
    };
    // Launch tokens must be exchanged — never treat as session Bearer
    if (payload.type === "launch") return false;
    if (payload.exp && Date.now() / 1000 >= payload.exp - 30) return false;
    return true;
  } catch {
    return token.length >= 80;
  }
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function writeFleetTokens(token: string | null): void {
  try {
    if (!token) {
      for (const k of FLEET_TOKEN_KEYS) {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      }
      return;
    }
    for (const k of FLEET_TOKEN_KEYS) {
      localStorage.setItem(k, token);
      sessionStorage.setItem(k, token);
    }
  } catch {
    /* private mode */
  }
}

/** Active character UUID for Open ↔ Realms ↔ Builder. */
export function getSelectedCharacterId(): string | null {
  try {
    for (const k of SELECTED_CHAR_KEYS) {
      const v = sessionStorage.getItem(k) || localStorage.getItem(k);
      if (v) return v;
    }
  } catch {
    /* */
  }
  return null;
}

export function setSelectedCharacterId(id: string | null): void {
  try {
    for (const k of SELECTED_CHAR_KEYS) {
      if (id) {
        sessionStorage.setItem(k, id);
        localStorage.setItem(k, id);
      } else {
        sessionStorage.removeItem(k);
        localStorage.removeItem(k);
      }
    }
  } catch {
    /* */
  }
}

export function loadGrudgeSession(): GrudgeSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GrudgeSession>;
      const user = normalizeUser(parsed.user);
      if (user) {
        const sessionToken =
          str(parsed.sessionToken ?? undefined) ??
          FLEET_TOKEN_KEYS.map((k) => localStorage.getItem(k)).find(Boolean) ??
          null;
        return { user, sessionToken };
      }
    }
    // Fleet-only residual token (e.g. returned from Open) — no full session blob yet
    for (const k of FLEET_TOKEN_KEYS) {
      const t = localStorage.getItem(k) || sessionStorage.getItem(k);
      if (t && looksLikeSessionJwt(t)) {
        return {
          user: { id: "pending", displayName: "Grudge Player" },
          sessionToken: t,
        };
      }
    }
  } catch {
    /* */
  }
  return null;
}

export function saveGrudgeSession(session: GrudgeSession): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    writeFleetTokens(session.sessionToken);
    if (session.user.grudgeId) {
      localStorage.setItem("grudge_id", session.user.grudgeId);
      localStorage.setItem("grudge_account_id", session.user.grudgeId);
    }
    if (session.user.username) {
      localStorage.setItem("grudge_username", session.user.username);
    }
  } catch {
    /* ignore quota / private-mode failures */
  }
}

export function clearGrudgeSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    writeFleetTokens(null);
    setSelectedCharacterId(null);
    localStorage.removeItem("grudge_id");
    localStorage.removeItem("grudge_account_id");
    localStorage.removeItem("grudge_username");
    sessionStorage.removeItem(AUTH_RETURN_KEY);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Return-path stash (hash SPA)
// ---------------------------------------------------------------------------

/** Stash in-app hash route before leaving for Grudge ID. */
export function stashAuthReturn(path?: string): void {
  try {
    const raw =
      path ??
      (typeof window !== "undefined"
        ? window.location.hash.replace(/^#/, "") || "/"
        : "/");
    let clean = raw.startsWith("/") ? raw : `/${raw}`;
    // Login root must not loop back to the sign-in card after SSO
    if (clean === "/" || clean === "") clean = "/lobby";
    sessionStorage.setItem(AUTH_RETURN_KEY, clean);
  } catch {
    /* */
  }
}

/** Consume stashed route after handoff (defaults to /lobby). */
export function consumeAuthReturn(fallback = "/lobby"): string {
  try {
    const v = sessionStorage.getItem(AUTH_RETURN_KEY);
    sessionStorage.removeItem(AUTH_RETURN_KEY);
    if (v && v.startsWith("/") && !v.startsWith("//") && v !== "/") return v;
  } catch {
    /* */
  }
  return fallback;
}

// ---------------------------------------------------------------------------
// Login URL + redirect
// ---------------------------------------------------------------------------

/**
 * Auth return host allowlisted by Grudge ID.
 * mine-loader.vercel.app often fails SSO return — prefer mineloader.grudge-studio.com.
 */
export function preferredAuthOrigin(): string {
  if (typeof window === "undefined") {
    return "https://mineloader.grudge-studio.com";
  }
  const h = window.location.hostname.toLowerCase();
  if (
    h === "mine-loader.vercel.app" ||
    h.endsWith(".vercel.app") ||
    h === "localhost" ||
    h === "127.0.0.1"
  ) {
    return "https://mineloader.grudge-studio.com";
  }
  return window.location.origin;
}

/**
 * Canonical Grudge ID login URL.
 * Always /login — sso-check is 404 on id-gateway.
 * Dual-writes every return alias the gateway / auth-page accept.
 */
export function buildGrudgeLoginUrl(returnTo?: string): string {
  const origin = preferredAuthOrigin();
  // Origin-only return so ID can append ?sso_token= without breaking hash routes
  const redirect = returnTo || `${origin}/`;
  const q = new URLSearchParams({
    redirect_uri: redirect,
    redirect,
    return: redirect,
    return_to: redirect,
    origin,
    app: APP_ID,
  });
  return `${GRUDGE_ID_URL}/login?${q.toString()}`;
}

/** Navigate the whole tab to Grudge ID (canonical fleet path). */
export function redirectToGrudge(returnTo?: string): void {
  // Preserve an explicit stash (e.g. Join set `/join/<code>`) before defaulting.
  try {
    if (!sessionStorage.getItem(AUTH_RETURN_KEY)) stashAuthReturn();
  } catch {
    stashAuthReturn();
  }
  const dest =
    returnTo || `${preferredAuthOrigin()}/`;
  window.location.assign(buildGrudgeLoginUrl(dest));
}

// ---------------------------------------------------------------------------
// Grudge backend calls
// ---------------------------------------------------------------------------

function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  // Bearer only — custom headers (x-session-token) trigger CORS preflight that
  // some Railway origins do not allow from mine-loader.vercel.app.
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/**
 * POST launch-token exchange / bridge across fleet auth hosts.
 * Single body shape (server accepts aliases); stop after definitive 401/403
 * so we never spam grudge-studio.com/session/exchange in the console.
 */
async function exchangeLaunchToken(launchToken: string): Promise<string | null> {
  // Already a session JWT — callers should use it directly; never "exchange" it in a loop.
  if (looksLikeSessionJwt(launchToken)) return launchToken;

  const audience =
    typeof window !== "undefined" ? window.location.origin : "";
  const body = JSON.stringify({
    token: launchToken,
    launchToken,
    grudge_token: launchToken,
    audience,
    origin: audience,
  });
  const paths = ["/api/auth/session/exchange", "/api/auth/grudge-bridge"];
  // id.grudge-studio.com only (handles exchange/bridge via id-gateway)
  const bases = [
    GRUDGE_ID_URL,
    ...GRUDGE_API_FALLBACKS.filter(
      (b) =>
        b !== "" &&
        !/\/\/grudge-studio\.com$/i.test(b) &&
        b !== GRUDGE_ID_URL,
    ),
  ].filter((v, i, a) => a.indexOf(v) === i);

  for (const base of bases) {
    for (const path of paths) {
      try {
        const res = await fetch(`${base}${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          // Cross-origin: Bearer-only response; cookies optional on id host
          credentials:
            typeof window !== "undefined" &&
            base &&
            !base.startsWith(window.location.origin)
              ? "omit"
              : "include",
          body,
          signal: AbortSignal.timeout(10000),
        });
        if (res.status === 401 || res.status === 403) {
          // Definitive reject — do not thrash alternate body shapes
          console.warn(
            `[grudgeAuth] exchange ${res.status} at ${base}${path} — token invalid/expired or audience mismatch`,
          );
          return null;
        }
        if (!res.ok) continue;
        const json = await res.json().catch(() => null);
        const token = detectSessionToken(json);
        if (token) return token;
      } catch {
        /* try next host/path */
      }
    }
  }
  return null;
}

/** Fetch the canonical profile for a session token (best effort). */
async function fetchMe(token: string | null): Promise<GrudgeUser | null> {
  if (!token) return null;
  for (const base of GRUDGE_API_FALLBACKS) {
    try {
      const res = await fetch(`${base}/api/auth/me`, {
        method: "GET",
        headers: authHeaders(token),
        credentials: "include",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const user = normalizeUser(await res.json().catch(() => null));
      if (user) return user;
    } catch {
      /* try next host */
    }
  }
  return null;
}

/**
 * Clear local fleet tokens. ID + Railway have no live `/api/auth/logout`
 * (probed 2026-08-18: both 404). Posting it only noise-404s the console.
 * `/api/auth/me` 401 after this is the login page with no session — expected.
 */
export async function grudgeLogout(_token: string | null): Promise<void> {
  void _token;
}

/** Paths that live on Builder Postgres (not Realms world API). */
function isBuilderFleetPath(path: string): boolean {
  const p = path.replace(/^https?:\/\/[^/]+/i, "");
  return (
    p.startsWith("/api/characters") ||
    p.startsWith("/api/account") ||
    p.startsWith("/api/wallet") ||
    p.startsWith("/api/inventory") ||
    p.startsWith("/api/island") ||
    p.startsWith("/api/auth") ||
    p.startsWith("/api/professions")
  );
}

/** Paths that live on Mine-Loader Realms Railway (world authority). */
function isRealmsFleetPath(path: string): boolean {
  const p = path.replace(/^https?:\/\/[^/]+/i, "");
  return (
    p.startsWith("/api/me") ||
    p.startsWith("/api/worlds") ||
    p.startsWith("/api/lobby") ||
    p.startsWith("/api/blocks") ||
    p.startsWith("/api/definitions") ||
    p.startsWith("/api/ssot") ||
    p.startsWith("/api/play") ||
    p.startsWith("/api/healthz")
  );
}

/**
 * Authenticated fleet fetch.
 * - Vercel/edge: same-origin rewrites first
 * - Replit publish: absolute Builder / Realms / ID hosts (no rewrite layer)
 * Retries absolute bases when same-origin returns 404/502 (inconsistent host).
 */
export async function fleetApiFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const token =
    loadGrudgeSession()?.sessionToken ??
    FLEET_TOKEN_KEYS.map((k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    }).find(Boolean) ??
    null;
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const absolute =
    path.startsWith("http://") || path.startsWith("https://");
  const rel = absolute
    ? path.replace(/^https?:\/\/[^/]+/i, "") || "/"
    : path.startsWith("/")
      ? path
      : `/${path}`;

  const candidates: string[] = [];
  if (absolute) {
    candidates.push(path);
  } else if (hasFleetSameOriginRewrites()) {
    candidates.push(rel);
    if (isBuilderFleetPath(rel)) {
      candidates.push(`${BUILDER_API_ORIGIN}${rel}`);
      candidates.push(`https://id.grudge-studio.com${rel}`);
    } else if (isRealmsFleetPath(rel)) {
      candidates.push(`${REALMS_API_ORIGIN}${rel}`);
    } else {
      candidates.push(`${BUILDER_API_ORIGIN}${rel}`);
      candidates.push(`${REALMS_API_ORIGIN}${rel}`);
    }
  } else {
    // Replit / hosts without fleet rewrites — absolute first
    if (isBuilderFleetPath(rel)) {
      candidates.push(`${BUILDER_API_ORIGIN}${rel}`);
      if (rel.startsWith("/api/auth")) {
        candidates.push(`https://id.grudge-studio.com${rel}`);
      }
    } else if (isRealmsFleetPath(rel)) {
      candidates.push(`${REALMS_API_ORIGIN}${rel}`);
      candidates.push(rel); // optional local Replit API if present
    } else {
      candidates.push(`${BUILDER_API_ORIGIN}${rel}`);
      candidates.push(`${REALMS_API_ORIGIN}${rel}`);
      candidates.push(rel);
    }
  }

  const pageOrigin =
    typeof window !== "undefined" ? window.location.origin : "";

  let last: Response | null = null;
  let lastErr: unknown = null;
  for (const url of candidates) {
    try {
      const crossOrigin =
        url.startsWith("http://") || url.startsWith("https://")
          ? !pageOrigin || !url.startsWith(pageOrigin)
          : false;
      const res = await fetch(url, {
        ...init,
        headers,
        // Cross-origin fleet APIs: Bearer is SSOT (no cookie CORS dependency)
        credentials: crossOrigin ? "omit" : "include",
        signal: init.signal ?? AbortSignal.timeout(15000),
      });
      last = res;
      // Retry only hard routing failures (missing rewrite / wrong host)
      if (res.status === 404 || res.status === 502 || res.status === 503) {
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
    }
  }
  if (last) return last;
  throw lastErr instanceof Error
    ? lastErr
    : new Error(`fleetApiFetch failed for ${path}`);
}

/**
 * Resolve a handoff token into a durable session.
 * Session JWTs (sso_token) are used directly; launch tokens are exchanged.
 *
 * Wallet / email / Discord / Puter all mint the same session JWT on
 * id.grudge-studio.com — we only need to accept that handoff (Warlords pattern).
 */
async function completeHandoff(
  token: string,
  handoffUser: GrudgeUser | null,
  preferAsSession: boolean,
): Promise<GrudgeSession> {
  let sessionToken: string | null = null;

  // Prefer sso_token / long JWT as session — never POST it as a launch exchange
  // (that path used to hit grudge-studio.com/session/exchange in a 401 storm).
  if (preferAsSession || looksLikeSessionJwt(token)) {
    sessionToken = token;
  } else {
    sessionToken = await exchangeLaunchToken(token);
    if (!sessionToken && looksLikeSessionJwt(token)) sessionToken = token;
    // Last resort: keep raw token if exchange hosts are down (still try JWT claims)
    if (!sessionToken && token.length > 40) sessionToken = token;
  }

  if (!sessionToken) {
    throw new GrudgeAuthError(
      "Grudge ID rejected the sign-in token. Please try again.",
      "exchange_failed",
    );
  }

  let me: GrudgeUser | null = null;
  try {
    me = await fetchMe(sessionToken);
  } catch {
    me = null;
  }
  // Launch token mis-detected as session → exchange once
  if (!me && !looksLikeSessionJwt(token) && !preferAsSession) {
    const exchanged = await exchangeLaunchToken(token);
    if (exchanged) {
      sessionToken = exchanged;
      try {
        me = await fetchMe(sessionToken);
      } catch {
        me = null;
      }
    }
  }

  // Profile from /me → URL handoff hints → JWT userId claims → localStorage
  let user =
    me ??
    handoffUser ??
    userFromJwt(sessionToken) ??
    null;

  if (!user || user.id === "pending") {
    try {
      const gid = localStorage.getItem("grudge_id") || localStorage.getItem("grudge_account_id");
      const uname = localStorage.getItem("grudge_username");
      if (gid) {
        user = {
          id: gid,
          grudgeId: gid,
          username: uname,
          displayName: uname || gid,
        };
      }
    } catch {
      /* */
    }
  }

  // Never drop a valid Bearer after wallet/email/discord — identity is in the JWT.
  if (!user || user.id === "pending") {
    const fromJwt = userFromJwt(sessionToken);
    if (fromJwt) user = fromJwt;
  }
  if (!user || user.id === "pending") {
    // Still accept: session works for Bearer APIs; display name improves on next /me
    user = {
      id: `session:${sessionToken.slice(0, 12)}`,
      displayName: "Grudge Player",
      grudgeId: null,
    };
  }

  const session: GrudgeSession = { user, sessionToken };
  saveGrudgeSession(session);
  return session;
}

// ---------------------------------------------------------------------------
// Popup (optional) + full-page entry points
// ---------------------------------------------------------------------------

/**
 * Canonical sign-in: full-page redirect to Grudge ID.
 * Promise rejects with `popup_blocked` so UI can keep the "Signing in…" state
 * while the tab navigates (same code path as the old popup-blocked fallback).
 *
 * Popup-first is unreliable with hash routers and when the ID page does a
 * full redirect handoff instead of postMessage.
 */
export function signInWithGrudge(): Promise<GrudgeSession> {
  redirectToGrudge(`${preferredAuthOrigin()}/`);
  return Promise.reject(
    new GrudgeAuthError("Redirecting to Grudge ID…", "popup_blocked"),
  );
}

/**
 * Optional popup attempt (e.g. embedded host). Prefer {@link signInWithGrudge}.
 * Listens for legacy `grudge-auth:success` postMessage; falls back to redirect.
 */
export function signInWithGrudgePopup(): Promise<GrudgeSession> {
  return new Promise<GrudgeSession>((resolve, reject) => {
    const features = "width=480,height=760,menubar=no,toolbar=no,location=no";
    stashAuthReturn();
    const url = buildGrudgeLoginUrl(`${window.location.origin}/`);
    const popup = window.open(url, "grudge-id", features);
    if (!popup) {
      redirectToGrudge(`${window.location.origin}/`);
      reject(
        new GrudgeAuthError(
          "Popup was blocked — redirecting to Grudge ID…",
          "popup_blocked",
        ),
      );
      return;
    }

    let settled = false;
    const idOrigin = GRUDGE_ID_URL;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(closedTimer);
      window.clearTimeout(timeoutTimer);
    };
    const succeed = async (
      handoffToken: string,
      handoffUser: GrudgeUser | null,
      asSession: boolean,
    ) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        resolve(await completeHandoff(handoffToken, handoffUser, asSession));
      } catch (err) {
        reject(
          err instanceof GrudgeAuthError
            ? err
            : new GrudgeAuthError((err as Error).message, "unknown"),
        );
      } finally {
        try {
          popup.close();
        } catch {
          /* ignore */
        }
      }
    };
    const fail = (err: GrudgeAuthError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== idOrigin && !ev.origin.endsWith("grudge-studio.com")) {
        return;
      }
      const data = ev.data as Record<string, unknown> | null;
      if (!data) return;
      // Legacy popup success
      if (data.type === "grudge-auth:success") {
        const launchToken = str(data.token) ?? str(data.sso_token);
        if (!launchToken) {
          fail(
            new GrudgeAuthError(
              "Grudge ID handoff was missing a token.",
              "unknown",
            ),
          );
          return;
        }
        void succeed(
          launchToken,
          normalizeUser(data.user),
          !!str(data.sso_token) || looksLikeSessionJwt(launchToken),
        );
      }
    };
    window.addEventListener("message", onMessage);

    // If the ID page redirects the popup to our origin with tokens, detect URL
    // and complete handoff from the opener (best-effort).
    const closedTimer = window.setInterval(() => {
      try {
        if (popup.closed && !settled) {
          // User may have finished via redirect in popup — try main-window handoff
          // won't have tokens. Treat as cancel; full-page is preferred path.
          fail(new GrudgeAuthError("Sign-in was cancelled.", "cancelled"));
          return;
        }
        // Cross-origin until return — access may throw
        const href = popup.location.href;
        if (href.startsWith(window.location.origin)) {
          const u = new URL(href);
          const sso =
            u.searchParams.get("sso_token") ||
            u.searchParams.get("token") ||
            u.searchParams.get("access_token");
          const launch =
            u.searchParams.get("grudge_token") ||
            u.searchParams.get("launch_token");
          const t = sso || launch;
          if (t) {
            void succeed(t, null, !!sso);
          }
        }
      } catch {
        /* still on ID origin */
      }
    }, 400);

    const timeoutTimer = window.setTimeout(() => {
      fail(new GrudgeAuthError("Sign-in timed out.", "timeout"));
      try {
        popup.close();
      } catch {
        /* ignore */
      }
    }, 5 * 60_000);
  });
}

// ---------------------------------------------------------------------------
// Redirect handoff capture (boot path)
// ---------------------------------------------------------------------------

function paramFromSearchOrHash(name: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(window.location.href);
    const q = url.searchParams.get(name);
    if (q) return q;

    if (url.hash && url.hash.length > 1) {
      const raw = url.hash.replace(/^#/, "");
      // #/path?sso_token=… (token stuffed into hash path query)
      if (raw.includes("?")) {
        const qs = raw.slice(raw.indexOf("?") + 1);
        const hp = new URLSearchParams(qs);
        const v = hp.get(name);
        if (v) return v;
      }
      // #sso_token=…&grudge_token=… (fleet preferred fragment handoff)
      if (!raw.startsWith("/")) {
        const hp = new URLSearchParams(raw);
        const v = hp.get(name);
        if (v) return v;
      }
    }
  } catch {
    /* */
  }
  return null;
}

function cleanHandoffParamsFromUrl(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    const keys = [
      "grudge_token",
      "launch_token",
      "sso_token",
      "token",
      "access_token",
      "jwt",
      "grudge_id",
      "grudgeId",
      "username",
      "grudge_username",
      "provider",
      "error",
      "characterId",
      "character_id",
    ];
    for (const k of keys) url.searchParams.delete(k);

    if (url.hash && url.hash.length > 1) {
      const raw = url.hash.replace(/^#/, "");
      if (raw.includes("?")) {
        const [pathPart, qs = ""] = raw.split("?");
        const hp = new URLSearchParams(qs);
        let changed = false;
        for (const k of keys) {
          if (hp.has(k)) {
            hp.delete(k);
            changed = true;
          }
        }
        if (changed) {
          const next = hp.toString();
          // Keep a valid hash-router path (never leave bare query as "route")
          const path =
            pathPart.startsWith("/") ? pathPart : pathPart ? `/${pathPart}` : "/";
          url.hash = next ? `${path}?${next}` : path === "/" ? "/lobby" : path;
        }
      } else if (!raw.startsWith("/")) {
        // ID returns #sso_token=… which hijacks wouter hash routes — strip tokens
        // and force a real SPA path so Login/Lobby can mount.
        const hp = new URLSearchParams(raw);
        let hadAuth = false;
        for (const k of keys) {
          if (hp.has(k)) {
            hp.delete(k);
            hadAuth = true;
          }
        }
        if (hadAuth) {
          const leftover = hp.toString();
          url.hash = leftover ? `/?${leftover}` : "/lobby";
        }
      }
    }

    // If hash is empty after strip, send signed-in players to lobby path
    if (!url.hash || url.hash === "#" || url.hash === "#/") {
      // leave empty or / — App boot navigates via loginWithGrudge → /lobby
    }

    const q = url.searchParams.toString();
    window.history.replaceState(
      {},
      "",
      url.pathname + (q ? `?${q}` : "") + (url.hash || ""),
    );
  } catch {
    /* */
  }
}

/**
 * If the page was loaded with an SSO / launch handoff, exchange if needed and
 * return the session. Strips tokens from the URL. Returns null when not present.
 */
export async function consumeRedirectHandoff(): Promise<GrudgeSession | null> {
  const sso =
    paramFromSearchOrHash("sso_token") ||
    paramFromSearchOrHash("token") ||
    paramFromSearchOrHash("access_token") ||
    paramFromSearchOrHash("jwt");
  const launch =
    paramFromSearchOrHash("grudge_token") ||
    paramFromSearchOrHash("launch_token");

  if (!sso && !launch) return null;

  // Prefer full session JWT
  const handoffToken = sso && sso.length > 20 ? sso : launch!;
  const preferAsSession = !!(sso && sso.length > 20);

  // Capture optional user / character hints before strip (Open → Realms handoff)
  const grudgeId =
    paramFromSearchOrHash("grudge_id") || paramFromSearchOrHash("grudgeId");
  const username =
    paramFromSearchOrHash("username") ||
    paramFromSearchOrHash("grudge_username");
  const characterId =
    paramFromSearchOrHash("characterId") ||
    paramFromSearchOrHash("character_id");
  if (characterId) setSelectedCharacterId(characterId);

  // Persist play mode / explorer avatar / map deploy intent before stripping tokens.
  try {
    const { capturePlayHandoff } = await import("./playHandoff");
    capturePlayHandoff();
  } catch {
    /* playHandoff optional at build edge */
  }

  const handoffUser: GrudgeUser | null = grudgeId
    ? {
        id: grudgeId,
        grudgeId,
        username: username ?? null,
        displayName: username ?? grudgeId,
      }
    : null;

  // Persist JWT before URL strip / hash rewrite reloads the tab.
  writeFleetTokens(handoffToken);
  try {
    const { setAuthTokenGetter } = await import("@workspace/api-client-react");
    setAuthTokenGetter(() => handoffToken);
  } catch {
    /* */
  }

  cleanHandoffParamsFromUrl();

  return completeHandoff(handoffToken, handoffUser, preferAsSession);
}

/**
 * Boot helper: consume URL handoff OR restore persisted session (refresh me).
 */
export async function initGrudgeAuth(): Promise<GrudgeSession | null> {
  try {
    const fromUrl = await consumeRedirectHandoff();
    if (fromUrl) return fromUrl;
  } catch (err) {
    console.warn("[grudgeAuth] handoff failed", err);
  }

  const cached = loadGrudgeSession();
  if (!cached?.sessionToken) return cached;

  // Revalidate profile in background shape — if me fails, keep cached session
  const me = await fetchMe(cached.sessionToken);
  if (me) {
    const next = { user: me, sessionToken: cached.sessionToken };
    saveGrudgeSession(next);
    return next;
  }
  if (cached.user.id === "pending") return null;
  return cached;
}
