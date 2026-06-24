import { describe, it, expect } from "vitest";
import { normalizeDungeon, MOLTEN_DEPTHS } from "@workspace/dungeon-spec";

describe("normalizeDungeon", () => {
  it("returns null for non-dungeon / garbage input", () => {
    expect(normalizeDungeon(null)).toBeNull();
    expect(normalizeDungeon(42)).toBeNull();
    expect(normalizeDungeon({})).toBeNull();
    expect(normalizeDungeon({ kind: "arena" })).toBeNull();
    expect(normalizeDungeon({ kind: "dungeon", cells: [] })).toBeNull();
  });

  it("passes a valid reference dungeon through intact", () => {
    const out = normalizeDungeon(MOLTEN_DEPTHS);
    expect(out).not.toBeNull();
    expect(out?.kind).toBe("dungeon");
    expect(out?.cells.length).toBe(MOLTEN_DEPTHS.cells.length);
    expect(out?.boss?.name).toBe(MOLTEN_DEPTHS.boss?.name);
  });

  it("clamps an oversized / out-of-range grid", () => {
    const out = normalizeDungeon({
      kind: "dungeon",
      cellSize: 999,
      floorY: 99999,
      corridorHeight: -5,
      bedrockLayers: 1000,
      cells: Array.from({ length: 200 }, () => "#".repeat(200)),
      rooms: Array.from({ length: 500 }, () => ({})),
    });
    expect(out).not.toBeNull();
    expect(out!.cells.length).toBeLessThanOrEqual(96);
    expect(out!.cells[0].length).toBeLessThanOrEqual(96);
    expect(out!.cellSize).toBeLessThanOrEqual(24);
    expect(out!.cellSize).toBeGreaterThanOrEqual(2);
    expect(out!.floorY).toBeLessThanOrEqual(200);
    expect(out!.corridorHeight).toBeGreaterThanOrEqual(1);
    expect(out!.bedrockLayers).toBeLessThanOrEqual(8);
    expect(out!.rooms!.length).toBeLessThanOrEqual(64);
  });

  it("clamps the world footprint to the engine's max chunk (1024)", () => {
    // 96 cells * 24 cellSize = 2304 > 1024; must be shrunk so it stays playable.
    const out = normalizeDungeon({
      kind: "dungeon",
      cellSize: 24,
      cells: Array.from({ length: 96 }, () => "#".repeat(96)),
    });
    expect(out).not.toBeNull();
    const dim = Math.max(
      out!.cells.length,
      ...out!.cells.map((r) => r.length),
    );
    expect(dim * out!.cellSize).toBeLessThanOrEqual(1024);
  });

  it("supplies defaults for missing numeric fields and bad rooms", () => {
    const out = normalizeDungeon({
      kind: "dungeon",
      cells: ["####", "#..#", "####"],
      rooms: [{ name: 123 }],
    });
    expect(out).not.toBeNull();
    expect(Number.isFinite(out!.cellSize)).toBe(true);
    expect(Number.isFinite(out!.floorY)).toBe(true);
    expect(out!.rooms![0].name).toBe("Room");
  });
});
