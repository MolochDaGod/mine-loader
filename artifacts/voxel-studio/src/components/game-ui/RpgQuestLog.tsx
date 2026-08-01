import { ScrollText, Check, Circle, Star, Swords } from "lucide-react";
import type { QuestView, RpgLogEntry } from "@/rpg/useRpg";

// ---------------------------------------------------------------------------
// RpgQuestLog — read-only HUD overlay listing active/complete quests, the XP
// bar + level, and a short event log. Pure presentation fed by useRpg; lucide
// icons only (no emojis). Renders in the top-left of the play viewport.
// ---------------------------------------------------------------------------

export function RpgQuestLog({
  quests,
  level,
  xp,
  xpForNext,
  log,
}: {
  quests: QuestView[];
  level: number;
  xp: number;
  xpForNext: number;
  log: RpgLogEntry[];
}) {
  const active = quests.filter((q) => q.status === "active");
  const done = quests.filter((q) => q.status === "complete");
  const xpPct = Math.max(0, Math.min(100, (xp / Math.max(1, xpForNext)) * 100));

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-30 w-64 space-y-2 text-sm">
      <div className="rounded-xl border border-border bg-card/85 p-3 shadow-lg backdrop-blur">
        <div className="mb-2 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/20 text-primary">
            <Star size={15} />
          </span>
          <div className="flex-1">
            <p className="text-xs font-semibold leading-tight">Level {level}</p>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {xp}/{xpForNext}
          </span>
        </div>

        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <ScrollText size={13} /> Quests
        </div>

        {active.length === 0 && done.length === 0 && (
          <p className="text-xs text-muted-foreground">Talk to the townsfolk to take a quest.</p>
        )}

        <ul className="space-y-1.5">
          {active.map((q) => (
            <li key={q.def.id} className="rounded-lg bg-secondary/60 px-2 py-1.5">
              <div className="flex items-center gap-1.5">
                <Swords size={13} className="text-primary" />
                <span className="flex-1 text-xs font-medium">{q.def.title}</span>
                {q.def.objective.count > 1 && (
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {q.progress}/{q.def.objective.count}
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1 pl-[18px] text-[11px] text-muted-foreground">
                <Circle size={8} /> {q.def.objective.label}
              </p>
            </li>
          ))}
          {done.map((q) => (
            <li key={q.def.id} className="flex items-center gap-1.5 px-2 py-1 text-xs text-muted-foreground">
              <Check size={13} className="text-emerald-400" />
              <span className="line-through">{q.def.title}</span>
            </li>
          ))}
        </ul>
      </div>

      {log.length > 0 && (
        <div className="rounded-xl border border-border bg-card/70 p-2 shadow-lg backdrop-blur">
          <ul className="space-y-0.5">
            {log.slice(0, 4).map((e) => (
              <li key={e.id} className="text-[11px] leading-snug text-muted-foreground">
                {e.text}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
