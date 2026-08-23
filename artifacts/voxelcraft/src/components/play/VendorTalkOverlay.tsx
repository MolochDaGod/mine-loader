/**
 * Play-mode vendor / friendly talk overlay.
 * Uses the same /npc/chat hook as NpcChat (Villagers tab) — not a second AI.
 */
import { useEffect, useRef, useState } from "react";
import { useChatWithNpc } from "@workspace/api-client-react";
import { useGame } from "@/hooks/useGame";
import { getNpc } from "@/lib/npcs";
import { getInnStaff } from "@/lib/innStaff";
import { Button } from "@/components/ui/button";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface VendorTalkTarget {
  id: string;
  label: string;
}

function resolveTalk(target: VendorTalkTarget) {
  const staff = getInnStaff(target.id);
  const def = getNpc(staff?.npcId ?? target.id);
  const name = def?.name ?? staff?.name ?? target.label;
  const role = def?.role ?? staff?.roleLabel ?? "Vendor";
  const emoji = def?.emoji ?? staff?.emoji ?? "💬";
  const greeting =
    def?.greeting ?? staff?.greeting ?? `Well met. I'm ${name}.`;
  const quests = def?.quests ?? staff?.quests ?? [];
  const personality = staff?.personality;
  return {
    npcId: staff?.npcId ?? def?.id ?? target.id,
    name,
    role,
    emoji,
    greeting,
    quests,
    persona:
      personality && staff
        ? {
            name: staff.name,
            role: staff.roleLabel,
            personality,
            greeting: staff.greeting,
          }
        : undefined,
  };
}

export function VendorTalkOverlay({
  target,
  onClose,
}: {
  target: VendorTalkTarget;
  onClose: () => void;
}) {
  const { acceptQuest } = useGame();
  const chat = useChatWithNpc();
  const npc = resolveTalk(target);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages([]);
    setDraft("");
  }, [target.id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, chat.isPending]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = () => {
    const text = draft.trim();
    if (!text || chat.isPending) return;
    const next: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setDraft("");
    chat.mutate(
      {
        data: {
          npcId: npc.npcId,
          messages: next,
          ...(npc.persona ? { persona: npc.persona } : {}),
        },
      },
      {
        onSuccess: (res) => {
          setMessages([
            ...next,
            { role: "assistant", content: res.reply },
          ]);
        },
        onError: () => {
          setMessages([
            ...next,
            {
              role: "assistant",
              content:
                "...(they glance at the door and don't catch what you said)",
            },
          ]);
        },
      },
    );
  };

  return (
    <div
      className="pointer-events-auto absolute bottom-24 left-1/2 z-40 w-[min(28rem,calc(100%-1.5rem))] -translate-x-1/2"
      data-testid="vendor-talk-overlay"
    >
      <div className="flex max-h-[42vh] flex-col gap-2 rounded-xl border border-amber-500/35 bg-card/95 p-3 shadow-2xl backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-amber-200">
              {npc.emoji} {npc.name}
            </div>
            <div className="truncate font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {npc.role}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="button-vendor-talk-close"
            className="rounded px-2 py-1 font-mono text-[10px] uppercase text-muted-foreground hover:text-foreground"
          >
            Close · Esc
          </button>
        </div>

        <div
          ref={scrollRef}
          className="min-h-[4.5rem] flex-1 space-y-2 overflow-y-auto rounded-md bg-black/25 p-2.5"
        >
          <div className="flex gap-2">
            <span className="text-lg">{npc.emoji}</span>
            <div className="max-w-[85%] rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm">
              {npc.greeting}
            </div>
          </div>
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] rounded-lg rounded-tr-none bg-primary px-3 py-2 text-sm text-primary-foreground">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex gap-2">
                <span className="text-lg">{npc.emoji}</span>
                <div className="max-w-[85%] whitespace-pre-wrap rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm">
                  {m.content}
                </div>
              </div>
            ),
          )}
          {chat.isPending && (
            <div className="font-mono text-[10px] text-muted-foreground">
              …
            </div>
          )}
        </div>

        {npc.quests.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {npc.quests.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() =>
                  acceptQuest({
                    id: `${npc.npcId}:${q}`,
                    npcId: npc.npcId,
                    title: q,
                    accepted: true,
                    completed: false,
                  })
                }
                className="rounded-full border border-accent/50 bg-accent/10 px-2.5 py-1 text-xs text-accent transition hover:bg-accent/20"
              >
                + {q}
              </button>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder={`Talk to ${npc.name.split(" ")[0]}...`}
            data-testid="input-vendor-talk"
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring"
          />
          <Button
            onClick={send}
            disabled={chat.isPending || !draft.trim()}
            data-testid="button-vendor-talk-send"
          >
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}
