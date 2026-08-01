// ---------------------------------------------------------------------------
// Visual THEME / SKIN system for the in-game UI.
//
// A theme is purely cosmetic chrome on top of the data-driven game UI: it does
// NOT change what widgets/menus/items exist (that is `genre` + the op model),
// only how the HUD, panels and menus LOOK — fonts, panel framing, corner
// radius, surface tint and accent glow.
//
// Themes are expressed as CSS custom properties injected on a wrapper element
// (see GameUiRoot). Components read the `--gu-*` vars so a single switch
// restyles every surface at once. Fonts are loaded in index.html.
// ---------------------------------------------------------------------------

import type { CSSProperties } from "react";

export type ThemeId = "studio" | "cyberpunk" | "rpg" | "fantasy" | "tactical";

export interface UiTheme {
  id: ThemeId;
  label: string;
  blurb: string;
  /** Body / default font stack for all UI text. */
  font: string;
  /** Display font stack for titles and headings. */
  display: string;
  /** Panel corner radius (CSS length). */
  radius: string;
  /** Panel surface background. */
  surface: string;
  /** Base panel border color (used when `accentBorder` is false). */
  border: string;
  /** Letter spacing applied to display/heading text. */
  letter: string;
  /** Whether headings should be uppercased. */
  uppercase: boolean;
  /** When true, panel borders tint with the live accent color. */
  accentBorder: boolean;
  /** Builds the panel glow box-shadow from the live accent color. */
  glow: (accent: string) => string;
}

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(124, 92, 255, ${alpha})`;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const THEMES: UiTheme[] = [
  {
    id: "studio",
    label: "Studio",
    blurb: "Clean modern dark",
    font: "'Inter', sans-serif",
    display: "'Inter', sans-serif",
    radius: "12px",
    surface: "rgba(0, 0, 0, 0.5)",
    border: "rgba(255, 255, 255, 0.12)",
    letter: "normal",
    uppercase: false,
    accentBorder: false,
    glow: () => "none",
  },
  {
    id: "cyberpunk",
    label: "Cyberpunk",
    blurb: "Neon pixel HUD",
    font: "'VT323', 'Inter', monospace",
    display: "'Press Start 2P', 'VT323', monospace",
    radius: "0px",
    surface: "rgba(6, 10, 22, 0.74)",
    border: "rgba(0, 255, 240, 0.4)",
    letter: "0.04em",
    uppercase: true,
    accentBorder: true,
    glow: (a) => `0 0 0 1px ${hexToRgba(a, 0.6)}, 0 0 16px ${hexToRgba(a, 0.35)}`,
  },
  {
    id: "rpg",
    label: "RPG",
    blurb: "Ornate gilded frames",
    font: "'EB Garamond', Georgia, serif",
    display: "'Cinzel Decorative', 'Cinzel', serif",
    radius: "14px",
    surface: "rgba(26, 18, 9, 0.76)",
    border: "rgba(214, 173, 96, 0.5)",
    letter: "0.02em",
    uppercase: false,
    accentBorder: false,
    glow: () =>
      "0 0 0 1px rgba(214, 173, 96, 0.35), inset 0 0 18px rgba(214, 173, 96, 0.12)",
  },
  {
    id: "fantasy",
    label: "Fantasy",
    blurb: "Warm parchment",
    font: "'EB Garamond', Georgia, serif",
    display: "'Cinzel', serif",
    radius: "10px",
    surface: "rgba(32, 26, 16, 0.72)",
    border: "rgba(201, 170, 113, 0.42)",
    letter: "0.03em",
    uppercase: false,
    accentBorder: false,
    glow: (a) => `0 0 14px ${hexToRgba(a, 0.2)}`,
  },
  {
    id: "tactical",
    label: "Tactical",
    blurb: "FPS / hardline sci-fi",
    font: "'Rajdhani', 'Inter', sans-serif",
    display: "'Oxanium', 'Rajdhani', sans-serif",
    radius: "2px",
    surface: "rgba(8, 12, 14, 0.72)",
    border: "rgba(255, 255, 255, 0.14)",
    letter: "0.06em",
    uppercase: true,
    accentBorder: true,
    glow: (a) => `0 0 0 1px ${hexToRgba(a, 0.5)}, 0 2px 18px ${hexToRgba(a, 0.18)}`,
  },
];

export const THEME_BY_ID: Record<ThemeId, UiTheme> = Object.fromEntries(
  THEMES.map((t) => [t.id, t]),
) as Record<ThemeId, UiTheme>;

export const DEFAULT_THEME: ThemeId = "studio";

const THEME_IDS = new Set<string>(THEMES.map((t) => t.id));

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === "string" && THEME_IDS.has(v);
}

export function getTheme(id: ThemeId | string | undefined): UiTheme {
  return (id && THEME_BY_ID[id as ThemeId]) || THEME_BY_ID[DEFAULT_THEME];
}

/**
 * CSS custom properties + base font for a theme, parameterized by the live
 * accent color. Spread onto the wrapper element's `style`.
 */
export function themeStyle(theme: UiTheme, accent: string): CSSProperties {
  const vars: Record<string, string> = {
    fontFamily: theme.font,
    "--gu-font": theme.font,
    "--gu-display": theme.display,
    "--gu-radius": theme.radius,
    "--gu-surface": theme.surface,
    "--gu-border": theme.accentBorder ? hexToRgba(accent, 0.55) : theme.border,
    "--gu-glow": theme.glow(accent),
    "--gu-letter": theme.letter,
    "--gu-transform": theme.uppercase ? "uppercase" : "none",
  };
  return vars as CSSProperties;
}

/** Inline style for a themed heading (display font + spacing + transform). */
export const HEADING_STYLE: CSSProperties = {
  fontFamily: "var(--gu-display)",
  letterSpacing: "var(--gu-letter)",
  textTransform: "var(--gu-transform)" as CSSProperties["textTransform"],
};

/** Inline style for a themed surface (radius + border + glow). */
export const SURFACE_STYLE: CSSProperties = {
  borderRadius: "var(--gu-radius)",
  borderColor: "var(--gu-border)",
  boxShadow: "var(--gu-glow)",
};
