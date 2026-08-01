import { useEffect, useRef, useState } from "react";
import { Crosshair, Pickaxe, RotateCw } from "lucide-react";
import type { EngineState } from "@/engine/Engine";
import { CrosshairView, type CrosshairConfig } from "./CrosshairView";

// ---------------------------------------------------------------------------
// FpsHud — the first-person shooter overlay drawn on top of the viewport while
// in play mode: a dynamic spread crosshair, a hitmarker pulse, the active-
// weapon + ammo panel, and a weapon switcher. Purely presentational; it reads
// the engine state snapshot and calls back into the engine for reload / switch.
// ---------------------------------------------------------------------------

interface FpsHudProps {
  state: EngineState;
  accent: string;
  crosshair: CrosshairConfig;
  onReload: () => void;
  onSelectWeapon: (idx: number) => void;
}

export function FpsHud({
  state,
  accent,
  crosshair,
  onReload,
  onSelectWeapon,
}: FpsHudProps) {
  const { weapon, arsenal, spread, hitTick, target, stance } = state;

  // Hitmarker: flash briefly whenever a shot connects (hitTick increments).
  const [hitFlash, setHitFlash] = useState(false);
  const lastTick = useRef(hitTick);
  useEffect(() => {
    if (hitTick === lastTick.current) return;
    lastTick.current = hitTick;
    setHitFlash(true);
    const t = setTimeout(() => setHitFlash(false), 140);
    return () => clearTimeout(t);
  }, [hitTick]);

  const reloadFrac =
    weapon.magSize > 0 ? Math.max(0, Math.min(1, weapon.mag / weapon.magSize)) : 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* ---- center crosshair + hitmarker ---- */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        {crosshair.show &&
          (weapon.aiming ? (
            // ADS: a single precise dot.
            <div
              className="h-1 w-1 rounded-full"
              style={{ backgroundColor: accent, boxShadow: "0 0 2px rgba(0,0,0,0.9)" }}
            />
          ) : (
            // The selected sprite crosshair, blooming with bullet spread.
            <CrosshairView config={crosshair} spread={spread} centered={false} />
          ))}
        {hitFlash && (
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <Crosshair className="h-6 w-6" style={{ color: "#ff5a3c" }} strokeWidth={3} />
          </div>
        )}
      </div>

      {/* ---- weapon + ammo panel (bottom-right, above the MMO bar) ---- */}
      <div className="absolute bottom-28 right-3 flex flex-col items-end gap-1.5">
        {stance === "harvest" && (
          <div
            className="flex items-center gap-1.5 rounded-md border border-border bg-card/85 px-2.5 py-1 text-[11px] uppercase tracking-wide backdrop-blur"
            style={{ color: accent }}
          >
            <Pickaxe className="h-3.5 w-3.5" />
            <span>Harvest — click to mine · Q for combat</span>
          </div>
        )}
        <div className="rounded-lg border border-border bg-card/85 px-3 py-2 text-right backdrop-blur">
          <div className="flex items-center justify-end gap-2">
            <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {weapon.name}
            </span>
            {weapon.automatic && (
              <span
                className="rounded px-1 text-[9px] font-bold uppercase"
                style={{ backgroundColor: accent, color: "#0b0b0b" }}
              >
                Auto
              </span>
            )}
          </div>
          {weapon.reloading ? (
            <div className="mt-0.5 flex items-center justify-end gap-1 text-sm font-bold text-muted-foreground">
              <RotateCw className="h-3.5 w-3.5 animate-spin" />
              Reloading…
            </div>
          ) : (
            <div className="mt-0.5 font-mono text-2xl font-bold leading-none">
              <span style={{ color: weapon.mag === 0 ? "#e5484d" : "#ffffff" }}>
                {weapon.mag}
              </span>
              <span className="text-sm text-muted-foreground"> / {weapon.reserve}</span>
            </div>
          )}
          {/* magazine bar */}
          <div className="mt-1.5 h-1 w-28 overflow-hidden rounded-full bg-black/40">
            <div
              className="h-full rounded-full transition-[width] duration-150"
              style={{
                width: `${reloadFrac * 100}%`,
                backgroundColor: weapon.mag === 0 ? "#e5484d" : accent,
              }}
            />
          </div>
        </div>
      </div>

      {/* ---- focus / lock-on target plate (top-center) ---- */}
      {target && (
        <div className="absolute left-1/2 top-16 w-56 -translate-x-1/2">
          <div
            className="rounded-lg border bg-card/85 px-3 py-1.5 backdrop-blur"
            style={{ borderColor: target.hard ? "#ff5544" : "var(--border)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="truncate text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: target.hard ? "#ff8a76" : "#ffffff" }}
              >
                {target.name}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                {Math.round(target.dist)}m
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/50">
              <div
                className="h-full rounded-full transition-[width] duration-150"
                style={{
                  width: `${Math.round(target.hp01 * 100)}%`,
                  backgroundColor:
                    target.hp01 > 0.5 ? "#46a758" : target.hp01 > 0.25 ? "#ffb224" : "#e5484d",
                }}
              />
            </div>
            <div className="mt-0.5 text-center text-[9px] text-muted-foreground">
              {target.hard ? "Locked — F to release" : "F to lock on"}
            </div>
          </div>
        </div>
      )}

      {/* ---- weapon switcher (bottom-center, windowed around the active slot
              so a 30+ item arsenal doesn't overflow the screen) ---- */}
      {arsenal.length > 0 &&
        (() => {
          const WINDOW = 7;
          const half = Math.floor(WINDOW / 2);
          const start = Math.max(
            0,
            Math.min(weapon.index - half, arsenal.length - WINDOW),
          );
          const end = Math.min(arsenal.length, start + WINDOW);
          const visible = arsenal.slice(start, end);
          return (
            <div className="pointer-events-auto absolute bottom-28 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
              {start > 0 && (
                <button
                  onClick={() => onSelectWeapon(weapon.index - 1)}
                  className="rounded-md border border-border bg-card/70 px-1.5 py-2 text-[10px] text-muted-foreground backdrop-blur"
                  aria-label="Previous weapons"
                >
                  ‹{start}
                </button>
              )}
              {visible.map((w, vi) => {
                const i = start + vi;
                const active = i === weapon.index;
                return (
                  <button
                    key={`${i}-${w.name}`}
                    onClick={() => onSelectWeapon(i)}
                    className="flex min-w-[3.5rem] flex-col items-center rounded-md border px-2 py-1 text-center backdrop-blur transition-colors"
                    style={{
                      borderColor: active ? accent : "var(--border)",
                      backgroundColor: active ? `${accent}22` : "rgba(20,20,20,0.7)",
                    }}
                  >
                    <span className="flex items-center gap-1 text-[10px] font-semibold">
                      {w.name}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {w.mag}/{w.reserve}
                    </span>
                  </button>
                );
              })}
              {end < arsenal.length && (
                <button
                  onClick={() => onSelectWeapon(weapon.index + 1)}
                  className="rounded-md border border-border bg-card/70 px-1.5 py-2 text-[10px] text-muted-foreground backdrop-blur"
                  aria-label="More weapons"
                >
                  {arsenal.length - end}›
                </button>
              )}
            </div>
          );
        })()}

      {/* ---- reload prompt when empty ---- */}
      {weapon.mag === 0 && !weapon.reloading && (
        <button
          onClick={onReload}
          className="pointer-events-auto absolute left-1/2 top-[58%] -translate-x-1/2 rounded-full border border-border bg-card/85 px-4 py-1.5 text-xs font-semibold backdrop-blur"
          style={{ color: "#e5484d" }}
        >
          Press R to reload
        </button>
      )}
    </div>
  );
}
