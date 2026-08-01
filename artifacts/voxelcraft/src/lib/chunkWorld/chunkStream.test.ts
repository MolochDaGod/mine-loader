import { describe, expect, it } from "vitest";
import {
  prioritizeTiles,
  criticalTileCount,
  suggestStreamRadiusTiles,
} from "./chunkStream";

describe("chunkStream", () => {
  it("prioritizes tiles near focus", () => {
    const tiles = [
      { tx: 0, tz: 0, tw: 64, th: 64 },
      { tx: 192, tz: 192, tw: 64, th: 64 },
      { tx: 64, tz: 64, tw: 64, th: 64 },
    ];
    const sorted = prioritizeTiles(tiles, 80, 80, 64, 1);
    expect(sorted[0]!.tx).toBe(64);
  });

  it("critical count smaller for large worlds", () => {
    expect(criticalTileCount(16, 128)).toBe(16);
    expect(criticalTileCount(64, 512)).toBeLessThan(64);
    expect(suggestStreamRadiusTiles(1024)).toBe(1);
  });
});
