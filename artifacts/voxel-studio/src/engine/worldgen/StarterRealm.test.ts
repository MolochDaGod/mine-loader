import { describe, it, expect, beforeAll } from "vitest";
import * as THREE from "three";
import { ChunkWorld } from "../core/ChunkWorld";
import { createDefaultRegistry } from "../blocks/BlockRegistry";
import { NavField } from "../nav/NavField";
import { NavPathfinder } from "../nav/NavPathfinder";
import { TERRAIN, STRATA } from "./Terrain";
import { buildStarterRealm, QUARRY, type RealmAnchors } from "./StarterRealm";

// ---------------------------------------------------------------------------
// Starter realm — headless placement diagnostics. Worldgen can't be verified by
// screenshot (headless WebGL is unavailable), so we assert the voxel field
// directly: the town, its shops/training yard, the rail loop + stations, and
// every entity anchor must land on sane, dry, walkable ground.
// ---------------------------------------------------------------------------

const GROUND = TERRAIN.ground;

let world: ChunkWorld;
let realm: RealmAnchors;
let nav: NavField;

beforeAll(() => {
  world = new ChunkWorld(createDefaultRegistry());
  world.suppressEdits = true;
  realm = buildStarterRealm(world);
  world.suppressEdits = false;
  nav = new NavField(world);
}, 60_000); // full-continent build is heavy in node

/** Solid, non-liquid standing height at a column. */
const topAt = (x: number, z: number): number => world.surfaceTop(x, z);

describe("starter realm town", () => {
  it("spawns the player on dry, near-plaza-level ground", () => {
    const t = topAt(realm.playerSpawn.x, realm.playerSpawn.z);
    expect(t).toBeGreaterThan(TERRAIN.sea);
    expect(Math.abs(t - GROUND)).toBeLessThanOrEqual(1);
  });

  it("places every townsfolk anchor on dry, walkable ground near town level", () => {
    // Shopkeepers anchor INSIDE their buildings, so a top-down surface scan
    // would hit the roof — resolve each anchor via the nav layer (bottom-up,
    // headroom-aware), exactly how NpcSystem grounds spawns.
    for (const [name, p] of Object.entries(realm.npcs)) {
      const g = nav.groundY(p.x, p.z);
      expect(g, `npc ${name} at (${p.x},${p.z}) walkable`).toBeGreaterThanOrEqual(0);
      expect(g, `npc ${name} dry`).toBeGreaterThan(TERRAIN.sea);
      expect(Math.abs(g - (GROUND + 1)), `npc ${name} height`).toBeLessThanOrEqual(3);
    }
  });

  it("keeps every shop interior walkable and reachable on foot from the plaza", () => {
    // The shopkeepers stand inside their buildings; A* from the plaza must
    // route through each doorway onto the plank floor (walkable interiors +
    // doors wide enough for NPC nav).
    const pathfinder = new NavPathfinder(nav);
    const start = new THREE.Vector3(0, GROUND + 1, 0);
    const indoor = ["merchant", "innkeeper", "apothecary", "smith"] as const;
    for (const name of indoor) {
      const p = realm.npcs[name];
      const path = pathfinder.findPath(start, new THREE.Vector3(p.x, GROUND + 1, p.z));
      expect(path.length, `path plaza -> ${name} at (${p.x},${p.z})`).toBeGreaterThan(0);
      // The route must actually END at the shopkeeper's spot (not a snapped
      // stand-in outside a blocked goal).
      const last = path[path.length - 1];
      const dist = Math.hypot(last.x - p.x, last.z - p.z);
      expect(dist, `path plaza -> ${name} reaches the counter`).toBeLessThanOrEqual(1.5);
    }
  });

  it("builds the training yard with dummies inside the fence", () => {
    // Dummy heads (plaster) stand at GROUND+4 on the yard's center row.
    for (const dx of [-18, -14, -10]) {
      expect(world.isSolid(dx, GROUND + 4, 27), `dummy head at x=${dx}`).toBe(true);
    }
    // Cobbled floor is level at GROUND across the yard.
    expect(topAt(-14, 24)).toBe(GROUND);
  });

  it("carries no retired meteor/bearTrap GLB scenery anchors", () => {
    // These hazard props were converted to real voxel crash sites — the GLB
    // kinds must never come back as scenery (they were non-interactable).
    for (const a of realm.scenery) {
      expect(["meteor", "bearTrap"], `scenery kind ${a.kind}`).not.toContain(a.kind);
    }
  });

  it("keeps the countryside free of the retired meteorite palette", () => {
    // The meteorite crash sites were removed (user-visible clutter). None of
    // their signature colors may appear near the surface anymore.
    const palette = new Set([0x4b4652, 0x36323e, 0xd96a2a, 0x5fd0c1]);
    let hits = 0;
    for (let x = -150; x <= 150; x += 1)
      for (let z = -150; z <= 150; z += 1) {
        const t = topAt(x, z);
        if (t <= TERRAIN.sea) continue;
        for (let y = t; y >= Math.max(0, t - 4); y--) {
          if (palette.has(world.get(x, y, z) & 0xffffff)) hits++;
        }
      }
    expect(hits).toBe(0);
  });
});

describe("starter realm rail loop", () => {
  it("returns a 4-stop loop in travel order", () => {
    expect(realm.train.stops).toHaveLength(4);
    expect(realm.train.radius).toBeGreaterThan(40);
    expect(realm.train.y).toBe(GROUND + 2);
    const names = realm.train.stops.map((s) => s.name);
    expect(new Set(names).size).toBe(4);
  });

  it("lays continuous rails one voxel above the bed all the way around", () => {
    const { cx, cz, radius } = realm.train;
    // Sample the loop densely: every sampled angle must have at least one rail
    // voxel (inner or outer ring) at GROUND+1 near the alignment.
    const samples = 96;
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * Math.PI * 2;
      let found = false;
      for (let dr = -2; dr <= 2 && !found; dr++) {
        const x = Math.round(cx + Math.cos(a) * (radius + dr));
        const z = Math.round(cz + Math.sin(a) * (radius + dr));
        if (world.isSolid(x, GROUND + 1, z)) found = true;
      }
      expect(found, `rail voxel near angle ${a.toFixed(2)}`).toBe(true);
    }
  });

  it("grades the bed flat at town level around the whole loop", () => {
    const { cx, cz, radius } = realm.train;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(a) * radius);
      const z = Math.round(cz + Math.sin(a) * radius);
      // Ballast/tie surface sits at GROUND; the rail on top may add 1.
      const t = topAt(x, z);
      expect(Math.abs(t - GROUND), `bed height at angle ${a.toFixed(2)}`).toBeLessThanOrEqual(1);
    }
  });

  it("builds a raised plank platform at every station", () => {
    const { cx, cz, radius } = realm.train;
    for (const s of realm.train.stops) {
      const ux = Math.cos(s.angle);
      const uz = Math.sin(s.angle);
      const px = Math.round(cx + ux * (radius - 5));
      const pz = Math.round(cz + uz * (radius - 5));
      expect(world.isSolid(px, GROUND + 1, pz), `platform deck at ${s.name}`).toBe(true);
      // Stop marker sits on the track alignment (integer rounding ≤ 1 block).
      expect(Math.abs(Math.hypot(s.x - cx, s.z - cz) - radius)).toBeLessThanOrEqual(1);
    }
  });

  it("keeps GLB scenery anchors off the railway right-of-way", () => {
    const { cx, cz, radius } = realm.train;
    for (const a of realm.scenery) {
      // Village fixtures (smithy/apothecary/harbor) live well inside/outside the
      // band by construction; scattered props must never straddle the track.
      const d = Math.abs(Math.hypot(a.x - cx, a.z - cz) - radius);
      expect(d, `${a.kind} at (${a.x},${a.z})`).toBeGreaterThan(3.5);
    }
  });

  it("no longer ships the static steam-train landmark", () => {
    expect(realm.scenery.some((a) => a.kind === "steamTrain")).toBe(false);
  });

  it("carves the quarry pit down to the strata with a bedrock floor", () => {
    // Floor: the pit center must be carved to y=2 (bedrock at y=0 below it).
    expect(world.columnTop(QUARRY.x, QUARRY.z)).toBe(2);
    expect(world.get(QUARRY.x, 0, QUARRY.z) & 0xffffff).toBe(STRATA.bedrock);
    // Benches: rings step up 1 block per ring toward the rim, so the pit is
    // walkable in and out without jumping more than a single voxel.
    for (let d = 0; d < QUARRY.r; d++) {
      const inner = world.columnTop(QUARRY.x + d, QUARRY.z);
      const outer = world.columnTop(QUARRY.x + d + 1, QUARRY.z);
      expect(outer - inner, `bench step at ring ${d}`).toBeLessThanOrEqual(1);
    }
  });

  it("keeps GLB scenery anchors out of the quarry pit", () => {
    for (const a of realm.scenery) {
      const d = Math.max(Math.abs(a.x - QUARRY.x), Math.abs(a.z - QUARRY.z));
      expect(d, `${a.kind} at (${a.x},${a.z})`).toBeGreaterThan(QUARRY.r);
    }
  });

  it("is deterministic (two builds produce identical voxel fields)", { timeout: 60_000 }, () => {
    const w2 = new ChunkWorld(createDefaultRegistry());
    w2.suppressEdits = true;
    buildStarterRealm(w2);
    expect(w2.serialize()).toBe(world.serialize());
  });
});
