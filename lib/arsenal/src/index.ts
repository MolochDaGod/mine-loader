// ---------------------------------------------------------------------------
// @workspace/arsenal — the framework-free SINGLE SOURCE OF TRUTH for the
// VoxelForge weapon arsenal's serializable gameplay data.
// ---------------------------------------------------------------------------
// This package holds ONLY plain, JSON-serializable data: per-weapon stats,
// effect colors, and (for melee) the combo/stamina profile, plus the semantic
// model name. It has NO dependency on THREE, React, Express, or any artifact, so
// BOTH ends consume it without drift:
//   - voxel-studio (`engine/combat/weapons.ts`) imports `ARSENAL_SPEC` and layers
//     the render-only attach transforms on top to build its `WeaponDef[]`.
//   - api-server (`GET /api/arsenal`) serves `arsenalCatalog()` so external tools
//     and the AI can read what weapons exist and their stats/colors.
// Render-only concerns (hand attach transforms) deliberately live in the engine,
// not here — they are not part of the catalog contract.
// ---------------------------------------------------------------------------

/** Swing direction of one combo step — drives the first-person swing animation
 *  and the world slash-trail orientation so players can READ each attack:
 *  "right" sweeps right→left across the screen, "left" sweeps left→right,
 *  "overhead" chops top→down, "thrust" stabs straight forward. */
export type SwingDir = "right" | "left" | "overhead" | "thrust";

/** One step in a weapon's combo chain. Timings are in milliseconds. */
export interface MeleeMoveSpec {
  windupMs: number;
  activeMs: number;
  recoverMs: number;
  damageMul: number;
  reachMul?: number;
  arcMul?: number;
  /** Optional explicit swing direction. When omitted the engine derives one:
   *  steps alternate right/left, and the finisher of a multi-step chain is an
   *  overhead chop. Annotate only where that default reads wrong (stabs/bashes). */
  dir?: SwingDir;
}

/** A weapon's full melee profile (present = the weapon is a melee weapon). */
export interface MeleeProfileSpec {
  reach: number;
  arcDeg: number;
  knockback: number;
  staminaCost: number;
  comboWindowMs: number;
  combo: MeleeMoveSpec[];
}

/** The serializable definition of one weapon (no render/attach data). */
export interface WeaponSpec {
  name: string;
  /** Semantic equip-model name (resolved to a GLB url in the engine). */
  model?: string;
  /** Minimum ms between shots (0 for melee). */
  cooldownMs: number;
  /** Hitscan range for guns; reach for melee. */
  range: number;
  damage: number;
  tracerColor: number;
  impactColor: number;
  muzzleColor: number;
  /** Per-weapon color for combat effects (the swing slash arc); melee only. */
  tintHex?: number;
  // Ranged / FPS fields (omitted for melee).
  magazine?: number;
  reserve?: number;
  reloadMs?: number;
  pellets?: number;
  spreadDeg?: number;
  adsSpreadMul?: number;
  moveSpreadDeg?: number;
  recoilPitch?: number;
  recoilYaw?: number;
  /** Recoil recovery rate (exponential decay constant, per second). Higher =
   *  snappier settle. Omit to use the engine default. */
  recoilRecover?: number;
  automatic?: boolean;
  adsFov?: number;
  // Combat-stat fields.
  crit?: number;
  critMult?: number;
  area?: number;
  damageType?: "physical" | "fire" | "ice" | "poison" | "arcane" | "true";
  // Melee.
  melee?: MeleeProfileSpec;
}

export const ARSENAL_SPEC: WeaponSpec[] = [
  {
    name: "Pistol",
    model: "pistol",
    cooldownMs: 200,
    range: 180,
    damage: 2,
    tracerColor: 0xfff1a8,
    impactColor: 0xffd27a,
    muzzleColor: 0xffe08a,
    magazine: 12,
    reserve: 96,
    reloadMs: 900,
    pellets: 1,
    spreadDeg: 0,
    adsSpreadMul: 0,
    moveSpreadDeg: 0,
    recoilPitch: 0.005,
    recoilYaw: 0.0012,
    recoilRecover: 14,
    automatic: false,
    adsFov: 64,
    crit: 0.1,
    critMult: 2,
  },
  {
    // Frontier six-shooter: hits much harder than the pistol per shot, but a
    // slower hammer and a six-round cylinder make every trigger pull count.
    name: "Revolver",
    model: "revolver",
    cooldownMs: 420,
    range: 200,
    damage: 5,
    tracerColor: 0xffd9a8,
    impactColor: 0xffb36a,
    muzzleColor: 0xffcf7a,
    magazine: 6,
    reserve: 48,
    reloadMs: 1600,
    pellets: 1,
    spreadDeg: 0,
    adsSpreadMul: 0,
    moveSpreadDeg: 0,
    recoilPitch: 0.012,
    recoilYaw: 0.002,
    recoilRecover: 11,
    automatic: false,
    adsFov: 60,
    crit: 0.18,
    critMult: 2.2,
  },
  {
    name: "SMG",
    model: "assaultRifle",
    cooldownMs: 70,
    range: 150,
    damage: 1,
    tracerColor: 0xa8e6ff,
    impactColor: 0x9fd8ff,
    muzzleColor: 0xcdeeff,
    magazine: 30,
    reserve: 240,
    reloadMs: 1500,
    pellets: 1,
    spreadDeg: 0,
    adsSpreadMul: 0,
    moveSpreadDeg: 0,
    recoilPitch: 0.004,
    recoilYaw: 0.0015,
    recoilRecover: 16,
    automatic: true,
    adsFov: 64,
    crit: 0.08,
    critMult: 1.8,
  },
  {
    name: "Rifle",
    model: "assaultRifle",
    cooldownMs: 105,
    range: 240,
    damage: 2,
    tracerColor: 0xb6ffb0,
    impactColor: 0xa6f0a0,
    muzzleColor: 0xd8ffd2,
    magazine: 30,
    reserve: 210,
    reloadMs: 1900,
    pellets: 1,
    spreadDeg: 0,
    adsSpreadMul: 0,
    moveSpreadDeg: 0,
    recoilPitch: 0.005,
    recoilYaw: 0.0012,
    recoilRecover: 13,
    automatic: true,
    adsFov: 60,
    crit: 0.12,
    critMult: 2,
  },
  {
    name: "Shotgun",
    model: "shotgun",
    cooldownMs: 700,
    range: 70,
    damage: 1,
    tracerColor: 0xffd0a8,
    impactColor: 0xffb877,
    muzzleColor: 0xffe0b0,
    magazine: 6,
    reserve: 48,
    reloadMs: 2200,
    pellets: 9,
    spreadDeg: 6,
    adsSpreadMul: 0.6,
    moveSpreadDeg: 1.5,
    recoilPitch: 0.016,
    recoilYaw: 0.004,
    recoilRecover: 8,
    automatic: false,
    adsFov: 66,
    crit: 0.1,
    critMult: 2,
  },
  {
    name: "Sniper",
    model: "sniperRifle",
    cooldownMs: 1100,
    range: 500,
    damage: 6,
    tracerColor: 0xff9ad2,
    impactColor: 0xff7ac0,
    muzzleColor: 0xffc0e4,
    magazine: 5,
    reserve: 35,
    reloadMs: 2600,
    pellets: 1,
    spreadDeg: 0,
    adsSpreadMul: 0,
    moveSpreadDeg: 0,
    recoilPitch: 0.012,
    recoilYaw: 0.002,
    recoilRecover: 6,
    automatic: false,
    adsFov: 45,
    crit: 0.35,
    critMult: 2.5,
  },
  {
    name: "Launcher",
    cooldownMs: 850,
    range: 220,
    damage: 5,
    tracerColor: 0xffb24a,
    impactColor: 0xffa23a,
    muzzleColor: 0xffd08a,
    magazine: 4,
    reserve: 24,
    reloadMs: 2400,
    pellets: 1,
    spreadDeg: 0,
    adsSpreadMul: 0,
    moveSpreadDeg: 0,
    recoilPitch: 0.02,
    recoilYaw: 0.004,
    recoilRecover: 7,
    automatic: false,
    adsFov: 62,
    area: 5,
    damageType: "fire",
  },
  {
    // Sawed-Off — brutal up close, near-useless at range. Two shells, a wide
    // pellet cone, and heavy kick; the second pellet-cone weapon after Shotgun.
    name: "Sawed-Off",
    model: "sawedOff",
    cooldownMs: 550,
    range: 42,
    damage: 1,
    tracerColor: 0xffd9a0,
    impactColor: 0xffb877,
    muzzleColor: 0xffe0a8,
    magazine: 2,
    reserve: 40,
    reloadMs: 1500,
    pellets: 12,
    spreadDeg: 12,
    adsSpreadMul: 0.7,
    moveSpreadDeg: 2,
    recoilPitch: 0.02,
    recoilYaw: 0.004,
    recoilRecover: 9,
    automatic: false,
    adsFov: 68,
    crit: 0.08,
    critMult: 2,
  },
  {
    name: "Greatsword",
    model: "greatsword",
    tintHex: 0xbfe3ff,
    cooldownMs: 0,
    range: 4.2,
    damage: 6,
    tracerColor: 0xbfe3ff,
    impactColor: 0xbfe3ff,
    muzzleColor: 0xbfe3ff,
    crit: 0.15,
    critMult: 2.2,
    melee: {
      reach: 4.2,
      arcDeg: 75,
      knockback: 8,
      staminaCost: 22,
      comboWindowMs: 700,
      combo: [
        { windupMs: 150, activeMs: 120, recoverMs: 280, damageMul: 1 },
        { windupMs: 150, activeMs: 120, recoverMs: 300, damageMul: 1.1, arcMul: 1.1 },
        { windupMs: 230, activeMs: 160, recoverMs: 460, damageMul: 1.8, reachMul: 1.1 },
      ],
    },
  },
  {
    name: "Battleaxe",
    model: "ax",
    tintHex: 0xffd9a0,
    cooldownMs: 0,
    range: 3.4,
    damage: 5,
    tracerColor: 0xffd9a0,
    impactColor: 0xffb877,
    muzzleColor: 0xffd9a0,
    crit: 0.14,
    critMult: 2.3,
    melee: {
      reach: 3.4,
      arcDeg: 60,
      knockback: 9,
      staminaCost: 20,
      comboWindowMs: 650,
      combo: [
        { windupMs: 150, activeMs: 110, recoverMs: 300, damageMul: 1 },
        { windupMs: 210, activeMs: 150, recoverMs: 440, damageMul: 1.6 },
      ],
    },
  },
  {
    name: "Warmace",
    model: "mace",
    tintHex: 0xd7c8ff,
    cooldownMs: 0,
    range: 3.0,
    damage: 5,
    tracerColor: 0xd7c8ff,
    impactColor: 0xc4b0ff,
    muzzleColor: 0xd7c8ff,
    crit: 0.1,
    critMult: 2.4,
    melee: {
      reach: 3.0,
      arcDeg: 55,
      knockback: 12,
      staminaCost: 21,
      comboWindowMs: 650,
      combo: [
        { windupMs: 170, activeMs: 120, recoverMs: 320, damageMul: 1 },
        { windupMs: 240, activeMs: 150, recoverMs: 480, damageMul: 1.7 },
      ],
    },
  },
  {
    name: "Club",
    model: "club",
    tintHex: 0xc9a978,
    cooldownMs: 0,
    range: 2.8,
    damage: 4,
    tracerColor: 0xc9a978,
    impactColor: 0xb8965f,
    muzzleColor: 0xc9a978,
    crit: 0.08,
    critMult: 2,
    melee: {
      reach: 2.8,
      arcDeg: 55,
      knockback: 7,
      staminaCost: 14,
      comboWindowMs: 600,
      combo: [
        { windupMs: 120, activeMs: 100, recoverMs: 240, damageMul: 1 },
        { windupMs: 150, activeMs: 110, recoverMs: 320, damageMul: 1.3 },
      ],
    },
  },
  {
    name: "Dagger",
    model: "dagger",
    tintHex: 0xa8ffd0,
    cooldownMs: 0,
    range: 2.2,
    damage: 2,
    tracerColor: 0xa8ffd0,
    impactColor: 0x8fffc0,
    muzzleColor: 0xa8ffd0,
    crit: 0.3,
    critMult: 2.6,
    melee: {
      reach: 2.2,
      arcDeg: 42,
      knockback: 3,
      staminaCost: 8,
      comboWindowMs: 550,
      combo: [
        { windupMs: 70, activeMs: 80, recoverMs: 150, damageMul: 1, dir: "right" },
        { windupMs: 70, activeMs: 80, recoverMs: 160, damageMul: 1.1, dir: "left" },
        { windupMs: 90, activeMs: 90, recoverMs: 240, damageMul: 1.5, dir: "thrust" },
      ],
    },
  },
  {
    name: "Spear",
    model: "spear",
    tintHex: 0xffe08a,
    cooldownMs: 0,
    range: 5.2,
    damage: 4,
    tracerColor: 0xffe08a,
    impactColor: 0xffd27a,
    muzzleColor: 0xffe08a,
    crit: 0.16,
    critMult: 2.2,
    melee: {
      reach: 5.2,
      arcDeg: 32,
      knockback: 6,
      staminaCost: 16,
      comboWindowMs: 650,
      combo: [
        { windupMs: 130, activeMs: 100, recoverMs: 280, damageMul: 1, reachMul: 1.1, dir: "thrust" },
        { windupMs: 180, activeMs: 140, recoverMs: 420, damageMul: 1.4, arcMul: 1.6, dir: "right" },
      ],
    },
  },
  {
    name: "Shield",
    model: "shield",
    tintHex: 0x9fd8ff,
    cooldownMs: 0,
    range: 2.0,
    damage: 2,
    tracerColor: 0x9fd8ff,
    impactColor: 0x9fd8ff,
    muzzleColor: 0x9fd8ff,
    crit: 0.05,
    critMult: 1.6,
    melee: {
      reach: 2.0,
      arcDeg: 50,
      knockback: 14,
      staminaCost: 22,
      comboWindowMs: 600,
      combo: [{ windupMs: 160, activeMs: 120, recoverMs: 360, damageMul: 1, dir: "thrust" }],
    },
  },
  // -------------------------------------------------------------------------
  // Voxel RPG pack — the smithy display weapons made equippable. All share the
  // existing melee controller/combo FSM (the Bow rides the ranged path with a
  // nock-per-shot magazine). Names must stay unique across the arsenal: the
  // pack's greatsword/battleaxe/shield use flavor names (Claymore/Broadaxe/
  // Round Shield) to avoid colliding with the original arsenal entries.
  // -------------------------------------------------------------------------
  {
    name: "Torch",
    model: "rpgTorch",
    tintHex: 0xffa54a,
    cooldownMs: 0,
    range: 2.4,
    damage: 2,
    tracerColor: 0xffa54a,
    impactColor: 0xff8a3a,
    muzzleColor: 0xffc27a,
    crit: 0.08,
    critMult: 2,
    damageType: "fire",
    melee: {
      reach: 2.4,
      arcDeg: 50,
      knockback: 4,
      staminaCost: 10,
      comboWindowMs: 550,
      combo: [
        { windupMs: 100, activeMs: 90, recoverMs: 200, damageMul: 1 },
        { windupMs: 120, activeMs: 100, recoverMs: 260, damageMul: 1.3 },
      ],
    },
  },
  {
    name: "Gem Staff",
    model: "rpgGemStaff",
    tintHex: 0xff6ad5,
    cooldownMs: 0,
    range: 3.6,
    damage: 4,
    tracerColor: 0xff6ad5,
    impactColor: 0xff4ac5,
    muzzleColor: 0xff9ae5,
    crit: 0.14,
    critMult: 2.3,
    damageType: "arcane",
    melee: {
      reach: 3.6,
      arcDeg: 60,
      knockback: 8,
      staminaCost: 16,
      comboWindowMs: 650,
      combo: [
        { windupMs: 140, activeMs: 110, recoverMs: 280, damageMul: 1 },
        { windupMs: 160, activeMs: 120, recoverMs: 320, damageMul: 1.2, arcMul: 1.2 },
        { windupMs: 220, activeMs: 150, recoverMs: 440, damageMul: 1.7 },
      ],
    },
  },
  {
    name: "Staff",
    model: "rpgStaff",
    tintHex: 0xd8b98a,
    cooldownMs: 0,
    range: 3.8,
    damage: 3,
    tracerColor: 0xd8b98a,
    impactColor: 0xc8a878,
    muzzleColor: 0xe8d0a8,
    crit: 0.12,
    critMult: 2,
    melee: {
      reach: 3.8,
      arcDeg: 65,
      knockback: 7,
      staminaCost: 13,
      comboWindowMs: 600,
      combo: [
        { windupMs: 110, activeMs: 100, recoverMs: 220, damageMul: 1 },
        { windupMs: 110, activeMs: 100, recoverMs: 230, damageMul: 1.1, arcMul: 1.15 },
        { windupMs: 160, activeMs: 130, recoverMs: 340, damageMul: 1.5, reachMul: 1.1 },
      ],
    },
  },
  {
    name: "Shepherd's Crook",
    model: "rpgCrook",
    tintHex: 0xc9a978,
    cooldownMs: 0,
    range: 4.0,
    damage: 3,
    tracerColor: 0xc9a978,
    impactColor: 0xb8965f,
    muzzleColor: 0xd9bc90,
    crit: 0.1,
    critMult: 2.1,
    melee: {
      reach: 4.0,
      arcDeg: 45,
      knockback: 10,
      staminaCost: 15,
      comboWindowMs: 650,
      combo: [
        { windupMs: 130, activeMs: 100, recoverMs: 260, damageMul: 1, reachMul: 1.05 },
        { windupMs: 180, activeMs: 140, recoverMs: 400, damageMul: 1.5 },
      ],
    },
  },
  {
    name: "Baton",
    model: "rpgBaton",
    tintHex: 0xd0a060,
    cooldownMs: 0,
    range: 2.6,
    damage: 3,
    tracerColor: 0xd0a060,
    impactColor: 0xc09050,
    muzzleColor: 0xe0b880,
    crit: 0.1,
    critMult: 2,
    melee: {
      reach: 2.6,
      arcDeg: 50,
      knockback: 6,
      staminaCost: 10,
      comboWindowMs: 550,
      combo: [
        { windupMs: 90, activeMs: 85, recoverMs: 180, damageMul: 1 },
        { windupMs: 100, activeMs: 90, recoverMs: 210, damageMul: 1.15 },
        { windupMs: 130, activeMs: 110, recoverMs: 300, damageMul: 1.45 },
      ],
    },
  },
  {
    // Ranged: rides the existing hitscan gun path — a nock-per-shot "magazine"
    // gives the draw-fire-nock cadence without a new projectile system.
    name: "Bow",
    model: "rpgBow",
    cooldownMs: 800,
    range: 260,
    damage: 4,
    tracerColor: 0xd8c8a0,
    impactColor: 0xc8b890,
    muzzleColor: 0xe8d8b0,
    magazine: 1,
    reserve: 40,
    reloadMs: 900,
    pellets: 1,
    spreadDeg: 0,
    adsSpreadMul: 0,
    moveSpreadDeg: 0,
    recoilPitch: 0.003,
    recoilYaw: 0.001,
    recoilRecover: 12,
    automatic: false,
    adsFov: 58,
    crit: 0.2,
    critMult: 2.4,
  },
  {
    name: "Mallet",
    model: "rpgMallet",
    tintHex: 0xd8c8a0,
    cooldownMs: 0,
    range: 2.8,
    damage: 4,
    tracerColor: 0xd8c8a0,
    impactColor: 0xc8b890,
    muzzleColor: 0xe8d8b0,
    crit: 0.1,
    critMult: 2.2,
    melee: {
      reach: 2.8,
      arcDeg: 55,
      knockback: 10,
      staminaCost: 17,
      comboWindowMs: 600,
      combo: [
        { windupMs: 150, activeMs: 110, recoverMs: 300, damageMul: 1 },
        { windupMs: 210, activeMs: 140, recoverMs: 420, damageMul: 1.6 },
      ],
    },
  },
  {
    name: "Morningstar",
    model: "rpgMorningstar",
    tintHex: 0xc0c8d8,
    cooldownMs: 0,
    range: 3.0,
    damage: 5,
    tracerColor: 0xc0c8d8,
    impactColor: 0xb0b8c8,
    muzzleColor: 0xd0d8e8,
    crit: 0.12,
    critMult: 2.3,
    melee: {
      reach: 3.0,
      arcDeg: 55,
      knockback: 11,
      staminaCost: 20,
      comboWindowMs: 650,
      combo: [
        { windupMs: 170, activeMs: 120, recoverMs: 320, damageMul: 1 },
        { windupMs: 240, activeMs: 150, recoverMs: 470, damageMul: 1.65 },
      ],
    },
  },
  {
    name: "Warhammer",
    model: "rpgWarhammer",
    tintHex: 0xaab4c4,
    cooldownMs: 0,
    range: 3.2,
    damage: 6,
    tracerColor: 0xaab4c4,
    impactColor: 0x9aa4b4,
    muzzleColor: 0xbac4d4,
    crit: 0.1,
    critMult: 2.4,
    melee: {
      reach: 3.2,
      arcDeg: 60,
      knockback: 13,
      staminaCost: 24,
      comboWindowMs: 700,
      combo: [
        { windupMs: 200, activeMs: 130, recoverMs: 380, damageMul: 1 },
        { windupMs: 280, activeMs: 170, recoverMs: 540, damageMul: 1.8 },
      ],
    },
  },
  {
    name: "Cleaver",
    model: "rpgCleaver",
    tintHex: 0xd8d8e0,
    cooldownMs: 0,
    range: 2.3,
    damage: 3,
    tracerColor: 0xd8d8e0,
    impactColor: 0xc8c8d0,
    muzzleColor: 0xe8e8f0,
    crit: 0.22,
    critMult: 2.4,
    melee: {
      reach: 2.3,
      arcDeg: 45,
      knockback: 4,
      staminaCost: 9,
      comboWindowMs: 550,
      combo: [
        { windupMs: 80, activeMs: 85, recoverMs: 160, damageMul: 1 },
        { windupMs: 85, activeMs: 85, recoverMs: 180, damageMul: 1.1 },
        { windupMs: 110, activeMs: 95, recoverMs: 260, damageMul: 1.5 },
      ],
    },
  },
  {
    name: "Shortsword",
    model: "rpgShortsword",
    tintHex: 0xbfe3ff,
    cooldownMs: 0,
    range: 2.8,
    damage: 3,
    tracerColor: 0xbfe3ff,
    impactColor: 0xafd3ef,
    muzzleColor: 0xcff3ff,
    crit: 0.16,
    critMult: 2.2,
    melee: {
      reach: 2.8,
      arcDeg: 55,
      knockback: 5,
      staminaCost: 12,
      comboWindowMs: 600,
      combo: [
        { windupMs: 100, activeMs: 95, recoverMs: 210, damageMul: 1 },
        { windupMs: 110, activeMs: 100, recoverMs: 230, damageMul: 1.15 },
        { windupMs: 150, activeMs: 120, recoverMs: 320, damageMul: 1.5 },
      ],
    },
  },
  {
    name: "Broadaxe",
    model: "rpgBroadaxe",
    tintHex: 0xffd9a0,
    cooldownMs: 0,
    range: 3.4,
    damage: 5,
    tracerColor: 0xffd9a0,
    impactColor: 0xffb877,
    muzzleColor: 0xffe9c0,
    crit: 0.14,
    critMult: 2.3,
    melee: {
      reach: 3.4,
      arcDeg: 65,
      knockback: 9,
      staminaCost: 21,
      comboWindowMs: 650,
      combo: [
        { windupMs: 160, activeMs: 115, recoverMs: 310, damageMul: 1 },
        { windupMs: 220, activeMs: 155, recoverMs: 450, damageMul: 1.65, arcMul: 1.15 },
      ],
    },
  },
  {
    name: "Hatchet",
    model: "rpgHatchet",
    tintHex: 0xe0c8a8,
    cooldownMs: 0,
    range: 2.6,
    damage: 3,
    tracerColor: 0xe0c8a8,
    impactColor: 0xd0b898,
    muzzleColor: 0xf0d8b8,
    crit: 0.15,
    critMult: 2.3,
    melee: {
      reach: 2.6,
      arcDeg: 50,
      knockback: 5,
      staminaCost: 11,
      comboWindowMs: 550,
      combo: [
        { windupMs: 95, activeMs: 90, recoverMs: 190, damageMul: 1 },
        { windupMs: 105, activeMs: 95, recoverMs: 220, damageMul: 1.2 },
        { windupMs: 140, activeMs: 110, recoverMs: 300, damageMul: 1.5 },
      ],
    },
  },
  {
    name: "Longsword",
    model: "rpgLongsword",
    tintHex: 0xcfe0ff,
    cooldownMs: 0,
    range: 3.4,
    damage: 4,
    tracerColor: 0xcfe0ff,
    impactColor: 0xbfd0ef,
    muzzleColor: 0xdff0ff,
    crit: 0.15,
    critMult: 2.2,
    melee: {
      reach: 3.4,
      arcDeg: 60,
      knockback: 6,
      staminaCost: 15,
      comboWindowMs: 650,
      combo: [
        { windupMs: 120, activeMs: 105, recoverMs: 240, damageMul: 1 },
        { windupMs: 130, activeMs: 110, recoverMs: 260, damageMul: 1.15, arcMul: 1.1 },
        { windupMs: 180, activeMs: 140, recoverMs: 380, damageMul: 1.6, reachMul: 1.1 },
      ],
    },
  },
  {
    name: "Katana",
    model: "rpgKatana",
    tintHex: 0xe8f4ff,
    cooldownMs: 0,
    range: 3.3,
    damage: 4,
    tracerColor: 0xe8f4ff,
    impactColor: 0xd8e4ef,
    muzzleColor: 0xf8ffff,
    crit: 0.25,
    critMult: 2.5,
    melee: {
      reach: 3.3,
      arcDeg: 55,
      knockback: 4,
      staminaCost: 13,
      comboWindowMs: 600,
      combo: [
        { windupMs: 90, activeMs: 95, recoverMs: 190, damageMul: 1 },
        { windupMs: 95, activeMs: 95, recoverMs: 200, damageMul: 1.1 },
        { windupMs: 130, activeMs: 115, recoverMs: 300, damageMul: 1.6, arcMul: 1.2 },
      ],
    },
  },
  {
    name: "Machete",
    model: "rpgMachete",
    tintHex: 0xc8e8d0,
    cooldownMs: 0,
    range: 3.0,
    damage: 3,
    tracerColor: 0xc8e8d0,
    impactColor: 0xb8d8c0,
    muzzleColor: 0xd8f8e0,
    crit: 0.14,
    critMult: 2.2,
    melee: {
      reach: 3.0,
      arcDeg: 60,
      knockback: 5,
      staminaCost: 12,
      comboWindowMs: 600,
      combo: [
        { windupMs: 105, activeMs: 100, recoverMs: 220, damageMul: 1 },
        { windupMs: 115, activeMs: 105, recoverMs: 240, damageMul: 1.2, arcMul: 1.1 },
      ],
    },
  },
  {
    name: "Claymore",
    model: "rpgClaymore",
    tintHex: 0xd0d8ff,
    cooldownMs: 0,
    range: 4.0,
    damage: 6,
    tracerColor: 0xd0d8ff,
    impactColor: 0xc0c8ef,
    muzzleColor: 0xe0e8ff,
    crit: 0.15,
    critMult: 2.2,
    melee: {
      reach: 4.0,
      arcDeg: 75,
      knockback: 9,
      staminaCost: 23,
      comboWindowMs: 700,
      combo: [
        { windupMs: 160, activeMs: 125, recoverMs: 300, damageMul: 1 },
        { windupMs: 170, activeMs: 130, recoverMs: 320, damageMul: 1.15, arcMul: 1.1 },
        { windupMs: 250, activeMs: 170, recoverMs: 480, damageMul: 1.85, reachMul: 1.1 },
      ],
    },
  },
  {
    name: "Round Shield",
    model: "rpgRoundShield",
    tintHex: 0xd9b380,
    cooldownMs: 0,
    range: 2.0,
    damage: 2,
    tracerColor: 0xd9b380,
    impactColor: 0xc9a370,
    muzzleColor: 0xe9c390,
    crit: 0.05,
    critMult: 1.6,
    melee: {
      reach: 2.0,
      arcDeg: 50,
      knockback: 14,
      staminaCost: 22,
      comboWindowMs: 600,
      combo: [{ windupMs: 160, activeMs: 120, recoverMs: 360, damageMul: 1, dir: "thrust" }],
    },
  },
  {
    name: "Broom",
    model: "rpgBroom",
    tintHex: 0xc8a878,
    cooldownMs: 0,
    range: 3.2,
    damage: 2,
    tracerColor: 0xc8a878,
    impactColor: 0xb89868,
    muzzleColor: 0xd8b888,
    crit: 0.08,
    critMult: 2,
    melee: {
      reach: 3.2,
      arcDeg: 70,
      knockback: 8,
      staminaCost: 10,
      comboWindowMs: 550,
      combo: [
        { windupMs: 100, activeMs: 95, recoverMs: 200, damageMul: 1, arcMul: 1.2 },
        { windupMs: 130, activeMs: 110, recoverMs: 280, damageMul: 1.3, arcMul: 1.3 },
      ],
    },
  },
];

/** Convert a 24-bit RGB int to a `#rrggbb` hex string. */
function hex(n: number): string {
  return `#${(n & 0xffffff).toString(16).padStart(6, "0")}`;
}

/** One weapon as exposed by the read-only arsenal API (hex color strings). */
export interface ArsenalCatalogEntry {
  name: string;
  kind: "gun" | "melee";
  model: string | null;
  damage: number;
  range: number;
  cooldownMs: number;
  colors: { tracer: string; impact: string; muzzle: string; effect: string };
  /** Ranged-only stats (null for melee). */
  ranged: {
    magazine: number;
    reserve: number;
    reloadMs: number;
    pellets: number;
    automatic: boolean;
    area: number;
  } | null;
  /** Melee-only profile summary (null for guns). */
  melee: {
    reach: number;
    arcDeg: number;
    knockback: number;
    staminaCost: number;
    comboLength: number;
    comboWindowMs: number;
  } | null;
}

/** Build the serializable arsenal catalog served by `GET /api/arsenal`. */
export function arsenalCatalog(): ArsenalCatalogEntry[] {
  return ARSENAL_SPEC.map((w): ArsenalCatalogEntry => {
    const isMelee = !!w.melee;
    return {
      name: w.name,
      kind: isMelee ? "melee" : "gun",
      model: w.model ?? null,
      damage: w.damage,
      range: w.range,
      cooldownMs: w.cooldownMs,
      colors: {
        tracer: hex(w.tracerColor),
        impact: hex(w.impactColor),
        muzzle: hex(w.muzzleColor),
        effect: hex(w.tintHex ?? w.impactColor),
      },
      ranged: isMelee
        ? null
        : {
            magazine: w.magazine ?? 0,
            reserve: w.reserve ?? 0,
            reloadMs: w.reloadMs ?? 0,
            pellets: w.pellets ?? 1,
            automatic: w.automatic ?? false,
            area: w.area ?? 0,
          },
      melee: w.melee
        ? {
            reach: w.melee.reach,
            arcDeg: w.melee.arcDeg,
            knockback: w.melee.knockback,
            staminaCost: w.melee.staminaCost,
            comboLength: w.melee.combo.length,
            comboWindowMs: w.melee.comboWindowMs,
          }
        : null,
    };
  });
}

// Warlords → voxel migration (non-class prefabs only). Class kits stay on Warlords.
export {
  WARLORDS_CLASS_WEAPON_TYPES,
  isWarlordsClassWeaponType,
  VOXEL_MIGRATED_PREFABS,
  assertNoClassKitsInMigration,
  voxelPrefabIconUrl,
  voxelMigratedDropDefs,
  type VoxelMigratedPrefab,
  type WarlordsClassWeaponType,
} from "./warlordsVoxelMigration";
