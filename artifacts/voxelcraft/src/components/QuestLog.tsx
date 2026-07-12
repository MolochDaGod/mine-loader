import { useGame } from "@/hooks/useGame";
import { getNpc } from "@/lib/npcs";
import { Button } from "@/components/ui/button";
import { GameIcon } from "@/components/GameIcon";
import type { CustomMissionDef } from "@/lib/customContent";
import {
  questFromMission,
  missionObjectiveLabel,
} from "@/lib/missions";

interface Props {
  /** Custom missions authored in the world's Creator panel. */
  missions?: CustomMissionDef[];
  /** Bump to re-render when the live scene (and its missions) change. */
  rev?: number;
}

export function QuestLog({ missions = [] }: Props) {
  const { quests, completeQuest, acceptQuest } = useGame();

  // Authored missions the player hasn't accepted yet.
  const available = missions.filter(
    (m) => !quests.some((q) => q.id === `mission_${m.id}`),
  );

  if (quests.length === 0 && available.length === 0) {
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
        const mission = q.missionId
          ? missions.find((m) => m.id === q.missionId)
          : undefined;
        const isMission = !!q.missionId;
        const goal = q.goal;
        const progress = Math.min(q.progress ?? 0, goal ?? Infinity);
        return (
          <div
            key={q.id}
            className="rounded-md border border-card-border bg-card/60 p-3"
          >
            <div className="flex items-center gap-3">
              <span className="text-xl">
                {isMission ? "🎯" : (npc?.emoji ?? "❓")}
              </span>
              <div className="min-w-0 flex-1">
                <div
                  className={`truncate text-sm font-semibold ${q.completed ? "text-muted-foreground line-through" : ""}`}
                >
                  {q.title}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {mission ? missionObjectiveLabel(mission) : npc?.name}
                </div>
              </div>
              {q.completed ? (
                <span className="shrink-0 rounded-full bg-primary/20 px-2 py-0.5 text-xs font-bold text-primary">
                  ✓ Done
                </span>
              ) : isMission ? (
                goal != null && (
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {progress}/{goal}
                  </span>
                )
              ) : (
                <Button size="sm" variant="secondary" onClick={() => completeQuest(q.id)}>
                  Complete
                </Button>
              )}
            </div>
            {/* Mission quests track progress automatically — show a bar. */}
            {isMission && !q.completed && goal != null && goal > 0 && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.min(100, (progress / goal) * 100)}%` }}
                />
              </div>
            )}
          </div>
        );
      })}

      {available.length > 0 && (
        <>
          <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Available missions
          </div>
          {available.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-3 rounded-md border border-dashed border-card-border bg-card/40 p-3"
            >
              <span className="text-xl">🗺️</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{m.title}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {missionObjectiveLabel(m)}
                  {m.rewardXp > 0 ? ` · +${m.rewardXp} XP` : ""}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => acceptQuest(questFromMission(m))}
              >
                Accept
              </Button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
