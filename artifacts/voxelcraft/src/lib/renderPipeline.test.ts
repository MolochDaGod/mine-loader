import { describe, expect, it } from "vitest";
import { repairAssetUrl } from "./renderPipeline";

describe("repairAssetUrl", () => {
  it("passes clean CDN urls through", () => {
    const u = "https://assets.grudge-studio.com/models/grudge6/human.glb?v=1";
    expect(repairAssetUrl(u)).toBe(u);
  });

  it("repairs path-prefixed CDN (double slash protocol)", () => {
    const bad =
      "/assets/stations/https://assets.grudge-studio.com/models/grudge6/human.glb?v=2026-08-04.realm-shell-law";
    expect(repairAssetUrl(bad)).toBe(
      "https://assets.grudge-studio.com/models/grudge6/human.glb?v=2026-08-04.realm-shell-law",
    );
  });

  it("repairs path-prefixed CDN (single slash protocol)", () => {
    const bad =
      "/assets/islands/https:/assets.grudge-studio.com/models/islands/world-fleet/dock_boat.glb?v=x";
    expect(repairAssetUrl(bad)).toBe(
      "https://assets.grudge-studio.com/models/islands/world-fleet/dock_boat.glb?v=x",
    );
  });

  it("repairs tools/vfx mangling", () => {
    const bad =
      "/assets/tools/https:/assets.grudge-studio.com/models/vfx/projectilebomb.glb";
    expect(repairAssetUrl(bad)).toBe(
      "https://assets.grudge-studio.com/models/vfx/projectilebomb.glb",
    );
  });
});
