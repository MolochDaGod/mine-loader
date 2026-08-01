import { Check, Circle, Skull } from "lucide-react";
import { hudIcon } from "./shared";
import { type ModeStatus } from "@/engine/modes/types";

// Boss-like resources get the dramatic full-width treatment at the very top
// instead of being crammed into the small resource row.
const BOSS_KEYS = new Set(["boss", "hero"]);

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

/**
 * Live overlay for the active game mode: a dramatic boss bar, the mode header
 * (with wave pips + timer + score), objectives with progress, and resource
 * bars. Renders only while a mode is playing; win/lose is handled by the
 * shared MenuOverlay.
 */
export function ModeHud({ status }: { status: ModeStatus }) {
  if (status.phase !== "playing") return null;

  const bossBars = status.resources.filter((r) => BOSS_KEYS.has(r.key));
  const bars = status.resources.filter((r) => !BOSS_KEYS.has(r.key));

  return (
    <div className="pointer-events-none absolute left-1/2 top-3 z-30 flex w-max max-w-[92%] -translate-x-1/2 flex-col items-center gap-2">
      {bossBars.map((b) => {
        const pct = b.max > 0 ? Math.max(0, Math.min(100, (b.value / b.max) * 100)) : 0;
        return (
          <div key={b.key} className="w-[min(70vw,520px)]">
            <div className="mb-1 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-white">
              <Skull size={13} style={{ color: b.color }} />
              <span>{b.label}</span>
            </div>
            <div
              className="h-3.5 overflow-hidden rounded-full border border-white/20 bg-black/60"
              style={{ boxShadow: `0 0 16px ${b.color}66` }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  background: `linear-gradient(180deg, ${b.color}, ${b.color}88)`,
                  boxShadow: "inset 0 1px 0 #ffffff66",
                }}
              />
            </div>
          </div>
        );
      })}

      <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-black/55 px-4 py-2 backdrop-blur-sm">
        <span className="text-sm font-semibold text-white">{status.modeLabel}</span>
        {status.totalWaves > 1 && (
          <span className="flex items-center gap-1">
            {Array.from({ length: Math.min(status.totalWaves, 12) }).map((_, i) => (
              <span
                key={i}
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: i < status.wave ? "#ffffff" : "#ffffff33" }}
              />
            ))}
            <span className="ml-1 text-xs font-medium text-white/70">
              Wave {status.wave}/{status.totalWaves}
            </span>
          </span>
        )}
        {status.timerMode !== "none" && (
          <span className="font-mono text-sm font-bold tabular-nums text-white">
            {formatTime(status.timer)}
          </span>
        )}
        <span className="text-xs font-medium text-white/70">
          Score {Math.round(status.score).toLocaleString()}
        </span>
      </div>

      {status.objectives.length > 0 && (
        <div className="flex w-full max-w-xs flex-col gap-1.5 rounded-lg border border-white/10 bg-black/45 px-3 py-2 backdrop-blur-sm">
          {status.objectives.map((o) => {
            const pct = o.goal > 0 ? Math.max(0, Math.min(100, (o.current / o.goal) * 100)) : 0;
            return (
              <div key={o.id} className="text-xs">
                <div className="flex items-center gap-2">
                  {o.done ? (
                    <Check size={13} className="text-emerald-400" />
                  ) : (
                    <Circle size={11} className="text-white/40" />
                  )}
                  <span
                    className={`flex-1 ${o.done ? "text-white/50 line-through" : "text-white/85"}`}
                  >
                    {o.label}
                  </span>
                  <span className="tabular-nums text-white/55">
                    {o.current}/{o.goal}
                  </span>
                </div>
                {o.goal > 1 && !o.done && (
                  <div className="ml-[21px] mt-1 h-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-emerald-400/70 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {bars.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {bars.map((r) => {
            const Icon = hudIcon(r.key);
            const pct = r.max > 0 ? Math.min(100, (r.value / r.max) * 100) : 0;
            return (
              <div
                key={r.key}
                className="rounded-md border border-white/10 bg-black/45 px-2.5 py-1.5 backdrop-blur-sm"
              >
                <div className="mb-1 flex items-center gap-1.5 text-[10px] text-white/70">
                  {Icon && <Icon size={11} style={{ color: r.color }} />}
                  <span className="flex-1">{r.label}</span>
                  <span className="tabular-nums">
                    {Math.round(r.value)}/{Math.round(r.max)}
                  </span>
                </div>
                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(180deg, ${r.color}, ${r.color}99)`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
