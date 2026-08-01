import { useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { useAiChat } from "@workspace/api-client-react";
import type { AiAction } from "@/engine/Engine";
import { usePuter } from "@/ai/PuterContext";
import { PuterAccountBar } from "@/ai/PuterAccountBar";
import { puterWorldBuilder } from "@/ai/fallback";
import { classifyAiError } from "@/ai/apiError";
import { useChatHistory, type StoredChatMsg } from "@/ai/useChatHistory";
import type { EffectConfig, EffectPreset } from "@/effects/presets";
import { resolveClientActions, type AiQuestRequest } from "@/ai/clientOps";

export type { AiQuestRequest };

type ChatMsg = StoredChatMsg;

type Persona = "builder" | "designer" | "tester";

const PERSONAS: { id: Persona; label: string; blurb: string }[] = [
  { id: "builder", label: "Builder", blurb: "Constructs geometry & structures" },
  { id: "designer", label: "Designer", blurb: "Refines color, light & polish" },
  { id: "tester", label: "Tester", blurb: "Sets up arenas & gameplay" },
];

const SUGGESTIONS = [
  "Build a medieval stone tower with battlements",
  "Generate rolling grassy hills terrain",
  "Add three combat targets around the island",
  "Make a glowing neon archway",
];

export function AiAlly({
  worldSummary,
  onActions,
  effectPresets = [],
  onSaveEffectPreset,
  onQuest,
}: {
  worldSummary: () => string;
  onActions: (actions: AiAction[]) => number;
  /** Saved effect presets the AI may reference / update by name. */
  effectPresets?: EffectPreset[];
  /** Persist an AI-authored effect preset ("savefx" op). */
  onSaveEffectPreset?: (name: string, config: EffectConfig) => void;
  /** Register an AI-authored mission ("quest" op). Returns true if accepted. */
  onQuest?: (q: AiQuestRequest) => boolean;
}) {
  const [persona, setPersona] = useState<Persona>("builder");
  const [input, setInput] = useState("");
  const [messages, setMessages, clearMessages] = useChatHistory(
    "voxelforge.aichat.ally.v1",
    [
      {
        role: "assistant",
        content:
          "I'm your AI ally. Tell me what to build, fix, or design and I'll modify the world live. Try a suggestion below.",
      },
    ],
  );
  const chat = useAiChat();
  const puter = usePuter();
  const [fallbackBusy, setFallbackBusy] = useState(false);
  const busy = chat.isPending || fallbackBusy;
  const scrollRef = useRef<HTMLDivElement>(null);

  const pushAssistant = (content: string, applied?: number) =>
    setMessages((m) => [...m, { role: "assistant", content, applied }]);

  type Turn = { role: "user" | "assistant"; content: string };

  // World summary plus the names of saved effect presets so the model can
  // reference them with {"op":"effect","preset":"name"} or update them via "savefx".
  const buildSummary = (): string => {
    const base = worldSummary();
    if (effectPresets.length === 0) return base;
    const list = effectPresets.map((p) => `"${p.name}" (${p.effect})`).join(", ");
    return `${base}\nSaved effect presets: ${list}`;
  };

  // Apply the returned action list, first resolving the client-side effect ops
  // that the bounded engine interpreter does not handle: "savefx" persists a
  // preset, "quest" feeds the React quest log, and an "effect" op carrying a
  // "preset" name is expanded to that preset's parameters before it reaches
  // the engine's effects.spawn path. The clamping lives in resolveClientActions
  // (src/ai/clientOps.ts) so it is unit-tested against hostile payloads.
  const applyActions = (actions: AiAction[]): number => {
    const { forward, applied } = resolveClientActions(actions, {
      effectPresets,
      onSaveEffectPreset,
      onQuest,
    });
    return (forward.length ? onActions(forward) : 0) + applied;
  };

  // Server primary is unavailable — try the free Puter backup (logged-in users).
  const runBackup = async (prompt: string, history: Turn[]) => {
    if (!puter.available) {
      pushAssistant(
        puter.enabled
          ? "The AI ally couldn't be reached and the backup AI isn't loaded. Please try again in a moment."
          : "The AI ally couldn't be reached. Tip: enable the free backup AI (top of this panel) to keep building when the main AI is down.",
      );
      return;
    }
    let signedIn = puter.signedIn;
    if (!signedIn) signedIn = await puter.signIn();
    if (!signedIn) {
      pushAssistant(
        "The main AI is unavailable. Sign in with Puter (top of this panel) to use the free backup AI.",
      );
      return;
    }
    setFallbackBusy(true);
    try {
      const fb = await puterWorldBuilder({
        prompt,
        mode: persona,
        worldSummary: buildSummary(),
        history,
      });
      const actions = fb.actions as unknown as AiAction[];
      const applied = actions.length ? applyActions(actions) : 0;
      pushAssistant(`${fb.message} (via Puter backup)`, applied);
    } catch {
      pushAssistant(
        "Both the main and backup AI failed to respond. Please try again in a moment.",
      );
    } finally {
      setFallbackBusy(false);
    }
  };

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setInput("");
    const history = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, { role: "user", content: prompt }]);

    try {
      const res = await chat.mutateAsync({
        data: { prompt, mode: persona, worldSummary: buildSummary(), history },
      });
      const actions = (res.actions ?? []) as AiAction[];
      const applied = actions.length ? applyActions(actions) : 0;
      pushAssistant(res.message || "Done.", applied);
    } catch (err) {
      console.error("[AiAlly] main AI request failed", err);
      const classified = classifyAiError(err);
      if (classified.kind === "unavailable") {
        // Genuine outage — the backup can actually help here.
        await runBackup(prompt, history);
      } else {
        // Rate limit / invalid request: the backup would just bypass the
        // server's guards, so surface the friendly message instead.
        pushAssistant(classified.message);
      }
    } finally {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: 9e9, behavior: "smooth" });
      });
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-primary shadow-[0_0_8px_2px_hsl(var(--primary))]" />
        <span className="text-sm font-semibold tracking-tight">AI Ally</span>
        <button
          onClick={clearMessages}
          disabled={busy}
          title="Clear conversation"
          className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"
        >
          <Eraser size={12} /> Clear
        </button>
      </div>

      <PuterAccountBar />

      <div className="grid grid-cols-3 gap-1 border-b border-border p-2">
        {PERSONAS.map((p) => (
          <button
            key={p.id}
            onClick={() => setPersona(p.id)}
            title={p.blurb}
            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
              persona === p.id
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-muted"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[88%] rounded-lg px-3 py-2 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              <p className="whitespace-pre-wrap">{m.content}</p>
              {typeof m.applied === "number" && m.applied > 0 && (
                <p className="mt-1 text-[11px] opacity-70">
                  Applied {m.applied} operation{m.applied === 1 ? "" : "s"}
                </p>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <div className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
              <span className="inline-flex gap-1">
                <Dot /> <Dot delay="150ms" /> <Dot delay="300ms" />
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-border p-2">
        <div className="mb-2 flex flex-wrap gap-1">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => send(s)}
              disabled={busy}
              className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-foreground disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={2}
            placeholder="Describe what to build or change..."
            className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button
            onClick={() => send(input)}
            disabled={busy || !input.trim()}
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

function Dot({ delay = "0ms" }: { delay?: string }) {
  return (
    <span
      className="inline-block h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground"
      style={{ animationDelay: delay }}
    />
  );
}
