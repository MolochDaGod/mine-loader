import type { CSSProperties, ReactNode, ButtonHTMLAttributes } from "react";
import { HUD_ART, MMO } from "@/lib/mmoUi";
import "./mmo-ui.css";

const shellVars = {
  "--mmo-window-bg": `url(${MMO.windowBg})`,
  "--mmo-header-bg": `url(${MMO.windowHeader})`,
  "--mmo-close": `url(${MMO.windowClose})`,
  "--mmo-close-hover": `url(${MMO.windowCloseHover})`,
  "--mmo-btn": `url(${MMO.btnLargeYellow})`,
  "--mmo-btn-hover": `url(${MMO.btnLargeHover})`,
  "--mmo-slot": `url(${MMO.slotBg})`,
  "--mmo-slot-active": `url(${MMO.slotHover})`,
  "--mmo-inv-slot": `url(${MMO.invSlot})`,
  "--mmo-globe-bg": `url(${MMO.globeBg})`,
  "--mmo-globe-empty": `url(${MMO.globeEmpty})`,
  "--mmo-xp-bg": `url(${MMO.xpBg})`,
  "--mmo-xp-fill": `url(${MMO.xpFill})`,
  "--mmo-bar-main": `url(${MMO.barMain})`,
  "--hud-chrome": `url(${HUD_ART.background})`,
  "--mmo-quest-bg": `url(${MMO.questBg})`,
  "--mmo-talent": `url(${MMO.talentSlot})`,
  "--mmo-talent-special": `url(${MMO.talentSpecial})`,
  "--mmo-talent-glow": `url(${MMO.talentGlow})`,
  "--mmo-char-bar": `url(${MMO.charSelectBar})`,
  "--mmo-char-glow": `url(${MMO.charGlow})`,
} as CSSProperties;

/** Provides CSS vars for MMO chrome under a subtree. */
export function MmoTheme({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className} style={shellVars}>
      {children}
    </div>
  );
}

export function MmoWindow({
  title,
  onClose,
  children,
  className = "",
  wide,
}: {
  title: string;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  wide?: boolean;
}) {
  return (
    <MmoTheme>
      <div
        className={`mmo-window ${className}`}
        style={{ maxWidth: wide ? "42rem" : "28rem", width: "100%" }}
      >
        <div className="mmo-window__header">
          <span>{title}</span>
          {onClose && (
            <button
              type="button"
              className="mmo-close"
              aria-label="Close"
              onClick={onClose}
            />
          )}
        </div>
        <div className="mmo-window__body">{children}</div>
      </div>
    </MmoTheme>
  );
}

export function MmoButton({
  children,
  large,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { large?: boolean }) {
  return (
    <button
      type="button"
      className={`mmo-btn ${large ? "mmo-btn--large" : ""} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function MmoSlot({
  active,
  inventory,
  index,
  count,
  title,
  children,
  onClick,
}: {
  active?: boolean;
  inventory?: boolean;
  index?: number;
  count?: number;
  title?: string;
  children?: ReactNode;
  onClick?: () => void;
}) {
  const className = `mmo-slot ${active ? "mmo-slot--active" : ""} ${
    inventory ? "mmo-slot--inv" : ""
  } ${onClick ? "cursor-pointer border-0 p-0" : ""}`;
  const inner = (
    <>
      {typeof index === "number" && (
        <span className="mmo-slot__index">{index + 1}</span>
      )}
      {children}
      {typeof count === "number" && count > 1 && (
        <span className="mmo-slot__count">{count}</span>
      )}
    </>
  );
  if (onClick) {
    return (
      <button type="button" title={title} onClick={onClick} className={className}>
        {inner}
      </button>
    );
  }
  return (
    <div title={title} className={className}>
      {inner}
    </div>
  );
}

/** Circular HP/MP/hunger globe (Craftpix Action Bar). */
export function MmoGlobe({
  kind,
  value,
  max,
  label,
}: {
  kind: "hp" | "mp" | "hunger";
  value: number;
  max: number;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const fill =
    kind === "hp" ? MMO.globeHp : kind === "mp" ? MMO.globeMp : MMO.hungerFill;
  // clip from top: 0% full, 100% empty
  const clip = `${100 - pct}%`;
  return (
    <div
      className="mmo-globe"
      style={
        {
          ...shellVars,
          "--mmo-globe-fill": `url(${fill})`,
          "--mmo-globe-clip": clip,
        } as CSSProperties
      }
      title={`${label ?? kind}: ${Math.round(value)}/${Math.round(max)}`}
    >
      <div className="mmo-globe__empty" />
      <div className="mmo-globe__fill" />
      <div className="mmo-globe__bg" />
      <div className="mmo-globe__label">
        <span>{Math.round(value)}</span>
        {label && <span style={{ fontSize: 9, opacity: 0.85 }}>{label}</span>}
      </div>
    </div>
  );
}

export function MmoXpBar({
  level,
  xp,
  xpToNext,
}: {
  level: number;
  xp: number;
  xpToNext: number;
}) {
  const pct = Math.min(100, Math.round((xp / Math.max(1, xpToNext)) * 100));
  return (
    <div className="mmo-xp" style={shellVars}>
      <div className="mmo-xp__fill" style={{ width: `${pct}%` }} />
      <div className="mmo-xp__text">
        <span
          style={{
            background: "rgba(201,162,39,0.95)",
            color: "#1a1208",
            padding: "0 6px",
            borderRadius: 2,
            fontSize: 10,
          }}
        >
          {level}
        </span>
        <span>
          {xp} / {xpToNext} XP
        </span>
      </div>
    </div>
  );
}

export function MmoPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <MmoTheme>
      <div className={`mmo-panel ${className}`}>{children}</div>
    </MmoTheme>
  );
}
