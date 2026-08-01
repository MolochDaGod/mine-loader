import { describe, it, expect } from "vitest";
import {
  requireModelUrl,
  modelUrl,
  assertCatalogResolves,
  requiredModelUrls,
} from "./modelCatalog";

// ---------------------------------------------------------------------------
// Model catalog — fail-loud asset resolution. A typo'd/renamed/unbaked asset id
// must throw a clear, named error at the call site instead of silently becoming
// a magenta fallback box. Headless: pure manifest lookups, no WebGL.
// ---------------------------------------------------------------------------

describe("modelCatalog fail-loud resolution", () => {
  it("requireModelUrl resolves a real manifest id", () => {
    const url = requireModelUrl("creature-cube-world-zombie");
    expect(typeof url).toBe("string");
    expect(url.length).toBeGreaterThan(0);
    expect(url).toBe(modelUrl("creature-cube-world-zombie"));
  });

  it("requireModelUrl throws (naming the id) for a missing id", () => {
    expect(() => requireModelUrl("totally-not-a-real-asset-id")).toThrowError(
      /totally-not-a-real-asset-id/,
    );
  });

  it("assertCatalogResolves passes — every catalog id maps to a manifest entry", () => {
    expect(() => assertCatalogResolves()).not.toThrow();
  });

  it("requiredModelUrls returns a non-empty deduped URL list without throwing", () => {
    const urls = requiredModelUrls();
    expect(urls.length).toBeGreaterThan(0);
    expect(new Set(urls).size).toBe(urls.length); // deduped
  });
});
