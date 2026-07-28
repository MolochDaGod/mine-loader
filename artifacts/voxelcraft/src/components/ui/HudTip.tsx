/**
 * Hover / focus tooltip for play slots and inventory.
 * Uses CSS positioning (no portal) so it works over pointer-lock UI chrome.
 */
import type { ReactNode } from "react";
import type { ItemInfo } from "@/lib/itemInfo";

export function HudTipBody({ info }: { info: ItemInfo }) {
  return (
    <div className="hud-tip__panel">
      <div className="hud-tip__title">{info.title}</div>
      {info.lines.map((l, i) => (
        <div
          key={i}
          className={`hud-tip__line hud-tip__line--${l.tone ?? "default"}`}
        >
          {l.label ? (
            <>
              <span className="hud-tip__k">{l.label}</span>
              <span className="hud-tip__v">{l.text}</span>
            </>
          ) : (
            <span className="hud-tip__v">{l.text}</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Wrap a slot/button; shows rich tip on hover. Falls back to title= plain. */
export function HudTip({
  info,
  children,
  className = "",
  placement = "top",
}: {
  info: ItemInfo;
  children: ReactNode;
  className?: string;
  placement?: "top" | "bottom" | "left" | "right";
}) {
  return (
    <span
      className={`hud-tip hud-tip--${placement} ${className}`}
      title={info.plain}
    >
      {children}
      <span className="hud-tip__bubble" role="tooltip">
        <HudTipBody info={info} />
      </span>
    </span>
  );
}
