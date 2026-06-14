/**
 * Grudge ID sign-in for Voxel Realms.
 *
 * Players authenticate against the hosted Grudge ID page (id.grudge-studio.com,
 * backend grudge-studio.com). The flow:
 *   1. Open the hosted page in a popup (redirect fallback if blocked).
 *   2. The page signs the player in and posts back
 *        { type:"grudge-auth:success", source:"grudge-id", token, user }
 *      where `token` is a single-use *launch token* minted for our origin.
 *   3. We exchange the launch token for a durable *session token* at
 *        POST grudge-studio.com/api/auth/session/exchange { token }
 *      and (optionally) re-fetch the canonical profile from /api/auth/me.
 *   4. The session token is the credential we send to our own API (as a bearer)
 *      so the server can identify the player.
 *
 * NOTE (assumption to confirm on a real sign-in): we read the session token out
 * of the exchange response body (field-name tolerant) and send it via the
 * `X-Session-Token` / `Authorization: Bearer` headers. Grudge advertises both
 * headers in its CORS allow-list, so header-based session tokens are supported.
 */

const GRUDGE_ID_URL = (
  import.meta.env.VITE_GRUDGE_ID_URL ?? "https://id.grudge-studio.com/"
).toString();
const GRUDGE_API_BASE = (
  import.meta.env.VITE_GRUDGE_API_BASE ?? "https://grudge-studio.com"
)
  .toString()
  .replace(/\/+$/, "");

const GRUDGE_ID_ORIGIN = new URL(GRUDGE_ID_URL).origin;
const STORAGE_KEY = "voxelrealms.grudge";
/** Query param the hosted page appends on the redirect (non-popup) handoff. */
const REDIRECT_TOKEN_PARAM = "grudge_token";
/** Give the popup handshake a generous window before giving up. */
const HANDOFF_TIMEOUT_MS = 5 * 60_000;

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
  /** Durable session token; may be null if the exchange returned only a cookie. */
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
  const id = str(c.id) ?? str(c.userId) ?? str(c.sub);
  if (!id) return null;
  return {
    id,
    username: str(c.username) ?? null,
    displayName:
      str(c.displayName) ?? str(c.username) ?? str(c.grudgeId) ?? id,
    grudgeId: str(c.grudgeId) ?? null,
    role: str(c.role) ?? null,
    needsProfile: c.needsProfile === true,
    isNew: c.isNew === true,
  };
}

/** Pull a session token out of an exchange/login response body, field tolerant. */
function detectSessionToken(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const nested = (d.session as Record<string, unknown> | undefined) ?? undefined;
  const candidates = [
    d.sessionToken,
    d.token,
    d.accessToken,
    d.sid,
    d.session,
    nested?.token,
    nested?.id,
  ];
  for (const cand of candidates) {
    const s = str(cand);
    if (s) return s;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

export function loadGrudgeSession(): GrudgeSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GrudgeSession>;
    const user = normalizeUser(parsed.user);
    if (!user) return null;
    return { user, sessionToken: str(parsed.sessionToken ?? undefined) ?? null };
  } catch {
    return null;
  }
}

export function saveGrudgeSession(session: GrudgeSession): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* ignore quota / private-mode failures */
  }
}

export function clearGrudgeSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Grudge backend calls
// ---------------------------------------------------------------------------

function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (token) {
    headers["x-session-token"] = token;
    headers["authorization"] = `Bearer ${token}`;
  }
  return headers;
}

/** Exchange a single-use launch token for a durable session token. */
async function exchangeLaunchToken(launchToken: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(`${GRUDGE_API_BASE}/api/auth/session/exchange`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      credentials: "include",
      body: JSON.stringify({ token: launchToken }),
    });
  } catch (err) {
    throw new GrudgeAuthError(
      `Could not reach Grudge ID: ${(err as Error).message}`,
      "exchange_failed",
    );
  }
  if (!res.ok) {
    throw new GrudgeAuthError(
      "Grudge ID rejected the sign-in token. Please try again.",
      "exchange_failed",
    );
  }
  const body = await res.json().catch(() => null);
  return detectSessionToken(body);
}

/** Fetch the canonical profile for a session token (best effort). */
async function fetchMe(token: string | null): Promise<GrudgeUser | null> {
  try {
    const res = await fetch(`${GRUDGE_API_BASE}/api/auth/me`, {
      method: "GET",
      headers: authHeaders(token),
      credentials: "include",
    });
    if (!res.ok) return null;
    return normalizeUser(await res.json().catch(() => null));
  } catch {
    return null;
  }
}

/** Best-effort logout on the Grudge backend. */
export async function grudgeLogout(token: string | null): Promise<void> {
  try {
    await fetch(`${GRUDGE_API_BASE}/api/auth/logout`, {
      method: "POST",
      headers: authHeaders(token),
      credentials: "include",
    });
  } catch {
    /* ignore — local session is cleared regardless */
  }
}

/** Turn a launch token + handoff user into a durable GrudgeSession. */
async function completeHandoff(
  launchToken: string,
  handoffUser: GrudgeUser | null,
): Promise<GrudgeSession> {
  const sessionToken = await exchangeLaunchToken(launchToken);
  const me = await fetchMe(sessionToken);
  const user = me ?? handoffUser;
  if (!user) {
    throw new GrudgeAuthError(
      "Signed in, but Grudge ID did not return a profile.",
      "exchange_failed",
    );
  }
  const session: GrudgeSession = { user, sessionToken };
  saveGrudgeSession(session);
  return session;
}

// ---------------------------------------------------------------------------
// Popup + redirect entry points
// ---------------------------------------------------------------------------

function grudgeUrl(returnTo: string): string {
  const url = new URL(GRUDGE_ID_URL);
  url.searchParams.set("origin", window.location.origin);
  url.searchParams.set("redirect", returnTo);
  url.searchParams.set("returnTo", returnTo);
  return url.toString();
}

/** Navigate the whole tab to Grudge ID (used when the popup is blocked). */
export function redirectToGrudge(returnTo: string = window.location.href): void {
  window.location.assign(grudgeUrl(returnTo));
}

/**
 * Open the Grudge ID popup and resolve once the player has signed in. Falls back
 * to a full-page redirect when the popup is blocked (the returned promise then
 * never resolves because the tab navigates away).
 */
export function signInWithGrudge(): Promise<GrudgeSession> {
  return new Promise<GrudgeSession>((resolve, reject) => {
    const features = "width=480,height=760,menubar=no,toolbar=no,location=no";
    const popup = window.open(grudgeUrl(window.location.href), "grudge-id", features);
    if (!popup) {
      redirectToGrudge();
      reject(
        new GrudgeAuthError(
          "Popup was blocked — redirecting to Grudge ID…",
          "popup_blocked",
        ),
      );
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(closedTimer);
      window.clearTimeout(timeoutTimer);
    };
    const succeed = async (launchToken: string, handoffUser: GrudgeUser | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        resolve(await completeHandoff(launchToken, handoffUser));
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
      if (ev.origin !== GRUDGE_ID_ORIGIN) return;
      const data = ev.data as Record<string, unknown> | null;
      if (!data || data.type !== "grudge-auth:success") return;
      const launchToken = str(data.token);
      if (!launchToken) {
        fail(new GrudgeAuthError("Grudge ID handoff was missing a token.", "unknown"));
        return;
      }
      void succeed(launchToken, normalizeUser(data.user));
    };
    window.addEventListener("message", onMessage);

    const closedTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        fail(new GrudgeAuthError("Sign-in was cancelled.", "cancelled"));
      }
    }, 500);

    const timeoutTimer = window.setTimeout(() => {
      fail(new GrudgeAuthError("Sign-in timed out.", "timeout"));
      try {
        popup.close();
      } catch {
        /* ignore */
      }
    }, HANDOFF_TIMEOUT_MS);
  });
}

/**
 * If the page was loaded with a `?grudge_token=` redirect handoff, exchange it
 * and return the session. Strips the param from the URL on success/failure so a
 * refresh doesn't replay a now-consumed token. Returns null when not present.
 */
export async function consumeRedirectHandoff(): Promise<GrudgeSession | null> {
  const params = new URLSearchParams(window.location.search);
  const launchToken = str(params.get(REDIRECT_TOKEN_PARAM) ?? undefined);
  if (!launchToken) return null;

  params.delete(REDIRECT_TOKEN_PARAM);
  const cleanedSearch = params.toString();
  const cleanedUrl =
    window.location.pathname +
    (cleanedSearch ? `?${cleanedSearch}` : "") +
    window.location.hash;
  window.history.replaceState(null, "", cleanedUrl);

  return completeHandoff(launchToken, null);
}
