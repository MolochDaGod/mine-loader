# Grudge Realms (Voxel Realms)

A Minecraft-style THREE.js voxel world explorer wrapped in a full game UI: procedural terrain (biomes, caves, an underground realm with lava & dungeons), AI villager NPCs, quests, inventory, melee + ranged combat, a World Editor + first-person Play mode, multiplayer lobby (public + private worlds), and a 250-block production Codex. A **Grudge Studio** title; players sign in with **Grudge ID**.

This file is the map for **reviewing, debugging, and shipping** the project. Read the top three sections before any production change.

---

## 1. Run & Operate (dev)

Apps run via **Replit workflows**, never root `pnpm dev` (each artifact needs workflow-injected `PORT`/`BASE_PATH`). Restart with the workflow names below.

| Command | What it does |
| --- | --- |
| `pnpm --filter @workspace/api-server run dev` | API server (`/api` routes + persistent-world WebSocket) — workflow **API Server** |
| `pnpm --filter @workspace/voxelcraft run dev` | Game frontend (Vite) — workflow **web** |
| `pnpm run typecheck` | Full typecheck across all packages (the canonical check) |
| `pnpm -r --if-present run test` | All package test suites |
| `pnpm --filter @workspace/voxelcraft run test` | Voxelcraft vitest suite |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate React Query hooks + Zod from `lib/api-spec/openapi.yaml` |
| `pnpm --filter @workspace/db run push` / `push-force` | Apply dev DB schema (drizzle) |
| `pnpm --filter @workspace/db run seed:blocks` | Re-seed the 250-block catalog (idempotent upsert) |
| `node lib/asset-catalog/scripts/build_asset_sizes.mjs` | Regenerate `assetSizes.generated.json` after asset files change (powers `/api/assets` sizeBytes) |
| `pnpm run build` | Typecheck + build all packages |

- **Required env:** `DATABASE_URL` (Postgres). NPC chat uses the Replit Anthropic AI integration (no key needed). Optional: `VITE_ASSET_BASE_URL` (CDN assets root), `OBJECT_STORAGE_PUBLIC_URL` (R2 base for block images), `VITE_GRUDGE_ID_URL`/`VITE_GRUDGE_API_BASE` (auth hosts).
- Verify an artifact with `pnpm --filter @workspace/<name> run typecheck`, **not** `build` (build needs workflow env). Trust root `typecheck` over editor/LSP if they disagree.

---

## 2. Production Readiness Checklist (go-live)

Run top to bottom before publishing. Each item links to the section/file that explains it.

1. **Typecheck + tests green** — `pnpm run typecheck` and `pnpm -r --if-present run test`.
2. **Dev DB synced** — `pnpm --filter @workspace/db run push`. Production schema is applied by the Publish flow as a **dev→prod diff**, so dev must be correct first. Never put `db push` in a build/deploy hook or do startup DDL (unsafe).
3. **Reference data present in prod** — the `blocks` catalog (250 rows) is **idempotently upserted on api-server boot** (`ensureBlockCatalog`, see §5), so a fresh prod DB self-seeds. After deploy, sanity-check `GET /api/blocks` returns rows with image URLs.
4. **Deploy target = Reserved VM** (NOT autoscale) — the api-server holds the authoritative in-memory world; autoscale would split/lose it. Selected in the Publish UI (not settable from code).
5. **Assets on CDN (recommended)** — set `VITE_ASSET_BASE_URL` to the Cloudflare host so the heavy GLB/atlas assets are served from R2/CDN, not the VM (see §6). Default (unset) = bundled local assets, still valid.
6. **Secrets set in prod** — `DATABASE_URL`, `OBJECT_STORAGE_PUBLIC_URL`, Grudge hosts. Never log or echo secret values.
7. **Security clean** — dependency audit clean (the `qs` ReDoS advisory is patched via a `pnpm-workspace.yaml` override). Run the `security_scan` skill before a major release.
8. **Custom domain** (optional) — see §4.
9. **Smoke test prod** — load the live domain, sign in, enter a world, open the Codex (🧱 Blocks loads from DB/CDN), mine a block. Then pull deployment logs (see §3).

---

## 3. Debug & Review Runbook

**Reviewing a change for production**
- Start here, then read the specific §7/§8 entry for the system you touched and check the **Invariants** (§9) — most regressions are an invariant being broken.
- After any non-trivial change, run the **architect** code review (`code_review` skill, `includeGitDiff: true`) and fix severe findings.
- Contract changes (API shape) must be **OpenAPI-first**: edit `lib/api-spec/openapi.yaml`, run codegen, then update server + client to the regenerated hooks/Zod. Don't hand-edit generated files.

**Debugging — where the signal is**
- **Dev:** workflow console logs via `refresh_all_logs` (server = pino `req.log`; never `console.log` in server code). Browser console for frontend/WebGL.
- **Production:** `fetch_deployment_logs` (filter `ERROR|Exception|failed`). Liveness `/api/healthz`; readiness (DB-backed, 503 when down) `/api/readyz`; runtime `/api/metrics` (uptime + event-bus counters + job-queue stats). Async AI jobs: `POST /api/jobs/ai` → poll `GET /api/jobs/{id}`.
- **Prod data:** the `database` skill with `environment: "production"` (read-only) to confirm rows exist (e.g. empty `blocks` ⇒ boot seed didn't run).
- **Static errors:** the `diagnostics` skill (LSP). If editor and CLI disagree, trust `pnpm run typecheck`.

**Common failure → first thing to check**
- Preview blank / wrong port → artifact must read `PORT` (no hard-coded port); workflow restarted after changes.
- Codex Blocks view empty in prod → `blocks` table empty (boot seed) or `OBJECT_STORAGE_PUBLIC_URL` unset (images 404 but rows should still list).
- Models invisible / untextured → asset fetch path (`ASSET_BASE`/`VITE_ASSET_BASE_URL`), atlas load fallback in `getTexKey`, or "Multiple instances of Three.js" (dedupe, see §9).
- World state lost on redeploy → confirm Reserved VM + graceful shutdown flush (see §4).
- 401 on API → Grudge session token not attached / `/api/auth/me` rejected (see §7 auth).

---

## 4. Deployment & Ops (always-on Reserved VM)

- **Reserved VM, not autoscale.** The api-server (`world/server.ts`) is the authoritative stateful world; autoscale sleeps when idle and runs multiple stateless instances, which would split/lose state.
- **Composite deployment:** `router = "application"` serves the static `voxelcraft` frontend (`serve = "static"`, `dist/public`) **and** runs the api-server node process (`node dist/index.mjs`, reads `PORT`). The api-server hosts the Express `/api` routes and the world WebSocket (`/api/world`) on one port via `http.createServer` + `attachWorldServer`.
- **Prod schema = dev→prod diff at publish time.** Keep dev DB in sync first (`db push`). No DDL at startup.
- **Restart-safety:** startup health check `/api/healthz`; graceful `SIGTERM`/`SIGINT` waits for the in-flight flush, runs a final `flushAll()`, then drops connections — world state survives redeploy and reloads from Postgres on boot. Reference data (`blocks`) re-seeds idempotently on boot.
- **Auth:** Grudge ID (hosted SSO), not Clerk — nothing to provision; the Grudge session token is the prod credential.
- **Custom domain `metaverse.grudge-studio.com`:** Publish → Settings → Custom domain; add the domain, create the records Replit shows at the registrar (per-domain `CNAME`/`A` + `TXT` verify), wait for "verified". Live entry: `https://metaverse.grudge-studio.com/#/lobby` (hash routing). DNS is the user's manual step.

---

## 5. Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9 (strict).
- **Frontend:** React + Vite + wouter (hash routing) + Tailwind + shadcn/ui; THREE.js (`three` ^0.184) voxel engine.
- **API:** Express 5; AI via `@workspace/integrations-anthropic-ai` (`claude-sonnet-4-6`).
- **Data:** Postgres via drizzle (`@workspace/db`). Validation: Zod (`zod/v4`). Contract: OpenAPI → Orval (React Query hooks + Zod). See the `pnpm-workspace` skill for structure/codegen.
- **Assets:** local `public/assets` by default; flip to Cloudflare R2/CDN via `VITE_ASSET_BASE_URL`. Block images on R2 (`assets.grudge-studio.com`).

---

## 6. Assets & CDN

- **Runtime asset base:** `modelLibrary.resolveAssetBase()` builds `ASSET_BASE` from `VITE_ASSET_BASE_URL` (trailing slash enforced), defaulting to `${BASE_URL}assets/`. **All** model/atlas/crosshair/item-icon fetches route through it, so prod assets flip to R2/CDN purely via that env var.
- **glTF compression (meshopt):** GLBs are decoded with `GLTFLoader` configured with a pure-JS **MeshoptDecoder** (`three/examples/jsm/libs/meshopt_decoder.module.js`, wired in `modelLibrary.ts`), so meshopt-compressed GLBs load transparently; uncompressed GLBs still work. No Draco (no `public/draco/`, no WASM). The offline onboarder/compressor is `artifacts/voxelcraft/scripts/optimize_models.mjs` — a **manifest-driven** pipeline (gltf-transform: dedup/prune/weld + animation resample + texture downscale→webp via `sharp` + meshopt) that reads raw GLBs from `attached_assets/` and writes web-sized GLBs into `public/assets/<dir>/`. Add rows to its `MANIFEST` and re-run to onboard more assets (idempotent). The curated batch shrank 95MB→20MB (−79%; structures ~−80%).
- **Block images on R2:** sliced block-icon PNGs live in the R2 bucket `grudge-assets` (`block-icons/<slug>.png` + `catalog_atlas.png`), served from `assets.grudge-studio.com`, uploaded via the Cloudflare REST API. **No `@aws-sdk/client-s3` dependency** — do not re-add it. The API builds `imageUrl` from `OBJECT_STORAGE_PUBLIC_URL`; the Codex `<img>` falls back to the bundled local icon on error.

---

## 7. Architecture (key decisions)

- **Identity = Grudge ID.** `src/lib/grudgeAuth.ts`: popup → `postMessage {token,user}` (origin-checked) → exchange launch token at `/api/auth/session/exchange` for a **session token** → stored in `AccountState.sessionToken`, attached as bearer on all API calls via `setAuthTokenGetter`. Popup-blocked fallback = full-page `?grudge_token=` redirect. Offline "guest" path is pure localStorage. (ASSUMPTION, unverifiable without a live account: exchange returns the token in its JSON body and `/api/auth/me` accepts `X-Session-Token`/`Authorization` — documented in `grudgeAuth.ts`/`api-server/src/lib/grudge.ts`.)
- **Server identifies player per request.** `lib/grudge.ts verifyGrudgeSession()` (60s cache) → `middlewares/requireAuth.ts` verifies, **upserts the `players` row**, sets `req.player`; `GET /api/me` (OpenAPI-first) exposes the profile. Unauth → 401. Game saves are still **client-side localStorage**; `players` is identity only.
- **Saves keyed by stable identity.** `saveIdOf(account)` = `grudge:<user.id>` for Grudge accounts (survives name changes), legacy lowercased-username for offline. First Grudge login adopts a matching legacy save so no progress is lost.
- **Lobby = multi-room world server.** One always-on PUBLIC world (`MAIN_WORLD_ID`, seeded at boot via `ensurePublicWorld`) + player-owned PRIVATE worlds. Membership enforced in **two places that must stay in lockstep**: the `requireAuth` lobby HTTP routes (`routes/lobby.ts`) AND the WS handshake (`world/server.ts` → `canAccessWorld`). Rooms load on first join, flush+evict when idle (public never evicted). Persistence helpers in `world/persistence.ts`.
- **Block Codex is contract-first & DB-backed** (the production data layer): metadata generator → Postgres → `/api/blocks` → Codex → engine drops. See §8 "Block Catalog" and the boot-seed in §2/§5.
- **The 3D engine is a hand-ported class** (not React-managed). `VoxelCanvas` owns its lifecycle (construct on mount, `dispose()` on unmount) and exposes the instance via ref for imperative calls. WebGL context creation failure **and** runtime context-loss are both handled (fallback UI / reload-prompt overlay; RAF halts).
- **In-world humanoids share one rigged GLB** (`box_hero`) driven by a per-instance `CharacterAnimator` (crossfade state machine); role only selects tint + attack style. **Animals** are self-contained skinned GLBs animated by per-clone `AnimationMixer` (`critters[]` procedural, `authoredMixers[]` editor-placed). Model instances **clone shared cached templates** — detach on clear, never dispose.
- **Pre-made "arena" maps live in `SceneDoc.map`** (a `MapSpec`, NOT `engineConfig` — that's never applied to the engine and multiplayer snapshots don't carry it). When `scene_.map.kind === "arena"`, `genWorld` early-branches to `genArena(seed, map)` (same return shape) which builds a **finite containment box**: unbreakable bedrock + stone + ore lining, flat grass surface, sunken water pool (for water animals/swimming), and a solid perimeter wall +N above the surface (no falling off). `populateModels` early-returns for arenas (no procedural scatter); villagers/animals/props come only from the authored scene via `applyScene`/`spawnAuthoredNpc`. `tryMineBlock` treats the bedrock layers + walls as unbreakable (ore/stone stay mineable). Templates in `src/lib/mapTemplates.ts` (first = "Starter Village", Medium 128); the Lobby "Pre-made Maps" section loads one into the solo save (`flushWorld`, `currentWorld=null`) and enters `/play`. Because the spec rides the scene, it flows through solo localStorage + multiplayer for free. See `.agents/memory/voxel-arena-maps.md`.
- **World Editor + Play mode** are the same engine class (`EngineMode = "view" | "editor" | "play"`). Authored `SceneDoc` (props/npcs/colliders/triggers/paths/blockEdits/spawn) layers on the procedural world. Play mode = pointer-lock FP controller (gravity, per-axis AABB collision, triggers, paths) with melee + ranged ADS combat, awareness-driven foes, boats, parachute, swimming, chests, blacksmith forge, first/third-person + lock-on.
- **API hardening** (`app.ts`): JSON 404 + global error middleware after the `/api` router (clean `{error}` JSON, full error logged via `req.log`); per-IP rate limiting + payload caps on chat/blocks; **output-validated with generated Zod**.

---

## 8. Where things live

**Engine & rendering**
- `voxelcraft/src/lib/voxelEngine.ts` — the whole engine: noise terrain, biomes, 3D-noise caves, the negative-Y underground realm (bedrock floor, lava, dungeons), meshing, sky/TOD, streaming, procedural model placement, Editor + Play modes, combat. Source of truth for rendering.
- `voxelcraft/src/lib/modelLibrary.ts` — FBX/OBJ/MTL/GLB/efjson loaders, bbox-normalize to voxel scale, template cache + `instantiate()` (`{holder,mixer?,actions?}`), `resolveAssetBase()`/`ASSET_BASE`, meshopt decoder. Catalogs: `CHARACTERS`(+`box_hero`)/`PROPS`(props + crafting stations in `stations/` + hero builds in `structures/` + decorative cosmetics in `cosmetics/` — hats/cape, editor-placeable decor since there's no wear-slot system)/`ANIMALS`/`CREATURES`(editor-only monsters + static villagers)/`TOOLS`(extruded-pixel GLBs + onboarded `weapons/` GLBs)/`WEAPONS`(OBJ); `findModelDef` spans all.
- `voxelcraft/src/lib/characterAnimator.ts` — crossfade animator (`setBase`, clamped `playOnce`, `forceBase`, `fit`/`hold`).
- `voxelcraft/src/lib/epicFightLoader.ts` — runtime loader for Epic Fight Blender-JSON (`format:"efjson"`); pure parse fns unit-tested headlessly.
- `voxelcraft/src/lib/crosshairs.ts` — Play-mode crosshair catalog + `resolveCrosshair`.

**Assets** (`voxelcraft/public/assets/…`)
- `characters/box_hero.glb` — rigged humanoid, ~23 clips (baked by `.local/bake_character.mjs`); used for all procedural humanoids.
- `animals/*.glb`, `creatures/*.glb` — self-animated skinned GLBs. `blocks/atlas.png` — terrain tile atlas. `blocks/catalog_atlas.png` — 250-block face tiles. `tools/*.glb` — pixel tools (`scripts/build_pixel_tools.mjs`). Plus `props/dungeon/blacksmith/rpg_weapons/crosshairs/block-icons/item-icons` and `cosmetics/` (decorative hats/cape placeable props).
- Offline asset pipelines: `scripts/build_pixel_tools.mjs`, `scripts/build_block_icons.mjs`, `scripts/build_block_metadata.mjs`, `scripts/build_item_catalog.mjs`, `scripts/optimize_models.mjs` (GLB onboarder/compressor); one-offs in `.local/`.

**Block Catalog — production data layer** (the Codex's spine)
- `scripts/build_block_metadata.mjs` — **single source of truth** offline generator: per block deterministically synthesizes `{uuid, id, name, category, summary, job, stats{hardness,blastResistance,luminance,toolTier,stackSize,mass,flammable}, resources{drops,smeltsTo,usedFor}, rpg{rarity,value,role,xp}, mission, editor, multiplayer, ui, customCode, tags}`. Emits **both** `src/lib/blockCatalogMeta.ts` and the DB seed `lib/db/src/seed/blockCatalog.generated.json`. **Regenerating ⇒ re-seed** (see `.agents/memory/voxel-block-catalog.md`).
- `lib/db/src/schema/blocks.ts` — `blocks` table (uuid pk, unique `slug`, queryable cols + jsonb blobs + indexes). Seed: `lib/db/src/seed/seedBlocks.ts` (idempotent upsert) + boot-time `ensureBlockCatalog` in the api-server.
- API: `lib/api-spec/openapi.yaml` → `GET /api/blocks` (filters `category/role/rarity/q/limit`) + `GET /api/blocks/{slug}`; `artifacts/api-server/src/routes/blocks.ts` serves from DB (in-memory cache, rate-limited, input + output validated).
- Engine wiring: `items.ts rollBlockDrops("cat:<id>")` + `blockMineHits` (denser blocks = more swings); `voxelEngine.tryMineBlock` tracks per-cell mine progress + chip FX, resets on target change, emits drops via `onLoot`.
- UI: `src/components/BlockCatalog.tsx` + the 🧱 Blocks view in `src/pages/Defs.tsx`.

**Other catalogs & data**
- `voxelcraft/scripts/build_block_icons.mjs` — derives the per-block Codex thumbnails (`block-icons/<id>.png`) by slicing the **committed** in-world face atlas `blocks/catalog_atlas.png` (the SAME tiles the engine paints), so the Codex icon can never drift from the placed block. `catalog_atlas.png` + `blockCatalogData.ts` are the committed source of truth (originally sliced from the ten 5×5 sheets — see git history for that one-off slicer; the old parallel framed-isometric icon crop is gone).
- **Item Catalog (reference only):** `scripts/build_item_catalog.mjs` → `itemCatalogData.ts`; `ItemCatalog.tsx` Catalog view. NOT wired into recipes/inventory yet (opt-in later phase).
- `api-server/src/data/gameDefs.ts` — game-definitions catalog (11 categories) behind the Codex Mechanics view; `routes/definitions.ts` serves it (Zod output-validated).
- `api-server/src/routes/npc.ts` — NPC defs + `POST /api/npc/chat`.

**Frontend app**
- `voxelcraft/src/lib/editorTypes.ts` — `SceneDoc` model + helpers. `src/hooks/useGame.tsx` — `GameProvider` (player/world/inventory/quests/scene + 20s localStorage autosave; `flushScene()` sync write on Exit). `src/lib/{npcs,items,recipes,gameTypes,storage}.ts`.
- `src/components/` — `VoxelCanvas`, `EditorUI`, `HUD`, `InventoryPanel`, `NpcChat`, `QuestLog`, `WorldControls`, `CraftingBench`, `BlockCatalog`, `ItemCatalog`. `src/pages/` — `Login`, `Lobby`, `Join`, `Game`, `Defs`.
- **Branding:** optimized 256px `src/assets/grudge-logo.png` in the Login footer.

---

## 9. Invariants & Gotchas (don't regress these)

**Engine / rendering**
- `three` MUST be in Vite `resolve.dedupe` (with react/react-dom) — `three/examples/jsm` loaders pull a second copy otherwise → "Multiple instances of Three.js", broken `instanceof`.
- Model instances clone shared cached templates: **detach, never dispose** entity/prop group children, or you corrupt the template cache for later regenerations.
- `generate()` recreates textures/materials each call and disposes the previous ones first — keep that or leak GPU memory.
- `getTexKey()` is atlas-aware: atlas-only keys fall back to the closest procedural key when the atlas image didn't load, so terrain/placed blocks never go untextured.
- Animated GLBs need `frustumCulled=false` (bind-pose bboxes mis-cull skinned meshes; engine does its own distance culling).
- `dispose()` MUST remove **all** global listeners and release pointer lock, or stale handlers from a disposed instance keep firing after remount.
- Animated humanoids use the rigged `box_hero` GLB, NOT the static character FBX (no skeleton / no mesh → mixer animates nothing). New clip ⇒ re-bake `box_hero.glb`.
- `CharacterAnimator.playOnce(..., {hold:true})` (Death) must be honored in `handleFinished` (don't fade base back) or the corpse pops upright. Cleared only by `forceBase()`.
- Facing constants (`HUMANOID_FACE_YAW`) and efjson up/facing were **reasoned, not visually verified** (headless tests have no WebGL) — re-check in a real browser and tweak by ±PI/2.

**Play mode / combat / fluids**
- Boating early-returns `updatePlay`→`updateBoat`: any per-frame sim needed in both (e.g. `updateProjectiles`) must be called from BOTH paths. Anything ending on-foot control (death/exit/mode change) must clear `mountedBoat`.
- The kill plane must stay at `WORLD_FLOOR` or players fall through the underground realm. Lava is non-solid for collision but rendered opaque/emissive (intentional asymmetry; DoT applies).
- Foe engagement distance is **horizontal only** + a vertical band (`FOE_VERT_RANGE`) — without the vertical gate, Y-pinned underground foes hit the player up through the floor.
- `cameraCollide` samples `solidAtCell` in full 3D (not just heightmap) with a hard minimum so the third-person boom can't clip cave walls or collapse to zero.
- `onCombat` throttle must use real frame `dt` (not a hardcoded step) or the HUD emit cadence becomes FPS-dependent. Resync `lastHealthRef` on entering Play (enterPlay full-heals).

**State / data**
- Editor scene persistence on Exit/unmount must use `flushScene()` (sync), not `setScene()` (async) — else `logout()`/`saveGame()` reads a stale save and drops edits.
- Lobby membership lives in two places (HTTP routes + WS handshake) — keep them in lockstep.
- NPC reply `max_tokens` stays small (512) — replies are 1-3 sentences.
- Regenerating block metadata ⇒ re-seed the DB (the TS file and DB share one generator but the DB won't update itself).

---

## 10. User preferences

- Wants **light, modern, easily-usable** API and game/deployment systems — prefer self-healing/idempotent over manual steps; keep the deploy lean.

_Add explicit, durable user instructions here as they come up._

---

## 11. Pointers

- `pnpm-workspace` skill — workspace structure, TypeScript project refs, OpenAPI codegen, server/logging conventions.
- `database` skill — dev/prod DB ops (use `environment: "production"` for read-only prod checks).
- `deployment` skill — publish flow, deployment logs.
- `.agents/memory/` — durable cross-session notes (`voxel-block-catalog.md`, `voxel-underground.md`, `voxel-ammo.md`, `voxel-audio-fx.md`, `voxel-asset-distribution-api.md`).
- **Public asset distribution API** — read-only `/api/assets` (list/single/manifest/zip-pack/license) for outside devs; model catalogs live in `@workspace/asset-catalog` (re-exported by `modelLibrary.ts`). Docs: `artifacts/api-server/PUBLIC_ASSETS.md`; license placeholder: `LICENSE-ASSETS.md` + `lib/asset-catalog/src/license.ts`.
