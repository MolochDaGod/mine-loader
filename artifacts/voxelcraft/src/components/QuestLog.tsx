import { useGame } from "@/hooks/useGame";
import { getNpc } from "@/lib/npcs";
import { Button } from "@/components/ui/button";
import { GameIcon } from "@/components/GameIcon";

export function QuestLog() {
  const { quests, completeQuest } = useGame();

  if (quests.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
        <GameIcon name="mission-log" fallback="📜" size={48} />
        <p className="text-sm">No active quests.</p>
        <p className="text-xs">Talk to the villagers and accept a quest to get started.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {quests.map((q) => {
        const npc = getNpc(q.npcId);
        return (
          <div
            key={q.id}
            className="flex items-center gap-3 rounded-md border border-card-border bg-card/60 p-3"
          >
            <span className="text-xl">{npc?.emoji ?? "❓"}</span>
            <div className="min-w-0 flex-1">
              <div
                className={`truncate text-sm font-semibold ${q.completed ? "text-muted-foreground line-through" : ""}`}
              >
                {q.title}
              </div>
              <div className="truncate text-xs text-muted-foreground">{npc?.name}</div>
            </div>
            {q.completed ? (
              <span className="shrink-0 rounded-full bg-primary/20 px-2 py-0.5 text-xs font-bold text-primary">
                ✓ Done
              </span>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => completeQuest(q.id)}>
                Complete
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
