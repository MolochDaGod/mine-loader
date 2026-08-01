import { describe, expect, it } from "vitest";
import {
  prioritizeTiles,
  criticalTileCount,
  suggestStreamRadiusTiles,
  enumerateMeshTiles,
  activeTileOrigins,
  streamLoadUnload,
  useColumnStream,
  tileKey,
} from "./chunkStream";
import { MESH_TILE_SIZE, MC_CHUNK_SIZE } from "./constants";

describe("chunkStream", () => {
  it("MESH_TILE_SIZE is a multiple of MC_CHUNK_SIZE", () => {
    expect(MESH_TILE_SIZE % MC_CHUNK_SIZE).toBe(0);
    expect(MESH_TILE_SIZE).toBe(32);
  });

  it("enumerateMeshTiles covers the world with MC-aligned tiles", () => {
    const tiles = enumerateMeshTiles(128, MESH_TILE_SIZE);
    expect(tiles.length).toBe((128 / MESH_TILE_SIZE) ** 2);
    expect(tiles[0]!.tw).toBe(MESH_TILE_SIZE);
  });

  it("prioritizes tiles near focus", () => {
    const tiles = [
      { tx: 0, tz: 0, tw: 32, th: 32 },
      { tx: 96, tz: 96, tw: 32, th: 32 },
      { tx: 32, tz: 32, tw: 32, th: 32 },
    ];
    const sorted = prioritizeTiles(tiles, 40, 40, 32, 1);
    expect(sorted[0]!.tx).toBe(32);
  });

  it("critical count smaller for large worlds", () => {
    expect(criticalTileCount(16, 128)).toBe(16);
    expect(criticalTileCount(64, 512)).toBeLessThan(64);
    expect(suggestStreamRadiusTiles(1024)).toBe(2);
  });

  it("activeTileOrigins stays inside world bounds", () => {
    const o = activeTileOrigins(64, 64, 128, 32, 2);
    expect(o.length).toBeGreaterThan(0);
    for (const t of o) {
      expect(t.tx).toBeGreaterThanOrEqual(0);
      expect(t.tz).toBeGreaterThanOrEqual(0);
      expect(t.tx).toBeLessThan(128);
    }
  });

  it("streamLoadUnload loads missing and unloads far tiles", () => {
    const have = new Set([tileKey(0, 0), tileKey(0, 32)]);
    // Focus far from origin — 0,0 should unload
    const { load, unload } = streamLoadUnload(have, 200, 200, 256, 32, 1, 1);
    expect(unload).toContain(tileKey(0, 0));
    expect(load.length).toBeGreaterThan(0);
  });

  it("useColumnStream only for windows > 128", () => {
    expect(useColumnStream(128)).toBe(false);
    expect(useColumnStream(256)).toBe(true);
  });
});
