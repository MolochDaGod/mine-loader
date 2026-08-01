// ---------------------------------------------------------------------------
// RPG event stream — the bounded hand-off from the engine's spatial RPG layer
// (RpgSystem) to the React progression layer (useRpg).
// ---------------------------------------------------------------------------
// The engine owns SPATIAL things (loot entities, containers, pickup detection,
// forwarding creature deaths); React owns PROGRESSION (quests, XP, level,
// rewards applied to the game-ui state). They communicate only through this
// small serializable event union pushed via the engine's event sink, so neither
// side imports the other's internals.
// ---------------------------------------------------------------------------

export type RpgEvent =
  | { type: "start" }
  | { type: "end" }
  | { type: "kill"; kind: string }
  | { type: "pickup"; itemId: string; qty: number }
  /** A chest container was opened (its contents spill as loot separately). */
  | { type: "chest" };

/** A sink the engine calls with each RPG event (set by the React layer). */
export type RpgEventSink = (event: RpgEvent) => void;
