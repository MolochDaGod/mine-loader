import { useGame } from "@/hooks/useGame";
import { getNpc } from "@/lib/npcs";
import { GameIcon } from "@/components/GameIcon";
import type { CustomMissionDef } from "@/lib/customContent";
import {
  questFromMission,
  missionObjectiveLabel,
} from "@/lib/missions";
import { MmoButton, MmoTheme } from "@/components/mmo/MmoChrome";
import { MMO } from "@/lib/mmoUi";
import "@/components/mmo/mmo-ui.css";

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
      <MmoTheme>
        <div className="mmo-quest-card flex h-full flex-col items-center justify-center gap-2 text-center text-amber-100/70">
          <GameIcon name="mission-log" fallback="📜" size={48} />
          <p className="text-sm font-mono">No active quests.</p>
          <p className="text-xs font-mono opacity-70">
            Talk to the villagers and accept a quest to get started.
          </p>
        </div>
      </MmoTheme>
    );
  }

  return (
    <MmoTheme>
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
          <div key={q.id} className="mmo-quest-card">
            <div className="flex items-center gap-3">
              <span className="text-xl">
                {isMission ? "🎯" : (npc?.emoji ?? "❓")}
              </span>
              <div className="min-w-0 flex-1">
                <div
                  className={`truncate font-mono text-sm font-semibold text-amber-50 ${q.completed ? "text-amber-100/40 line-through" : ""}`}
                >
                  {q.title}
                </div>
                <div className="truncate font-mono text-xs text-amber-100/55">
                  {mission ? missionObjectiveLabel(mission) : npc?.name}
                </div>
              </div>
              {q.completed ? (
                <span className="flex shrink-0 items-center gap-1 font-mono text-xs font-bold text-emerald-300">
                  <img src={MMO.questCheck} alt="" className="h-4 w-4" />
                  Done
                </span>
              ) : isMission ? (
                goal != null && (
                  <span className="shrink-0 font-mono text-xs text-amber-100/60">
                    {progress}/{goal}
                  </span>
                )
              ) : (
                <MmoButton onClick={() => completeQuest(q.id)}>
                  Complete
                </MmoButton>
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
          <div className="pt-2 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200/50">
            Available missions
          </div>
          {available.map((m) => (
            <div key={m.id} className="mmo-quest-card flex items-center gap-3">
              <span className="text-xl">🗺️</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-sm font-semibold text-amber-50">
                  {m.title}
                </div>
                <div className="truncate font-mono text-xs text-amber-100/55">
                  {missionObjectiveLabel(m)}
                  {m.rewardXp > 0 ? ` · +${m.rewardXp} XP` : ""}
                </div>
              </div>
              <MmoButton onClick={() => acceptQuest(questFromMission(m))}>
                Accept
              </MmoButton>
            </div>
          ))}
        </>
      )}
    </div>
    </MmoTheme>
  );
}
