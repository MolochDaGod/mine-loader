import { describe, expect, it } from "vitest";
import {
  actionsForTarget,
  groupActions,
  kindFromPropModel,
  getJobDef,
  startJob,
  tickJobs,
  jobFamilyFromAction,
  createDeck,
  placeOnDeck,
  buildChestOnDeck,
  seatsForModel,
  seatAnimIntent,
  orderAutoHarvest,
  getOrder,
  clearAllOrders,
} from "./index";
import type { InteractTarget } from "./types";

describe("context actions", () => {
  it("chest offers open + inventory", () => {
    const t: InteractTarget = {
      kind: "chest",
      id: "c1",
      label: "Chest",
      pos: { x: 0, y: 0, z: 0 },
    };
    const acts = actionsForTarget(t).map((a) => a.id);
    expect(acts).toContain("open_chest");
    expect(acts).toContain("view_inventory");
  });

  it("workbench offers timed job actions", () => {
    const t: InteractTarget = {
      kind: "forge",
      id: "f1",
      label: "Forge",
      pos: { x: 0, y: 0, z: 0 },
    };
    const acts = actionsForTarget(t).map((a) => a.id);
    expect(acts).toContain("start_job_lumber");
    expect(acts).toContain("start_job_ore");
    expect(acts).toContain("start_job_mystic");
    expect(acts).toContain("assign_auto_profession");
  });

  it("groups timed tasks section", () => {
    const t: InteractTarget = {
      kind: "workbench",
      id: "w1",
      label: "Bench",
      pos: { x: 0, y: 0, z: 0 },
    };
    const sections = groupActions(actionsForTarget(t));
    expect(sections.some((s) => s.title === "Timed tasks")).toBe(true);
  });

  it("maps prop models to kinds", () => {
    expect(kindFromPropModel("chest")).toBe("chest");
    expect(kindFromPropModel("home_raft")).toBe("raft");
    expect(kindFromPropModel("dock_boat")).toBe("boat");
    expect(kindFromPropModel("survival_house")).toBe("building");
    expect(kindFromPropModel("workbench_advanced")).toBe("workbench");
    expect(kindFromPropModel("workbench")).toBe("workbench");
    expect(kindFromPropModel("wood_shop")).toBe("vendor");
    expect(kindFromPropModel("cannon")).toBe("cannon");
    expect(kindFromPropModel("water_taiga_village")).toBe("building");
  });
});

describe("workbench jobs", () => {
  it("starts and completes over time", () => {
    const job = startJob("lumber", "station_1", 1000);
    expect(job?.status).toBe("running");
    expect(getJobDef("lumber")?.profession).toBe("woodcutting");
    const mid = tickJobs([job!], 1000 + 1000);
    expect(mid.running.length).toBe(1);
    const done = tickJobs([job!], job!.endsAt + 1);
    expect(done.completed.length).toBe(1);
    expect(done.running.length).toBe(0);
  });

  it("maps action ids to families", () => {
    expect(jobFamilyFromAction("start_job_ore")).toBe("ore");
    expect(jobFamilyFromAction("open_chest")).toBe(null);
  });
});

describe("deck surfaces", () => {
  it("places items and builds chest", () => {
    let deck = createDeck("d1", { x: 1, y: 0, z: 2 });
    deck = placeOnDeck(deck, {
      itemId: "oak_log",
      name: "Oak Log",
      emoji: "🪵",
      count: 3,
    })!;
    expect(deck.storage[0]?.count).toBe(3);
    deck = buildChestOnDeck(deck)!;
    expect(deck.storage.some((s) => s.itemId === "chest")).toBe(true);
  });
});

describe("vehicle seats", () => {
  it("raft uses oar control sit clips", () => {
    const seats = seatsForModel("home_raft");
    expect(seats[0]?.control).toBe("oar");
    const moving = seatAnimIntent("home_raft", { moving: true });
    expect(moving.clips.length).toBeGreaterThan(0);
  });
});

describe("unit orders", () => {
  it("records auto harvest order", () => {
    clearAllOrders();
    orderAutoHarvest("ally_0", { x: 10, y: 0, z: 12 }, "hrvi_1");
    expect(getOrder("ally_0")?.kind).toBe("auto_harvest");
    clearAllOrders();
  });

  it("allyUnitId is stable for engine assign/tick", async () => {
    const { allyUnitId } = await import("./unitOrders");
    expect(allyUnitId(0, "Tank")).toBe("ally_0_Tank");
    expect(allyUnitId(2, "Healer")).toBe("ally_2_Healer");
  });
});
