// ---------------------------------------------------------------------------
// Spell VFX presets — the data side of the spell library.
// ---------------------------------------------------------------------------
// The schema mirrors the `.3dfx.json` format from the grudgedot effects
// playground (colors / timing / particles / shader / geometry / light), so a
// new spell can be added purely as data — drop another preset object into
// BUILTIN_SPELLS and it is castable/registerable with no new code.
//
// `loadSpellPreset()` normalizes an arbitrary (possibly hand-authored or
// imported) JSON object into a clamped, well-typed SpellPreset so malformed
// presets can't produce runaway geometry/particle counts.
// ---------------------------------------------------------------------------

export type ParticleDistribution = "point" | "sphere" | "circular" | "cone" | "up";

export interface SpellParticles {
  count: number;
  size: number;
  opacity: number;
  blending: "additive" | "normal";
  distribution: ParticleDistribution;
  radius: number;
  /** [min, max] vertical launch speed. */
  velocityY: [number, number];
  /** How strongly gravity pulls particles down (0 = float). */
  gravity: number;
}

export interface SpellGeometry {
  /** Number of branching bolts (lightning) or radial instances (fire/nova). */
  branches: number;
  width: number;
  height: number;
}

export interface SpellLight {
  color: string;
  intensity: number;
  distance: number;
}

export interface SpellPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  colors: { primary: string; secondary: string };
  timing: { duration: number; speed: number };
  /** Drives which composite primitives are assembled (fire/lightning/ice/...). */
  shader: string;
  particles: SpellParticles;
  geometry: SpellGeometry;
  light: SpellLight;
  tags: string[];
}

// --------------------------------------------------------------- sane clamps
const MAX_PARTICLES = 600;
const MAX_BRANCHES = 8;
const MIN_DURATION = 0.3;
const MAX_DURATION = 4;

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function hex(input: unknown, fallback: string): string {
  if (typeof input !== "string") return fallback;
  const h = input.trim().startsWith("#") ? input.trim() : "#" + input.trim();
  return /^#[0-9a-fA-F]{6}$/.test(h) ? h.toLowerCase() : fallback;
}

function str(input: unknown, fallback: string): string {
  return typeof input === "string" && input.length > 0 ? input : fallback;
}

function pickDistribution(v: unknown): ParticleDistribution {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  if (s === "sphere" || s === "circular" || s === "cone" || s === "up" || s === "point") return s;
  return "sphere";
}

type RawPreset = Record<string, unknown>;

function obj(v: unknown): RawPreset {
  return v && typeof v === "object" ? (v as RawPreset) : {};
}

/**
 * Normalize an arbitrary preset-shaped object (matching the `.3dfx.json` format)
 * into a clamped SpellPreset. Returns null only when there is no usable id.
 */
export function loadSpellPreset(raw: RawPreset): SpellPreset | null {
  const id = str(raw.id, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (!id) return null;

  const colors = obj(raw.colors);
  const timing = obj(raw.timing);
  const particles = obj(raw.particles);
  const geometry = obj(raw.geometry);
  const light = obj(raw.light);

  const primary = hex(colors.primary, "#ffffff");
  const secondary = hex(colors.secondary, primary);

  const velRaw = Array.isArray(particles.velocityY) ? particles.velocityY : [];
  const v0 = clamp(Number(velRaw[0] ?? 0), -8, 8);
  const v1 = clamp(Number(velRaw[1] ?? v0 + 1), -8, 8);

  // The playground presets are looping previews; in-game spells fire once, so a
  // raw "instances"/segment-heavy plane becomes a bounded branch count instead.
  const branches = clamp(
    Math.round(
      Number(geometry.branches ?? geometry.instances ?? 3),
    ),
    1,
    MAX_BRANCHES,
  );

  return {
    id,
    name: str(raw.name, id),
    category: str(raw.category, "arcane").toLowerCase(),
    description: str(raw.description, ""),
    colors: { primary, secondary },
    timing: {
      duration: clamp(Number(timing.duration ?? 1), MIN_DURATION, MAX_DURATION),
      speed: clamp(Number(timing.speed ?? 1), 0.25, 4),
    },
    shader: str(raw.shader, str(raw.category, "arcane")).toLowerCase(),
    particles: {
      count: Math.round(clamp(Number(particles.count ?? 120), 0, MAX_PARTICLES)),
      size: clamp(Number(particles.size ?? 0.12), 0.02, 1),
      opacity: clamp(Number(particles.opacity ?? 0.9), 0.1, 1),
      blending: particles.blending === "normal" ? "normal" : "additive",
      distribution: pickDistribution(particles.distribution),
      radius: clamp(Number(particles.radius ?? 0.6), 0.05, 8),
      velocityY: [Math.min(v0, v1), Math.max(v0, v1)],
      gravity: clamp(Number(particles.gravity ?? 2), 0, 30),
    },
    geometry: {
      branches,
      width: clamp(Number(geometry.width ?? 0.5), 0.05, 6),
      height: clamp(Number(geometry.height ?? 4), 0.5, 16),
    },
    light: {
      color: hex(light.color, primary),
      intensity: clamp(Number(light.intensity ?? 4), 0, 12),
      distance: clamp(Number(light.distance ?? 10), 1, 40),
    },
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === "string").slice(0, 12) : [],
  };
}

// ---------------------------------------------------------------- built-ins
// The two provided grudgedot presets carried over verbatim as data, plus a
// rounded-out starter library spanning fire / lightning / ice / holy / arcane.
const RAW_SPELLS: RawPreset[] = [
  {
    id: "fireball",
    name: "Fireball",
    category: "fire",
    description: "A compact roaring sphere of flame that bursts on impact.",
    colors: { primary: "#ff5a1e", secondary: "#ffcc33" },
    timing: { duration: 1.1, speed: 1 },
    shader: "fire",
    particles: {
      count: 220,
      size: 0.16,
      opacity: 0.85,
      blending: "additive",
      distribution: "sphere",
      radius: 0.7,
      velocityY: [1, 2.5],
      gravity: 1.5,
    },
    geometry: { branches: 5, width: 1.2, height: 2 },
    light: { color: "#ff6a2a", intensity: 5, distance: 12 },
    tags: ["fire", "explosion", "combat", "spell"],
  },
  {
    id: "inferno",
    name: "Inferno Blast",
    category: "fire",
    description: "Massive blazing explosion with intense heat",
    colors: { primary: "#ff4400", secondary: "#ffcc00" },
    timing: { duration: 2, speed: 1 },
    shader: "fire",
    particles: {
      count: 500,
      size: 0.15,
      opacity: 0.8,
      blending: "additive",
      distribution: "circular",
      radius: 0.5,
      velocityY: [1, 3],
      gravity: 1,
    },
    geometry: { branches: 6, width: 2, height: 3 },
    light: { color: "#ff5a1e", intensity: 6, distance: 16 },
    tags: ["fire", "explosion", "combat", "aoe", "spell"],
  },
  {
    id: "chain_lightning",
    name: "Chain Lightning",
    category: "lightning",
    description: "Branching bolts of electric fury",
    colors: { primary: "#ffff00", secondary: "#88ccff" },
    timing: { duration: 0.5, speed: 1 },
    shader: "lightning",
    particles: {
      count: 200,
      size: 0.1,
      opacity: 0.9,
      blending: "additive",
      distribution: "sphere",
      radius: 1.2,
      velocityY: [-1, 1],
      gravity: 0,
    },
    geometry: { branches: 3, width: 0.5, height: 6 },
    light: { color: "#ffff00", intensity: 5, distance: 10 },
    tags: ["lightning", "electric", "chain", "ranged", "spell"],
  },
  {
    id: "lightning_bolt",
    name: "Lightning Bolt",
    category: "lightning",
    description: "A single searing strike from the sky.",
    colors: { primary: "#cfe8ff", secondary: "#7aa6ff" },
    timing: { duration: 0.45, speed: 1 },
    shader: "lightning",
    particles: {
      count: 90,
      size: 0.09,
      opacity: 0.9,
      blending: "additive",
      distribution: "up",
      radius: 0.4,
      velocityY: [1, 4],
      gravity: 0,
    },
    geometry: { branches: 2, width: 0.4, height: 10 },
    light: { color: "#bcd8ff", intensity: 5, distance: 12 },
    tags: ["lightning", "strike", "spell"],
  },
  {
    id: "frost_nova",
    name: "Frost Nova",
    category: "ice",
    description: "An expanding ring of biting frost and ice shards.",
    colors: { primary: "#9fe8ff", secondary: "#e6fbff" },
    timing: { duration: 1.2, speed: 1 },
    shader: "ice",
    particles: {
      count: 200,
      size: 0.13,
      opacity: 0.8,
      blending: "additive",
      distribution: "circular",
      radius: 1,
      velocityY: [0.5, 1.5],
      gravity: 4,
    },
    geometry: { branches: 3, width: 1, height: 1 },
    light: { color: "#9fe8ff", intensity: 3.5, distance: 12 },
    tags: ["ice", "frost", "aoe", "nova", "spell"],
  },
  {
    id: "heal",
    name: "Healing Burst",
    category: "holy",
    description: "Gentle motes of light rise and mend.",
    colors: { primary: "#9affc0", secondary: "#eafff2" },
    timing: { duration: 1.4, speed: 1 },
    shader: "holy",
    particles: {
      count: 140,
      size: 0.12,
      opacity: 0.85,
      blending: "additive",
      distribution: "up",
      radius: 0.8,
      velocityY: [1, 2.2],
      gravity: -1,
    },
    geometry: { branches: 2, width: 1.4, height: 1 },
    light: { color: "#aaffce", intensity: 3, distance: 11 },
    tags: ["holy", "heal", "support", "spell"],
  },
  {
    id: "arcane_nova",
    name: "Arcane Nova",
    category: "arcane",
    description: "A swirling burst of raw arcane energy.",
    colors: { primary: "#c77dff", secondary: "#7ad7ff" },
    timing: { duration: 1.1, speed: 1 },
    shader: "arcane",
    particles: {
      count: 240,
      size: 0.12,
      opacity: 0.85,
      blending: "additive",
      distribution: "sphere",
      radius: 1,
      velocityY: [-1, 2],
      gravity: 0.5,
    },
    geometry: { branches: 4, width: 1.6, height: 1 },
    light: { color: "#c77dff", intensity: 4, distance: 13 },
    tags: ["arcane", "nova", "aoe", "spell"],
  },
  // ---- Destiny-style ability kit: elemental grenades + supers ------------
  {
    id: "solar_grenade",
    name: "Solar Grenade",
    category: "fire",
    description: "A sun-hot elemental grenade that detonates in a blazing dome.",
    colors: { primary: "#ff7a1e", secondary: "#ffd76a" },
    timing: { duration: 1.2, speed: 1 },
    shader: "fire",
    particles: {
      count: 320,
      size: 0.14,
      opacity: 0.85,
      blending: "additive",
      distribution: "sphere",
      radius: 0.9,
      velocityY: [0.5, 3],
      gravity: 1.2,
    },
    geometry: { branches: 5, width: 1.6, height: 1.6 },
    light: { color: "#ff8a2a", intensity: 6, distance: 14 },
    tags: ["fire", "grenade", "aoe", "spell"],
  },
  {
    id: "arc_grenade",
    name: "Arc Grenade",
    category: "lightning",
    description: "A crackling storm grenade that chains electricity outward.",
    colors: { primary: "#7df9ff", secondary: "#dffbff" },
    timing: { duration: 0.9, speed: 1.2 },
    shader: "lightning",
    particles: {
      count: 260,
      size: 0.1,
      opacity: 0.9,
      blending: "additive",
      distribution: "sphere",
      radius: 0.9,
      velocityY: [-0.5, 2],
      gravity: 0.4,
    },
    geometry: { branches: 8, width: 1.8, height: 2 },
    light: { color: "#7df9ff", intensity: 6, distance: 14 },
    tags: ["lightning", "grenade", "aoe", "spell"],
  },
  {
    id: "void_grenade",
    name: "Void Grenade",
    category: "arcane",
    description: "A collapsing violet singularity that implodes then bursts.",
    colors: { primary: "#b784ff", secondary: "#6a3bd8" },
    timing: { duration: 1.2, speed: 0.9 },
    shader: "arcane",
    particles: {
      count: 300,
      size: 0.12,
      opacity: 0.85,
      blending: "additive",
      distribution: "sphere",
      radius: 1,
      velocityY: [-1.5, 1],
      gravity: -0.6,
    },
    geometry: { branches: 4, width: 1.7, height: 1.4 },
    light: { color: "#b784ff", intensity: 5, distance: 14 },
    tags: ["arcane", "grenade", "aoe", "spell"],
  },
  {
    id: "solar_super",
    name: "Solar Super",
    category: "fire",
    description: "A cataclysmic solar nova erupting from the guardian.",
    colors: { primary: "#ffb347", secondary: "#ff5a1e" },
    timing: { duration: 2.2, speed: 1 },
    shader: "fire",
    particles: {
      count: 620,
      size: 0.18,
      opacity: 0.9,
      blending: "additive",
      distribution: "circular",
      radius: 1.2,
      velocityY: [1, 4],
      gravity: 0.8,
    },
    geometry: { branches: 7, width: 3, height: 3.2 },
    light: { color: "#ffa03a", intensity: 8, distance: 22 },
    tags: ["fire", "super", "aoe", "spell"],
  },
  {
    id: "arc_super",
    name: "Arc Super",
    category: "lightning",
    description: "A thunderclap super discharging bolts in every direction.",
    colors: { primary: "#a8fbff", secondary: "#4ac8ff" },
    timing: { duration: 1.6, speed: 1.3 },
    shader: "lightning",
    particles: {
      count: 520,
      size: 0.12,
      opacity: 0.95,
      blending: "additive",
      distribution: "sphere",
      radius: 1.4,
      velocityY: [-1, 3],
      gravity: 0.2,
    },
    geometry: { branches: 12, width: 3.2, height: 3.4 },
    light: { color: "#8df6ff", intensity: 8, distance: 22 },
    tags: ["lightning", "super", "aoe", "spell"],
  },
  {
    id: "void_super",
    name: "Void Super",
    category: "arcane",
    description: "A devouring void detonation that swallows the battlefield.",
    colors: { primary: "#c9a2ff", secondary: "#5a2bd0" },
    timing: { duration: 2.2, speed: 0.9 },
    shader: "arcane",
    particles: {
      count: 560,
      size: 0.15,
      opacity: 0.9,
      blending: "additive",
      distribution: "sphere",
      radius: 1.5,
      velocityY: [-2, 2],
      gravity: -0.8,
    },
    geometry: { branches: 6, width: 3, height: 2.6 },
    light: { color: "#b784ff", intensity: 7, distance: 22 },
    tags: ["arcane", "super", "aoe", "spell"],
  },
];

/** The normalized, clamped built-in spell library. */
export const BUILTIN_SPELLS: SpellPreset[] = RAW_SPELLS.map((r) => loadSpellPreset(r)).filter(
  (p): p is SpellPreset => p !== null,
);
