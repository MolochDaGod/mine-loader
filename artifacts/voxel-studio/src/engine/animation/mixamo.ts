import * as THREE from "three";
import type { AssetManager } from "../assets/AssetManager";
import { retargetSkinnedClips } from "./retarget";
import { resolveRigMap, isHumanoidRig } from "./rigMap";

// ---------------------------------------------------------------------------
// mixamo.ts — the baked Mixamo core-clip donors and the fallback augmenter.
// ---------------------------------------------------------------------------
// scripts/src/bake-mixamo-anims.mjs converts the Mixamo FBXs into per-state
// GLB donors (clip renamed to the logical engine state). At runtime, any
// humanoid rig that's MISSING a core state (a voxel Character-Builder export
// with no death clip, a Meshy import with only an idle, …) gets the gap
// filled by retargeting the Mixamo donor onto its bones — so every biped can
// idle, run, attack, flinch, and die without hand-authoring clips per rig.
// Pure THREE + AssetManager; never imports Engine.ts.
// ---------------------------------------------------------------------------

/** Logical engine state → baked donor GLB (clip inside is named the state).
 *  NOTE: `walk` has no donor on purpose — the source Mixamo pack ships no walk
 *  cycle, and the engine's locomotion blend degrades gracefully (idle↔run). */
export const MIXAMO_DONORS: Record<string, string> = {
  idle: "assets/character/anim/mixamo_idle.glb",
  run: "assets/character/anim/mixamo_run.glb",
  attack: "assets/character/anim/mixamo_attack.glb",
  hit: "assets/character/anim/mixamo_hit.glb",
  die: "assets/character/anim/mixamo_die.glb",
};

/**
 * Retarget the Mixamo donors for `states` onto `targetRoot` (must be at REST).
 * Returns the new clips (each named exactly its logical state, so resolveClip
 * exact-matches it). Skips silently when the target isn't a resolvable
 * humanoid or a donor fails to load — callers keep their base clips.
 */
export async function mixamoClipsFor(
  assets: AssetManager,
  targetRoot: THREE.Object3D,
  states: string[],
): Promise<THREE.AnimationClip[]> {
  const targetMap = resolveRigMap(targetRoot);
  if (!isHumanoidRig(targetMap)) return [];

  // Load all needed donors in parallel (AssetManager caches/dedupes by URL).
  const results = await Promise.all(
    states.map(async (state) => {
      const url = MIXAMO_DONORS[state];
      if (!url) return [];
      try {
        const donor = await assets.loadGltf(url);
        const clips = retargetSkinnedClips(donor.scene, donor.animations, targetRoot, {
          targetMap,
        });
        // Donor clip is already named the logical state (baked that way).
        return clips.filter((c) => c.name === state);
      } catch {
        return []; // donor missing/corrupt — this state just stays absent
      }
    }),
  );
  return results.flat();
}
