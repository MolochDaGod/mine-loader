/**
 * Hold-Q mode radial — top half Combat, bottom half Harvest/Build.
 * Driven by engine onModeRadial (open while Q held, confirm on release).
 */
import "./mode-radial.css";

export type RadialMode = "combat" | "harvest";

export function ModeRadial({
  open,
  hover,
}: {
  open: boolean;
  hover: RadialMode | null;
}) {
  if (!open) return null;
  const h = hover ?? "harvest";
  return (
    <div className="mr-root" role="dialog" aria-label="Mode radial">
      <div className="mr-ring">
        <button
          type="button"
          className={`mr-half mr-half--top ${h === "combat" ? "mr-half--hot" : ""}`}
          tabIndex={-1}
        >
          <span className="mr-icon">⚔️</span>
          <span className="mr-title">Combat</span>
          <span className="mr-hint">W · look up · 1</span>
        </button>
        <div className="mr-core">
          <kbd>Q</kbd>
          <span>hold · release to lock</span>
        </div>
        <button
          type="button"
          className={`mr-half mr-half--bot ${h === "harvest" ? "mr-half--hot" : ""}`}
          tabIndex={-1}
        >
          <span className="mr-icon">⛏️</span>
          <span className="mr-title">Harvest</span>
          <span className="mr-hint">S · look down · 2</span>
        </button>
      </div>
    </div>
  );
}
