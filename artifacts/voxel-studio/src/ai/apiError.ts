// ---------------------------------------------------------------------------
// Friendly classification of AI-route errors for the chat panels.
//
// The generated API client throws an ApiError carrying `status` and the
// server's JSON body in `data`. The panels must never surface raw error
// internals ("HTTP 500 …", stack text, provider hostnames) to the player, and
// they should only fall back to the Puter backup when the server AI is
// actually unreachable — not when the user is rate-limited or sent an invalid
// request (the backup would just bypass those guards).
// ---------------------------------------------------------------------------

export type AiErrorKind = "rate-limit" | "bad-request" | "unavailable";

export interface ClassifiedAiError {
  kind: AiErrorKind;
  /** A short, player-safe message describing what happened. */
  message: string;
}

const MAX_SERVER_MESSAGE = 300;

/** Pull the server's own friendly `{ error }` message out of an ApiError body. */
function serverMessage(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const data = (err as { data?: unknown }).data;
  if (!data || typeof data !== "object") return null;
  const msg = (data as { error?: unknown }).error;
  if (typeof msg !== "string") return null;
  const trimmed = msg.trim();
  return trimmed.length > 0 ? trimmed.slice(0, MAX_SERVER_MESSAGE) : null;
}

function statusOf(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const s = (err as { status?: unknown }).status;
  return typeof s === "number" ? s : null;
}

/**
 * Classify a failed AI request. Only `kind === "unavailable"` should trigger
 * the Puter backup; the other kinds carry a message that already tells the
 * player what to do.
 */
export function classifyAiError(err: unknown): ClassifiedAiError {
  const status = statusOf(err);
  if (status === 429) {
    return {
      kind: "rate-limit",
      message:
        serverMessage(err) ??
        "The AI is handling a lot of requests right now — give it a moment and try again.",
    };
  }
  if (status === 400 || status === 413 || status === 422) {
    return {
      kind: "bad-request",
      message:
        serverMessage(err) ??
        "That request couldn't be processed. Try rephrasing or shortening it.",
    };
  }
  return {
    kind: "unavailable",
    message: serverMessage(err) ?? "The AI could not be reached.",
  };
}
