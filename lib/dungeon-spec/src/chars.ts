/**
 * The dungeon grid alphabet. Each character is one square cell; uppercase/symbol
 * chars bake a feature or role onto an open floor cell. Anything not listed (and
 * space) is treated as solid rock (a wall). Shared by the builder + minimap.
 */
export const DUNGEON_CHARS = {
  WALL: "#",
  FLOOR: ".",
  DOOR: "D",
  ENTRANCE: "E",
  BOSS: "B",
  ENEMY: "e",
  LAVA: "L",
  WATER: "~",
  SPIKE: "^",
  CHEST: "C",
  CRYSTAL: "*",
  ALTAR: "A",
  WELL: "O",
  PILLAR: "I",
  TORCH: "T",
  STATUE: "S",
  RITUAL: "R",
  CRACKED: "K",
} as const;
