import { useGame } from "@/hooks/useGame";

function Hearts({ value, max }: { value: number; max: number }) {
  const hearts = Math.ceil(max / 2);
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: hearts }).map((_, i) => {
        const filled = value - i * 2;
        const icon = filled >= 2 ? "❤️" : filled === 1 ? "💔" : "🖤";
        return (
          <span key={i} className="text-sm leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]">
            {icon}
          </span>
        );
      })}
    </div>
  );
}

function Drumsticks({ value, max }: { value: number; max: number }) {
  const slots = Math.ceil(max / 2);
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: slots }).map((_, i) => {
        const filled = value - i * 2;
        const op = filled >= 2 ? "opacity-100" : filled === 1 ? "opacity-70" : "opacity-25";
        return (
          <span key={i} className={`text-sm leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)] ${op}`}>
            🍗
          </span>
        );
      })}
    </div>
  );
}

export function HUD() {
  const { player } = useGame();
  const xpPct = Math.min(100, Math.round((player.xp / player.xpToNext) * 100));

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 px-4 pb-4">
      <div className="flex w-full max-w-xl items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Hearts value={player.health} max={player.maxHealth} />
          <div className="font-mono text-xs font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            {player.name}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Drumsticks value={player.hunger} max={player.maxHunger} />
          <div className="font-mono text-xs font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            ({player.pos.x}, {player.pos.y}, {player.pos.z})
          </div>
        </div>
      </div>

      <div className="relative h-3.5 w-full max-w-xl overflow-hidden rounded-sm border-2 border-black/60 bg-black/50">
        <div
          className="h-full bg-gradient-to-r from-chart-1 to-primary transition-all duration-500"
          style={{ width: `${xpPct}%` }}
        />
        <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5">
          <span className="rounded bg-chart-1 px-1.5 text-[10px] font-black text-black shadow">
            {player.level}
          </span>
          <span className="font-mono text-[10px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            {player.xp} / {player.xpToNext} XP
          </span>
        </div>
      </div>
    </div>
  );
}
