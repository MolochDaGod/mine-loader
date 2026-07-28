import { describe, it, expect } from "vitest";
import {
  ACTIVE_EVENTS,
  ACTIVE_HOOKS,
  ADVANCED_COLLISION_RULES,
  COLLISION_EVENT_KINDS,
  COLLISION_EVENT_PRESETS,
  COLLISION_EVENT_USE,
  CONTACT_VS_INTERSECTION,
  EVENT_QUEUE_POLICY,
  SOLVER_FLAGS,
  activeEventsForRole,
  activeHooksForRole,
  createBodyPairSkipContactHooks,
  createIntersectionFilterHooks,
} from "./advancedCollisionPresets";

describe("advancedCollisionPresets (Rapier advanced_collision_detection)", () => {
  it("ActiveEvents match Rapier bit values", () => {
    expect(ACTIVE_EVENTS.COLLISION_EVENTS).toBe(1);
    expect(ACTIVE_EVENTS.CONTACT_FORCE_EVENTS).toBe(2);
  });

  it("ActiveHooks and SolverFlags match Rapier", () => {
    expect(ACTIVE_HOOKS.FILTER_CONTACT_PAIRS).toBe(1);
    expect(ACTIVE_HOOKS.FILTER_INTERSECTION_PAIRS).toBe(2);
    expect(SOLVER_FLAGS.COMPUTE_IMPULSE).toBe(1);
  });

  it("sensor role only enables collision events", () => {
    const p = COLLISION_EVENT_PRESETS.sensor_enter_exit;
    expect(p.activeEvents).toBe(ACTIVE_EVENTS.COLLISION_EVENTS);
    expect(p.activeHooks).toBe(ACTIVE_HOOKS.NONE);
  });

  it("breakable uses force events + threshold", () => {
    const p = COLLISION_EVENT_PRESETS.breakable_prop;
    expect(p.activeEvents & ACTIVE_EVENTS.CONTACT_FORCE_EVENTS).toBeTruthy();
    expect(p.contactForceThreshold).toBeGreaterThan(0);
  });

  it("contact graph is solids; intersection graph needs sensor", () => {
    expect(CONTACT_VS_INTERSECTION.contact_graph.who).toMatch(/non-sensor/i);
    expect(CONTACT_VS_INTERSECTION.intersection_graph.who).toMatch(/sensor/i);
  });

  it("EventQueue policy prefers autoDrain", () => {
    expect(EVENT_QUEUE_POLICY.autoDrain).toBe(true);
    expect(EVENT_QUEUE_POLICY.freeOnDispose).toBe(true);
  });

  it("createBodyPairSkipContactHooks returns null for skipped bodies", () => {
    const hooks = createBodyPairSkipContactHooks(
      (a, b) => (a === 1 && b === 2) || (a === 2 && b === 1),
    );
    expect(hooks.filterContactPair(0, 0, 1, 2)).toBeNull();
    expect(hooks.filterContactPair(0, 0, 1, 3)).toBe(SOLVER_FLAGS.COMPUTE_IMPULSE);
  });

  it("createIntersectionFilterHooks gates sensor pairs", () => {
    const hooks = createIntersectionFilterHooks((a, b) => a !== b);
    expect(hooks.filterIntersectionPair(0, 0, 1, 1)).toBe(false);
    expect(hooks.filterIntersectionPair(0, 0, 1, 2)).toBe(true);
  });

  it("role helpers and use map", () => {
    expect(activeEventsForRole("sensor_enter_exit")).toBe(
      ACTIVE_EVENTS.COLLISION_EVENTS,
    );
    expect(activeHooksForRole("contact_filter_no_player_vs_player")).toBe(
      ACTIVE_HOOKS.FILTER_CONTACT_PAIRS,
    );
    expect(COLLISION_EVENT_USE.loot).toBe("sensor_enter_exit");
    expect(COLLISION_EVENT_USE.crate_break).toBe("breakable_prop");
  });

  it("documents event kinds and pipeline rules", () => {
    expect(COLLISION_EVENT_KINDS.collision_start.requiresActiveEvents).toBe(
      ACTIVE_EVENTS.COLLISION_EVENTS,
    );
    expect(ADVANCED_COLLISION_RULES.some((r) => /EventQueue/i.test(r))).toBe(true);
    expect(ADVANCED_COLLISION_RULES.some((r) => /sensor/i.test(r))).toBe(true);
    expect(ADVANCED_COLLISION_RULES.some((r) => /CCD/i.test(r))).toBe(true);
  });
});
