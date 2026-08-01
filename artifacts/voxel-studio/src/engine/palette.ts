export interface BlockType {
  name: string;
  hex: string;
}

// A curated, deliberate palette — warm stone, mossy greens, neon accents,
// and metals — so default builds already look composed, not random.
export const PALETTE: BlockType[] = [
  { name: "Slate", hex: "#3a4252" },
  { name: "Stone", hex: "#737d8c" },
  { name: "Bone", hex: "#e8e2d0" },
  { name: "Sand", hex: "#d9b676" },
  { name: "Dirt", hex: "#7a5230" },
  { name: "Grass", hex: "#5fa24b" },
  { name: "Moss", hex: "#3c6b3a" },
  { name: "Pine", hex: "#274d3d" },
  { name: "Water", hex: "#2d7fc4" },
  { name: "Sky", hex: "#88ccff" },
  { name: "Lava", hex: "#e0552b" },
  { name: "Ember", hex: "#ff8c1a" },
  { name: "Gold", hex: "#f2c14e" },
  { name: "Rust", hex: "#a8421f" },
  { name: "Berry", hex: "#b5326b" },
  { name: "Plum", hex: "#6a3d9a" },
  { name: "Cyan", hex: "#00e0c6" },
  { name: "Iron", hex: "#9aa3ad" },
  { name: "Coal", hex: "#1c1f26" },
  { name: "Snow", hex: "#f4f7fb" },
];

export function hexToInt(hex: string): number {
  const clean = hex.replace("#", "").trim();
  return parseInt(clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean, 16) >>> 0;
}

export function intToHex(value: number): string {
  return "#" + (value & 0xffffff).toString(16).padStart(6, "0");
}

export function normalizeHex(input: string | null | undefined, fallback = "#737d8c"): string {
  if (!input) return fallback;
  let h = input.trim();
  if (!h.startsWith("#")) h = "#" + h;
  if (/^#[0-9a-fA-F]{3}$/.test(h)) {
    const c = h.slice(1);
    h = "#" + c.split("").map((x) => x + x).join("");
  }
  return /^#[0-9a-fA-F]{6}$/.test(h) ? h.toLowerCase() : fallback;
}
