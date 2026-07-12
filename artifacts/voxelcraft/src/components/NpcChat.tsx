import { useEffect, useMemo, useRef, useState } from "react";
import {
  useChatWithNpc,
  useGenerateVillager,
} from "@workspace/api-client-react";
import { getNpc } from "@/lib/npcs";
import {
  MAX_VILLAGERS,
  VILLAGER_MODELS,
  groupRosterByVillage,
  isDefaultEntry,
  newVillagerId,
  resolveRoster,
  villageName,
  villagerColor,
  villagerModelLabel,
  type VillagerEntry,
} from "@/lib/villagers";
import { useGame } from "@/hooks/useGame";
import { Button } from "@/components/ui/button";

/* =====================================================
   VILLAGERS TAB — world-linked roster manager + AI chat.
   The roster lives on SceneDoc.villagers (null = classic default cast).
   Edits flow up through onChange → engine.applyVillagers → scene commit,
   so they persist with the save and relay to co-op / shared-world peers.
===================================================== */

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface NpcChatProps {
  /** The scene's villagers field (null = default cast applies). */
  villagers: VillagerEntry[] | null;
  /** Actual village count in the generated world (0 = unknown yet). */
  villageCount: number;
  /** Apply a roster edit (null = reset to the classic default cast). */
  onChange: (next: VillagerEntry[] | null) => void;
}

type View =
  | { kind: "roster" }
  | { kind: "chat"; id: string }
  | { kind: "edit"; id: string };

const EMPTY_FORM = {
  name: "",
  role: "",
  personality: "",
  greeting: "",
  emoji: "🙂",
  model: VILLAGER_MODELS[0] as string,
  homeVillage: 0,
};

export function NpcChat({ villagers, villageCount, onChange }: NpcChatProps) {
  const { acceptQuest } = useGame();
  const roster = useMemo(() => resolveRoster(villagers), [villagers]);
  const [view, setView] = useState<View>({ kind: "roster" });
  const [histories, setHistories] = useState<Record<string, ChatMessage[]>>({});
  const [draft, setDraft] = useState("");
  const [genDraft, setGenDraft] = useState("");
  const [genError, setGenError] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const scrollRef = useRef<HTMLDivElement>(null);
  const chat = useChatWithNpc();
  const gen = useGenerateVillager();

  const activeId = view.kind === "roster" ? null : view.id;
  const active = activeId ? roster.find((e) => e.id === activeId) : undefined;
  // an entry can vanish under us (remote roster edit) — fall back to roster.
  useEffect(() => {
    if (view.kind !== "roster" && !active) setView({ kind: "roster" });
  }, [view.kind, active]);

  const messages = active ? (histories[active.id] ?? []) : [];
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, chat.isPending]);

  const groups = useMemo(
    () => groupRosterByVillage(roster, villageCount),
    [roster, villageCount],
  );
  const villageChoices = Math.max(1, villageCount || 5);

  const update = (id: string, patch: Partial<VillagerEntry>) =>
    onChange(roster.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const remove = (id: string) => onChange(roster.filter((e) => e.id !== id));

  const startEdit = (e: VillagerEntry) => {
    setForm({
      name: e.name,
      role: e.role,
      personality: e.personality,
      greeting: e.greeting,
      emoji: e.emoji,
      model: e.model,
      homeVillage: e.homeVillage,
    });
    setView({ kind: "edit", id: e.id });
  };

  const saveEdit = () => {
    if (view.kind !== "edit" || !form.name.trim()) return;
    update(view.id, {
      name: form.name.trim(),
      role: form.role.trim() || "Villager",
      personality: form.personality,
      greeting: form.greeting,
      emoji: form.emoji || "🙂",
      model: form.model,
      homeVillage: form.homeVillage,
    });
    setView({ kind: "roster" });
  };

  const generate = () => {
    const description = genDraft.trim();
    if (!description || gen.isPending || roster.length >= MAX_VILLAGERS) return;
    setGenError(null);
    gen.mutate(
      {
        data: {
          description,
          existingNames: roster.map((e) => e.name).slice(0, 64),
          villageCount: villageChoices,
        },
      },
      {
        onSuccess: (res) => {
          const v = res.villager;
          onChange([
            ...roster,
            {
              id: newVillagerId(),
              name: v.name,
              role: v.role,
              personality: v.personality,
              greeting: v.greeting,
              emoji: v.emoji,
              model: VILLAGER_MODELS.includes(
                v.model as (typeof VILLAGER_MODELS)[number],
              )
                ? v.model
                : VILLAGER_MODELS[0],
              homeVillage: v.homeVillage,
              enabled: true,
            },
          ]);
          setGenDraft("");
        },
        onError: () =>
          setGenError("Generation failed — try again in a moment."),
      },
    );
  };

  const send = () => {
    const text = draft.trim();
    if (!text || chat.isPending || !active) return;
    const prior = histories[active.id] ?? [];
    const next: ChatMessage[] = [...prior, { role: "user", content: text }];
    setHistories((h) => ({ ...h, [active.id]: next }));
    setDraft("");
    chat.mutate(
      {
        data: {
          npcId: active.id,
          messages: next,
          // custom villagers carry their own persona; unmodified default cast
          // members use the server's richer built-in defs (with quest hooks).
          ...(isDefaultEntry(active)
            ? {}
            : {
                persona: {
                  name: active.name,
                  role: active.role,
                  personality:
                    active.personality ||
                    `You are ${active.name}, a ${active.role} living in a voxel world village.`,
                  greeting: active.greeting || undefined,
                },
              }),
        },
      },
      {
        onSuccess: (res) => {
          setHistories((h) => ({
            ...h,
            [active.id]: [...next, { role: "assistant", content: res.reply }],
          }));
        },
        onError: () => {
          setHistories((h) => ({
            ...h,
            [active.id]: [
              ...next,
              {
                role: "assistant",
                content:
                  "...(the villager seems distracted and doesn't respond)",
              },
            ],
          }));
        },
      },
    );
  };

  /* ---------- edit view ---------- */
  if (view.kind === "edit" && active) {
    return (
      <div className="flex h-full flex-col gap-2 overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-accent">
            Edit villager
          </h3>
          <button
            onClick={() => setView({ kind: "roster" })}
            data-testid="button-villager-edit-back"
            className="font-mono text-[10px] uppercase text-muted-foreground hover:text-accent"
          >
            ← Back
          </button>
        </div>
        <label className="text-xs text-muted-foreground">
          Name
          <input
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            maxLength={60}
            data-testid="input-villager-name"
            className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-muted-foreground">
            Role
            <input
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              maxLength={60}
              data-testid="input-villager-role"
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring"
            />
          </label>
          <label className="text-xs text-muted-foreground">
            Emoji
            <input
              value={form.emoji}
              onChange={(e) =>
                setForm((f) => ({ ...f, emoji: e.target.value }))
              }
              maxLength={8}
              data-testid="input-villager-emoji"
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-muted-foreground">
            Look
            <select
              value={form.model}
              onChange={(e) =>
                setForm((f) => ({ ...f, model: e.target.value }))
              }
              data-testid="select-villager-model"
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring"
            >
              {VILLAGER_MODELS.map((m) => (
                <option key={m} value={m}>
                  {villagerModelLabel(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Home village
            <select
              value={form.homeVillage}
              onChange={(e) =>
                setForm((f) => ({ ...f, homeVillage: Number(e.target.value) }))
              }
              data-testid="select-villager-home"
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring"
            >
              {Array.from({ length: villageChoices }, (_, i) => (
                <option key={i} value={i}>
                  {villageName(i)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="text-xs text-muted-foreground">
          Greeting
          <input
            value={form.greeting}
            onChange={(e) =>
              setForm((f) => ({ ...f, greeting: e.target.value }))
            }
            maxLength={200}
            data-testid="input-villager-greeting"
            className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Personality (how they talk in chat)
          <textarea
            value={form.personality}
            onChange={(e) =>
              setForm((f) => ({ ...f, personality: e.target.value }))
            }
            maxLength={500}
            rows={4}
            data-testid="input-villager-personality"
            className="mt-1 w-full resize-none rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring"
          />
        </label>
        <div className="flex gap-2">
          <Button
            onClick={saveEdit}
            disabled={!form.name.trim()}
            data-testid="button-villager-save"
          >
            Save
          </Button>
          <Button
            variant="secondary"
            onClick={() => setView({ kind: "roster" })}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  /* ---------- chat view ---------- */
  if (view.kind === "chat" && active) {
    const builtin = isDefaultEntry(active) ? getNpc(active.id) : undefined;
    return (
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-center gap-2 rounded-md border border-card-border bg-card/60 px-3 py-2">
          <button
            onClick={() => setView({ kind: "roster" })}
            data-testid="button-villager-chat-back"
            className="mr-1 font-mono text-[10px] uppercase text-muted-foreground hover:text-accent"
          >
            ←
          </button>
          <span className="text-2xl">{active.emoji}</span>
          <div className="min-w-0">
            <div
              className="truncate text-sm font-bold"
              style={{ color: villagerColor(active.model) }}
            >
              {active.name}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {active.role} · {villageName(active.homeVillage)}
            </div>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 space-y-2 overflow-y-auto rounded-md bg-black/20 p-3"
        >
          {(active.greeting || builtin?.greeting) && (
            <div className="flex gap-2">
              <span className="text-lg">{active.emoji}</span>
              <div className="max-w-[80%] rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm">
                {active.greeting || builtin?.greeting}
              </div>
            </div>
          )}
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[80%] rounded-lg rounded-tr-none bg-primary px-3 py-2 text-sm text-primary-foreground">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex gap-2">
                <span className="text-lg">{active.emoji}</span>
                <div className="max-w-[80%] whitespace-pre-wrap rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm">
                  {m.content}
                </div>
              </div>
            ),
          )}
          {chat.isPending && (
            <div className="flex gap-2">
              <span className="text-lg">{active.emoji}</span>
              <div className="rounded-lg rounded-tl-none bg-muted px-3 py-2 text-sm text-muted-foreground">
                <span className="inline-flex gap-1">
                  <span className="animate-bounce">·</span>
                  <span className="animate-bounce [animation-delay:0.15s]">
                    ·
                  </span>
                  <span className="animate-bounce [animation-delay:0.3s]">
                    ·
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>

        {builtin && builtin.quests.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {builtin.quests.map((q) => (
              <button
                key={q}
                onClick={() =>
                  acceptQuest({
                    id: `${builtin.id}:${q}`,
                    npcId: builtin.id,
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
            placeholder={`Talk to ${active.name.split(" ")[0]}...`}
            data-testid="input-villager-chat"
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring"
          />
          <Button
            onClick={send}
            disabled={chat.isPending || !draft.trim()}
            data-testid="button-villager-send"
          >
            Send
          </Button>
        </div>
      </div>
    );
  }

  /* ---------- roster view ---------- */
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-accent">
          Villagers · {roster.length}
        </h3>
        {villagers !== null && (
          <button
            onClick={() => onChange(null)}
            data-testid="button-villagers-reset"
            className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
          >
            ↺ Classic cast
          </button>
        )}
      </div>

      {/* AI generation */}
      <div className="rounded-md border border-card-border bg-card/60 p-2.5">
        <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          ✨ Describe a villager and AI will create them
        </div>
        <div className="flex gap-2">
          <input
            value={genDraft}
            onChange={(e) => setGenDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && generate()}
            maxLength={500}
            placeholder="e.g. a retired pirate who now bakes bread"
            data-testid="input-villager-generate"
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring"
          />
          <Button
            onClick={generate}
            disabled={
              gen.isPending ||
              !genDraft.trim() ||
              roster.length >= MAX_VILLAGERS
            }
            data-testid="button-villager-generate"
          >
            {gen.isPending ? "..." : "Generate"}
          </Button>
        </div>
        {genError && (
          <div className="mt-1.5 font-mono text-[10px] text-destructive">
            {genError}
          </div>
        )}
        {roster.length >= MAX_VILLAGERS && (
          <div className="mt-1.5 font-mono text-[10px] text-amber-400">
            Roster is full ({MAX_VILLAGERS} max).
          </div>
        )}
      </div>

      {/* roster grouped by village */}
      {roster.length === 0 && (
        <div className="rounded-md bg-black/20 p-4 text-center font-mono text-xs text-muted-foreground">
          No villagers in this world — generate one above, or restore the
          classic cast.
        </div>
      )}
      {[...groups.entries()].map(([vi, list]) => (
        <div key={vi}>
          <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            🏘️ {villageName(vi)}
          </div>
          <div className="space-y-1.5">
            {list.map((e) => (
              <div
                key={e.id}
                data-testid={`villager-row-${e.id}`}
                className={`flex items-center gap-2 rounded-lg border border-card-border bg-background/50 px-2.5 py-2 ${
                  e.enabled ? "" : "opacity-60"
                }`}
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border-2 border-black/40 text-lg"
                  style={{ background: villagerColor(e.model) }}
                >
                  {e.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div
                    className={`truncate text-sm font-bold ${
                      e.enabled ? "text-foreground" : "line-through"
                    }`}
                  >
                    {e.name}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {e.role}
                  </div>
                </div>
                <button
                  onClick={() => setView({ kind: "chat", id: e.id })}
                  title="Chat"
                  data-testid={`button-villager-chat-${e.id}`}
                  className="rounded-md px-1.5 py-1 text-sm transition hover:bg-accent/20"
                >
                  💬
                </button>
                <button
                  onClick={() => startEdit(e)}
                  title="Edit"
                  data-testid={`button-villager-edit-${e.id}`}
                  className="rounded-md px-1.5 py-1 text-sm transition hover:bg-accent/20"
                >
                  ✏️
                </button>
                <button
                  onClick={() => update(e.id, { enabled: !e.enabled })}
                  data-testid={`button-villager-toggle-${e.id}`}
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider transition ${
                    e.enabled
                      ? "bg-accent/20 text-accent"
                      : "bg-destructive/20 text-destructive"
                  }`}
                >
                  {e.enabled ? "On" : "Off"}
                </button>
                <button
                  onClick={() => remove(e.id)}
                  title="Remove"
                  data-testid={`button-villager-remove-${e.id}`}
                  className="rounded-md px-1.5 py-1 text-xs text-muted-foreground transition hover:bg-destructive/20 hover:text-destructive"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
