// ---------------------------------------------------------------------------
// Spawnable-creature vocabulary — the single source of truth for the creature
// kinds the AI world builder may reference in "spawnCreature"/"spawnSwarm" ops.
//
// This list MUST stay in lockstep with the engine's creature registry
// (artifacts/voxel-studio/src/engine/creatures/CreatureRegistry.ts). The lib
// cannot import from the artifact (framework-free, importable from Node and
// the browser), so a vitest in the studio
// (src/engine/creatures/promptKinds.test.ts) asserts the two never drift:
// every registered kind is either listed here or explicitly excluded below,
// and the flock/aquatic flags match the registry defs.
//
// When you register a new creature, add a row here (or to
// NON_PROMPT_CREATURE_KINDS with a reason) — the test fails until you do.
// ---------------------------------------------------------------------------

export interface SpawnableCreature {
  /** Registry id — the exact string the "kind" field must carry. */
  kind: string;
  /** 2–6 word descriptor so the model can match user intent to a kind. */
  hint: string;
  /** Natural temperament (the "behavior" field can override it). */
  mood: "peaceful" | "aggressive";
  /** Flock kinds are valid for "spawnSwarm" (boid swarms). */
  flock?: boolean;
  /** Ocean life — auto-places in the sea, never on land. */
  aquatic?: boolean;
}

export const SPAWNABLE_CREATURES: readonly SpawnableCreature[] = [
  // --- land & air ----------------------------------------------------------
  { kind: "critter", hint: "small peaceful wanderer", mood: "peaceful" },
  { kind: "stalker", hint: "prowling hunter", mood: "aggressive" },
  { kind: "swarmling", hint: "flying enemy swarm", mood: "aggressive", flock: true },
  { kind: "bird", hint: "peaceful flocking flyer", mood: "peaceful", flock: true },
  { kind: "skywing", hint: "soaring peaceful flock", mood: "peaceful", flock: true },
  { kind: "brute", hint: "hulking melee enemy", mood: "aggressive" },
  { kind: "boss", hint: "big generic boss enemy", mood: "aggressive" },
  { kind: "dino", hint: "heavy quadruped dino", mood: "aggressive" },
  { kind: "dino-juvenile", hint: "small fast dino", mood: "aggressive" },
  { kind: "dino-alpha", hint: "huge tanky boss dino", mood: "aggressive" },
  { kind: "golem", hint: "slow armoured iron golem", mood: "aggressive" },
  { kind: "werewolf", hint: "fast feral bruiser", mood: "aggressive" },
  { kind: "skeleton", hint: "armed undead warrior", mood: "aggressive" },
  { kind: "crocodile", hint: "low snapping reptile", mood: "aggressive" },
  { kind: "rhino", hint: "heavy charging quadruped", mood: "aggressive" },
  { kind: "cheetah", hint: "very fast predator", mood: "aggressive" },
  { kind: "karate-boss", hint: "giant humanoid boss", mood: "aggressive" },
  { kind: "owl", hint: "peaceful solo flyer", mood: "peaceful" },
  { kind: "mini-dragon", hint: "small aggressive flyer", mood: "aggressive" },
  { kind: "drake", hint: "fire-breathing drake", mood: "aggressive" },
  { kind: "ender-dragon", hint: "huge flying dragon boss", mood: "aggressive" },
  { kind: "end-enforcer", hint: "armoured ender boss", mood: "aggressive" },
  { kind: "tusker-demon", hint: "horned demon bruiser", mood: "aggressive" },
  { kind: "tf2-sentry", hint: "stationary sentry turret", mood: "aggressive" },
  { kind: "javion", hint: "fast dragonkin boss", mood: "aggressive" },
  { kind: "invader-soldier", hint: "legion infantry", mood: "aggressive" },
  { kind: "invader-archer", hint: "legion skirmisher", mood: "aggressive" },
  { kind: "invader-brute", hint: "plated legion vanguard", mood: "aggressive" },
  { kind: "invader-rider", hint: "fast mounted legionnaire", mood: "aggressive" },
  { kind: "orc", hint: "green humanoid bruiser", mood: "aggressive" },
  { kind: "pirate", hint: "cutlass-swinging raider", mood: "aggressive" },
  // --- frontier wave ---------------------------------------------------------
  { kind: "fire-dragon", hint: "fire-breathing dragon boss", mood: "aggressive" },
  { kind: "deer", hint: "skittish huntable deer", mood: "peaceful" },
  { kind: "evil-wolf", hint: "feral pack wolf", mood: "aggressive" },
  { kind: "feral-deer", hint: "corrupted charging deer", mood: "aggressive" },
  { kind: "forest-wolf", hint: "lean night prowler", mood: "aggressive" },
  { kind: "bee", hint: "peaceful honey bee", mood: "peaceful" },
  { kind: "mutant-golem", hint: "hulking mutant golem", mood: "aggressive" },
  { kind: "astro-creeper", hint: "eerie space creeper", mood: "aggressive" },
  { kind: "ah-puch", hint: "mayan death god boss", mood: "aggressive" },
  { kind: "kukulkan", hint: "feathered serpent god", mood: "aggressive" },
  { kind: "ahaw", hint: "mayan sun footsoldier", mood: "aggressive" },
  { kind: "huracan", hint: "storm god skirmisher", mood: "aggressive" },
  { kind: "mayan-warrior", hint: "spear line infantry", mood: "aggressive" },
  { kind: "monke", hint: "quick temple monkey", mood: "aggressive" },
  { kind: "golden-guard", hint: "gilded armoured sentinel", mood: "aggressive" },
  { kind: "chaac", hint: "rain god berserker", mood: "aggressive" },
  // --- ocean life (auto-places in the sea) ---------------------------------
  { kind: "shark", hint: "ocean hunter", mood: "aggressive", aquatic: true },
  { kind: "hammershark", hint: "hammerhead hunter", mood: "aggressive", aquatic: true },
  { kind: "orca", hint: "apex ocean hunter", mood: "aggressive", aquatic: true },
  { kind: "whale", hint: "gentle giant", mood: "peaceful", aquatic: true },
  { kind: "ray", hint: "gliding manta ray", mood: "peaceful", aquatic: true },
  { kind: "squid", hint: "drifting cephalopod", mood: "peaceful", aquatic: true },
  { kind: "jellyfish", hint: "slow drifter", mood: "peaceful", aquatic: true },
  { kind: "clownfish", hint: "tiny reef fish", mood: "peaceful", aquatic: true },
  { kind: "bluefish", hint: "small blue tang", mood: "peaceful", aquatic: true },
];

/**
 * Registered creature ids deliberately KEPT OUT of the AI vocabulary.
 * Each entry needs a reason — the drift test requires every registry id to be
 * in exactly one of the two lists.
 */
export const NON_PROMPT_CREATURE_KINDS: Readonly<Record<string, string>> = {
  "boss-node": "Boss Fight objective core, spawned by the mode itself",
  war1: "review-only placeholder rig (bake-war.ts), stats untuned",
  war2: "review-only placeholder rig (bake-war.ts), stats untuned",
  war3: "review-only placeholder rig (bake-war.ts), stats untuned",
  war4: "review-only placeholder rig (bake-war.ts), stats untuned",
};

/** Every kind valid for the "spawnCreature" op. */
export const SPAWN_CREATURE_KINDS: readonly string[] = SPAWNABLE_CREATURES.map(
  (c) => c.kind,
);

/** Kinds valid for the "spawnSwarm" op (boid flocks). */
export const SPAWN_SWARM_KINDS: readonly string[] = SPAWNABLE_CREATURES.filter(
  (c) => c.flock,
).map((c) => c.kind);

const landAir = SPAWNABLE_CREATURES.filter((c) => !c.aquatic);
const ocean = SPAWNABLE_CREATURES.filter((c) => c.aquatic);

/** Pipe-separated kind list for the spawnCreature op line. */
export const SPAWN_CREATURE_KIND_LIST = SPAWN_CREATURE_KINDS.join("|");

/** Pipe-separated kind list for the spawnSwarm op line. */
export const SPAWN_SWARM_KIND_LIST = SPAWN_SWARM_KINDS.join("|");

/**
 * Compact per-kind cheat sheet appended to the world-builder system prompt so
 * the model can map user intent ("pirates attacking the harbor") to real kinds.
 */
export const CREATURE_VOCABULARY = [
  "Creature kinds (for spawnCreature/spawnSwarm/quest ops):",
  `- Land & air: ${landAir.map((c) => `${c.kind} (${c.hint})`).join(", ")}.`,
  `- Ocean-only (auto-place in the sea; skip if the world has no water): ${ocean
    .map((c) => `${c.kind} (${c.hint})`)
    .join(", ")}.`,
  `- Swarm-capable kinds for spawnSwarm: ${SPAWN_SWARM_KIND_LIST}.`,
].join("\n");
