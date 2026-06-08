# Voxel Realms

A Minecraft-style voxel world explorer ("Puter Edition"): a procedural THREE.js voxel terrain engine wrapped in a game UI with AI-driven villager NPCs, quests, inventory, player stats, a day/night cycle, and browser-based save.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (NPC chat backend)
- `pnpm --filter @workspace/voxelcraft run dev` — run the game frontend (Vite)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/voxelcraft run test` — run the voxelcraft vitest suite (editor persistence + play-mode lifecycle)
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Required env: `DATABASE_URL` (scaffold); NPC chat uses the Replit Anthropic AI integration (no key needed)
- Apps run via Replit workflows, not root `pnpm dev`. Restart with the `web` / `API Server` workflows.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + wouter + Tailwind + shadcn/ui; THREE.js (`three`) for the voxel engine
- API: Express 5; AI via `@workspace/integrations-anthropic-ai` (model `claude-sonnet-4-6`)
- Validation: Zod (`zod/v4`); API codegen: Orval (React Query hooks + Zod from OpenAPI)

## Where things live

- `artifacts/voxelcraft/src/lib/voxelEngine.ts` — full voxel terrain engine (noise gen, biome map, 3D-noise caves/tunnels, mountains, beaches, meshing, sky/TOD, clouds, orbit controls, tile streaming, procedural model placement). Source of truth for rendering.
- `artifacts/voxelcraft/src/lib/modelLibrary.ts` — Synty/MagicaVoxel asset loader: FBX/OBJ/MTL/GLB loaders, bbox-normalizes models to voxel scale (1 voxel = 1 unit, base at y=0), caches templates (with their animation clips), and instantiates clones. `CHARACTERS` + `PROPS` + `ANIMALS` catalogs. `instantiate()` returns `{holder, mixer?, actions?}` — mixer/actions only for animated (GLB) models.
- `artifacts/voxelcraft/public/assets/{characters,animations,props,dungeon,weapons}` — curated 3D assets (~7MB; atlases downscaled to ≤1024²).
- `artifacts/voxelcraft/public/assets/animals/*.glb` — animated animal GLBs (Cat/Dog/Pig/Sheep/Horse/Wolf/Raccoon/Chicken/Chick), each a single skinned mesh with embedded clips (Walk/Idle/Run/...) + embedded texture.
- `artifacts/voxelcraft/public/assets/blocks/atlas.png` — pixel-art block atlas (80×80, 5×5 grid of 16px tiles) extracted from the attached block GLBs; the engine slices tiles from it to texture terrain + decorative blocks.
- `.local/build_assets.mjs` — one-off asset curation/compression pipeline (already run; uses `sharp`).
- `artifacts/voxelcraft/src/lib/editorTypes.ts` — `SceneDoc` data model for authored content (props/npcs/colliders/triggers/paths/blockEdits/spawn) + helpers (`emptyScene`/`normalizeScene`/`cloneScene`/`newId`) and `EDITOR_BLOCKS`/`TRIGGER_EVENTS` catalogs.
- `artifacts/voxelcraft/src/hooks/useGame.tsx` — `GameProvider` context: player/world/inventory/quests/**scene** state + localStorage save with 20s autosave. `flushScene()` synchronously merges a scene into the save and writes it (used on Exit so editor changes aren't lost to async setState).
- `artifacts/voxelcraft/src/lib/{npcs,items,gameTypes,storage}.ts` — game data + persistence helpers.
- `artifacts/voxelcraft/src/components/` — `VoxelCanvas` (engine mount + editor/play callbacks), `EditorUI` (toolbar/palette/inspector/export-import), `HUD`, `InventoryPanel`, `NpcChat`, `QuestLog`, `WorldControls`.
- `artifacts/voxelcraft/src/pages/` — `Login` (guest/named) and `Game`.
- `artifacts/api-server/src/routes/npc.ts` — NPC defs, system prompts, and `POST /api/npc/chat`.

## Architecture decisions

- The game is fully client-state: auth is a localStorage "account" (guest or named), and each player's world saves to a per-username localStorage key. No server-side persistence for game saves.
- The 3D engine is a hand-ported class (not React-managed); `VoxelCanvas` owns its lifecycle (construct on mount, `dispose()` on unmount) and exposes the instance via ref for imperative calls (regenerate, time-of-day, rotate, wireframe).
- WebGL failure is handled gracefully — if context creation/generation throws, the canvas shows a fallback and the rest of the UI keeps working.
- NPC chat is OpenAPI-first: client uses the generated `useChatWithNpc` hook; the server validates with the shared Zod schema, keeps per-NPC system prompts, and caps payload size + rate-limits per IP.
- Block face textures are sliced from a single pixel-art atlas (`public/assets/blocks/atlas.png`, 5×5 grid of 16px tiles) loaded once per engine and rebuilt into Nearest-filtered CanvasTextures in `buildTextures()` (overriding the procedural terrain textures and adding decorative block textures). Tiles are identified VISUALLY by `[col,row]` — the GLB face UVs are unreliable. `getTexKey()` is atlas-aware: atlas-only keys (`snowSide` + decorative blocks) fall back to the closest procedural key when the atlas image didn't load, so terrain and placed blocks never go untextured.
- World models are placed procedurally from the biome/zone map returned by `genWorld` (villages → buildings/lanterns/chest/villagers; enemy zones → patrolling zombies + dungeon prop clusters; biome scatter → palms/rocks/boats). Templates are loaded/cached once and cloned per instance; clones share template geo/materials, so `clearWorldModels()` only detaches them (never disposes).
- Characters are **static posed meshes**, not skeletally animated: the bundled character FBX have no skeleton and the bundled animation FBX have no mesh, so the two can't retarget. Enemy "movement" is transform-only — patrolling enemies run a wander state machine around a home point that follows the terrain surface (`surfaceY`) and turns away from cliffs/water via `canWalkTo()`, so they no longer walk in rigid circles or clip through hills. Editor-authored NPCs with `behavior: "patrol"` still move on a configured circle at their authored Y (that path is intentional, set by the scene author).
- **Animals are different**: the GLB animals are self-contained skinned meshes that ship their own clips, so they ARE skeletally animated via per-clone `AnimationMixer`. The engine tracks them as `critters[]` (procedural wildlife placed by biome in `populateModels`: villages get pets/livestock; plains/forest/mountain/beach get habitat-appropriate animals) and `authoredMixers[]` (editor-placed animals). Critters run a simple idle↔walk wander state machine within a home radius; the render loop ticks all mixers and skips culled (off-screen) critters. `clearWorldModels()` resets `critters`, `respawnAuthored()`/`dispose()` reset `authoredMixers`. Skinned meshes are added to `entityGroup`/`authoredGroup` (shared templates — detach only, never dispose).
- The World Editor is part of the same engine class (`EngineMode = "view" | "editor" | "play"`, set via `setMode`). Authored `SceneDoc` content (props/npcs/colliders/triggers/paths/blockEdits/spawn) is applied on top of the procedural world: block edits during `generate()`, props/npcs in a separate authored group, and gizmos (colliders/triggers/paths/spawn) only rendered in editor mode. The engine raises `onSceneChange/onSelect/onTrigger/onModeChange` callbacks back to React.
- Play/Test mode is a pointer-lock first-person controller (WASD + mouse-look + space jump) with gravity and per-axis AABB collision against both terrain blocks and authored box colliders; trigger volumes fire `onTrigger` on entry (message/spawn/quest/teleport) and path-bound objects move along their authored paths. Mover/trigger state resets on each entry into play mode.
- Play mode also has an Absolvement-style first-person **melee combat** system, all in the engine (`voxelEngine.ts`): attack (left click), parry (F), dodge-roll (Q, i-frames), a stamina pool that gates attacks/dodges, and an enemy **stagger** bar. `Foe`s are built on `enterPlay` from procedural hostile patrols (zombies) + a procedural **boss** + editor-authored NPCs whose `behavior` is `"enemy"`/`"boss"`. Foes run an idle→chase→windup→strike→recover→stagger→dead state machine; they reuse shared template clones (transform-only — never dispose or mutate their materials). The boss has two stages (enrages <50% HP) with a telegraphed ground-slam AOE rendered by a reused `bossRing` mesh. Player↔foe damage applies parry negation + dodge i-frames; death triggers a respawn. Combat state is emitted to React via a **throttled** `onCombat` callback (time-based, ~80ms, forced on events). Procedural patrol wander is gated off in play mode (`mode !== "play"`) so foes use the combat AI instead.

## Product

Players log in (named or guest), spawn into a procedurally generated voxel world (plains/forest/mountain/beach biomes with mountains, beaches, and hollow caves/tunnels carved by 3D noise), and can: regenerate/resize the world and change time of day, view their HUD (health hearts, hunger, XP bar, level, coordinates), browse a hotbar/backpack inventory, chat with five AI villagers (each with a distinct personality), accept quests from them, and track those quests in a quest log. The world is populated with 3D models — villages (buildings, lanterns, chests, villagers), enemy zones (patrolling zombies + dungeon props), and biome-appropriate scatter (palm trees, rocks, boats). Animated **wildlife** roams the world too: villages have pets and livestock (cats, dogs, pigs, sheep, horses, chickens), plains host grazing animals, forests have wolves/raccoons, and beaches/mountains get their own critters — each walks and idles on its own animation clips. Animals can also be dropped into custom scenes from the World Editor's NPC palette. Progress autosaves to the browser. A built-in **World Editor** lets players author their own content on top of the world — place/remove blocks, drop props and NPCs, draw box colliders, motion paths, and triggers (message/spawn/quest/teleport), and set a spawn point — then jump into a first-person **Play/Test mode** to walk the world (WASD + mouse-look + jump, gravity, collisions, live triggers). Play mode is also a souls-style **melee combat** arena: attack (left click), parry (F), dodge-roll (Q), manage stamina, stagger and kill chasing/telegraphing enemies, and fight a two-stage **boss** that enrages below half health and slams a telegraphed ground AOE. A combat HUD shows stamina, parry/dodge readiness, the boss health bar, a hurt flash, and a death/respawn screen; authored NPCs can be made hostile (Enemy/Boss) from the editor. Authored scenes persist per-user and can be exported/imported as JSON.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Don't bump `max_tokens` for NPC replies back up — replies are meant to be 1-3 sentences (512 is plenty).
- The voxel engine recreates textures/materials on every `generate()`; it now disposes the previous ones first — keep that invariant to avoid GPU memory leaks.
- `three` must be in Vite `resolve.dedupe` (alongside react/react-dom). The `three/examples/jsm` loaders pull a second copy otherwise → "Multiple instances of Three.js" warning and broken `instanceof` checks.
- Model instances clone shared cached templates; never dispose entity/prop group children (only detach) or you corrupt the template cache for future regenerations.
- Don't try to re-add skeletal animation for the FBX NPCs with the current assets — the character meshes have no skeleton and the animation clips have no mesh (see Architecture decisions). Adding a mixer just spams "PropertyBinding: No target node found" warnings and animates nothing. (This does NOT apply to the GLB animals, which are self-contained skinned meshes and ARE animated.)
- Animated GLB animals MUST have `frustumCulled=false` set on their skinned meshes (done in `instantiate()`) — bind-pose bounding boxes make THREE wrongly cull animated skinned meshes; the engine does its own distance culling instead.
- The engine adds global listeners (keydown/keyup/pointerlockchange/pointerup/pointermove on window/document, plus mouse/visibility). `dispose()` must remove **all** of them and release pointer lock if held — otherwise stale handlers from a disposed instance keep firing after remount and break input.
- Editor scene persistence on Exit/unmount must use `flushScene()` (synchronous write), not `setScene()` — `setScene` is async and the following `logout()`/`saveGame()` would read the stale save and drop the latest edits.
- The `onCombat` throttle accumulator (`combatEmitAcc`) MUST be fed the real frame `dt` (`emitCombat(false, dt)`), not a hardcoded `0.016` — a fixed step makes the React HUD/health emit cadence FPS-dependent (over-emits at high FPS, lags at low FPS).
- When mirroring engine combat `health` into the React save via `lastHealthRef`, resync `lastHealthRef.current` on entering Play (to `player.maxHealth`, since enterPlay full-heals) so the first snapshot isn't skipped by a stale ref value.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
