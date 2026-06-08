import { useGame } from "@/hooks/useGame";
import { Crosshair } from "@/components/Crosshair";
import {
  CROSSHAIR_COLORS,
  CROSSHAIR_HEX,
  CROSSHAIR_STYLES,
  type CrosshairColor,
} from "@/lib/crosshairs";

/** Lets the player pick their Play-mode crosshair shape + color with a live
 *  preview; the choice persists with the game save. Shape is the default/melee
 *  reticle — Play mode still swaps to a precise reticle while aiming (ADS) and
 *  to red when an enemy is inside the swing arc. */
export function CrosshairPicker() {
  const { crosshair, setCrosshair } = useGame();

  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-accent">
        Crosshair
      </h3>

      {/* live preview */}
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center rounded-sm border-2 border-black/50 bg-black/60">
          <Crosshair style={crosshair.style} color={crosshair.color as CrosshairColor} size={44} />
        </div>
        <p className="font-mono text-[10px] leading-relaxed text-muted-foreground">
          Your reticle in Play mode. It turns red when an enemy is in your swing
          arc and switches to a precise dot while aiming (RMB).
        </p>
      </div>

      {/* shape */}
      <div>
        <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Shape
        </p>
        <div className="flex flex-wrap gap-1">
          {CROSSHAIR_STYLES.map((s) => (
            <button
              key={s.id}
              title={s.label}
              onClick={() => setCrosshair({ ...crosshair, style: s.id })}
              className={`flex h-11 w-11 items-center justify-center rounded-sm border-2 bg-black/50 transition hover:border-accent/70 ${
                crosshair.style === s.id ? "border-accent ring-1 ring-accent" : "border-black/50"
              }`}
            >
              <Crosshair style={s.id} color={crosshair.color as CrosshairColor} size={28} />
            </button>
          ))}
        </div>
      </div>

      {/* color */}
      <div>
        <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Color
        </p>
        <div className="flex flex-wrap gap-1.5">
          {CROSSHAIR_COLORS.map((c) => (
            <button
              key={c}
              title={c}
              onClick={() => setCrosshair({ ...crosshair, color: c })}
              className={`h-7 w-7 rounded-full border-2 transition ${
                crosshair.color === c
                  ? "border-accent ring-2 ring-accent"
                  : "border-black/60 hover:border-white/60"
              }`}
              style={{ background: CROSSHAIR_HEX[c] }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
