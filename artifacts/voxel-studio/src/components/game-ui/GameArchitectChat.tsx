import { useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { useAiGameUi } from "@workspace/api-client-react";
import { type GameUiOp } from "@/game-ui/operations";
import { type Genre } from "@/game-ui/types";
import { usePuter } from "@/ai/PuterContext";
import { PuterAccountBar } from "@/ai/PuterAccountBar";
import { puterGameArchitect } from "@/ai/fallback";
import { classifyAiError } from "@/ai/apiError";
import { useChatHistory } from "@/ai/useChatHistory";

const SUGGESTIONS = [
  "Turn this into an RPG with health, mana and XP bars",
  "Design a sci-fi FPS HUD with ammo and a kill counter",
  "Add a survival hunger and thirst system",
  "Create a legendary flaming sword and equip it",
  "Build a pause menu and a settings screen",
];

// One-tap "look" chips that switch the visual theme/skin via the AI.
const LOOK_CHIPS = [
  "Give it a neon cyberpunk look",
  "Make it an ornate fantasy RPG look",
  "Switch to a hardline tactical FPS look",
  "Use a clean modern studio look",
];

export function GameArchitectChat({
  genre,
  uiSummary,
  onOps,
}: {
  genre: Genre;
  uiSummary: () => string;
  onOps: (ops: GameUiOp[]) => number;
}) {
  const [input, setInput] = useState("");
  const [messages, setMessages, clearMessages] = useChatHistory(
    "voxelforge.aichat.gameui.v1",
    [
      {
        role: "assistant",
        content:
          "I'm your Game UX Architect. Describe the genre, HUD, menus, items or gear you want and I'll build the interface live. Try a suggestion below.",
      },
    ],
  );
  const chat = useAiGameUi();
  const puter = usePuter();
  const [fallbackBusy, setFallbackBusy] = useState(false);
  const busy = chat.isPending || fallbackBusy;
  const scrollRef = useRef<HTMLDivElement>(null);

  const pushAssistant = (content: string, applied?: number) =>
    setMessages((m) => [...m, { role: "assistant", content, applied }]);

  type Turn = { role: "user" | "assistant"; content: string };

  // Server primary is unavailable — try the free Puter backup (logged-in users).
  const runBackup = async (prompt: string, history: Turn[]) => {
    if (!puter.available) {
      pushAssistant(
        puter.enabled
          ? "The architect couldn't be reached and the backup AI isn't loaded. Please try again in a moment."
          : "The architect couldn't be reached. Tip: enable the free backup AI (top of this panel) to keep designing when the main AI is down.",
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
      const fb = await puterGameArchitect({
        prompt,
        genre,
        uiSummary: uiSummary(),
        history,
      });
      const ops = fb.ops as unknown as GameUiOp[];
      const applied = ops.length ? onOps(ops) : 0;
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
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, { role: "user", content: prompt }]);

    try {
      const res = await chat.mutateAsync({
        data: { prompt, genre, uiSummary: uiSummary(), history },
      });
      const ops = (res.ops ?? []) as GameUiOp[];
      const applied = ops.length ? onOps(ops) : 0;
      pushAssistant(res.message || "Done.", applied);
    } catch (err) {
      console.error("[GameArchitect] main AI request failed", err);
      const classified = classifyAiError(err);
      if (classified.kind === "unavailable") {
        await runBackup(prompt, history);
      } else {
        // Rate limit / invalid request: surface the friendly message instead
        // of bypassing the server's guards via the backup.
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
        <span className="text-sm font-semibold tracking-tight">Game UX Architect</span>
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
                  Applied {m.applied} change{m.applied === 1 ? "" : "s"}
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
        <div className="mb-1.5 flex flex-wrap gap-1">
          {LOOK_CHIPS.map((s) => (
            <button
              key={s}
              onClick={() => send(s)}
              disabled={busy}
              className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] text-foreground transition-colors hover:border-primary hover:bg-primary/20 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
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
            placeholder="Describe the UI, HUD, menus or gear..."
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
