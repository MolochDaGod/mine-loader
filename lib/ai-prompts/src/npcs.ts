// ---------------------------------------------------------------------------
// Spawnable-NPC vocabulary — the single source of truth for the NPC kinds the
// AI world builder may reference in "spawnNpc" ops and "talk" quest goals.
//
// This list MUST stay in lockstep with the engine's NPC registry
// (artifacts/voxel-studio/src/engine/npc/NpcRegistry.ts). The lib cannot
// import from the artifact (framework-free, importable from Node and the
// browser), so a vitest in the studio
// (src/engine/ai/promptVocabulary.test.ts) asserts the two never drift:
// every registered NPC kind is either listed here or explicitly excluded
// below, and every advertised kind actually exists in the registry.
//
// When you register a new NPC persona, add a row here (or to
// NON_PROMPT_NPC_KINDS with a reason) — the test fails until you do.
// ---------------------------------------------------------------------------

export interface SpawnableNpc {
  /** Registry id — the exact string the "kind" field must carry. */
  kind: string;
  /** 2–6 word descriptor so the model can match user intent to a kind. */
  hint: string;
}

export const SPAWNABLE_NPCS: readonly SpawnableNpc[] = [
  { kind: "guide", hint: "friendly wayfinder" },
  { kind: "merchant", hint: "wandering trader" },
  { kind: "elder", hint: "wise village elder" },
  { kind: "guard", hint: "watch captain, fights raiders" },
  { kind: "innkeeper", hint: "bustling inn host" },
  { kind: "trainer", hint: "combat drill-master, fights raiders" },
  { kind: "stationmaster", hint: "punctual rail stationmaster" },
  { kind: "apothecary", hint: "potion brewer, buys materials" },
  { kind: "smith", hint: "gruff blacksmith, sells arms" },
  { kind: "wizard", hint: "court wizard, arcane lore" },
  { kind: "trapper", hint: "game-stall huntress, sells meat" },
  { kind: "apiarist", hint: "beekeeper, sells honey" },
];

/**
 * Registered NPC ids deliberately KEPT OUT of the AI vocabulary.
 * Each entry needs a reason — the drift test requires every registry id to be
 * in exactly one of the two lists.
 */
export const NON_PROMPT_NPC_KINDS: Readonly<Record<string, string>> = {};

/** Every kind valid for the "spawnNpc" op (and "talk" quest goals). */
export const NPC_SPAWN_KINDS: readonly string[] = SPAWNABLE_NPCS.map(
  (n) => n.kind,
);

/** Pipe-separated kind list for the spawnNpc / quest op lines. */
export const NPC_KIND_LIST = NPC_SPAWN_KINDS.join("|");

/**
 * Compact per-kind cheat sheet appended to the world-builder system prompt so
 * the model can map user intent ("someone to sell potions") to real kinds.
 */
export const NPC_VOCABULARY = `NPC kinds (for spawnNpc and "talk" quest goals): ${SPAWNABLE_NPCS.map(
  (n) => `${n.kind} (${n.hint})`,
).join(", ")}.`;
