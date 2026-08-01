import { useEffect, useState } from "react";
import { Bomb, Sparkles } from "lucide-react";
import type { EngineState } from "@/engine/Engine";

// ---------------------------------------------------------------------------
// ShooterHud — the Destiny-style ability cluster: a grenade tile (T) with a
// radial cooldown sweep, a super diamond (Y) that fills with energy and pulses
// when ready, both tinted by the equipped weapon's element. Plus a fusion
// charge bar under the crosshair while the trigger is held on a semi-auto
// weapon. Purely presentational — all gameplay lives in the engine.
// ---------------------------------------------------------------------------

/** rAF-driven clock that ticks only while the grenade is cooling down. */
function useGrenadeNow(readyAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (readyAt <= Date.now()) return;
    let raf = 0;
    const tick = () => {
      setNow(Date.now());
      if (readyAt > Date.now()) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [readyAt]);
  return now;
}

export function ShooterHud({ shooter }: { shooter: EngineState["shooter"] }) {
  const now = useGrenadeNow(shooter.grenadeReadyAt);
  const coolLeft = Math.max(0, shooter.grenadeReadyAt - now);
  const coolFrac = Math.min(1, coolLeft / Math.max(1, shooter.grenadeCooldownMs));
  const superFrac = Math.min(1, shooter.super / shooter.superMax);
  const superReady = shooter.super >= shooter.superMax;
  const c = shooter.elementCss;

  return (
    <>
      {/* -------- ability cluster (bottom-left, Destiny-style) -------- */}
      <div className="pointer-events-none absolute bottom-24 left-4 z-20 flex select-none items-end gap-2">
        {/* super diamond */}
        <div className="relative h-12 w-12" title="Super (Y)">
          <div
            className={`absolute inset-1 rotate-45 rounded-[6px] border ${superReady ? "animate-pulse" : ""}`}
            style={{
              borderColor: superReady ? c : "rgba(255,255,255,0.25)",
              background: "rgba(0,0,0,0.55)",
              boxShadow: superReady ? `0 0 14px ${c}` : "none",
              overflow: "hidden",
            }}
          >
            {/* energy fill rises bottom-up inside the diamond */}
            <div
              className="absolute inset-x-0 bottom-0 transition-[height] duration-300"
              style={{ height: `${superFrac * 100}%`, background: c, opacity: superReady ? 0.95 : 0.6 }}
            />
          </div>
          <Sparkles
            size={16}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            color={superReady ? "#0b0b12" : "rgba(255,255,255,0.85)"}
          />
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/70 px-1 text-[9px] font-semibold tracking-wide text-white/80">
            Y
          </span>
        </div>

        {/* grenade tile */}
        <div className="relative h-10 w-10" title="Grenade (T)">
          <div
            className="absolute inset-0 rounded-md border"
            style={{
              borderColor: coolFrac > 0 ? "rgba(255,255,255,0.2)" : c,
              background: "rgba(0,0,0,0.55)",
              boxShadow: coolFrac > 0 ? "none" : `0 0 10px ${c}66`,
            }}
          />
          <Bomb
            size={16}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            color={coolFrac > 0 ? "rgba(255,255,255,0.4)" : c}
          />
          {coolFrac > 0 && (
            <div
              className="absolute inset-0 rounded-md"
              style={{
                background: `conic-gradient(rgba(0,0,0,0.78) ${coolFrac * 360}deg, transparent 0deg)`,
              }}
            />
          )}
          {coolFrac > 0 && (
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] font-bold tabular-nums text-white">
              {Math.ceil(coolLeft / 1000)}
            </span>
          )}
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/70 px-1 text-[9px] font-semibold tracking-wide text-white/80">
            T
          </span>
        </div>

        {/* element tag */}
        <span
          className="mb-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest"
          style={{ color: c, background: "rgba(0,0,0,0.45)", border: `1px solid ${c}55` }}
        >
          {shooter.element}
        </span>
      </div>

      {/* -------- fusion charge bar (under the crosshair) -------- */}
      {shooter.charge > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 mt-8 w-28 -translate-x-1/2 select-none">
          <div className="h-1.5 overflow-hidden rounded-full border border-white/20 bg-black/60">
            <div
              className="h-full"
              style={{
                width: `${Math.round(shooter.charge * 100)}%`,
                background: c,
                boxShadow: shooter.charge >= 1 ? `0 0 8px ${c}` : "none",
              }}
            />
          </div>
          <p
            className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-widest"
            style={{ color: shooter.charge >= 1 ? c : "rgba(255,255,255,0.6)" }}
          >
            {shooter.charge >= 1 ? "Charged" : "Charging"}
          </p>
        </div>
      )}
    </>
  );
}
