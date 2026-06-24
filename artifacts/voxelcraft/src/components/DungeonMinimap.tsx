import { useEffect, useRef } from "react";
import { DUNGEON_CHARS, type DungeonSpec } from "@/lib/editorTypes";

/**
 * A small 2D top-down minimap of a DungeonSpec grid. Draws each cell from the
 * ASCII layout (walls vs carved floor) and tints feature/role cells with the
 * same palette the player sees in-world (lava/water/spikes/chests/crystals/
 * torches/statues/altars/wells/pillars/rituals/cracked walls + entrance/boss/
 * enemies). Room labels are not drawn (kept legible at thumbnail size); the
 * Lobby blurb names the key rooms.
 */
const CELL_COLORS: Record<string, string> = {
  [DUNGEON_CHARS.WALL]: "#1c1f26",
  [DUNGEON_CHARS.FLOOR]: "#3a3f4b",
  [DUNGEON_CHARS.DOOR]: "#8a6d3b",
  [DUNGEON_CHARS.ENTRANCE]: "#34d399",
  [DUNGEON_CHARS.BOSS]: "#ef4444",
  [DUNGEON_CHARS.ENEMY]: "#f97316",
  [DUNGEON_CHARS.LAVA]: "#ff5a1f",
  [DUNGEON_CHARS.WATER]: "#2f81f7",
  [DUNGEON_CHARS.SPIKE]: "#d1d5db",
  [DUNGEON_CHARS.CHEST]: "#fbbf24",
  [DUNGEON_CHARS.CRYSTAL]: "#67e8f9",
  [DUNGEON_CHARS.ALTAR]: "#c084fc",
  [DUNGEON_CHARS.WELL]: "#1e3a8a",
  [DUNGEON_CHARS.PILLAR]: "#9ca3af",
  [DUNGEON_CHARS.TORCH]: "#fcd34d",
  [DUNGEON_CHARS.STATUE]: "#a8a29e",
  [DUNGEON_CHARS.RITUAL]: "#b91c1c",
  [DUNGEON_CHARS.CRACKED]: "#4b5563",
};

export function DungeonMinimap({
  spec,
  size = 132,
  className,
}: {
  spec: DungeonSpec;
  size?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rows = spec.cells;
    const gh = rows.length;
    const gw = rows.reduce((m, r) => Math.max(m, r.length), 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // square cells that fit the canvas, centered.
    const cs = Math.floor(Math.min(size / gw, size / gh)) || 1;
    const ox = Math.floor((size - cs * gw) / 2);
    const oz = Math.floor((size - cs * gh) / 2);

    ctx.fillStyle = "#0d0f14";
    ctx.fillRect(0, 0, size, size);

    for (let z = 0; z < gh; z++) {
      const row = rows[z] ?? "";
      for (let x = 0; x < gw; x++) {
        const ch = x < row.length ? row[x] : DUNGEON_CHARS.WALL;
        // features/roles sit on carved floor: paint the floor first, then a
        // smaller accent dot so the room shape stays readable.
        const isWall = ch === DUNGEON_CHARS.WALL || ch === " ";
        const isCracked = ch === DUNGEON_CHARS.CRACKED;
        const base = isWall
          ? CELL_COLORS[DUNGEON_CHARS.WALL]
          : isCracked
            ? CELL_COLORS[DUNGEON_CHARS.CRACKED]
            : CELL_COLORS[DUNGEON_CHARS.FLOOR];
        ctx.fillStyle = base;
        ctx.fillRect(ox + x * cs, oz + z * cs, cs, cs);
        const accent = CELL_COLORS[ch];
        if (!isWall && !isCracked && accent && ch !== DUNGEON_CHARS.FLOOR) {
          ctx.fillStyle = accent;
          const pad = cs > 4 ? 1 : 0;
          ctx.fillRect(
            ox + x * cs + pad,
            oz + z * cs + pad,
            cs - pad * 2,
            cs - pad * 2,
          );
        }
      }
    }
  }, [spec, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className={className}
      aria-label="Dungeon map"
    />
  );
}
