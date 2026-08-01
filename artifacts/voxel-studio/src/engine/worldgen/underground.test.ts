import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ChunkWorld } from "../core/ChunkWorld";
import { createDefaultRegistry } from "../blocks/BlockRegistry";
import { TOOLS, type ToolContext } from "../tools/ToolRegistry";
import { EffectsSystem } from "../effects/EffectsSystem";
import { STRATA, TC, paintColumn, undergroundColor, sampleHeight } from "./Terrain";

// ---------------------------------------------------------------------------
// Underground strata — bedrock floor, depth-gated ore pockets, registry wiring.
// Headless: paints real terrain columns and asserts voxel contents directly
// (screenshots can't verify worldgen — headless WebGL is unavailable).
// ---------------------------------------------------------------------------

const registry = createDefaultRegistry();

function paintPatch(w: ChunkWorld, r: number): void {
  for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) paintColumn(w, x, z);
}

describe("underground strata", () => {
  it("puts unbreakable bedrock at y=0 under every column", () => {
    const w = new ChunkWorld(createDefaultRegistry());
    paintPatch(w, 24);
    for (let x = -24; x <= 24; x += 6)
      for (let z = -24; z <= 24; z += 6) {
        const v = w.get(x, 0, z);
        expect(v & 0xffffff).toBe(STRATA.bedrock);
        expect(registry.isUnbreakable(v)).toBe(true);
        expect(registry.getDrop(v)).toBeNull();
      }
  });

  it("seeds ore pockets in the deep zone and they resolve to real drops", () => {
    const w = new ChunkWorld(createDefaultRegistry());
    paintPatch(w, 60);
    const counts = new Map<number, number>();
    for (let x = -60; x <= 60; x++)
      for (let z = -60; z <= 60; z++) {
        const top = sampleHeight(x, z);
        for (let y = 1; y < top - 2; y++) {
          const v = w.get(x, y, z) & 0xffffff;
          counts.set(v, (counts.get(v) ?? 0) + 1);
        }
      }
    // Common ores must appear in a 121x121 patch; stone must still dominate.
    expect(counts.get(STRATA.coal) ?? 0).toBeGreaterThan(0);
    expect(counts.get(STRATA.iron) ?? 0).toBeGreaterThan(0);
    expect(counts.get(STRATA.gold) ?? 0).toBeGreaterThan(0);
    expect(counts.get(TC.stone) ?? 0).toBeGreaterThan(counts.get(STRATA.coal) ?? 0);
    // Every seeded ore maps to a registered drop the game-ui can grant.
    expect(registry.getDrop(STRATA.coal)?.id).toBe("coal");
    expect(registry.getDrop(STRATA.iron)?.id).toBe("iron");
    expect(registry.getDrop(STRATA.gold)?.id).toBe("gold");
    expect(registry.getDrop(STRATA.lapis)?.id).toBe("lapis");
    expect(registry.getDrop(STRATA.redstone)?.id).toBe("redstone");
    expect(registry.getDrop(STRATA.diamond)?.id).toBe("diamond");
  });

  it("gates rare ores and lava by depth", () => {
    // Sample the pure strata function across a wide volume: rare ores must
    // never generate above their depth ceiling.
    for (let x = -200; x <= 200; x += 3)
      for (let z = -200; z <= 200; z += 3)
        for (let y = 1; y <= 40; y++) {
          const c = undergroundColor(x, y, z);
          if (c === STRATA.diamond) expect(y).toBeLessThanOrEqual(4);
          if (c === STRATA.lava) expect(y).toBeLessThanOrEqual(3);
          if (c === STRATA.redstone) expect(y).toBeLessThanOrEqual(6);
          if (c === STRATA.lapis) expect(y).toBeLessThanOrEqual(7);
        }
  });

  it("registers lava pockets as hazardous liquid, not walkable ground", () => {
    expect(registry.isLiquid(STRATA.lava)).toBe(true);
    expect(registry.liquidKind(STRATA.lava)).toBe("lava");
    expect(registry.hazardDps(STRATA.lava)).toBeGreaterThan(0);
    expect(registry.isSolid(STRATA.lava)).toBe(false);
  });

  it("Mine tool refuses to remove bedrock but still harvests ore above it", () => {
    const w = new ChunkWorld(createDefaultRegistry());
    // Hand-build a tiny column: bedrock floor with a coal block on top.
    w.setColor(0, 0, 0, STRATA.bedrock);
    w.setColor(0, 1, 0, STRATA.coal);
    const drops: string[] = [];
    const mine = TOOLS.find((t) => t.id === "remove")!;
    const ctx: ToolContext = {
      color: "#ffffff",
      brush: 1,
      effects: new EffectsSystem(new THREE.Scene()),
      onPickColor: () => {},
      onHarvest: (id) => drops.push(id),
    };
    mine.apply(w, { place: new THREE.Vector3(0, 2, 0), remove: new THREE.Vector3(0, 1, 0) }, ctx);
    expect(w.get(0, 1, 0)).toBe(0); // coal mined
    expect(drops).toEqual(["coal"]); // drop routed to inventory
    mine.apply(w, { place: new THREE.Vector3(0, 1, 0), remove: new THREE.Vector3(0, 0, 0) }, ctx);
    expect(w.get(0, 0, 0) & 0xffffff).toBe(STRATA.bedrock); // bedrock survives
    expect(drops).toEqual(["coal"]); // and yields nothing
  });

  it("is deterministic across runs", () => {
    for (let i = 0; i < 500; i++) {
      const x = (i * 37) % 120,
        y = 1 + ((i * 13) % 12),
        z = (i * 91) % 120;
      expect(undergroundColor(x, y, z)).toBe(undergroundColor(x, y, z));
    }
  });
});
