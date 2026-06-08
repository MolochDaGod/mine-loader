# Voxel Realms

A Minecraft-style voxel world explorer ("Puter Edition"): a procedural THREE.js voxel terrain engine wrapped in a game UI with AI-driven villager NPCs, quests, inventory, player stats, a day/night cycle, and browser-based save.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (NPC chat backend)
- `pnpm --filter @workspace/voxelcraft run dev` — run the game frontend (Vite)
- `pnpm run typecheck` — full typecheck across all packages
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
- `artifacts/voxelcraft/src/lib/modelLibrary.ts` — Synty/MagicaVoxel asset loader: FBX/OBJ/MTL/GLB/GLTF loaders, bbox-normalizes models to voxel scale (1 voxel = 1 unit, base at y=0), caches templates (with their animation clips), and instantiates clones. `CHARACTERS` + `PROPS` + `ANIMALS` + `TOOLS` catalogs (TOOLS = 16 static tool/weapon GLTFs: Axe/Pickaxe/Shovel/Sword × Wood/Stone/Gold/Diamond). `findModelDef(key)` searches TOOLS→PROPS→CHARACTERS→ANIMALS. `instantiate()` returns `{holder, mixer?, actions?}` — mixer/actions only for animated (GLB) models.
- `artifacts/voxelcraft/src/lib/modelIcon.ts` — renders a model key to a small cached PNG data-URL via one shared offscreen `WebGLRenderer` (for inventory/hotbar 3D icons). `getModelIcon(key)` + `useModelIcon(key)` hook. Degrades gracefully to `null` (callers fall back to the item emoji) when WebGL is unavailable.
- `artifacts/voxelcraft/public/assets/tools/*.gltf` — 16 self-contained tool/weapon GLTFs (embedded base64 buffers + Atlas PNG, NearestFilter), single static mesh, no skeleton/animation.
- `artifacts/voxelcraft/public/assets/{characters,animations,props,dungeon,weapons}` — curated 3D assets (~7MB; atlases downscaled to ≤1024²).
- `artifacts/voxelcraft/public/assets/animals/*.glb` — animated animal GLBs (Cat/Dog/Pig/Sheep/Horse/Wolf/Raccoon/Chicken/Chick), each a single skinned mesh with embedded clips (Walk/Idle/Run/...) + embedded texture.
- `artifacts/voxelcraft/public/assets/blocks/atlas.png` — pixel-art block atlas (80×80, 5×5 grid of 16px tiles) extracted from the attached block GLBs; the engine slices tiles from it to texture terrain + decorative blocks.
- `.local/build_assets.mjs` — one-off asset curation/compression pipeline (already run; uses `sharp`).
- `artifacts/voxelcraft/src/lib/editorTypes.ts` — `SceneDoc` data model for authored content (props/npcs/colliders/triggers/paths/blockEdits/spawn) + helpers (`emptyScene`/`normalizeScene`/`cloneScene`/`newId`) and `EDITOR_BLOCKS`/`TRIGGER_EVENTS` catalogs.
- `artifacts/voxelcraft/src/hooks/useGame.tsx` — `GameProvider` context: player/world/inventory/quests/**scene** state + localStorage save with 20s autosave. `flushScene()` synchronously merges a scene into the save and writes it (used on Exit so editor changes aren't lost to async setState).
- `artifacts/voxelcraft/src/lib/{npcs,items,gameTypes,storage}.ts` — game data + persistence helpers.
- `artifacts/voxelcraft/src/lib/worldShare.ts` — world sharing: `WorldFile` wrapper type (format/version/name/createdAt/world{seed,chunkIdx,tod}/scene), `buildWorldFile`, graceful `parseWorldFile` (accepts the new wrapper AND legacy bare `SceneDoc`; returns null on junk), `slugify`.
- `artifacts/api-server/src/routes/worlds.ts` — server-stored share links: `POST /api/worlds` (zod-validated, 2MB cap, rate-limited, returns short base64url `code`) + `GET /api/worlds/{code}`. Backed by the `shared_worlds` table (`lib/db/src/schema/worlds.ts`).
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
- Characters are **static posed meshes**, not skeletally animated: the bundled character FBX have no skeleton and the bundled animation FBX have no mesh, so the two can't retarget. Enemy "movement" is transform-only (the holder is moved along a circular patrol path in the render loop).
- **Animals are different**: the GLB animals are self-contained skinned meshes that ship their own clips, so they ARE skeletally animated via per-clone `AnimationMixer`. The engine tracks them as `critters[]` (procedural wildlife placed by biome in `populateModels`: villages get pets/livestock; plains/forest/mountain/beach get habitat-appropriate animals) and `authoredMixers[]` (editor-placed animals). Critters run a simple idle↔walk wander state machine within a home radius; the render loop ticks all mixers and skips culled (off-screen) critters. `clearWorldModels()` resets `critters`, `respawnAuthored()`/`dispose()` reset `authoredMixers`. Skinned meshes are added to `entityGroup`/`authoredGroup` (shared templates — detach only, never dispose).
- The World Editor is part of the same engine class (`EngineMode = "view" | "editor" | "play"`, set via `setMode`). Authored `SceneDoc` content (props/npcs/colliders/triggers/paths/blockEdits/spawn) is applied on top of the procedural world: block edits during `generate()`, props/npcs in a separate authored group, and gizmos (colliders/triggers/paths/spawn) only rendered in editor mode. The engine raises `onSceneChange/onSelect/onTrigger/onModeChange` callbacks back to React.
- Play/Test mode is a pointer-lock first-person controller (WASD + mouse-look + space jump) with gravity and per-axis AABB collision against both terrain blocks and authored box colliders; trigger volumes fire `onTrigger` on entry (message/spawn/quest/teleport) and path-bound objects move along their authored paths. Mover/trigger state resets on each entry into play mode.
- Tools/weapons (the 16 static GLTFs) are integrated three ways: (1) **inventory/hotbar 3D icons** — `InventoryItem.model` keys a TOOLS def, rendered to a cached PNG via the shared offscreen renderer in `modelIcon.ts` (emoji fallback when WebGL is down); (2) **first-person held view-model** — `engine.setHeldItem(modelKey|null)` attaches a cloned TOOLS instance to `heldHolder`, a Group parented to the camera. The camera itself is added to the scene graph in the constructor so its children render; `heldHolder` is only `visible` in Play mode, has a subtle walking bob in `updatePlay`, and uses `heldToken` to guard async template-load races. Driven from `Game.tsx` off `heldSlot` (1–9 number keys + wheel select a hotbar slot); (3) **editor placeable props** — TOOLS are appended to the prop palette and spawn-prop trigger picker, and `spawnAuthoredProp` looks up `PROPS ?? TOOLS`.

## Product

Players log in (named or guest), spawn into a procedurally generated voxel world (plains/forest/mountain/beach biomes with mountains, beaches, and hollow caves/tunnels carved by 3D noise), and can: regenerate/resize the world and change time of day, view their HUD (health hearts, hunger, XP bar, level, coordinates), browse a hotbar/backpack inventory, chat with five AI villagers (each with a distinct personality), accept quests from them, and track those quests in a quest log. The world is populated with 3D models — villages (buildings, lanterns, chests, villagers), enemy zones (patrolling zombies + dungeon props), and biome-appropriate scatter (palm trees, rocks, boats). Animated **wildlife** roams the world too: villages have pets and livestock (cats, dogs, pigs, sheep, horses, chickens), plains host grazing animals, forests have wolves/raccoons, and beaches/mountains get their own critters — each walks and idles on its own animation clips. Animals can also be dropped into custom scenes from the World Editor's NPC palette. The inventory/hotbar is stocked with **tools and weapons** (axes, pickaxes, shovels, and swords in wood/stone/gold/diamond tiers) shown as rendered 3D icons; selecting a hotbar slot (1–9 keys or scroll wheel) holds that tool in first-person view during Play mode, and tools can also be placed as props in the World Editor. Progress autosaves to the browser. A built-in **World Editor** lets players author their own content on top of the world — place/remove blocks, drop props and NPCs, draw box colliders, motion paths, and triggers (message/spawn/quest/teleport), and set a spawn point — then jump into a first-person **Play/Test mode** to walk the world (WASD + mouse-look + jump, gravity, collisions, live triggers). Authored scenes persist per-user and can be exported/imported as JSON. Players can also **share their world** with others: name it and download a self-contained `.world.json` file (seed + time-of-day + authored scene) that anyone can import cleanly (invalid files fail gracefully), or generate a **server-stored share link** (`?w=CODE`) — opening that link shows an invite banner and loads the shared world on entry.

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
- The first-person **held item** only renders because the camera is explicitly `scene.add(this.camera)`'d in the constructor — THREE only renders objects reachable from the scene graph, and a camera is not in it by default. Keep `heldHolder` as a camera child; don't reparent it to the scene or it stops tracking head movement.
- `modelIcon.ts` shares ONE offscreen `WebGLRenderer`/`Scene` across all icon renders. The temporary `holder` is added to that scene and MUST be removed in a `finally` — a throw in `render()`/`toDataURL()` (e.g. WebGL context loss) would otherwise orphan it and contaminate later icons.
- `EditorUI.tsx` has a local `const TOOLS` (editor toolbar buttons) that collides with the model-library `TOOLS` catalog — the import is aliased to `TOOL_MODELS`. Don't un-alias it.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
