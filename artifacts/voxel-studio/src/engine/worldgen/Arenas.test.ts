import { describe, it, expect } from "vitest";
import { ChunkWorld } from "../core/ChunkWorld";
import { createDefaultRegistry } from "../blocks/BlockRegistry";
import { BOUND_XZ, BOUND_Y } from "../core/constants";
import { buildBattlefield } from "./Arenas";
import type { ModeTerrain } from "../modes/types";

// ---------------------------------------------------------------------------
// Arena builders — headless geometry diagnostics. Worldgen can't be verified by
// screenshot (headless WebGL is unavailable), so we assert the voxel field
// directly: every authored battlefield must be deterministic, stay inside world
// bounds, lay down a substantial structure, and put the player on a solid,
// non-liquid spawn column. Pure data — no Three.js / WebGL.
// ---------------------------------------------------------------------------

function buildInto(kind: ModeTerrain) {
  const world = new ChunkWorld(createDefaultRegistry());
  world.suppressEdits = true;
  const res = buildBattlefield(kind, world);
  world.suppressEdits = false;
  return { world, res };
}

const THEMED: ModeTerrain[] = [
  "orc-arena",
  "pirate-fortress",
  "skull-king",
  "dino-jungle",
  "frost-citadel",
  "dragon-spire",
];

describe("authored arena battlefields", () => {
  for (const kind of THEMED) {
    describe(kind, () => {
      it("is deterministic (two builds produce identical voxel fields)", () => {
        const a = buildInto(kind);
        const b = buildInto(kind);
        expect(a.world.serialize()).toBe(b.world.serialize());
      });

      it("lays down a substantial structure within world bounds", () => {
        const { world } = buildInto(kind);
        let count = 0;
        let minX = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        let outOfBounds = false;
        // Accumulate cheaply — calling expect() per voxel over ~hundreds of
        // thousands of cells is pathologically slow, so assert once afterward.
        world.forEach((x, y, z) => {
          count++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          if (Math.abs(x) > BOUND_XZ || Math.abs(z) > BOUND_XZ || y < 0 || y > BOUND_Y) {
            outOfBounds = true;
          }
        });
        expect(outOfBounds).toBe(false); // every coordinate clamped inside the volume
        expect(count).toBeGreaterThan(50_000); // a detailed set-piece, not a stub
        expect(world.count).toBe(count);
        expect(maxY).toBeGreaterThan(8); // has vertical structure above the floor
        expect(maxX).toBeGreaterThan(0);
        expect(minX).toBeLessThan(0); // centred on the origin
      });

      if (kind === "skull-king") {
        it("raises the golden crown spikes above the giant skull (not buried in the floor)", () => {
          const { world } = buildInto(kind);
          // The crown must sit high above the deck near the back wall (-Z), not
          // be mis-placed at the world edge by a column() argument-order slip.
          let high = 0;
          world.forEach((x, y, z) => {
            if (y >= 30 && Math.abs(x) <= 15 && z < -10) high++;
          });
          expect(high).toBeGreaterThan(20);
        });
      }

      it("spawns the player on a solid, non-liquid column", () => {
        const { world, res } = buildInto(kind);
        const { x, z } = res.playerSpawn;
        const top = world.surfaceTop(x, z);
        expect(top).toBeGreaterThanOrEqual(0); // there is ground under the spawn
        expect(world.isWet(x, z)).toBe(false); // not standing in water/lava
      });
    });
  }
});
