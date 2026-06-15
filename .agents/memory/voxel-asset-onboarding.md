---
name: Voxel GLB asset onboarding & compression
description: How raw GLB uploads become usable in-game; meshopt (not Draco); which catalog auto-wires what.
---

# Onboarding raw GLB assets into Voxel/Grudge Realms

`scripts/optimize_models.mjs` (run from repo ROOT) is the single onboarder: a
manifest of raw→web GLB rows → gltf-transform dedup/prune/weld/resample +
texture downscale→webp via sharp + meshopt. Add rows + re-run (idempotent).
**Key gotcha:** `attached_assets/` is NOT web-served — raw uploads must be copied
into `public/assets/` (the script does this), or they 404 at runtime.

**meshopt, not Draco.** Decoding requires a `setMeshoptDecoder` call on the GLB
loader in `modelLibrary.ts`. There is no Draco, no `public/draco/`, no WASM —
adding a Draco loader/WASM would be wrong. (replit.md once claimed a Draco
pipeline that never existed; corrected.)

**Where to register a new model = what it does (catalog wiring):**
- `ANIMALS` → auto-spawns as wildlife (procedural populate) + editor NPC palette.
- `CREATURES` → editor NPC palette + Codex ONLY; NOT auto-spawned, NOT wired into
  foe/boss combat (combat uses the shared `box_hero` rig). Monsters + static
  villagers go here (entries use `kind:"character"`).
- `PROPS` → editor place-prop palette. **Not** auto-scattered: procedural placement
  calls `spawnProp("<specific key>")`, it does NOT iterate the whole PROPS list, so
  adding a prop/station/structure never litters the world.
- `TOOLS` → editor place-prop palette (`[...PROPS, ...TOOLS]`) + held view-model +
  recipe-linkable. This is the LIVE home for held weapons; the older OBJ `WEAPONS`
  catalog is only reached via `findModelDef`/recipes, not any editor palette.

**Why:** picking the wrong catalog either makes an asset invisible (no palette/spawn
path) or makes it litter the world. Match the asset's intended use to the list above.

**Merged Sketchfab packs can't be split.** Uploaded "packs" (spear-pack, hats packs,
australia-edition, etc.) export as one `Sketchfab_model` root with generic `Object_N`
meshes and no per-item nodes — there's no clean way to slice them into individual
variants. Each onboards as ONE placeable model (e.g. spear-pack → a decorative
weapon-rack display, not a held weapon).

**No wearable/cosmetic system.** Hats/capes have no character wear-slot; they're
onboarded as decorative editor-placeable PROPS (dir `cosmetics/`). A real wear system
(attach mesh to the shared `box_hero` rig's head/back bone) would be a separate feature.
