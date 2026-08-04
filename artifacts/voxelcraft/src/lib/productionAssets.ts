/**
 * Production asset delivery SSOT — critical preload set for play quality.
 *
 * Stack:
 * - SPA local: `/assets/*` (box_hero, TVS, structures, UI)
 * - CDN: `https://assets.grudge-studio.com` (grudge6 races, shells, fleet)
 * - Env: VITE_CDN_BASE / VITE_ASSET_BASE_URL (optional override)
 *
 * Preload order: explorer → combat weapons → nature/buildings used by seeds.
 */
import { CHARACTERS, PROPS, findModelDef, type ModelDef } from "@workspace/asset-catalog";
import { getTemplate } from "./modelLibrary";
import { CDN_ASSET_BASE } from "./renderPipeline";

/** Must load before first Play session for body + combat readability. */
export const CRITICAL_CHARACTER_KEYS = [
  "box_hero",
  "grudge6_human",
  "grudge6_orc",
  "grudge6_elf",
  "grudge6_dwarf",
  "grudge6_barbarian",
  "grudge6_undead",
] as const;

/** Common held / enemy weapons. */
export const CRITICAL_WEAPON_KEYS = [
  "sword",
  "iron_sword",
  "wood_sword",
  "staff",
  "bow",
  "crossbow",
  "axe",
  "pickaxe",
] as const;

/** Buildings / landmarks often present on home + survival seeds. */
export const CRITICAL_BUILDING_KEYS = [
  "cottage",
  "shop",
  "blacksmith",
  "well",
  "fence",
  "torch",
] as const;

export interface PreloadProgress {
  done: number;
  total: number;
  key: string;
}

function resolveDef(key: string): ModelDef | null {
  return (
    CHARACTERS.find((d) => d.key === key) ||
    PROPS.find((d) => d.key === key) ||
    findModelDef(key) ||
    null
  );
}

/**
 * Warm template cache for critical play assets.
 * Failures are non-fatal (CDN gaps fall through to local/box_hero later).
 */
export async function preloadProductionAssets(
  onProgress?: (p: PreloadProgress) => void,
  opts?: { characters?: boolean; weapons?: boolean; buildings?: boolean },
): Promise<{ ok: string[]; failed: string[] }> {
  const keys: string[] = [];
  if (opts?.characters !== false) keys.push(...CRITICAL_CHARACTER_KEYS);
  if (opts?.weapons !== false) keys.push(...CRITICAL_WEAPON_KEYS);
  if (opts?.buildings !== false) keys.push(...CRITICAL_BUILDING_KEYS);

  const unique = [...new Set(keys)];
  const ok: string[] = [];
  const failed: string[] = [];
  let done = 0;
  const total = unique.length;

  await Promise.all(
    unique.map(async (key) => {
      const def = resolveDef(key);
      if (!def) {
        failed.push(key);
        done++;
        onProgress?.({ done, total, key });
        return;
      }
      try {
        // Short timeout so clearCache + CDN gaps cannot freeze the 48–60% bar
        const t = await getTemplate(def, { timeoutMs: 8_000 });
        if (t) ok.push(key);
        else failed.push(key);
      } catch {
        failed.push(key);
      }
      done++;
      onProgress?.({ done, total, key });
    }),
  );

  return { ok, failed };
}

/** Production env snapshot for diagnostics / loading HUD. */
export function productionEnvSummary(): {
  cdnBase: string;
  spaAssets: string;
  nodeEnv: string;
} {
  const spa =
    (typeof import.meta !== "undefined" &&
      (import.meta.env?.VITE_ASSET_BASE_URL as string | undefined)?.trim()) ||
    `${typeof import.meta !== "undefined" ? import.meta.env?.BASE_URL || "/" : "/"}assets/`;
  return {
    cdnBase: CDN_ASSET_BASE,
    spaAssets: spa,
    nodeEnv:
      (typeof import.meta !== "undefined" && import.meta.env?.MODE) ||
      "unknown",
  };
}

/**
 * Fleet hero visual identity when combat clips are borrowed from Explorer.
 * Race tint keeps heroes distinct while locomotion stays Mixamo-proven.
 */
export const RACE_COMBAT_TINT: Record<string, number> = {
  human: 0xc4a574,
  orc: 0x4a7c3f,
  elf: 0x7ec8a0,
  dwarf: 0xb08050,
  undead: 0x8fbc8f,
  barbarian: 0xc45c26,
  explorer: 0x44c9a8,
  default: 0x44c9a8,
};
