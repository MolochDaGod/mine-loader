import { useCallback, useEffect, useRef, useState } from "react";
import { Swords, Power } from "lucide-react";
import { useAiDirector } from "@workspace/api-client-react";
import { usePuter } from "@/ai/PuterContext";
import { puterDirector } from "@/ai/fallback";
import { classifyAiError } from "@/ai/apiError";
import type { Directive, DirectorStatus } from "@/engine/director/DirectorSystem";

/** Format a beat timestamp as a short wall clock (HH:MM:SS). */
function clock(t: number): string {
  return new Date(t).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// How often (ms) the orchestrator consults the AI for fresh beats while active.
// The deterministic scheduler in the engine runs continuously regardless; this
// only layers AI-chosen beats on top when the network/AI is reachable.
const AI_POLL_MS = 30_000;

type RawDirective = {
  op?: unknown;
  strength?: unknown;
  count?: unknown;
  faction?: unknown;
};

function toDirectives(raw: readonly RawDirective[]): Directive[] {
  const ops = new Set(["raid", "merchant", "reinforce", "escalate", "calm"]);
  const out: Directive[] = [];
  for (const d of raw) {
    const op = typeof d.op === "string" ? d.op.toLowerCase() : "";
    if (!ops.has(op)) continue;
    out.push({
      op: op as Directive["op"],
      strength: typeof d.strength === "number" ? d.strength : undefined,
      count: typeof d.count === "number" ? d.count : undefined,
      faction: d.faction === "boss" ? "boss" : d.faction === "monster" ? "monster" : undefined,
    });
  }
  return out;
}

/**
 * The "Director" status surface: a small play-mode panel that toggles world
 * orchestration and shows the live escalation/beat. When active it periodically
 * asks the AI route for high-level beats and applies them through the engine;
 * if the AI is unreachable it falls back to the in-browser Puter path, and the
 * engine's own deterministic scheduler keeps pacing the world either way.
 */
export function DirectorPanel({
  status,
  enemies,
  setActive,
  applyDirectives,
}: {
  status: DirectorStatus;
  /** Live hostile count, for the AI snapshot. */
  enemies: number;
  /** Toggle orchestration on/off in the engine. */
  setActive: (on: boolean) => void;
  /** Apply a validated directive list to the engine; returns beats fired. */
  applyDirectives: (list: Directive[]) => number;
}) {
  const ai = useAiDirector();
  const puter = usePuter();
  const startedAt = useRef<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Track when orchestration began so the AI snapshot can report elapsed minutes.
  useEffect(() => {
    if (status.active && startedAt.current === null) startedAt.current = Date.now();
    if (!status.active) startedAt.current = null;
  }, [status.active]);

  const consult = useCallback(async () => {
    const minutes = startedAt.current ? Math.floor((Date.now() - startedAt.current) / 60000) : 0;
    const snapshot = {
      escalation: status.escalation,
      enemies,
      minutes,
      recentBeats: status.beat,
    };
    try {
      const res = await ai.mutateAsync({ data: snapshot });
      const ran = applyDirectives(toDirectives(res.directives));
      if (ran > 0 && res.message) setNote(res.message);
    } catch (err) {
      // Only fall back to the in-browser Puter backup on a genuine outage —
      // a 429/400 means the server deliberately refused, and bypassing that
      // via the backup would undermine its guards. The backup also requires
      // the user to have opted in and signed in. Otherwise give up silently
      // (the engine's deterministic scheduler still runs).
      if (classifyAiError(err).kind !== "unavailable") return;
      if (!puter.available || !puter.signedIn) return;
      try {
        const res = await puterDirector(snapshot);
        const ran = applyDirectives(toDirectives(res.directives));
        if (ran > 0 && res.message) setNote(res.message);
      } catch {
        /* offline: deterministic beats continue in the engine */
      }
    }
  }, [
    ai,
    applyDirectives,
    enemies,
    status.escalation,
    status.beat,
    puter.available,
    puter.signedIn,
  ]);

  // Poll the AI for beats while orchestration is active.
  useEffect(() => {
    if (!status.active) {
      setNote(null);
      return;
    }
    void consult(); // consult immediately on enable, then on a fixed cadence
    const id = window.setInterval(() => void consult(), AI_POLL_MS);
    return () => window.clearInterval(id);
  }, [status.active, consult]);

  const pips = Array.from({ length: 5 }, (_, i) => i < status.escalation);

  return (
    <div className="pointer-events-auto w-56 rounded-md border border-border bg-card/85 p-3 text-xs backdrop-blur">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-semibold">
          <Swords className="h-3.5 w-3.5" />
          Director
        </span>
        <button
          type="button"
          onClick={() => setActive(!status.active)}
          className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
            status.active
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/70"
          }`}
        >
          <Power className="h-3 w-3" />
          {status.active ? "On" : "Off"}
        </button>
      </div>

      <div className="mb-1.5 flex items-center gap-2">
        <span className="text-muted-foreground">Escalation</span>
        <div className="flex gap-0.5">
          {pips.map((on, i) => (
            <span
              key={i}
              className={`h-2 w-2 rounded-sm ${on ? "bg-destructive" : "bg-muted"}`}
            />
          ))}
        </div>
      </div>

      <div className="text-foreground/90">{status.beat}</div>
      {status.active && (
        <div className="mt-1 text-[10px] text-muted-foreground">
          {status.source === "ai" ? "AI-directed" : "Auto"} · next in {status.nextBeatIn}s
        </div>
      )}
      {note && status.active && (
        <div className="mt-2 border-t border-border pt-1.5 text-[11px] italic text-foreground/80">
          {note}
        </div>
      )}

      {status.log.length > 0 && (
        <div className="mt-2 border-t border-border pt-1.5">
          <div className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            World events
          </div>
          <ul className="flex max-h-32 flex-col-reverse gap-1 overflow-y-auto">
            {status.log.map((e, i) => (
              <li key={`${e.t}-${i}`} className="flex items-start gap-1.5 text-[11px] leading-snug">
                <span className="shrink-0 tabular-nums text-muted-foreground">{clock(e.t)}</span>
                <span className="text-foreground/85">{e.message}</span>
                {e.source === "ai" && (
                  <span className="shrink-0 text-[9px] uppercase text-primary/80">AI</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
