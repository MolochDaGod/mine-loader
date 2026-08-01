import { afterEach, describe, expect, it, vi } from "vitest";

// resolveAssetUrl reads VITE_ASSET_CDN at module load, so each case stubs the
// env, resets the module registry, and re-imports.
async function load(cdn?: string) {
  vi.resetModules();
  if (cdn === undefined) vi.stubEnv("VITE_ASSET_CDN", "");
  else vi.stubEnv("VITE_ASSET_CDN", cdn);
  return await import("./cdn");
}

const BASE = import.meta.env.BASE_URL; // "/" under vitest

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("resolveAssetUrl", () => {
  it("returns URLs unchanged when VITE_ASSET_CDN is unset", async () => {
    const { resolveAssetUrl, ASSET_CDN } = await load(undefined);
    expect(ASSET_CDN).toBeNull();
    expect(resolveAssetUrl(`${BASE}assets/weapon/x.glb`)).toBe(`${BASE}assets/weapon/x.glb`);
    expect(resolveAssetUrl("assets/weapon/x.glb")).toBe("assets/weapon/x.glb");
  });

  it("rewrites BASE_URL-prefixed asset paths to the CDN", async () => {
    const { resolveAssetUrl } = await load("https://cdn.example.com/");
    expect(resolveAssetUrl(`${BASE}assets/weapon/x.glb`)).toBe(
      "https://cdn.example.com/assets/weapon/x.glb",
    );
  });

  it("rewrites raw-relative asset paths to the CDN", async () => {
    const { resolveAssetUrl } = await load("https://cdn.example.com");
    expect(resolveAssetUrl("assets/creature/mobs/y.glb")).toBe(
      "https://cdn.example.com/assets/creature/mobs/y.glb",
    );
  });

  it("passes through absolute, protocol-relative, data: and blob: URLs", async () => {
    const { resolveAssetUrl } = await load("https://cdn.example.com");
    for (const u of [
      "https://elsewhere.com/assets/z.glb",
      "http://elsewhere.com/assets/z.glb",
      "//elsewhere.com/assets/z.glb",
      "data:model/gltf-binary;base64,AAAA",
      "blob:https://app/abc-123",
    ]) {
      expect(resolveAssetUrl(u)).toBe(u);
    }
  });

  it("leaves non-asset paths untouched", async () => {
    const { resolveAssetUrl } = await load("https://cdn.example.com");
    expect(resolveAssetUrl(`${BASE}api/healthz`)).toBe(`${BASE}api/healthz`);
    expect(resolveAssetUrl("design-reference/foo.html")).toBe("design-reference/foo.html");
  });

  it("keeps LOCAL_ONLY assets app-served even with CDN enabled", async () => {
    const { resolveAssetUrl } = await load("https://cdn.example.com");
    const paladin = `${BASE}assets/character/voxelforge/paladin_armor.glb`;
    expect(resolveAssetUrl(paladin)).toBe(paladin);
  });
});
