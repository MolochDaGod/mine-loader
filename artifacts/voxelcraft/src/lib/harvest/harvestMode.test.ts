import { describe, expect, it } from "vitest";
import { HarvestWorld } from "./world";
import {
  cycleHarvestLock,
  emptyHarvestActor,
  pickDefaultSoftLock,
  playerSwingClips,
  scoreHarvestCandidate,
  tickAllyHarvest,
  tickPlayerHarvest,
  toolIdForFilter,
} from "./harvestMode";
import { cursorForTool, kenneyCursorCss } from "./harvestCursor";
import { getHarvestDef } from "./defs";

function seedTwoTrees() {
  const w = new HarvestWorld();
  const oak = getHarvestDef("oak_tree")!;
  const ore = getHarvestDef("iron_ore_node") ?? getHarvestDef("rock_chunk")!;
  w.spawnFromDef(oak, { x: 0, y: 0, z: -3 });
  w.spawnFromDef(ore, { x: 4, y: 0, z: 0 });
  return w;
}

describe("harvestMode actor", () => {
  it("starts idle with default cursor", () => {
    const s = emptyHarvestActor();
    expect(s.phase).toBe("idle");
    expect(s.cursor).toBe("default");
    expect(s.lock).toBeNull();
  });

  it("default soft-lock prefers the node in front", () => {
    const w = seedTwoTrees();
    const nodes = w.alive();
    const front = pickDefaultSoftLock(nodes, { x: 0, z: 0 }, 0);
    expect(front).toBeTruthy();
    expect(front!.pos.z).toBeLessThan(0);
  });

  it("Tab cycle walks harvest nodes by distance", () => {
    const w = seedTwoTrees();
    const nodes = w.alive();
    const a = cycleHarvestLock(nodes, { x: 0, z: 0 }, null, 1);
    expect(a).toBeTruthy();
    const b = cycleHarvestLock(nodes, { x: 0, z: 0 }, a!.instanceId, 1);
    expect(b).toBeTruthy();
    expect(b!.instanceId).not.toBe(a!.instanceId);
  });

  it("player harvest in range + auto → strike with IK", () => {
    const w = seedTwoTrees();
    const nodes = w.alive();
    const s = tickPlayerHarvest({
      hudHarvest: true,
      autoHarvest: true,
      origin: { x: 0, z: -2.2 },
      yaw: 0,
      heldToolId: "iron_axe",
      nodes,
      defaultSoftLock: true,
      dt: 0.016,
      swingCd: 0,
    });
    expect(s.lock).toBeTruthy();
    expect(s.phase).toBe("strike");
    expect(s.ikWeight).toBeGreaterThan(0.5);
    expect(["axe", "denied"]).toContain(s.cursor);
  });

  it("combat HUD does not soft-lock harvest nodes", () => {
    const w = seedTwoTrees();
    const s = tickPlayerHarvest({
      hudHarvest: false,
      autoHarvest: false,
      origin: { x: 0, z: 0 },
      yaw: 0,
      heldToolId: "sword",
      nodes: w.alive(),
      dt: 0.016,
      swingCd: 0,
    });
    expect(s.phase).toBe("idle");
    expect(s.cursor).toBe("combat");
    expect(s.lock).toBeNull();
  });

  it("ally harvest uses def swing clips, not sword by default", () => {
    const w = seedTwoTrees();
    const node = w.alive()[0]!;
    const intent = tickAllyHarvest({
      origin: { x: node.pos.x, z: node.pos.z + 1 },
      target: node,
      filter: "oak",
      attackCd: 0,
      followPlayer: false,
      playerDist: 4,
      followDist: 6,
    });
    expect(intent.swing).toBe(true);
    expect(intent.clips.some((c) => /Axe|Gather|Pickaxe|Attack/i.test(c))).toBe(
      true,
    );
    expect(intent.clips[0]).not.toBe("SwordAttack");
    expect(intent.toolId).toBe("iron_axe");
  });

  it("maps profession filters to tools", () => {
    expect(toolIdForFilter("iron_ore")).toBe("iron_pickaxe");
    expect(toolIdForFilter("herb_bush")).toBe("hand");
    expect(toolIdForFilter("oak_tree")).toBe("iron_axe");
  });

  it("playerSwingClips come from the def", () => {
    const oak = getHarvestDef("oak_tree")!;
    expect(playerSwingClips(oak)[0]).toBe("Axe");
  });

  it("Kenney cursor urls stay on the local subset", () => {
    expect(kenneyCursorCss("pickaxe")).toContain("tool_pickaxe.png");
    expect(cursorForTool("axe")).toBe("axe");
    expect(scoreHarvestCandidate(wDummy(), { x: 0, z: 0 }, 0)).toBeGreaterThan(0);
  });
});

function wDummy() {
  const w = new HarvestWorld();
  const oak = getHarvestDef("oak_tree")!;
  return w.spawnFromDef(oak, { x: 0, y: 0, z: -2 });
}
