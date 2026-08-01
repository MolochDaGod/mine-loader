import { setup, createMachine, initialTransition, transition, type SnapshotFrom } from "xstate";

// ---------------------------------------------------------------------------
// Creature behavior FSM (XState) — pure, headless, deterministic.
// ---------------------------------------------------------------------------
// Formalizes the creature mind that CreatureSystem.decideState/damage used to
// express as ad-hoc string assignments. The machine is the single source of
// truth for the four logical states (idle/patrol/chase/flee); CreatureSystem
// feeds it the SAME inputs it always computed (a director target for
// aggressive creatures, player-in-sight for peaceful ones, a hurt signal) and
// reads the resulting state back to drive steering + animation.
//
// It is a *pure* machine: we never start an actor. CreatureSystem stores one
// snapshot per creature and advances it with the pure `transition()` function,
// so there is no per-entity actor/subscription overhead — the cost is identical
// to the old switch, just inspectable and explicit. This file imports nothing
// from the engine, preserving the one-way dependency direction.
// ---------------------------------------------------------------------------

export type CreatureMood = "aggressive" | "peaceful";

/** The perception tick fed once per think-cycle (matches the old decideState
 *  inputs): whether the director handed this creature a target (aggressive),
 *  whether the player is within sight (peaceful), and the idle<->patrol toggle
 *  roll. `HURT` mirrors the damage() reaction. `ALERT` is a packmate's
 *  call-to-arms: an ally that already spotted/fears a foe wakes nearby kin so a
 *  pack converges (aggressive -> chase) or a herd stampedes (peaceful -> flee)
 *  before they personally see the threat. It resolves to the same fight/flight
 *  branch as HURT but is driven by group propagation, not self-damage. */
export type CreatureEvent =
  | { type: "SENSE"; hasTarget: boolean; inSight: boolean; roll: number }
  | { type: "HURT" }
  | { type: "ALERT" };

/** Probability the idle<->patrol drift toggles on a given think tick (unchanged
 *  from the original 0.35 in decideState). */
const FLIP_CHANCE = 0.35;

const creatureMachine = setup({
  types: {
    context: {} as { mood: CreatureMood },
    input: {} as { mood: CreatureMood },
    events: {} as CreatureEvent,
  },
  guards: {
    aggressive: ({ context }) => context.mood === "aggressive",
    peaceful: ({ context }) => context.mood === "peaceful",
    // Aggressive creatures acquire via the director target; peaceful ones never
    // chase, so "engageable" is mood-gated to keep the two minds separate.
    acquired: ({ context }, params: { ev: CreatureEvent }) =>
      context.mood === "aggressive" && params.ev.type === "SENSE" && params.ev.hasTarget,
    spotted: ({ context }, params: { ev: CreatureEvent }) =>
      context.mood === "peaceful" && params.ev.type === "SENSE" && params.ev.inSight,
    flip: (_, params: { ev: CreatureEvent }) =>
      params.ev.type === "SENSE" && params.ev.roll < FLIP_CHANCE,
  },
}).createMachine({
  id: "creature",
  context: ({ input }) => ({ mood: input.mood }),
  initial: "patrol",
  states: {
    idle: {
      on: {
        SENSE: [
          { target: "chase", guard: { type: "acquired", params: ({ event }) => ({ ev: event }) } },
          { target: "flee", guard: { type: "spotted", params: ({ event }) => ({ ev: event }) } },
          { target: "patrol", guard: { type: "flip", params: ({ event }) => ({ ev: event }) } },
        ],
        HURT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
        ALERT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
      },
    },
    patrol: {
      on: {
        SENSE: [
          { target: "chase", guard: { type: "acquired", params: ({ event }) => ({ ev: event }) } },
          { target: "flee", guard: { type: "spotted", params: ({ event }) => ({ ev: event }) } },
          { target: "idle", guard: { type: "flip", params: ({ event }) => ({ ev: event }) } },
        ],
        HURT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
        ALERT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
      },
    },
    chase: {
      on: {
        SENSE: [
          { target: "chase", guard: { type: "acquired", params: ({ event }) => ({ ev: event }) } },
          // Target lost: aggressive creatures fall back to patrol (peaceful
          // never reach chase, but route them home too for safety).
          { target: "patrol" },
        ],
        HURT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
        ALERT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
      },
    },
    flee: {
      on: {
        SENSE: [
          { target: "chase", guard: { type: "acquired", params: ({ event }) => ({ ev: event }) } },
          { target: "flee", guard: { type: "spotted", params: ({ event }) => ({ ev: event }) } },
          // Threat gone: rejoin the patrol drift.
          { target: "patrol" },
        ],
        HURT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
        ALERT: [{ target: "chase", guard: "aggressive" }, { target: "flee" }],
      },
    },
  },
});

export type CreatureBrain = SnapshotFrom<typeof creatureMachine>;
export type CreatureLogicState = "idle" | "patrol" | "chase" | "flee";

/** Build a fresh brain for a creature of the given mood. The seed state matches
 *  the old spawn default ("patrol"). */
export function spawnCreatureBrain(mood: CreatureMood): CreatureBrain {
  const [snapshot] = initialTransition(creatureMachine, { mood });
  return snapshot;
}

/** Advance a brain by one event, returning the next snapshot (pure). */
export function stepCreatureBrain(brain: CreatureBrain, event: CreatureEvent): CreatureBrain {
  const [next] = transition(creatureMachine, brain, event);
  return next;
}

/** The current logical state as a plain string the engine can switch on. */
export function creatureState(brain: CreatureBrain): CreatureLogicState {
  return brain.value as CreatureLogicState;
}
