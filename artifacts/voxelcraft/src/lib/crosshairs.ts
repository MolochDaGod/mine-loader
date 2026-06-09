/* =====================================================
   CROSSHAIR CATALOG + PREFERENCE MODEL
   The 10 colored Kenney crosshair tilesheets are sliced (build_crosshairs.mjs)
   into per-(style,color) 16px PNGs under public/assets/crosshairs/. This module
   defines the available colors/styles, the per-context shape mapping, and helpers
   to resolve an image URL + a CSS fallback so the Play-mode HUD never goes blank.
===================================================== */

import { ASSET_BASE } from "./modelLibrary";

// route through the shared asset base so crosshairs follow VITE_ASSET_BASE_URL
// (CDN/R2) too, instead of always loading from the local bundle
const CROSSHAIR_BASE = `${ASSET_BASE}crosshairs/`;

export const CROSSHAIR_COLORS = [
  "white",
  "black",
  "red",
  "orange",
  "yellow",
  "green",
  "cyan",
  "blue",
  "purple",
  "pink",
] as const;

export type CrosshairColor = (typeof CROSSHAIR_COLORS)[number];

/** Hex per color (for the CSS fallback reticle when the PNG can't load). */
export const CROSSHAIR_HEX: Record<CrosshairColor, string> = {
  white: "#ffffff",
  black: "#111111",
  red: "#ef4444",
  orange: "#f97316",
  yellow: "#facc15",
  green: "#22c55e",
  cyan: "#22d3ee",
  blue: "#3b82f6",
  purple: "#a855f7",
  pink: "#ec4899",
};

export interface CrosshairStyleDef {
  id: string;
  label: string;
}

/** Selectable base shapes (sliced cells). `precise` doubles as the fixed ADS
 *  reticle; the rest are pickable as the player's default/melee shape. */
export const CROSSHAIR_STYLES: CrosshairStyleDef[] = [
  { id: "cross", label: "Cross" },
  { id: "precise", label: "Precise" },
  { id: "dot", label: "Dot" },
  { id: "circle", label: "Circle" },
  { id: "x", label: "X" },
  { id: "square", label: "Square" },
];

export const CROSSHAIR_STYLE_IDS = CROSSHAIR_STYLES.map((s) => s.id);

/** Shape used for ranged aim (ADS) regardless of the player's chosen style. */
export const ADS_STYLE = "precise";
/** Color swapped in when an enemy is inside the swing arc ("hot"). */
export const HOT_COLOR: CrosshairColor = "red";

export interface CrosshairPref {
  color: CrosshairColor;
  style: string;
}

export const DEFAULT_CROSSHAIR: CrosshairPref = { color: "white", style: "cross" };

/** Coerce an untrusted/legacy value into a valid preference (back-compat). */
export function normalizeCrosshair(raw: unknown): CrosshairPref {
  const r = (raw ?? {}) as Partial<CrosshairPref>;
  const color = CROSSHAIR_COLORS.includes(r.color as CrosshairColor)
    ? (r.color as CrosshairColor)
    : DEFAULT_CROSSHAIR.color;
  const style = CROSSHAIR_STYLE_IDS.includes(r.style ?? "")
    ? (r.style as string)
    : DEFAULT_CROSSHAIR.style;
  return { color, style };
}

export function crosshairUrl(style: string, color: CrosshairColor): string {
  return `${CROSSHAIR_BASE}${style}_${color}.png`;
}

/** Style used when the held item isn't a weapon/tool (placing blocks, food…). */
export const PLACE_STYLE = "dot";

export type CrosshairContext = "default" | "hot" | "ads" | "place" | "ranged";

/** Resolve which (style,color) the HUD should render for the given context.
 *  Color always follows the player's choice (except "hot", which goes red);
 *  shape follows context: ADS and an equipped ranged weapon both force the
 *  precise reticle, a non-weapon held item shows a minimal pointer, and a
 *  melee weapon/tool shows the chosen style. */
export function resolveCrosshair(
  pref: CrosshairPref,
  context: CrosshairContext,
): { style: string; color: CrosshairColor } {
  if (context === "ads") return { style: ADS_STYLE, color: pref.color };
  if (context === "ranged") return { style: ADS_STYLE, color: pref.color };
  if (context === "hot") return { style: pref.style, color: HOT_COLOR };
  if (context === "place") return { style: PLACE_STYLE, color: pref.color };
  return { style: pref.style, color: pref.color };
}
