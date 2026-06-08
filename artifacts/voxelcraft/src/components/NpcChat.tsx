import { useEffect, useRef, useState } from "react";
import { useChatWithNpc } from "@workspace/api-client-react";
import { NPC_DEFS, getNpc } from "@/lib/npcs";
import { useGame } from "@/hooks/useGame";
import { Button } from "@/components/ui/button";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export function NpcChat() {
  const { acceptQuest } = useGame();
  const [activeId, setActiveId] = useState<string>(NPC_DEFS[0].id);
  const [histories, setHistories] = useState<Record<string, ChatMessage[]>>({});
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const chat = useChatWithNpc();

  const npc = getNpc(activeId)!;
  const messages = histories[activeId] ?? [];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, chat.isPending]);

  const send = () => {
    const text = draft.trim();
    if (!text || chat.isPending) return;
    const prior = histories[activeId] ?? [];
    const next: ChatMessage[] = [...prior, { role: "user", content: text }];
    setHistories((h) => ({ ...h, [activeId]: next }));
    setDraft("");
    chat.mutate(
      { data: { npcId: activeId, messages: next } },
      {
        onSuccess: (res) => {
          setHistories((h) => ({
            ...h,
            [activeId]: [...next, { role: "assistant", content: res.reply }],
          }));
        },
        onError: () => {
          setHistories((h) => ({
            ...h,
            [activeId]: [
              ...next,
              { role: "assistant", content: "...(the villager seems distracted and doesn't respond)" },
            ],
          }));
        },
      },
    );
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {NPC_DEFS.map((n) => (
          <button
            key={n.id}
            onClick={() => setActiveId(n.id)}
            title={n.name}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border-2 text-lg transition ${
              n.id === activeId
                ? "scale-105 border-accent"
                : "border-black/40 opacity-70 hover:opacity-100"
            }`}
            style={{ background: n.bg }}
          >
            {n.emoji}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 rounded-md border border-card-border bg-card/60 px-3 py-2">
        <span className="text-2xl">{npc.emoji}</span>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold" style={{ color: npc.color }}>
            {npc.name}
          </div>
          <div className="truncate text-xs text-muted-foreground">{npc.role}</div>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto rounded-md bg-black/20 p-3">
        <div className="flex gap-2">
          <span className="text-lg">{npc.emoji}</span>
          <div className="max-w-[80%] rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm">
            {npc.greeting}
          </div>
        </div>
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[80%] rounded-lg rounded-tr-none bg-primary px-3 py-2 text-sm text-primary-foreground">
                {m.content}
              </div>
            </div>
          ) : (
            <div key={i} className="flex gap-2">
              <span className="text-lg">{npc.emoji}</span>
              <div className="max-w-[80%] whitespace-pre-wrap rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm">
                {m.content}
              </div>
            </div>
          ),
        )}
        {chat.isPending && (
          <div className="flex gap-2">
            <span className="text-lg">{npc.emoji}</span>
            <div className="rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm text-muted-foreground">
              <span className="inline-flex gap-1">
                <span className="animate-bounce">·</span>
                <span className="animate-bounce [animation-delay:0.15s]">·</span>
                <span className="animate-bounce [animation-delay:0.3s]">·</span>
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {npc.quests.map((q) => (
          <button
            key={q}
            onClick={() =>
              acceptQuest({
                id: `${npc.id}:${q}`,
                npcId: npc.id,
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

      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder={`Talk to ${npc.name.split(" ")[0]}...`}
          className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring"
        />
        <Button onClick={send} disabled={chat.isPending || !draft.trim()}>
          Send
        </Button>
      </div>
    </div>
  );
}
