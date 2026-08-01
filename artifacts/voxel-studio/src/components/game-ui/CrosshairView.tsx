import { crosshairCss } from "@/game-ui/crosshairs";

export interface CrosshairConfig {
  show: boolean;
  style: number;
  color: number;
  size: number;
  opacity: number;
}

interface CrosshairViewProps {
  config: CrosshairConfig;
  // Optional dynamic spread (0..1+) — scales the crosshair up so it visibly
  // "blooms" while moving/firing, used by the FPS HUD.
  spread?: number;
  // When true (default) the crosshair is its own screen-centered overlay; when
  // false it renders inline so a parent (HUD wrapper, settings preview) can
  // position/center it.
  centered?: boolean;
}

// Renders the selected sprite-sheet crosshair.
export function CrosshairView({
  config,
  spread = 0,
  centered = true,
}: CrosshairViewProps) {
  if (!config.show) return null;
  const size = Math.round(config.size * (1 + Math.min(2, Math.max(0, spread))));
  const sprite = (
    <div style={crosshairCss(config.style, config.color, size, config.opacity)} />
  );
  if (!centered) return sprite;
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
      {sprite}
    </div>
  );
}
