import { describe, expect, it } from "vitest";
import {
  HarvestWorld,
  locationIdForCell,
  instanceIdForLocation,
  rngForHarvestHit,
  isHarvestId,
  parseHarvestId,
  getHarvestDef,
  allHarvestDefs,
  grantProfessionXp,
  rewardMultiplier,
  toolFamilyFromItem,
  toolMatchesDef,
  resolveToolHit,
  HarvestLayer,
  TOOL_HIT_MASK,
  worldYForHarvestKind,
  KIND_BURY_M,
  intentForHit,
  BLOCK_TO_HARVEST,
} from "./index";

describe("harvest UUID system", () => {
  it("creates stable location ids from world seed + cell", () => {
    const a = locationIdForCell(42, 3, 0, -7, "oak_tree");
    const b = locationIdForCell(42, 3, 0, -7, "oak_tree");
    const c = locationIdForCell(43, 3, 0, -7, "oak_tree");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(isHarvestId(a, "location")).toBe(true);
    expect(parseHarvestId(a)?.kind).toBe("location");
  });

  it("instance ids are deterministic per location", () => {
    const loc = locationIdForCell(7, 1, 0, 2, "rock_chunk");
    const a = instanceIdForLocation(loc, 0);
    const b = instanceIdForLocation(loc, 0);
    const c = instanceIdForLocation(loc, 1);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(isHarvestId(a, "instance")).toBe(true);
  });

  it("hit RNG is deterministic for the same instance + hit index", () => {
    const a = rngForHarvestHit("hrvi_test", 3);
    const b = rngForHarvestHit("hrvi_test", 3);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    const c = rngForHarvestHit("hrvi_test", 4);
    expect(c()).not.toBe(rngForHarvestHit("hrvi_test", 3)());
  });
});

describe("harvest terrain placement", () => {
  it("buries trees/ore/rocks by different amounts on the same sample", () => {
    const sample = 12;
    const water = 0;
    const tree = worldYForHarvestKind("tree", sample, water)!;
    const ore = worldYForHarvestKind("ore", sample, water)!;
    const animal = worldYForHarvestKind("animal", sample, water)!;
    expect(tree).toBeCloseTo(sample - KIND_BURY_M.tree);
    expect(ore).toBeLessThan(tree);
    expect(animal).toBe(sample);
    expect(worldYForHarvestKind("tree", 0.2, 0)).toBeNull();
  });

  it("places fishing in the water column above the seabed", () => {
    const y = worldYForHarvestKind("fishing", -4, 0);
    expect(y).not.toBeNull();
    expect(y!).toBeLessThan(0);
    expect(y!).toBeGreaterThan(-4);
  });
});

describe("harvest defs + layers", () => {
  it("catalog is non-empty and look-upable", () => {
    expect(allHarvestDefs().length).toBeGreaterThan(5);
    expect(getHarvestDef("oak_tree")?.requiredTool).toBe("axe");
    expect(getHarvestDef("hrvd_iron_ore_node")?.profession).toBe("mining");
  });

  it("every definition is fully deployed for anim + combat usage", () => {
    const defs = allHarvestDefs();
    expect(defs.length).toBeGreaterThanOrEqual(10);
    for (const d of defs) {
      expect(d.id.startsWith("hrvd_"), d.slug).toBe(true);
      expect(d.anim.playerSwing.length, `${d.slug} playerSwing`).toBeGreaterThan(0);
      expect(d.anim.destroy.length, `${d.slug} destroy`).toBeGreaterThan(0);
      expect(d.anim.chunkCount, d.slug).toBeGreaterThanOrEqual(0);
      expect(
        ["none", "dust", "spark", "leaf", "splash", "bone"].includes(d.anim.breakFx),
        d.slug,
      ).toBe(true);
      expect(d.collider.halfExtents.x).toBeGreaterThan(0);
      expect(d.collider.layer).toBeGreaterThan(0);
      expect(d.drops.length).toBeGreaterThan(0);
      expect(d.respawnSec).toBeGreaterThan(0);
      // intent pipeline must resolve for hit + break
      const hitIntent = intentForHit(
        d,
        {
          instanceId: "t",
          defId: d.id,
          distance: 1,
          point: { x: 0, y: 1, z: -1 },
          alignment: 0.8,
          strikePitchDeg: 0,
          strikeYawDeg: 0,
        },
        { remainingHealth: d.maxHealth * 0.5, maxHealth: d.maxHealth, willBreak: false },
      );
      expect(hitIntent.playerClips.length).toBeGreaterThan(0);
      expect(hitIntent.ik?.target).toBeTruthy();
      const breakIntent = intentForHit(
        d,
        {
          instanceId: "t",
          defId: d.id,
          distance: 1,
          point: { x: 0, y: 1, z: -1 },
          alignment: 0.9,
          strikePitchDeg: 5,
          strikeYawDeg: 10,
        },
        { remainingHealth: 0, maxHealth: d.maxHealth, willBreak: true },
      );
      expect(breakIntent.phase).toBe("destroy");
      expect(breakIntent.chunks?.count).toBe(
        d.anim.chunkCount <= 0 ? 0 : Math.max(d.anim.chunkCount, 6),
      );
      expect(breakIntent.chunks?.fx).toBe(d.anim.breakFx);
    }
  });

  it("tool families match defs", () => {
    const oak = getHarvestDef("oak_tree")!;
    expect(toolMatchesDef("axe", oak)).toBe(true);
    expect(toolMatchesDef("pickaxe", oak)).toBe(false);
    expect(toolFamilyFromItem("pickaxe_iron")).toBe("pickaxe");
  });

  it("block map covers terrain", () => {
    expect(BLOCK_TO_HARVEST.log).toBe("oak_tree");
    expect(BLOCK_TO_HARVEST.stone).toBe("rock_chunk");
  });

  it("beach harvest defs resolve palm + rock chunk", () => {
    const palm = getHarvestDef("palm_tree");
    const rock = getHarvestDef("rock_chunk");
    expect(palm?.modelKey).toMatch(/palm/);
    expect(rock?.modelKey).toBeTruthy();
    expect(palm?.zones).toContain("beach");
    expect(rock?.requiredTool).toBe("pickaxe");
  });

  it("tool hit mask includes harvestables", () => {
    expect(TOOL_HIT_MASK & HarvestLayer.HARVESTABLE).toBeTruthy();
  });
});

describe("professions + rewards", () => {
  it("grants xp and levels", () => {
    const { bag, levelsGained, state } = grantProfessionXp({}, "mining", 500);
    expect(state.level).toBeGreaterThan(1);
    expect(levelsGained).toBeGreaterThan(0);
    expect(bag.mining?.xpToNext).toBeGreaterThan(0);
  });

  it("reward multiplier gates under-level", () => {
    expect(rewardMultiplier(1, 5)).toBe(0);
    expect(rewardMultiplier(5, 5)).toBe(1);
    expect(rewardMultiplier(15, 5)).toBeGreaterThan(1);
  });
});

describe("HarvestWorld lifecycle", () => {
  it("seeds field with location + instance ids", () => {
    const w = new HarvestWorld(() => 0.5);
    const list = w.seedDefaultField(99, 20);
    expect(list.length).toBeGreaterThan(10);
    for (const i of list) {
      expect(isHarvestId(i.instanceId)).toBe(true);
      expect(isHarvestId(i.locationId, "location")).toBe(true);
      expect(getHarvestDef(i.defId)).toBeTruthy();
    }
    const again = new HarvestWorld(() => 0.5).seedDefaultField(99, 20);
    expect(again.map((i) => i.instanceId)).toEqual(list.map((i) => i.instanceId));
  });

  it("nearestAlive finds swingable nodes for auto-harvest", () => {
    const w = new HarvestWorld(() => 0.1);
    const oak = getHarvestDef("oak_tree")!;
    const near = w.spawnFromDef(oak, { x: 2, y: 0, z: 0 }, { worldSeed: 1 });
    w.spawnFromDef(oak, { x: 20, y: 0, z: 0 }, { worldSeed: 1 });
    const found = w.nearestAlive(0, 0, 8);
    expect(found?.instanceId).toBe(near.instanceId);
    const pinned = w.nearestAlive(0, 0, 30, { instanceId: near.instanceId });
    expect(pinned?.instanceId).toBe(near.instanceId);
  });

  it("swing damages and can break with loot + profession xp", () => {
    const w = new HarvestWorld(() => 0.1);
    const oak = getHarvestDef("oak_tree")!;
    const inst = w.spawnFromDef(oak, { x: 0, y: 0, z: -2 }, { worldSeed: 1 });
    // aim south toward node
    const res = w.applySwing({
      origin: { x: 0, y: 1.5, z: 0 },
      direction: { x: 0, y: 0, z: -1 },
      reach: 5,
      arcDot: 0.2,
      toolItemId: "axe_wood",
      toolModel: "axe_wood",
      professions: { woodcutting: { level: 5, xp: 0, xpToNext: 100 } },
    });
    expect(res.hit).toBe(true);
    expect(res.instanceId).toBe(inst.instanceId);
    expect(res.damage).toBeGreaterThan(0);
    expect(res.anim?.ik?.target).toBeTruthy();
    expect(res.anim?.ik?.instanceId).toBe(inst.instanceId);
    expect(res.anim?.ik?.locationId).toBe(inst.locationId);
  });

  it("skill gate blocks low profession", () => {
    const w = new HarvestWorld(() => 0.1);
    const iron = getHarvestDef("iron_ore_node")!;
    w.spawnFromDef(iron, { x: 0, y: 0, z: -2 }, { worldSeed: 1 });
    const res = w.applySwing({
      origin: { x: 0, y: 1.2, z: 0 },
      direction: { x: 0, y: 0, z: -1 },
      toolItemId: "pickaxe_stone",
      professions: { mining: { level: 1, xp: 0, xpToNext: 50 } },
    });
    expect(res.hit).toBe(false);
    expect(res.reason).toBe("skill_gate");
  });

  it("respawn timer restores nodes", () => {
    const w = new HarvestWorld(() => 0.2);
    const berry = getHarvestDef("berry_bush")!;
    const inst = w.spawnFromDef(berry, { x: 1, y: 0, z: 1 });
    inst.health = 0;
    inst.state = "broken";
    inst.respawnIn = 0.1;
    const ev = w.update(0.2);
    expect(
      ev.respawned.includes(inst.instanceId) ||
        ev.regrown.includes(inst.instanceId) ||
        w.get(inst.instanceId)?.state === "regrowing" ||
        w.get(inst.instanceId)?.state === "alive",
    ).toBe(true);
  });

  it("resolveToolHit prefers nearer candidate", () => {
    const hit = resolveToolHit(
      {
        origin: { x: 0, y: 1, z: 0 },
        direction: { x: 0, y: 0, z: -1 },
        reach: 10,
        arcDot: 0.3,
        toolFamily: "axe",
      },
      [
        {
          instanceId: "far",
          defId: "a",
          center: { x: 0, y: 1, z: -8 },
          halfExtents: { x: 0.5, y: 0.5, z: 0.5 },
          layer: HarvestLayer.HARVESTABLE,
        },
        {
          instanceId: "near",
          defId: "a",
          center: { x: 0, y: 1, z: -2 },
          halfExtents: { x: 0.5, y: 0.5, z: 0.5 },
          layer: HarvestLayer.HARVESTABLE,
        },
      ],
    );
    expect(hit?.instanceId).toBe("near");
  });

  it("intentForHit builds destroy chunks when breaking", () => {
    const def = getHarvestDef("oak_tree")!;
    const intent = intentForHit(
      def,
      {
        instanceId: "x",
        defId: def.id,
        distance: 1,
        point: { x: 0, y: 1, z: -1 },
        alignment: 0.9,
        strikePitchDeg: 10,
        strikeYawDeg: 0,
      },
      { remainingHealth: 0, maxHealth: 100, willBreak: true },
    );
    expect(intent.phase).toBe("destroy");
    expect(intent.chunks?.count).toBeGreaterThan(0);
    expect(intent.chunks?.instanced).toBe(true);
    expect(intent.ik?.weight).toBeGreaterThan(0.5);
  });

  it("intentForHit chips at IK on a non-break chop", () => {
    const def = getHarvestDef("oak_tree")!;
    const intent = intentForHit(
      def,
      {
        instanceId: "x",
        defId: def.id,
        distance: 1,
        point: { x: 0, y: 1.2, z: -1 },
        alignment: 0.8,
        strikePitchDeg: 10,
        strikeYawDeg: 0,
      },
      { remainingHealth: 70, maxHealth: 100, willBreak: false },
    );
    expect(intent.phase).not.toBe("destroy");
    expect(intent.chunks?.count).toBeGreaterThan(0);
    expect(intent.chunks?.instanced).toBe(true);
    expect(intent.ik?.target.y).toBeCloseTo(1.2);
  });

  it("rock_chunk break leaves harvested_rock remainder", () => {
    const w = new HarvestWorld(() => 0.2);
    const rock = getHarvestDef("rock_chunk")!;
    const inst = w.spawnFromDef(rock, { x: 1, y: 0, z: -2 }, { worldSeed: 1 });
    inst.health = 1;
    const res = w.applySwing({
      origin: { x: 1, y: 1.4, z: 0 },
      direction: { x: 0, y: 0, z: -1 },
      reach: 5,
      arcDot: 0.2,
      toolItemId: "pickaxe_stone",
      professions: { mining: { level: 5, xp: 0, xpToNext: 100 } },
    });
    expect(res.hit).toBe(true);
    expect(res.broken).toBe(true);
    const leftover = w.all().find((i) => i.defId.includes("harvested_rock"));
    expect(leftover).toBeTruthy();
    expect(leftover!.scale).toBeLessThan(1);
  });

  it("harvested_rock and wheat_crop defs exist", () => {
    expect(getHarvestDef("harvested_rock")?.kind).toBe("ore");
    expect(getHarvestDef("wheat_crop")?.profession).toBe("farming");
    expect(getHarvestDef("wheat_crop")?.anim.playerSwing).toContain("Hoe");
  });
});
