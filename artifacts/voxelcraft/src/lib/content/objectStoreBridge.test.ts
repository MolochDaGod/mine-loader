import { describe, expect, it } from "vitest";
import {
  assertVoxelWeaponAllowed,
  buildableAsProp,
  catalogPlaceType,
  resolveStationMesh,
} from "./objectStoreBridge";

describe("objectStoreBridge", () => {
  it("rewrites dead station keys to shipped meshes", () => {
    expect(resolveStationMesh("workbench")).toBe("stations/workbench_advanced");
    expect(resolveStationMesh("forge")).toBe("blacksmith/forge");
    expect(resolveStationMesh("shelving_unit")).toBe("crate");
  });

  it("prefixes Codex slugs and leaves terrain bare", () => {
    expect(catalogPlaceType("alloy-frame")).toBe("cat:alloy-frame");
    expect(catalogPlaceType("cat:alloy-frame")).toBe("cat:alloy-frame");
    expect(catalogPlaceType("stone")).toBe("stone");
  });

  it("rejects Warlords class kits", () => {
    expect(() => assertVoxelWeaponAllowed("WAND")).toThrow(/class kit/);
    expect(() => assertVoxelWeaponAllowed("SWORD")).not.toThrow();
  });

  it("emits props for buildable prefabs", () => {
    const prop = buildableAsProp("fortress/armoury", { x: 0, y: 1, z: 0 });
    expect(prop.kind).toBe("buildable");
    expect(prop.model).toBe("fortress/armoury");
  });
});
