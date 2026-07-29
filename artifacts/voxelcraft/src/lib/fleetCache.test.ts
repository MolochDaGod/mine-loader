import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  clearFleetCaches,
  applyDeployEpoch,
  getStoredDeployEpoch,
  syncDeployEpochFromRemote,
  FLEET_CACHE_KEYS,
} from "./fleetCache";
import { getAssetCacheEpoch, withAssetCacheBust } from "./modelLibrary";

describe("fleetCache", () => {
  beforeEach(() => {
    localStorage.clear();
    applyDeployEpoch("");
  });

  afterEach(() => {
    localStorage.clear();
    applyDeployEpoch("");
  });

  it("applyDeployEpoch persists and sets loader epoch", () => {
    applyDeployEpoch("2026-07-29.abc");
    expect(getStoredDeployEpoch()).toBe("2026-07-29.abc");
    expect(getAssetCacheEpoch()).toBe("2026-07-29.abc");
    expect(withAssetCacheBust("https://cdn.example/x.glb")).toContain("v=2026-07-29.abc");
  });

  it("withAssetCacheBust is idempotent when v= already present", () => {
    applyDeployEpoch("e1");
    expect(withAssetCacheBust("https://cdn.example/x.glb?v=old")).toBe(
      "https://cdn.example/x.glb?v=old",
    );
  });

  it("syncDeployEpochFromRemote clears when epoch changes", () => {
    applyDeployEpoch("old");
    localStorage.setItem(FLEET_CACHE_KEYS.roster, "[]");
    const r = syncDeployEpochFromRemote({ worldFleet: "new-epoch" });
    expect(r.changed).toBe(true);
    expect(r.cleared).toBe(true);
    expect(getStoredDeployEpoch()).toBe("new-epoch");
    // roster kept on epoch-only sync (clearFleetCaches roster:false)
    expect(localStorage.getItem(FLEET_CACHE_KEYS.roster)).toBe("[]");
  });

  it("clearFleetCaches can drop roster", () => {
    localStorage.setItem(FLEET_CACHE_KEYS.roster, "[]");
    const r = clearFleetCaches({ runtime: true, roster: true, deviceSaves: false });
    expect(r.keysRemoved).toContain(FLEET_CACHE_KEYS.roster);
    expect(localStorage.getItem(FLEET_CACHE_KEYS.roster)).toBeNull();
  });

  it("clearFleetCaches deviceSaves removes save keys", () => {
    localStorage.setItem("voxelrealms.save.guest", "{}");
    localStorage.setItem(FLEET_CACHE_KEYS.currentWorld, "{}");
    const r = clearFleetCaches({ runtime: false, roster: false, deviceSaves: true });
    expect(r.deviceSaves).toBeGreaterThan(0);
    expect(localStorage.getItem("voxelrealms.save.guest")).toBeNull();
  });
});
