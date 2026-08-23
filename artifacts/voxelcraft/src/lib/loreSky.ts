/**
 * Lore-driven sky keyframe generation (pure data — no THREE).
 *
 * Recipe inspiration (easy skybox, not a second engine):
 *   CodePen / Discourse: red-reddington Complete Sky System
 *   https://codepen.io/the-red-reddington/pen/MYKRZNN
 *   https://discourse.threejs.org/t/complete-sky-system-for-three-js-skybox-sun-moon-day-night-cycle-clouds-stars-lensflares/88311
 *
 * Pen ideas we adopt as DATA only:
 *  - Manual color lerp across day hours (not Preetham by default — lighter GPU)
 *  - Top/bottom sky split (canvas gradient = cheap "curved" feel)
 *  - Sun/moon intensity ramps + star density
 *  - Cloud tint / amount bias per mood
 *
 * Runtime still uses voxelEngine.drawSky + applyTOD (canvas underlay + lights).
 * Call setLoreSkyProfile / generateLoreSkyKeys — do not import a parallel sky package.
 *
 * @see docs/LORE_SKY_SSOT.md
 */

/** One TOD keyframe — matches voxelEngine SKY_KEYS shape. */
export interface SkyKey {
  /** Hour 0–24 */
  h: number;
  top: number;
  bot: number;
  amb: number;
  sun: number;
  moon: number;
  /** Hemisphere sky color */
  hs: number;
  fog: number;
  /** Sun light color */
  sc: number;
}

export interface LoreSkyProfile {
  id: string;
  name: string;
  /** One-line lore for agents / map docs */
  blurb: string;
  /** Preferred default hour when entering map */
  defaultTod: number;
  /** Cloud amount bias 0–1 (engine multiplies cfg.cloudAmt) */
  cloudBias: number;
  /** Star density multiplier at night */
  starBias: number;
  /** Keyframe palette — full day cycle */
  keys: SkyKey[];
}

function k(
  h: number,
  top: number,
  bot: number,
  amb: number,
  sun: number,
  moon: number,
  hs: number,
  fog: number,
  sc: number,
): SkyKey {
  return { h, top, bot, amb, sun, moon, hs, fog, sc };
}

/** Default temperate open-world (current engine palette, extracted). */
export const LORE_SKY_DEFAULT: LoreSkyProfile = {
  id: "default",
  name: "Temperate Day Cycle",
  blurb: "Neutral SI open-world sky — sunrise gold, noon cyan, night indigo.",
  defaultTod: 12,
  cloudBias: 1,
  starBias: 1,
  keys: [
    k(0, 0x04040e, 0x08091c, 0.12, 0, 0.55, 0x0c0e22, 0x08091c, 0xe8eeff),
    k(4, 0x06071a, 0x0d0e2a, 0.12, 0, 0.5, 0x10122a, 0x0a0b22, 0xe0e8ff),
    k(5, 0x1a0a20, 0x3a1a18, 0.16, 0.05, 0.2, 0x201028, 0x2a1518, 0xff8c40),
    k(6, 0x3a1a0a, 0xd4602a, 0.28, 0.55, 0, 0x402010, 0xb04818, 0xffcc44),
    k(8, 0x4a88c8, 0x90c8e8, 0.42, 0.85, 0, 0x60a0d0, 0x88c0e0, 0xfff0c0),
    k(12, 0x4a9ae0, 0xa0d8f0, 0.5, 1.0, 0, 0x80b8e0, 0x8ac8e8, 0xfffbe0),
    k(18, 0x5a3818, 0xf08030, 0.3, 0.65, 0, 0x503020, 0xd06820, 0xffcc44),
    k(19, 0x28180a, 0x7a2808, 0.18, 0.1, 0.1, 0x201010, 0x4a1808, 0xff9020),
    k(20, 0x06060f, 0x10101e, 0.13, 0, 0.45, 0x0a0a1a, 0x0d0d1c, 0xe0e8ff),
    k(24, 0x04040e, 0x08091c, 0.12, 0, 0.55, 0x0c0e22, 0x08091c, 0xe8eeff),
  ],
};

/** Market plaza — warm merchant hour, soft haze, gentle clouds. */
export const LORE_SKY_MARKET: LoreSkyProfile = {
  id: "market_plaza",
  name: "Market Golden Day",
  blurb:
    "Busy trade day — honey noon, amber horizon, soft dust haze. Lamps at dusk.",
  defaultTod: 14,
  cloudBias: 0.85,
  starBias: 0.9,
  keys: [
    k(0, 0x0a0814, 0x14101c, 0.14, 0, 0.4, 0x181420, 0x100e18, 0xffe8c8),
    k(5, 0x2a1810, 0x6a3820, 0.2, 0.1, 0.15, 0x302018, 0x402818, 0xffa050),
    k(7, 0x6a4828, 0xe8a060, 0.38, 0.7, 0, 0x805030, 0xc88840, 0xffd080),
    k(12, 0x68a8d8, 0xd8e8f0, 0.55, 1.05, 0, 0x90c0e0, 0xb0d0e8, 0xfff8e0),
    k(15, 0x78a0c0, 0xf0d8a0, 0.48, 0.95, 0, 0xa0b8c8, 0xd8c890, 0xffe8b0),
    k(18, 0x6a4020, 0xf0a050, 0.35, 0.7, 0, 0x604028, 0xd88838, 0xffc060),
    k(20, 0x1a1018, 0x3a2028, 0.16, 0, 0.35, 0x201018, 0x281820, 0xffd0a0),
    k(24, 0x0a0814, 0x14101c, 0.14, 0, 0.4, 0x181420, 0x100e18, 0xffe8c8),
  ],
};

/** Bandit camp — smoky dusk, low sun, hostile red-edge night. */
export const LORE_SKY_BANDIT: LoreSkyProfile = {
  id: "bandit_camp",
  name: "Bandit Ember Dusk",
  blurb:
    "Outlaw sky — ash haze, blood-orange set, cold moon over the fire ring.",
  defaultTod: 17.5,
  cloudBias: 1.15,
  starBias: 1.2,
  keys: [
    k(0, 0x08060c, 0x140c10, 0.11, 0, 0.6, 0x100c14, 0x0c080c, 0xd0c0e8),
    k(5, 0x1a0c10, 0x3a1810, 0.14, 0.04, 0.25, 0x201014, 0x281410, 0xff7040),
    k(8, 0x4a5868, 0x8890a0, 0.35, 0.7, 0, 0x506070, 0x788088, 0xffe0c0),
    k(12, 0x5a7080, 0xa0a8b0, 0.42, 0.85, 0, 0x687888, 0x9098a0, 0xfff0d8),
    k(17, 0x4a2818, 0xc05020, 0.28, 0.55, 0.05, 0x402018, 0xa04018, 0xff9030),
    k(18.5, 0x2a1010, 0x801808, 0.16, 0.15, 0.2, 0x281010, 0x501008, 0xff6020),
    k(20, 0x0c0608, 0x1a0c0e, 0.12, 0, 0.55, 0x10080c, 0x10080a, 0xe0d0ff),
    k(24, 0x08060c, 0x140c10, 0.11, 0, 0.6, 0x100c14, 0x0c080c, 0xd0c0e8),
  ],
};

/** Dragon mountain — high thin air, cold blue, storm edge. */
export const LORE_SKY_DRAGON: LoreSkyProfile = {
  id: "dragon_roost",
  name: "Dragon Peak Sky",
  blurb:
    "High thin air — hard blue zenith, violet storm line, bright moon over the bowl.",
  defaultTod: 16,
  cloudBias: 1.3,
  starBias: 1.4,
  keys: [
    k(0, 0x020418, 0x060a28, 0.1, 0, 0.7, 0x080c28, 0x040820, 0xc8d8ff),
    k(5, 0x0a1028, 0x1a1838, 0.14, 0.08, 0.3, 0x141830, 0x121428, 0xa080ff),
    k(7, 0x284878, 0x6890c0, 0.36, 0.75, 0, 0x386090, 0x5080b0, 0xe8f0ff),
    k(12, 0x2868b0, 0x80b8e8, 0.48, 1.1, 0, 0x4890c8, 0x68a8d8, 0xffffff),
    k(16, 0x304878, 0x6880a8, 0.38, 0.8, 0, 0x405888, 0x587898, 0xe0e8ff),
    k(19, 0x181028, 0x402848, 0.16, 0.12, 0.35, 0x201830, 0x281830, 0xc0a0ff),
    k(21, 0x04061a, 0x0a0e30, 0.11, 0, 0.65, 0x080c28, 0x060a24, 0xd0e0ff),
    k(24, 0x020418, 0x060a28, 0.1, 0, 0.7, 0x080c28, 0x040820, 0xc8d8ff),
  ],
};

/** Coastal / pirate — wet teal, long golden hour. */
export const LORE_SKY_COAST: LoreSkyProfile = {
  id: "coastal",
  name: "Coastal Horizon",
  blurb: "Salt air — teal zenith, long gold set over the water line.",
  defaultTod: 17,
  cloudBias: 1.05,
  starBias: 1.05,
  keys: [
    k(0, 0x040812, 0x08141c, 0.12, 0, 0.5, 0x0a121c, 0x081018, 0xd0e8ff),
    k(6, 0x204060, 0xc07040, 0.3, 0.55, 0, 0x304850, 0xa06038, 0xffc060),
    k(10, 0x40a0c8, 0x90d8e8, 0.48, 0.95, 0, 0x60b0d0, 0x88d0e0, 0xfff8e8),
    k(14, 0x38a0c0, 0x88d0e0, 0.5, 1.0, 0, 0x58b8d0, 0x80c8d8, 0xffffff),
    k(18, 0x406080, 0xe89050, 0.32, 0.7, 0, 0x506878, 0xc87840, 0xffb050),
    k(20, 0x0a1420, 0x182838, 0.14, 0, 0.4, 0x101c28, 0x101c28, 0xc0d8f0),
    k(24, 0x040812, 0x08141c, 0.12, 0, 0.5, 0x0a121c, 0x081018, 0xd0e8ff),
  ],
};

export const LORE_SKY_PROFILES: Record<string, LoreSkyProfile> = {
  [LORE_SKY_DEFAULT.id]: LORE_SKY_DEFAULT,
  [LORE_SKY_MARKET.id]: LORE_SKY_MARKET,
  [LORE_SKY_BANDIT.id]: LORE_SKY_BANDIT,
  [LORE_SKY_DRAGON.id]: LORE_SKY_DRAGON,
  [LORE_SKY_COAST.id]: LORE_SKY_COAST,
};

/** Map template / camp id → lore sky profile. */
export const LORE_SKY_BY_MAP: Record<string, string> = {
  "market-plaza": "market_plaza",
  "bandit-camp": "bandit_camp",
  coastal: "coastal",
  "water-taiga": "coastal",
  // dragon islands use dragon_roost via theme if wired
};

export function listLoreSkyProfiles(): LoreSkyProfile[] {
  return Object.values(LORE_SKY_PROFILES);
}

export function getLoreSkyProfile(
  id: string | null | undefined,
): LoreSkyProfile {
  if (!id) return LORE_SKY_DEFAULT;
  return LORE_SKY_PROFILES[id] ?? LORE_SKY_DEFAULT;
}

/**
 * Agent entry: generate keyframes for a lore id (or clone default).
 * Optionally tint mid-day with a seed for mild variation (not random chaos).
 */
export function generateLoreSkyKeys(
  profileId: string,
  opts?: { seed?: number },
): SkyKey[] {
  const p = getLoreSkyProfile(profileId);
  const keys = p.keys.map((x) => ({ ...x }));
  if (opts?.seed != null && opts.seed !== 0) {
    // Deterministic mild hue shift on top/bot (±8 on blue channel)
    const n = Math.abs(Math.sin(opts.seed * 12.9898) * 43758.5453) % 1;
    const d = Math.round((n - 0.5) * 16);
    for (const key of keys) {
      if (key.h >= 8 && key.h <= 16) {
        key.bot = shiftBlue(key.bot, d);
        key.fog = shiftBlue(key.fog, Math.round(d * 0.5));
      }
    }
  }
  return keys;
}

function shiftBlue(hex: number, d: number): number {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  let b = hex & 0xff;
  b = Math.max(0, Math.min(255, b + d));
  return (r << 16) | (g << 8) | b;
}

export function sampleLoreSky(
  hour: number,
  keys: SkyKey[] = LORE_SKY_DEFAULT.keys,
): {
  top: number;
  bot: number;
  amb: number;
  sun: number;
  moon: number;
  hs: number;
  fog: number;
  sc: number;
  stars: number;
} {
  const h = ((hour % 24) + 24) % 24;
  let lo = keys[0]!;
  let hi = keys[keys.length - 1]!;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (h >= a.h && h <= b.h) {
      lo = a;
      hi = b;
      break;
    }
  }
  const t = lo.h === hi.h ? 0 : (h - lo.h) / (hi.h - lo.h);
  const lerpC = (a: number, b: number) => {
    const ar = (a >> 16) & 0xff,
      ag = (a >> 8) & 0xff,
      ab = a & 0xff;
    const br = (b >> 16) & 0xff,
      bg = (b >> 8) & 0xff,
      bb = b & 0xff;
    return (
      (Math.round(ar + (br - ar) * t) << 16) |
      (Math.round(ag + (bg - ag) * t) << 8) |
      Math.round(ab + (bb - ab) * t)
    );
  };
  let starA = 0;
  if (h < 6) starA = 0.6 + 0.3 * (1 - h / 6);
  else if (h < 8) starA = 0.6 * (1 - (h - 6) / 2);
  else if (h < 18) starA = 0;
  else if (h < 20) starA = (0.4 * (h - 18)) / 2;
  else starA = 0.4 + (0.5 * (h - 20)) / 4;

  return {
    top: lerpC(lo.top, hi.top),
    bot: lerpC(lo.bot, hi.bot),
    amb: lo.amb + (hi.amb - lo.amb) * t,
    sun: lo.sun + (hi.sun - lo.sun) * t,
    moon: lo.moon + (hi.moon - lo.moon) * t,
    hs: lerpC(lo.hs, hi.hs),
    fog: lerpC(lo.fog, hi.fog),
    sc: lerpC(lo.sc, hi.sc),
    stars: Math.max(0, Math.min(1, starA)),
  };
}

/** Resolve profile for a map template id. */
export function loreSkyForMapTemplate(
  mapTemplateId: string | null | undefined,
): LoreSkyProfile {
  if (!mapTemplateId) return LORE_SKY_DEFAULT;
  const id = LORE_SKY_BY_MAP[mapTemplateId] ?? mapTemplateId;
  return getLoreSkyProfile(id);
}
