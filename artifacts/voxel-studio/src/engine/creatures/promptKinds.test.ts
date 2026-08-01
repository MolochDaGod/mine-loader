import { describe, expect, it } from "vitest";
import {
  NON_PROMPT_CREATURE_KINDS,
  SPAWNABLE_CREATURES,
  SPAWN_CREATURE_KINDS,
  SPAWN_SWARM_KINDS,
  WORLD_BUILDER_SYSTEM,
} from "@workspace/ai-prompts";
import { createDefaultCreatures } from "./CreatureRegistry";

// ---------------------------------------------------------------------------
// Drift guard: the AI world-builder's spawnCreature/spawnSwarm vocabulary
// (lib/ai-prompts/src/creatures.ts) must stay in lockstep with the engine's
// creature registry. Registering a new creature makes this test fail until the
// kind is added to the shared vocabulary (or explicitly excluded with a
// reason), so the AI ally always knows every creature the game actually has.
// ---------------------------------------------------------------------------

const registry = createDefaultCreatures();
const registryIds = new Set(registry.list().map((d) => d.id));
const promptKinds = new Set(SPAWN_CREATURE_KINDS);
const excluded = new Set(Object.keys(NON_PROMPT_CREATURE_KINDS));

describe("AI prompt creature vocabulary vs engine registry", () => {
  it("every registered creature is either in the prompt vocabulary or explicitly excluded", () => {
    const missing = [...registryIds].filter(
      (id) => !promptKinds.has(id) && !excluded.has(id),
    );
    expect(
      missing,
      "registered creatures the AI does not know about — add them to SPAWNABLE_CREATURES (or NON_PROMPT_CREATURE_KINDS with a reason) in lib/ai-prompts/src/creatures.ts",
    ).toEqual([]);
  });

  it("every prompt kind actually exists in the registry", () => {
    const phantom = [...promptKinds].filter((k) => !registryIds.has(k));
    expect(
      phantom,
      "prompt advertises kinds the engine cannot spawn — remove/rename them in lib/ai-prompts/src/creatures.ts",
    ).toEqual([]);
  });

  it("excluded kinds exist in the registry and do not overlap the vocabulary", () => {
    const phantom = [...excluded].filter((k) => !registryIds.has(k));
    expect(phantom, "stale NON_PROMPT_CREATURE_KINDS entries").toEqual([]);
    const overlap = [...excluded].filter((k) => promptKinds.has(k));
    expect(overlap, "kind listed both as spawnable and excluded").toEqual([]);
  });

  it("flock and aquatic flags mirror the registry defs", () => {
    for (const c of SPAWNABLE_CREATURES) {
      const def = registry.get(c.kind)!;
      expect(
        c.flock === true,
        `${c.kind}: prompt flock flag disagrees with registry`,
      ).toBe(def.flock === true);
      expect(
        c.aquatic === true,
        `${c.kind}: prompt aquatic flag disagrees with registry`,
      ).toBe(def.aquatic === true);
      expect(c.mood, `${c.kind}: prompt mood disagrees with registry`).toBe(
        def.mood,
      );
    }
  });

  it("spawnSwarm kinds are exactly the non-excluded flock creatures", () => {
    const flockIds = registry
      .list()
      .filter((d) => d.flock && !excluded.has(d.id))
      .map((d) => d.id)
      .sort();
    expect([...SPAWN_SWARM_KINDS].sort()).toEqual(flockIds);
  });

  it("the world-builder system prompt actually mentions every spawnable kind", () => {
    for (const kind of SPAWN_CREATURE_KINDS) {
      expect(
        WORLD_BUILDER_SYSTEM.includes(kind),
        `WORLD_BUILDER_SYSTEM is missing kind "${kind}"`,
      ).toBe(true);
    }
  });
});
