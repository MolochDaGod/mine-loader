import { ItemGlyph, hudIcon } from "./shared";
import {
  type EngineHudValues,
  type GameUiState,
  type HudPosition,
  type HudWidget,
} from "@/game-ui/types";
import { SURFACE_STYLE } from "@/game-ui/themes";

const POS_CLASS: Record<HudPosition, string> = {
  "top-left": "top-3 left-3 items-start",
  "top-center": "top-3 left-1/2 -translate-x-1/2 items-center",
  "top-right": "top-3 right-3 items-end",
  "bottom-left": "bottom-20 left-3 items-start",
  "bottom-center": "bottom-3 left-1/2 -translate-x-1/2 items-center",
  "bottom-right": "bottom-20 right-3 items-end",
};

const POSITIONS: HudPosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

function resolve(
  w: HudWidget,
  engine: EngineHudValues,
  state: GameUiState,
): { value: number; max: number } {
  if (w.bind) {
    if (w.bind.startsWith("resource:")) {
      const key = w.bind.slice("resource:".length);
      const r = state.resources.find((x) => x.key === key);
      if (r) return { value: r.value, max: r.max };
    } else {
      const v = (engine as unknown as Record<string, number>)[w.bind];
      if (typeof v === "number") {
        const fallback = w.bind === "ammo" ? 30 : 100;
        return { value: v, max: w.max > 0 ? w.max : fallback };
      }
    }
  }
  return { value: w.value, max: w.max };
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

function Widget({
  w,
  engine,
  state,
}: {
  w: HudWidget;
  engine: EngineHudValues;
  state: GameUiState;
}) {
  const { value, max } = resolve(w, engine, state);

  if (w.type === "hotbar") {
    return (
      <div
        className="flex gap-1 rounded-lg border border-white/10 bg-black/45 p-1.5 backdrop-blur-sm"
        style={SURFACE_STYLE}
      >
        {state.hotbar.map((id, i) => {
          const def = id ? state.items.find((it) => it.id === id) : undefined;
          return (
            <div
              key={i}
              className="relative flex h-10 w-10 items-center justify-center rounded border border-white/15 bg-white/5"
            >
              {def && (
                <div className="absolute inset-1">
                  <ItemGlyph def={def} size={22} />
                </div>
              )}
              <span className="absolute bottom-0 left-1 text-[9px] font-medium text-white/40">
                {i + 1}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  if (w.type === "bar") {
    const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
    const Icon = hudIcon(w.id) ?? hudIcon(w.bind);
    const isHealth = w.id === "health" || w.bind === "health";
    const low = isHealth && pct <= 25;
    return (
      <div
        className="w-48 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 backdrop-blur-sm"
        style={{
          ...SURFACE_STYLE,
          ...(low ? { boxShadow: `0 0 12px ${w.color}88` } : {}),
        }}
      >
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-white/85">
          {Icon && <Icon size={12} style={{ color: w.color }} />}
          <span className="flex-1">{w.label}</span>
          <span className="tabular-nums text-white/60">
            {Math.round(value)}
            {max > 0 ? ` / ${Math.round(max)}` : ""}
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-black/40 ring-1 ring-inset ring-white/10">
          <div
            className={`h-full rounded-full transition-all duration-300 ${low ? "animate-pulse" : ""}`}
            style={{
              width: `${pct}%`,
              background: `linear-gradient(180deg, ${w.color}, ${w.color}99)`,
              boxShadow: "inset 0 1px 0 #ffffff55",
            }}
          />
        </div>
      </div>
    );
  }

  if (w.type === "timer") {
    const Icon = hudIcon(w.id) ?? hudIcon("timer");
    return (
      <div
        className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 backdrop-blur-sm"
        style={SURFACE_STYLE}
      >
        {Icon && <Icon size={13} style={{ color: w.color }} />}
        <span className="text-[11px] font-medium text-white/60">{w.label}</span>
        <span
          className="font-mono text-base font-bold tabular-nums"
          style={{ color: w.color }}
        >
          {fmtTime(value)}
        </span>
      </div>
    );
  }

  if (w.type === "text") {
    return (
      <div
        className="rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-sm font-medium text-white/85 backdrop-blur-sm"
        style={SURFACE_STYLE}
      >
        {w.label}
      </div>
    );
  }

  // counter
  const Icon = hudIcon(w.id) ?? hudIcon(w.bind);
  return (
    <div
      className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 backdrop-blur-sm"
      style={SURFACE_STYLE}
    >
      {Icon && <Icon size={14} style={{ color: w.color }} />}
      <span className="text-[11px] font-medium uppercase tracking-wide text-white/55">
        {w.label}
      </span>
      <span
        className="text-lg font-bold tabular-nums leading-none"
        style={{ color: w.color }}
      >
        {Math.round(value)}
      </span>
    </div>
  );
}

export function HudLayer({
  state,
  engine,
  hideHotbar = false,
}: {
  state: GameUiState;
  engine: EngineHudValues;
  /** Suppress the bottom hotbar widget (the MMO bar replaces it in play). */
  hideHotbar?: boolean;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {POSITIONS.map((pos) => {
        const widgets = state.hud.filter(
          (w) => w.position === pos && !(hideHotbar && w.type === "hotbar"),
        );
        if (widgets.length === 0) return null;
        return (
          <div
            key={pos}
            className={`absolute flex flex-col gap-2 ${POS_CLASS[pos]}`}
          >
            {widgets.map((w) => (
              <Widget key={w.id} w={w} engine={engine} state={state} />
            ))}
          </div>
        );
      })}
    </div>
  );
}
