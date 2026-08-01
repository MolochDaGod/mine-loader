import { setup, createMachine, initialTransition, transition, type SnapshotFrom } from "xstate";

// ---------------------------------------------------------------------------
// NPC behavior FSM (XState) — pure, headless, deterministic.
// ---------------------------------------------------------------------------
// Formalizes the townsfolk mind that NpcSystem expressed as scattered
// `n.state = "..."` assignments across simulate/routine/reactToThreat. The six
// logical states (idle/wander/work/flee/engage/talking) and their legal
// transitions now live in one explicit, inspectable machine. NpcSystem keeps
// ALL of its detailed logic (NavField pathing, work lingering, ally follow,
// guard strikes) — it simply sends a NAMED event at each former assignment site
// and reads the resulting state back, so behavior is byte-for-byte preserved
// while the state graph becomes legible.
//
// Like CreatureBrain this is a *pure* machine driven by the headless
// `transition()` function; no actor is ever started, so there is no per-NPC
// subscription overhead. It imports nothing from the engine.
//
// "talking" is sticky: a conversation pauses the routine entirely (simulate
// returns early), so threats do not interrupt it — only TALK_END leaves it.
// ---------------------------------------------------------------------------

export type NpcEvent =
  | { type: "TALK_START" } // player opened a conversation
  | { type: "TALK_END" } // conversation closed
  | { type: "ENGAGE" } // guard closes on a raid threat
  | { type: "FLEE" } // villager panics from a threat
  | { type: "CALM" } // raid over — resume routine
  | { type: "REST" } // pause/idle (routine rest or ally holding close)
  | { type: "WORK" } // walk to + linger at a work station
  | { type: "WANDER"}; // drift/repath near home or trail the player

/** Events that any non-talking state accepts. Centralized so every roaming
 *  state shares the exact same legal transitions. */
const ROAMING_ON = {
  TALK_START: { target: "talking" as const },
  ENGAGE: { target: "engage" as const },
  FLEE: { target: "flee" as const },
  CALM: { target: "wander" as const },
  REST: { target: "idle" as const },
  WORK: { target: "work" as const },
  WANDER: { target: "wander" as const },
};

const npcMachine = setup({
  types: {
    events: {} as NpcEvent,
  },
}).createMachine({
  id: "npc",
  initial: "wander",
  states: {
    idle: { on: ROAMING_ON },
    wander: { on: ROAMING_ON },
    work: { on: ROAMING_ON },
    flee: { on: ROAMING_ON },
    engage: { on: ROAMING_ON },
    // A conversation freezes the NPC; only ending the talk releases it.
    talking: { on: { TALK_END: { target: "wander" } } },
  },
});

export type NpcBrain = SnapshotFrom<typeof npcMachine>;
export type NpcLogicState = "idle" | "wander" | "work" | "flee" | "engage" | "talking";

/** Build a fresh NPC brain seeded at the spawn default ("wander"). Also used to
 *  hard-reset behavior on recruit/dismiss (which previously slammed
 *  n.state = "wander"). */
export function spawnNpcBrain(): NpcBrain {
  const [snapshot] = initialTransition(npcMachine);
  return snapshot;
}

/** Advance an NPC brain by one event, returning the next snapshot (pure). An
 *  event with no legal transition from the current state is ignored (the
 *  snapshot is returned unchanged), matching the old guarded assignments. */
export function stepNpcBrain(brain: NpcBrain, event: NpcEvent): NpcBrain {
  const [next] = transition(npcMachine, brain, event);
  return next;
}

/** The current logical state as a plain string the engine can switch on. */
export function npcState(brain: NpcBrain): NpcLogicState {
  return brain.value as NpcLogicState;
}
