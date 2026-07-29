/**
 * Fleet-wide browser cache control for Mine-Loader / Realms and sibling games.
 *
 * Layers:
 *  1. In-memory model/texture template caches (modelLibrary)
 *  2. THREE.Cache (loader results)
 *  3. Device localStorage (roster soft-cache, optional solo saves)
 *  4. Deploy epoch (`?v=`) appended to CDN URLs so re-uploaded GLBs bust
 *
 * SSOT: GET /api/ssot → version.assetCatalog + version.worldFleet
 * Stamp: /assets/islands/world_deploy_stamp.json (after deploy-world-fleet)
 */

import {
  clearModelTemplateCache,
  setAssetCacheEpoch,
  getAssetCacheEpoch,
} from "./modelLibrary";

export const FLEET_CACHE_KEYS = {
  /** Last applied world-fleet / asset catalog epoch (CDN bust). */
  deployEpoch: "grudge_fleet_deploy_epoch",
  /** Soft roster cache (Builder characters). */
  roster: "grudge_realms_fleet_roster_v2",
  /** Solo/offline device saves prefix. */
  savePrefix: "voxelrealms.save.",
  account: "voxelrealms.account",
  currentWorld: "voxelrealms.currentWorld",
} as const;

export type ClearCacheOptions = {
  /** Drop model/texture/THREE runtime caches (default true). */
  runtime?: boolean;
  /** Drop character roster soft-cache (default true). */
  roster?: boolean;
  /** Drop solo world saves + account blob (default false — destructive). */
  deviceSaves?: boolean;
  /** Force CDN epoch (default: keep or set from arg). */
  epoch?: string;
};

export type ClearCacheResult = {
  runtime: boolean;
  roster: boolean;
  deviceSaves: number;
  epoch: string;
  keysRemoved: string[];
};

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Read last known deploy epoch from device. */
export function getStoredDeployEpoch(): string {
  const ls = safeStorage();
  if (!ls) return "";
  return ls.getItem(FLEET_CACHE_KEYS.deployEpoch) || "";
}

/** Persist + apply CDN bust epoch for loaders. */
export function applyDeployEpoch(epoch: string): void {
  const v = (epoch || "").trim();
  setAssetCacheEpoch(v);
  const ls = safeStorage();
  if (!ls) return;
  if (v) ls.setItem(FLEET_CACHE_KEYS.deployEpoch, v);
  else ls.removeItem(FLEET_CACHE_KEYS.deployEpoch);
}

/**
 * Clear browser-side fleet caches. Safe default: runtime + roster only.
 * Use deviceSaves:true only when the user confirms "reset local worlds".
 */
export function clearFleetCaches(opts: ClearCacheOptions = {}): ClearCacheResult {
  const runtime = opts.runtime !== false;
  const roster = opts.roster !== false;
  const deviceSaves = opts.deviceSaves === true;
  const keysRemoved: string[] = [];

  if (runtime) {
    // Also clears THREE.Cache (see modelLibrary.clearModelTemplateCache).
    clearModelTemplateCache();
  }

  const ls = safeStorage();
  if (ls) {
    if (roster) {
      if (ls.getItem(FLEET_CACHE_KEYS.roster) != null) {
        ls.removeItem(FLEET_CACHE_KEYS.roster);
        keysRemoved.push(FLEET_CACHE_KEYS.roster);
      }
    }
    if (deviceSaves) {
      const doomed: string[] = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (!k) continue;
        if (
          k === FLEET_CACHE_KEYS.account ||
          k === FLEET_CACHE_KEYS.currentWorld ||
          k.startsWith(FLEET_CACHE_KEYS.savePrefix)
        ) {
          doomed.push(k);
        }
      }
      for (const k of doomed) {
        ls.removeItem(k);
        keysRemoved.push(k);
      }
    }
  }

  if (opts.epoch != null) {
    applyDeployEpoch(opts.epoch);
  }

  return {
    runtime,
    roster,
    deviceSaves: deviceSaves ? keysRemoved.filter((k) => k !== FLEET_CACHE_KEYS.roster).length : 0,
    epoch: getAssetCacheEpoch() || getStoredDeployEpoch(),
    keysRemoved,
  };
}

export type WorldDeployStamp = {
  version: string;
  contentHash: string;
  generatedAt: string;
  scale: {
    unit: string;
    humanHeightM: number;
    placement: string;
  };
  completeness: {
    ok: boolean;
    home: number;
    sectors: number;
    sectorsRequired: number;
    lobby: number;
    events: number;
    instances: number;
    missing: string[];
  };
  cdnPrefix: string;
  shells: Array<{ id: string; r2Key?: string; bytes?: number }>;
};

/**
 * Fetch production world deploy stamp (SPA or CDN).
 * Returns null when stamp not published yet.
 */
export async function fetchWorldDeployStamp(
  base = `${import.meta.env.BASE_URL}assets/islands/`,
): Promise<WorldDeployStamp | null> {
  const url = `${base.replace(/\/?$/, "/")}world_deploy_stamp.json`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as WorldDeployStamp;
  } catch {
    return null;
  }
}

export type SsotVersionSlice = {
  assetCatalog?: string;
  worldFleet?: string;
  api?: string;
};

/**
 * Compare SSOT / stamp versions to device epoch.
 * When remote is newer (or different), clear runtime caches and set new epoch.
 */
export function syncDeployEpochFromRemote(remote: {
  worldFleet?: string;
  assetCatalog?: string;
  contentHash?: string;
}): { changed: boolean; epoch: string; cleared: boolean } {
  const epoch =
    (remote.worldFleet || "").trim() ||
    (remote.contentHash || "").trim() ||
    (remote.assetCatalog || "").trim();
  if (!epoch) {
    return { changed: false, epoch: getStoredDeployEpoch(), cleared: false };
  }
  const prev = getStoredDeployEpoch();
  if (prev === epoch) {
    // Still re-apply so in-memory loaders use bust query after hard refresh.
    applyDeployEpoch(epoch);
    return { changed: false, epoch, cleared: false };
  }
  clearFleetCaches({ runtime: true, roster: false, deviceSaves: false, epoch });
  return { changed: true, epoch, cleared: true };
}

/**
 * Boot-time: honor ?clearCache=1|all, restore epoch, pull SSOT + stamp.
 * Call once from main.tsx (fire-and-forget).
 */
export async function bootstrapFleetCache(): Promise<{
  queryClear: boolean;
  sync: { changed: boolean; epoch: string; cleared: boolean } | null;
}> {
  // Restore prior epoch into loaders immediately.
  const stored = getStoredDeployEpoch();
  if (stored) applyDeployEpoch(stored);

  let queryClear = false;
  try {
    const q = new URLSearchParams(globalThis.location?.search || "");
    const hashQ = new URLSearchParams(
      (globalThis.location?.hash || "").includes("?")
        ? (globalThis.location!.hash.split("?")[1] || "")
        : "",
    );
    const flag = q.get("clearCache") || hashQ.get("clearCache");
    // Open handoff can pass fleetEpoch when it detected a new deploy stamp.
    const handoffEpoch = (q.get("fleetEpoch") || hashQ.get("fleetEpoch") || "").trim();
    if (handoffEpoch && handoffEpoch !== getStoredDeployEpoch()) {
      clearFleetCaches({
        runtime: true,
        roster: false,
        deviceSaves: false,
        epoch: handoffEpoch,
      });
      queryClear = true;
    }
    if (flag === "1" || flag === "true" || flag === "runtime") {
      clearFleetCaches({ runtime: true, roster: true, deviceSaves: false });
      queryClear = true;
    } else if (flag === "all") {
      clearFleetCaches({ runtime: true, roster: true, deviceSaves: true });
      queryClear = true;
    }
  } catch {
    /* non-browser */
  }

  let sync: { changed: boolean; epoch: string; cleared: boolean } | null = null;
  try {
    const [ssotRes, stamp] = await Promise.all([
      fetch("/api/ssot", { cache: "no-store" }).catch(() => null),
      fetchWorldDeployStamp(),
    ]);
    let worldFleet: string | undefined;
    let assetCatalog: string | undefined;
    if (ssotRes && ssotRes.ok) {
      const body = (await ssotRes.json()) as {
        version?: SsotVersionSlice;
      };
      worldFleet = body.version?.worldFleet;
      assetCatalog = body.version?.assetCatalog;
    }
    // Prefer stamp.version (content-hash based) over coarse SSOT default.
    sync = syncDeployEpochFromRemote({
      worldFleet: stamp?.version || worldFleet,
      contentHash: stamp?.contentHash,
      assetCatalog,
    });
  } catch {
    sync = null;
  }

  return { queryClear, sync };
}
