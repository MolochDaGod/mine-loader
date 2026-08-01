import { useCallback, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// Bounded localStorage persistence for AI chat panels.
//
// Each panel keeps its recent conversation across page refreshes under its own
// versioned key. Storage is strictly bounded: at most MAX_MESSAGES turns, each
// clamped to MAX_CONTENT chars, and anything malformed is discarded wholesale
// (a corrupt entry resets to the panel's greeting rather than crashing).
// ---------------------------------------------------------------------------

export interface StoredChatMsg {
  role: "user" | "assistant";
  content: string;
  applied?: number;
}

const MAX_MESSAGES = 40;
const MAX_CONTENT = 4000;

function sanitize(raw: unknown): StoredChatMsg[] | null {
  if (!Array.isArray(raw)) return null;
  const out: StoredChatMsg[] = [];
  for (const m of raw.slice(-MAX_MESSAGES)) {
    if (!m || typeof m !== "object") return null;
    const rec = m as Record<string, unknown>;
    if (
      (rec.role !== "user" && rec.role !== "assistant") ||
      typeof rec.content !== "string"
    ) {
      return null;
    }
    const msg: StoredChatMsg = {
      role: rec.role,
      content: rec.content.slice(0, MAX_CONTENT),
    };
    if (typeof rec.applied === "number" && Number.isFinite(rec.applied)) {
      msg.applied = rec.applied;
    }
    out.push(msg);
  }
  return out;
}

function load(key: string): StoredChatMsg[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const msgs = sanitize(JSON.parse(raw) as unknown);
    return msgs && msgs.length > 0 ? msgs : null;
  } catch {
    return null;
  }
}

/**
 * Like useState for a chat message list, but persisted (bounded) to
 * localStorage under `key` and restored on mount. `initial` is used when
 * nothing valid is stored; `clear` resets both state and storage back to it.
 */
export function useChatHistory(
  key: string,
  initial: StoredChatMsg[],
): [
  StoredChatMsg[],
  React.Dispatch<React.SetStateAction<StoredChatMsg[]>>,
  () => void,
] {
  const [messages, setMessages] = useState<StoredChatMsg[]>(
    () => load(key) ?? initial,
  );
  const initialRef = useRef(initial);

  useEffect(() => {
    try {
      const bounded = messages.slice(-MAX_MESSAGES).map((m) => ({
        ...m,
        content: m.content.slice(0, MAX_CONTENT),
      }));
      localStorage.setItem(key, JSON.stringify(bounded));
    } catch {
      // Storage full/blocked — chat still works, it just won't survive refresh.
    }
  }, [key, messages]);

  const clear = useCallback(() => {
    setMessages(initialRef.current);
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }, [key]);

  return [messages, setMessages, clear];
}
