// ---------------------------------------------------------------------------
// Drift guard: every creature, NPC, effect and spell NAME the AI world-builder
// prompt advertises must actually exist in the matching engine registry — and
// (except for explicitly excluded engine-internal names) everything registered
// must be advertised. The op-name/field contract is locked by
// actions.contract.test.ts; THIS test locks the enum vocabularies inside the
// op descriptions (kind: ..., effect: ..., spell: ...), which the interpreter
// silently no-ops on when a name is unknown (creatures.spawn/npcs.spawn return
// null, effects.spawn/spells.has return false — the op is just skipped).
//
// The names are parsed OUT of the rendered WORLD_BUILDER_SYSTEM text via
// extractOpEnums, so even a hand-edited prompt list (bypassing the shared
// exports) is caught here.
// ---------------------------------------------------------------------------

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  DIRECTOR_OPS,
  extractOpEnums,
  NON_PROMPT_EFFECT_NAMES,
  NON_PROMPT_NPC_KINDS,
  NPC_SPAWN_KINDS,
  PROMPT_EFFECT_NAMES,
  PROMPT_SPELL_NAMES,
  SPAWN_CREATURE_KINDS,
  SPAWN_SWARM_KINDS,
  WORLD_BUILDER_SYSTEM,
  type PromptOpEnum,
} from "@workspace/ai-prompts";
import { createDefaultNpcs } from "../npc/NpcRegistry";
import { createDefaultEffects } from "../effects/EffectsSystem";
import { SpellLibrary } from "../effects/SpellLibrary";

const enums = extractOpEnums(WORLD_BUILDER_SYSTEM);

/** All lists advertised for `label` on `op`'s description line. */
function listsFor(op: string, label: string): string[][] {
  return enums
    .filter((e: PromptOpEnum) => e.op === op && e.label === label)
    .map((e) => e.values);
}

/** The single list advertised for `label` on `op` (fails if absent/ambiguous). */
function listFor(op: string, label: string): string[] {
  const lists = listsFor(op, label);
  expect(
    lists,
    `expected exactly one "${label}: a|b|c" vocabulary on the "${op}" op line`,
  ).toHaveLength(1);
  return lists[0];
}

describe("AI prompt name vocabularies vs engine registries", () => {
  it("parses the expected vocabularies out of WORLD_BUILDER_SYSTEM", () => {
    const seen = new Set(enums.map((e) => `${e.op}.${e.label}`));
    for (const key of [
      "spawnCreature.kind",
      "spawnSwarm.kind",
      "spawnNpc.kind",
      "quest.kind",
      "effect.effect",
      "spell.spell",
      "directive.kind",
      "directive.faction",
    ]) {
      expect(seen.has(key), `prompt lost the "${key}" vocabulary`).toBe(true);
    }
  });

  // ---- creatures (registry sync itself is locked by promptKinds.test.ts) ---

  it("the spawnCreature/spawnSwarm lines advertise exactly the shared kind lists", () => {
    expect(listFor("spawnCreature", "kind")).toEqual([...SPAWN_CREATURE_KINDS]);
    expect(listFor("spawnSwarm", "kind")).toEqual([...SPAWN_SWARM_KINDS]);
  });

  // ---- NPCs -----------------------------------------------------------------

  const npcRegistry = createDefaultNpcs();
  const npcIds = new Set(npcRegistry.list().map((d) => d.id));
  const npcExcluded = new Set(Object.keys(NON_PROMPT_NPC_KINDS));

  it("every advertised NPC kind exists in the NPC registry (spawnNpc + talk quests)", () => {
    for (const list of [listFor("spawnNpc", "kind"), listFor("quest", "kind")]) {
      const phantom = list.filter((k) => !npcRegistry.has(k));
      expect(
        phantom,
        "prompt advertises NPC kinds the engine cannot spawn — fix lib/ai-prompts/src/npcs.ts",
      ).toEqual([]);
      expect(list).toEqual([...NPC_SPAWN_KINDS]);
    }
  });

  it("every registered NPC is advertised or explicitly excluded", () => {
    const advertised = new Set(listFor("spawnNpc", "kind"));
    const missing = [...npcIds].filter(
      (id) => !advertised.has(id) && !npcExcluded.has(id),
    );
    expect(
      missing,
      "registered NPCs the AI does not know about — add them to SPAWNABLE_NPCS (or NON_PROMPT_NPC_KINDS with a reason) in lib/ai-prompts/src/npcs.ts",
    ).toEqual([]);
    const stale = [...npcExcluded].filter((k) => !npcIds.has(k));
    expect(stale, "stale NON_PROMPT_NPC_KINDS entries").toEqual([]);
    const overlap = [...npcExcluded].filter((k) => advertised.has(k));
    expect(overlap, "NPC kind listed both as spawnable and excluded").toEqual([]);
  });

  // ---- effects --------------------------------------------------------------

  // createDefaultEffects only REGISTERS factories (nothing is instantiated
  // until spawn), so a bare Scene is safe headless.
  const fx = createDefaultEffects(new THREE.Scene());
  const fxNames = new Set(fx.names());
  const fxExcluded = new Set(Object.keys(NON_PROMPT_EFFECT_NAMES));

  it("every advertised effect name is registered in the EffectsSystem", () => {
    const list = listFor("effect", "effect");
    const phantom = list.filter((n) => !fx.has(n));
    expect(
      phantom,
      "prompt advertises effects the engine cannot play — fix lib/ai-prompts/src/vfx.ts or register the effect",
    ).toEqual([]);
    expect(list).toEqual([...PROMPT_EFFECT_NAMES]);
  });

  it("every registered built-in effect is advertised or explicitly excluded", () => {
    const advertised = new Set(listFor("effect", "effect"));
    const missing = [...fxNames].filter(
      (n) => !advertised.has(n) && !fxExcluded.has(n),
    );
    expect(
      missing,
      "registered effects the AI does not know about — add them to PROMPT_EFFECT_NAMES (or NON_PROMPT_EFFECT_NAMES with a reason) in lib/ai-prompts/src/vfx.ts",
    ).toEqual([]);
    const stale = [...fxExcluded].filter((n) => !fxNames.has(n));
    expect(stale, "stale NON_PROMPT_EFFECT_NAMES entries").toEqual([]);
    const overlap = [...fxExcluded].filter((n) => advertised.has(n));
    expect(overlap, "effect listed both as advertised and excluded").toEqual([]);
  });

  // ---- spells ---------------------------------------------------------------

  const spells = new SpellLibrary();

  it("every advertised spell exists in the SpellLibrary", () => {
    const list = listFor("spell", "spell");
    const phantom = list.filter((n) => !spells.has(n));
    expect(
      phantom,
      "prompt advertises spells the engine cannot cast — fix lib/ai-prompts/src/vfx.ts or add the preset",
    ).toEqual([]);
    expect(list).toEqual([...PROMPT_SPELL_NAMES]);
  });

  it("every built-in spell preset is advertised", () => {
    const advertised = new Set(listFor("spell", "spell"));
    const missing = spells.names().filter((n) => !advertised.has(n));
    expect(
      missing,
      "built-in spells the AI does not know about — add them to PROMPT_SPELL_NAMES in lib/ai-prompts/src/vfx.ts",
    ).toEqual([]);
  });

  // ---- director directives ----------------------------------------------------

  it("the directive line advertises exactly the director's closed op set", () => {
    expect(listFor("directive", "kind")).toEqual([...DIRECTOR_OPS]);
    // The interpreter maps any non-"boss" faction to "monster"; the prompt
    // must only ever advertise those two.
    for (const f of listFor("directive", "faction")) {
      expect(["monster", "boss"]).toContain(f);
    }
  });
});
