import { useEffect, useRef, useState } from "react";
import { ScrollText, UserPlus, UserMinus, ArrowRightLeft } from "lucide-react";
import { useAiNpc } from "@workspace/api-client-react";
import { usePuter } from "@/ai/PuterContext";
import { puterNpcChat } from "@/ai/fallback";
import { classifyAiError } from "@/ai/apiError";
import type { NpcPersona, NpcIntent } from "@/engine/npc/NpcRegistry";
import type { QuestDef } from "@/rpg/quests";

interface Turn {
  role: "user" | "assistant";
  content: string;
  intent?: NpcIntent | null;
}

const INTENT_LABEL: Record<string, string> = {
  give_quest: "Quest offered",
  trade_hint: "Trade hint",
  share_lore: "Lore shared",
  farewell: "Farewell",
};

const MAX_TURNS = 12; // cap the encounter so it stays bounded

export function NpcChat({
  npc,
  worldSummary,
  onClose,
  offeredQuest,
  onAcceptQuest,
  onTalk,
  isAlly,
  canRecruit,
  followers,
  onRecruit,
  onDismiss,
  canTrade,
  onTrade,
}: {
  npc: NpcPersona;
  worldSummary: () => string;
  onClose: () => void;
  /** A quest this NPC can offer right now (RPG mode), or null. */
  offeredQuest?: QuestDef | null;
  /** Accept the offered quest. */
  onAcceptQuest?: (id: string) => void;
  /** Fired once when this NPC is engaged (drives talk quest objectives). */
  onTalk?: (npcId: string) => void;
  /** True when this NPC is already a recruited companion. */
  isAlly?: boolean;
  /** True when there is a free follower slot to recruit into. */
  canRecruit?: boolean;
  /** Companion roster counts for the recruit affordance. */
  followers?: { count: number; cap: number };
  /** Recruit this NPC as a companion. */
  onRecruit?: () => void;
  /** Dismiss this companion. */
  onDismiss?: () => void;
  /** True when this NPC runs a shop the player can open. */
  canTrade?: boolean;
  /** Open this vendor's shop. */
  onTrade?: () => void;
}) {
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([
    { role: "assistant", content: npc.greeting },
  ]);
  const chat = useAiNpc();
  const puter = usePuter();
  const [fallbackBusy, setFallbackBusy] = useState(false);
  const pending = chat.isPending || fallbackBusy;
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset the scrollback whenever a different NPC is engaged.
  useEffect(() => {
    setTurns([{ role: "assistant", content: npc.greeting }]);
    setInput("");
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [npc.id, npc.greeting]);

  // Engaging an NPC counts as "talking" to them (drives talk quest objectives).
  useEffect(() => {
    onTalk?.(npc.id);
  }, [npc.id, onTalk]);

  useEffect(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: 9e9, behavior: "smooth" });
    });
  }, [turns, pending]);

  const playerTurns = turns.filter((t) => t.role === "user").length;
  const limitReached = playerTurns >= MAX_TURNS;

  // Server AI is genuinely unreachable — try the opt-in Puter browser backup.
  // Same contract as POST /api/ai/npc ({message, intent}) with client-side
  // intent clamping, so the reply is consumed exactly like a server one.
  const runBackup = async (
    prompt: string,
    history: { role: "user" | "assistant"; content: string }[],
  ) => {
    if (!puter.available) {
      setTurns((t) => [
        ...t,
        {
          role: "assistant",
          content: "(They seem distracted and don't respond. Try again.)",
        },
      ]);
      return;
    }
    let signedIn = puter.signedIn;
    if (!signedIn) signedIn = await puter.signIn();
    if (!signedIn) {
      setTurns((t) => [
        ...t,
        {
          role: "assistant",
          content:
            "(The main AI is unavailable. Sign in with Puter to use the free backup AI.)",
        },
      ]);
      return;
    }
    setFallbackBusy(true);
    try {
      const res = await puterNpcChat({
        prompt,
        npc: {
          name: npc.name,
          role: npc.role,
          personality: npc.personality,
          knowledge: npc.knowledge,
          allowedIntents: npc.allowedIntents,
        },
        worldSummary: worldSummary(),
        history,
      });
      setTurns((t) => [
        ...t,
        {
          role: "assistant",
          content: res.message,
          intent: (res.intent as NpcIntent | null) ?? null,
        },
      ]);
    } catch {
      setTurns((t) => [
        ...t,
        {
          role: "assistant",
          content: "(They seem distracted and don't respond. Try again.)",
        },
      ]);
    } finally {
      setFallbackBusy(false);
    }
  };

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || pending || limitReached) return;
    setInput("");
    const history = turns
      .slice(-8)
      .map((t) => ({ role: t.role, content: t.content }));
    setTurns((t) => [...t, { role: "user", content: prompt }]);

    try {
      const res = await chat.mutateAsync({
        data: {
          prompt,
          npc: {
            name: npc.name,
            role: npc.role,
            personality: npc.personality,
            knowledge: npc.knowledge,
            allowedIntents: npc.allowedIntents,
          },
          worldSummary: worldSummary(),
          history,
        },
      });
      setTurns((t) => [
        ...t,
        {
          role: "assistant",
          content: res.message || "...",
          intent: (res.intent as NpcIntent | null) ?? null,
        },
      ]);
    } catch (err) {
      const classified = classifyAiError(err);
      if (classified.kind === "unavailable") {
        // Genuine outage — the browser backup can keep the conversation going.
        await runBackup(prompt, history);
      } else {
        // Rate limit / invalid request: the backup would just bypass the
        // server's guards, so surface the friendly message instead.
        setTurns((t) => [
          ...t,
          { role: "assistant", content: `(${classified.message})` },
        ]);
      }
    }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <div className="pointer-events-auto flex h-[28rem] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-2xl backdrop-blur">
        {/* header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-primary">
              <SpeechIcon />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">{npc.name}</p>
              <p className="text-[11px] leading-tight text-muted-foreground">
                {npc.role}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canTrade && onTrade && (
              <button
                onClick={onTrade}
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/90 px-3 py-1.5 text-xs font-medium text-black hover:bg-amber-400"
              >
                <ArrowRightLeft size={13} /> Trade
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
            >
              Leave · Esc
            </button>
          </div>
        </div>

        {/* scrollback */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
          {turns.map((t, i) => (
            <div
              key={i}
              className={`flex ${t.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                  t.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground"
                }`}
              >
                <p className="whitespace-pre-wrap">{t.content}</p>
                {t.intent && INTENT_LABEL[t.intent] && (
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-background/40 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide">
                    <StarIcon />
                    {INTENT_LABEL[t.intent]}
                  </span>
                )}
              </div>
            </div>
          ))}
          {pending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-secondary px-3.5 py-2 text-sm text-muted-foreground">
                <span className="inline-flex gap-1">
                  <Dot /> <Dot delay="150ms" /> <Dot delay="300ms" />
                </span>
              </div>
            </div>
          )}
        </div>

        {/* quest offer */}
        {offeredQuest && (
          <div className="border-t border-border bg-primary/5 px-4 py-3">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-primary">
                <ScrollText size={16} />
              </span>
              <div className="flex-1">
                <p className="text-xs font-semibold">{offeredQuest.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  {offeredQuest.summary}
                </p>
              </div>
              <button
                onClick={() => onAcceptQuest?.(offeredQuest.id)}
                className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                Accept
              </button>
            </div>
          </div>
        )}

        {/* recruit / dismiss companion */}
        {(onRecruit || onDismiss) && (
          <div className="flex items-center justify-between gap-2 border-t border-border bg-secondary/30 px-4 py-2.5">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              {isAlly ? (
                <span className="font-medium text-primary">Travelling with you</span>
              ) : (
                <span>
                  Followers {followers ? `${followers.count}/${followers.cap}` : ""}
                </span>
              )}
            </div>
            {isAlly ? (
              <button
                onClick={onDismiss}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <UserMinus size={13} /> Dismiss
              </button>
            ) : (
              <button
                onClick={onRecruit}
                disabled={!canRecruit}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
              >
                <UserPlus size={13} />
                {canRecruit ? "Recruit" : "Party full"}
              </button>
            )}
          </div>
        )}

        {/* input */}
        <div className="border-t border-border p-3">
          {limitReached ? (
            <p className="py-1 text-center text-xs text-muted-foreground">
              {npc.name} has said their piece for now. Press Esc to step away.
            </p>
          ) : (
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder={`Say something to ${npc.name}...`}
                className="flex-1 rounded-full border border-input bg-background px-4 py-2 text-sm outline-none focus:border-primary"
              />
              <button
                onClick={() => send(input)}
                disabled={pending || !input.trim()}
                className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                Say
              </button>
            </div>
          )}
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

function SpeechIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.8 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" />
    </svg>
  );
}
