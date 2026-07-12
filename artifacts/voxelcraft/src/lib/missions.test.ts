import { describe, it, expect } from "vitest";
import {
  defaultMissionDef,
  type CustomMissionDef,
} from "./customContent";
import {
  applyMissionEvent,
  missionGoal,
  missionObjectiveLabel,
  questFromMission,
} from "./missions";
import type { QuestEntry } from "./gameTypes";

const killMission = (id: string, target: string, count: number): CustomMissionDef => ({
  ...defaultMissionDef(id),
  title: `Kill ${target}`,
  objective: { type: "kill", target, count },
});

const collectMission = (id: string, itemId: string, count: number): CustomMissionDef => ({
  ...defaultMissionDef(id),
  objective: { type: "collect", itemId, itemName: itemId, count },
});

const reachMission = (id: string): CustomMissionDef => ({
  ...defaultMissionDef(id),
  objective: { type: "reach", x: 10, y: 40, z: -5, radius: 3 },
});

describe("questFromMission", () => {
  it("creates an accepted quest with progress tracking fields", () => {
    const q = questFromMission(killMission("m1", "any", 3));
    expect(q).toMatchObject({
      id: "mission_m1",
      missionId: "m1",
      accepted: true,
      completed: false,
      progress: 0,
      goal: 3,
    });
  });

  it("reach missions have a goal of 1", () => {
    expect(missionGoal(reachMission("r1"))).toBe(1);
    expect(questFromMission(reachMission("r1")).goal).toBe(1);
  });
});

describe("applyMissionEvent — kill", () => {
  const missions = [
    killMission("any3", "any", 3),
    killMission("boss1", "boss", 1),
    killMission("custom2", "foe_abc", 2),
  ];
  const quests: QuestEntry[] = missions.map(questFromMission);

  it("any-kill advances on every kill; boss/custom filters apply", () => {
    const ups = applyMissionEvent(missions, quests, {
      type: "kill",
      customId: null,
      isBoss: false,
    });
    expect(ups.map((u) => u.questId)).toEqual(["mission_any3"]);
    expect(ups[0]).toMatchObject({ delta: 1, goal: 3 });
  });

  it("boss kills advance any + boss missions", () => {
    const ups = applyMissionEvent(missions, quests, {
      type: "kill",
      customId: "foe_other",
      isBoss: true,
    });
    expect(ups.map((u) => u.questId).sort()).toEqual([
      "mission_any3",
      "mission_boss1",
    ]);
    const boss = ups.find((u) => u.questId === "mission_boss1")!;
    expect(boss).toMatchObject({ delta: 1, goal: 1 });
  });

  it("custom-foe target matches only its id", () => {
    const ups = applyMissionEvent(missions, quests, {
      type: "kill",
      customId: "foe_abc",
      isBoss: false,
    });
    expect(ups.map((u) => u.questId).sort()).toEqual([
      "mission_any3",
      "mission_custom2",
    ]);
  });
});

describe("applyMissionEvent — collect / reach / state gating", () => {
  it("collect reports the full delta; clamping happens at fold time", () => {
    const missions = [collectMission("c1", "wood", 5)];
    const quests = [{ ...questFromMission(missions[0]), progress: 3 }];
    const ups = applyMissionEvent(missions, quests, {
      type: "collect",
      itemId: "wood",
      count: 10,
    });
    expect(ups[0]).toMatchObject({ delta: 10, goal: 5 });
    // fold like the save updater: progress clamps at goal → completed
    const q = quests[0];
    const progress = Math.min(ups[0].goal, (q.progress ?? 0) + ups[0].delta);
    expect(progress).toBe(5);
    expect(progress >= ups[0].goal).toBe(true);
  });

  it("collect ignores other items", () => {
    const missions = [collectMission("c1", "wood", 5)];
    const quests = [questFromMission(missions[0])];
    expect(
      applyMissionEvent(missions, quests, {
        type: "collect",
        itemId: "stone",
        count: 3,
      }),
    ).toEqual([]);
  });

  it("reach completes only its own mission", () => {
    const missions = [reachMission("r1"), reachMission("r2")];
    const quests = missions.map(questFromMission);
    const ups = applyMissionEvent(missions, quests, {
      type: "reach",
      missionId: "r2",
    });
    expect(ups.map((u) => u.questId)).toEqual(["mission_r2"]);
    expect(ups[0]).toMatchObject({ delta: 1, goal: 1 });
  });

  it("back-to-back events from the SAME stale snapshot still accumulate", () => {
    // Regression: two events computed before any re-render (e.g. two loot
    // stacks in one action, two kills in one frame) must land +1 each once
    // folded delta-by-delta — absolute-progress updates would drop one.
    const missions = [killMission("k2", "any", 3)];
    const quests = [questFromMission(missions[0])];
    const ev = { type: "kill", customId: null, isBoss: false } as const;
    const first = applyMissionEvent(missions, quests, ev);
    const second = applyMissionEvent(missions, quests, ev); // same snapshot
    let progress = quests[0].progress ?? 0;
    for (const u of [...first, ...second]) {
      progress = Math.min(u.goal, progress + u.delta);
    }
    expect(progress).toBe(2);
  });

  it("skips completed quests, unaccepted quests, and dangling missionIds", () => {
    const missions = [killMission("k1", "any", 1)];
    const quests: QuestEntry[] = [
      { ...questFromMission(missions[0]), completed: true },
      { ...questFromMission(missions[0]), id: "q2", accepted: false },
      { ...questFromMission(killMission("gone", "any", 1)) },
      { id: "legacy", npcId: "elder", title: "Old", accepted: true, completed: false },
    ];
    expect(
      applyMissionEvent(missions, quests, {
        type: "kill",
        customId: null,
        isBoss: false,
      }),
    ).toEqual([]);
  });
});

describe("missionObjectiveLabel", () => {
  it("describes each objective type", () => {
    expect(missionObjectiveLabel(killMission("a", "any", 3))).toBe(
      "Defeat 3 foes",
    );
    expect(missionObjectiveLabel(killMission("b", "boss", 1))).toBe(
      "Defeat 1 bosses",
    );
    expect(missionObjectiveLabel(collectMission("c", "wood", 5))).toContain(
      "Collect 5 wood",
    );
    expect(missionObjectiveLabel(reachMission("d"))).toContain("Reach");
  });
});
