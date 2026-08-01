import { type GameUiState } from "@/game-ui/types";
import {
  CROSSHAIR_COLORS,
  CROSSHAIR_COUNT,
  clampColorIndex,
  clampStyleIndex,
  crosshairCss,
} from "@/game-ui/crosshairs";
import { CrosshairView } from "./CrosshairView";

const CROSSHAIR_IDS = new Set([
  "crosshair",
  "crosshair_style",
  "crosshair_color",
  "crosshair_size",
  "crosshair_opacity",
]);

export function SettingsPanel({
  state,
  setSetting,
}: {
  state: GameUiState;
  setSetting: (id: string, value: number) => void;
}) {
  const get = (id: string, fallback: number) =>
    state.settings.find((s) => s.id === id)?.value ?? fallback;
  const hasCrosshair = state.settings.some((s) => CROSSHAIR_IDS.has(s.id));
  const generic = state.settings.filter((s) => !CROSSHAIR_IDS.has(s.id));

  return (
    <div className="w-full">
      <h3 className="mb-3 text-sm font-semibold text-foreground">Settings</h3>
      {state.settings.length === 0 ? (
        <div className="text-[11px] text-muted-foreground">
          No settings defined. Ask the architect to add some.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {generic.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3">
              <label className="text-sm text-foreground">{s.label}</label>
              {s.type === "toggle" && (
                <button
                  type="button"
                  onClick={() => setSetting(s.id, s.value > 0 ? 0 : 1)}
                  className={`relative h-5 w-9 rounded-full transition-colors ${
                    s.value > 0 ? "bg-primary" : "bg-muted"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                      s.value > 0 ? "left-[18px]" : "left-0.5"
                    }`}
                  />
                </button>
              )}
              {s.type === "slider" && (
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={s.value}
                    onChange={(e) => setSetting(s.id, Number(e.target.value))}
                    className="w-28 accent-primary"
                  />
                  <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">
                    {s.value}
                  </span>
                </div>
              )}
              {s.type === "select" && (
                <select
                  value={s.value}
                  onChange={(e) => setSetting(s.id, Number(e.target.value))}
                  className="rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground"
                >
                  {s.options.map((opt, i) => (
                    <option key={i} value={i}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}

          {hasCrosshair && (
            <CrosshairSection
              show={get("crosshair", 1) > 0}
              style={clampStyleIndex(get("crosshair_style", 0))}
              color={clampColorIndex(get("crosshair_color", 0))}
              size={get("crosshair_size", 24)}
              opacity={get("crosshair_opacity", 100)}
              setSetting={setSetting}
            />
          )}
        </div>
      )}
    </div>
  );
}

function CrosshairSection({
  show,
  style,
  color,
  size,
  opacity,
  setSetting,
}: {
  show: boolean;
  style: number;
  color: number;
  size: number;
  opacity: number;
  setSetting: (id: string, value: number) => void;
}) {
  return (
    <div className="mt-1 border-t border-border pt-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h4 className="text-sm font-semibold text-foreground">Crosshair</h4>
        <button
          type="button"
          onClick={() => setSetting("crosshair", show ? 0 : 1)}
          className={`relative h-5 w-9 rounded-full transition-colors ${
            show ? "bg-primary" : "bg-muted"
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
              show ? "left-[18px]" : "left-0.5"
            }`}
          />
        </button>
      </div>

      {show && (
        <>
          {/* live preview */}
          <div className="mb-3 flex h-20 items-center justify-center rounded-md border border-border bg-[radial-gradient(circle,#2a2f3a_0%,#15181f_100%)]">
            <CrosshairView
              config={{ show: true, style, color, size, opacity: opacity / 100 }}
              centered={false}
            />
          </div>

          {/* color swatches */}
          <div className="mb-3">
            <div className="mb-1.5 text-[11px] text-muted-foreground">Color</div>
            <div className="flex flex-wrap gap-1.5">
              {CROSSHAIR_COLORS.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  onClick={() => setSetting("crosshair_color", i)}
                  style={{ backgroundColor: c.hex }}
                  className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${
                    i === color
                      ? "border-primary ring-2 ring-primary/40"
                      : "border-border"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* style grid */}
          <div className="mb-3">
            <div className="mb-1.5 text-[11px] text-muted-foreground">Style</div>
            <div className="grid max-h-40 grid-cols-8 gap-1 overflow-y-auto rounded-md border border-border bg-card/40 p-1.5">
              {Array.from({ length: CROSSHAIR_COUNT }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSetting("crosshair_style", i)}
                  className={`flex aspect-square items-center justify-center rounded transition-colors ${
                    i === style
                      ? "bg-primary/25 ring-1 ring-primary"
                      : "bg-background/40 hover:bg-muted"
                  }`}
                >
                  <div style={crosshairCss(i, color, 18)} />
                </button>
              ))}
            </div>
          </div>

          {/* size + opacity */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <label className="text-sm text-foreground">Size</label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={12}
                  max={48}
                  value={size}
                  onChange={(e) =>
                    setSetting("crosshair_size", Number(e.target.value))
                  }
                  className="w-28 accent-primary"
                />
                <span className="w-7 text-right text-xs tabular-nums text-muted-foreground">
                  {size}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <label className="text-sm text-foreground">Opacity</label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={30}
                  max={100}
                  value={opacity}
                  onChange={(e) =>
                    setSetting("crosshair_opacity", Number(e.target.value))
                  }
                  className="w-28 accent-primary"
                />
                <span className="w-7 text-right text-xs tabular-nums text-muted-foreground">
                  {opacity}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
