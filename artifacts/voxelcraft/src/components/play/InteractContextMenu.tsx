/**
 * Harvest-mode RMB dropdown for assets, items, buildings, stations, units.
 */
import { useEffect, useRef } from "react";
import type { InteractAction, InteractMenuPayload } from "@/lib/interact";
import { groupActions } from "@/lib/interact";
import "./interact-menu.css";

export function InteractContextMenu({
  menu,
  onAction,
  onClose,
}: {
  menu: InteractMenuPayload | null;
  onAction: (action: InteractAction, menu: InteractMenuPayload) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const sections = groupActions(menu.actions);
  // Keep menu on-screen
  const left = Math.min(menu.screen.x, window.innerWidth - 240);
  const top = Math.min(menu.screen.y, window.innerHeight - 320);

  return (
    <div
      ref={ref}
      className="ix-menu"
      style={{ left, top }}
      role="menu"
      aria-label={`${menu.target.label} actions`}
    >
      <div className="ix-menu__head">
        <span className="ix-menu__kind">{menu.target.kind}</span>
        <span className="ix-menu__title">{menu.target.label}</span>
      </div>
      {sections.map((sec, si) => (
        <div key={si} className="ix-menu__section">
          {sec.title && <div className="ix-menu__group">{sec.title}</div>}
          {sec.actions.map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              className="ix-menu__item"
              disabled={!!a.disabled}
              title={a.disabled}
              onClick={() => {
                if (a.disabled) return;
                onAction(a, menu);
              }}
            >
              <span className="ix-menu__emoji">{a.emoji}</span>
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      ))}
      <button type="button" className="ix-menu__cancel" onClick={onClose}>
        Cancel
      </button>
    </div>
  );
}
