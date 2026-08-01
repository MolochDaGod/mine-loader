// ---------------------------------------------------------------------------
// Minimal typed wrapper around the Puter.js v2 browser SDK (injected on demand
// by PuterContext when the user opts in, exposed as the global `window.puter`).
//
// Puter provides a FREE, no-API-key AI under a "User Pays" model: each signed-in
// user funds their own usage through their own Puter account. We use it purely as
// a CLIENT-SIDE BACKUP for the server AI routes (`/api/ai/chat`,
// `/api/ai/game-ui`) — so the AI keeps working when the server provider is rate
// limited, out of credits, or simply not configured in a deployment.
// ---------------------------------------------------------------------------

export interface PuterUser {
  uuid?: string;
  username?: string;
  email_confirmed?: boolean;
}

export interface PuterChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface PuterAI {
  chat(
    messages: PuterChatMessage[] | string,
    options?: { model?: string; stream?: false; temperature?: number },
  ): Promise<unknown>;
}

interface PuterAuth {
  isSignedIn(): boolean;
  signIn(): Promise<unknown>;
  signOut(): void;
  getUser(): Promise<PuterUser>;
}

export interface PuterSDK {
  ai: PuterAI;
  auth: PuterAuth;
}

declare global {
  interface Window {
    puter?: PuterSDK;
  }
}

/** Returns the loaded Puter SDK, or null if the script hasn't loaded yet. */
export function getPuter(): PuterSDK | null {
  return typeof window !== "undefined" && window.puter ? window.puter : null;
}

const PUTER_SCRIPT_ID = "puter-sdk";
export const PUTER_SCRIPT_URL = "https://js.puter.com/v2/";

/**
 * Inject the Puter.js script tag exactly once. Deliberately NOT in index.html:
 * the third-party SDK must only load after the user opts in to the backup AI
 * (see PuterContext), so production users never fetch it by default.
 * Idempotent — safe to call on every enable.
 */
export function ensurePuterScript(): void {
  if (typeof document === "undefined") return;
  if (getPuter()) return;
  if (document.getElementById(PUTER_SCRIPT_ID)) return;
  const script = document.createElement("script");
  script.id = PUTER_SCRIPT_ID;
  script.src = PUTER_SCRIPT_URL;
  script.async = true;
  document.head.appendChild(script);
}

// Default backup model — broadly available on Puter's free "User Pays" tier and
// fast/cheap enough for the bounded action-JSON our prompts request.
export const PUTER_MODEL = "gpt-4o-mini";

/** Pull plain text out of Puter's chat response (string | {message:{content}} | parts[]). */
export function extractText(res: unknown): string {
  if (typeof res === "string") return res;
  if (res && typeof res === "object") {
    const r = res as { message?: { content?: unknown }; content?: unknown };
    const c = r.message?.content ?? r.content;
    if (typeof c === "string") return c;
    if (Array.isArray(c)) {
      const parts = c
        .map((p) => {
          if (p && typeof p === "object" && "text" in p) {
            const t = (p as { text?: unknown }).text;
            return typeof t === "string" ? t : "";
          }
          return "";
        })
        .join("");
      if (parts) return parts;
    }
  }
  try {
    return String(res);
  } catch {
    return "";
  }
}

/**
 * Parse a (possibly markdown-fenced or chatty) model response into a plain JSON
 * object. Puter models don't guarantee strict json_object output, so we strip
 * code fences and fall back to the outermost {...} span. Never throws.
 */
export function extractJsonObject(text: string): Record<string, unknown> | null {
  const tryParse = (s: string): Record<string, unknown> | null => {
    try {
      const v: unknown = JSON.parse(s);
      return v && typeof v === "object" && !Array.isArray(v)
        ? (v as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  };

  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();

  const direct = tryParse(t);
  if (direct) return direct;

  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first >= 0 && last > first) return tryParse(t.slice(first, last + 1));
  return null;
}

/**
 * Send a chat to Puter and return the JSON object the prompt asked for. Throws
 * only on a real failure (SDK not loaded or network error). Mirrors the server's
 * tolerance for chatty models: if the output isn't valid JSON we still return a
 * usable object carrying the raw text as `message` (callers default empty
 * actions/ops), rather than treating "no JSON" as a total backup failure.
 */
export async function puterChatJson(
  messages: PuterChatMessage[],
  model: string = PUTER_MODEL,
): Promise<Record<string, unknown>> {
  const puter = getPuter();
  if (!puter) throw new Error("puter-unavailable");
  const res = await puter.ai.chat(messages, { model, stream: false });
  const text = extractText(res);
  return extractJsonObject(text) ?? { message: text || "Done." };
}
