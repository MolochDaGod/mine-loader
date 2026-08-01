import type { DamageType } from "./stats";

// ---------------------------------------------------------------------------
// Destiny-style ability kit — pure data (no THREE, no Engine import) so the
// numbers and element mapping are headlessly testable and the HUD/engine can
// never disagree. Three elements (Solar / Arc / Void) color every ability:
// the equipped weapon deterministically carries one element, and the grenade,
// super, and charged-shot VFX all pick up that element's palette.
// ---------------------------------------------------------------------------

export type Element = "solar" | "arc" | "void";

export interface ElementDef {
  id: Element;
  label: string;
  /** Accent color (hex int) used for tracers, bursts, and HUD tinting. */
  color: number;
  /** CSS color string for the React HUD (same value as `color`). */
  css: string;
  /** Combat damage type the element resolves as. */
  dtype: DamageType;
  /** Spell-preset id for the grenade detonation VFX. */
  grenadeSpell: string;
  /** Spell-preset id for the super detonation VFX. */
  superSpell: string;
}

export const ELEMENTS: Record<Element, ElementDef> = {
  solar: {
    id: "solar",
    label: "Solar",
    color: 0xff7a1e,
    css: "#ff7a1e",
    dtype: "fire",
    grenadeSpell: "solar_grenade",
    superSpell: "solar_super",
  },
  arc: {
    id: "arc",
    label: "Arc",
    color: 0x7df9ff,
    css: "#7df9ff",
    dtype: "arcane",
    grenadeSpell: "arc_grenade",
    superSpell: "arc_super",
  },
  void: {
    id: "void",
    label: "Void",
    color: 0xb784ff,
    css: "#b784ff",
    dtype: "arcane",
    grenadeSpell: "void_grenade",
    superSpell: "void_super",
  },
};

const ELEMENT_ORDER: Element[] = ["solar", "arc", "void"];

/**
 * Deterministically pair a weapon with an element (Destiny weapons carry a
 * fixed element). Stable string hash of the weapon name → one of the three
 * elements, so the same gun always glows the same color across sessions.
 */
export function weaponElement(weaponName: string): Element {
  let h = 0;
  for (let i = 0; i < weaponName.length; i++) {
    h = (h * 31 + weaponName.charCodeAt(i)) | 0;
  }
  return ELEMENT_ORDER[Math.abs(h) % ELEMENT_ORDER.length];
}

/** Grenade ability (hotkey T): lobbed elemental AoE on a flat cooldown. */
export const GRENADE = {
  cooldownMs: 8000,
  damage: 32,
  aoe: 4.5,
  /** Flight time scaling (grenade-feel lob), capped. */
  flightMsBase: 140,
  flightMsPerVoxel: 24,
  flightMsCap: 950,
} as const;

/** Super ability (hotkey Y): screen-clearing nova, charged by combat. */
export const SUPER = {
  /** Energy cost of a full super (the meter runs 0..this). */
  max: 100,
  damage: 75,
  aoe: 8,
  /** Energy gained per connecting hit / per kill / trickle per second. */
  gainPerHit: 3,
  gainPerKill: 12,
  tricklePerSec: 1.25,
} as const;

/** Charged ("fusion") shot: hold fire on a semi-auto weapon, release to blast. */
export const CHARGE_SHOT = {
  /** Held ms before charging starts (a tap stays a normal shot). */
  minHoldMs: 300,
  /** Held ms (past minHold) for a full charge. */
  chargeMs: 900,
  /** Damage multiplier over weapon damage at full charge (linear from 1). */
  maxMultiplier: 2.5,
  /** AoE radius (voxels) at full charge (linear from 0). */
  maxAoe: 3,
  /** Extra ammo a charged release consumes (beyond the opening shot). */
  ammoCost: 2,
} as const;

/** 0..1 charge fraction for a trigger held `heldMs`. */
export function chargeFraction(heldMs: number): number {
  if (heldMs <= CHARGE_SHOT.minHoldMs) return 0;
  return Math.min(1, (heldMs - CHARGE_SHOT.minHoldMs) / CHARGE_SHOT.chargeMs);
}

/** Damage + AoE a charged release deals for a given charge fraction. */
export function chargedShotSpec(
  weaponDamage: number,
  frac: number,
): { damage: number; aoe: number } {
  const f = Math.max(0, Math.min(1, frac));
  return {
    damage: Math.round(weaponDamage * (1 + (CHARGE_SHOT.maxMultiplier - 1) * f)),
    aoe: CHARGE_SHOT.maxAoe * f,
  };
}
