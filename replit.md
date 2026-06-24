# Grudge Realms (Voxel Realms)

A Minecraft-style THREE.js voxel world wrapped in a full game UI: procedural terrain (biomes, caves, a negative-Y underground realm with lava & dungeons), AI villager NPCs, quests, inventory, melee + ranged combat, a World Editor + first-person Play mode, a multiplayer lobby (public + private worlds), and a 250-block production Codex. A **Grudge Studio** title; players sign in with **Grudge ID**.

**This file is the map for reviewing, debugging, and shipping.** It is an agent briefing: scan §1–§3 before touching anything, then read the §4/§5 entry for the system you're changing. Deep per-system detail lives in `.agents/memory/` — this file points, it doesn't duplicate.

---

## 1. Run & Verify (dev)

Apps run via **Replit workflows**, never root `pnpm dev` (each artifact needs workflow-injected `PORT`/`BASE_PATH`). Artifacts: `voxelcraft` (web, workflow **web**), `api-server` (api, workflow **API Server**), `mockup-sandbox` (design).

| Command | What it does |
| --- | --- |
| `pnpm --filter @workspace/api-server run dev` | API server (`/api` routes + persistent-world WebSocket) — workflow **API Server** |
| `pnpm --filter @workspace/voxelcraft run dev` | Game frontend (Vite) — workflow **web** |
| `pnpm run typecheck` | Full typecheck across all packages — **the canonical check** |
| `pnpm -r --if-present run test` | All package test suites |
| `pnpm --filter @workspace/voxelcraft run test` | Voxelcraft vitest suite |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate React Query hooks + Zod from `lib/api-spec/openapi.yaml` |
| `pnpm --filter @workspace/db run push` / `push-force` | Apply dev DB schema (drizzle) |
| `pnpm --filter @workspace/db run seed:blocks` | Re-seed the 250-block catalog (idempotent upsert) |
| `node lib/asset-catalog/scripts/build_asset_sizes.mjs` | Regenerate `assetSizes.generated.json` after asset files change (powers `/api/assets` sizeBytes) |
| `pnpm run build` | Typecheck + build all packages |

- **Verify an artifact with `pnpm --filter @workspace/<name> run typecheck`, NOT `build`** (build needs workflow env). Trust root `typecheck` over editor/LSP if they disagree.
- **Required env:** `DATABASE_URL` (Postgres). NPC chat uses the Replit Anthropic AI integration (no key needed).
- **Optional env:** `VITE_ASSET_BASE_URL` (CDN assets root), `OBJECT_STORAGE_PUBLIC_URL` (R2 base for block images), `VITE_GRUDGE_ID_URL` / `VITE_GRUDGE_API_BASE` (auth hosts).
- **Contract changes are OpenAPI-first:** edit `lib/api-spec/openapi.yaml` → run codegen → update server + client to the regenerated hooks/Zod. Never hand-edit generated files.

---

## 2. Invariants — never regress these

Most regressions are a broken invariant. Check the relevant block before and after any change.

**Engine / rendering**
- `three` MUST be in Vite `resolve.dedupe` (with react/react-dom) — `three/examples/jsm` loaders pull a second copy otherwise → "Multiple instances of Three.js", broken `instanceof`.
- Model instances **clone shared cached templates: detach, never dispose** entity/prop group children, or you corrupt the template cache for later regenerations.
- `generate()` recreates textures/materials each call and disposes the previous ones first — keep that or leak GPU memory.
- `getTexKey()` is atlas-aware: atlas-only keys fall back to the closest procedural key when the atlas image didn't load, so terrain/placed blocks never go untextured.
- Animated GLBs need `frustumCulled=false` (bind-pose bboxes mis-cull skinned meshes; engine does its own distance culling).
- `dispose()` MUST remove **all** global listeners and release pointer lock, or stale handlers from a disposed instance keep firing after remount.
- Animated humanoids use the rigged `box_hero` GLB, NOT the static character FBX (no skeleton/mesh → mixer animates nothing). New clip ⇒ re-bake `box_hero.glb`.
- `CharacterAnimator.playOnce(..., {hold:true})` (Death) must be honored in `handleFinished` (don't fade base back) or the corpse pops upright. Cleared only by `forceBase()`.
- Facing constants (`HUMANOID_FACE_YAW`) and efjson up/facing were **reasoned, not visually verified** (headless tests have no WebGL) — re-check in a real browser and tweak by ±PI/2.

**Play mode / combat / fluids**
- Boating early-returns `updatePlay`→`updateBoat`: any per-frame sim needed in both (e.g. `updateProjectiles`, `updateBoltDrops`) must be called from BOTH paths. Anything ending on-foot control (death/exit/mode change) must clear `mountedBoat`.
- The kill plane must stay at `WORLD_FLOOR` or players fall through the underground realm. Lava is non-solid for collision but rendered opaque/emissive (intentional asymmetry; DoT applies).
- Foe engagement distance is **horizontal only** + a vertical band (`FOE_VERT_RANGE`) — without the vertical gate, Y-pinned underground foes hit the player up through the floor.
- `cameraCollide` samples `solidAtCell` in full 3D (not just heightmap) with a hard minimum so the third-person boom can't clip cave walls or collapse to zero.
- `onCombat` throttle must use real frame `dt` (not a hardcoded step) or the HUD emit cadence becomes FPS-dependent. Resync `lastHealthRef` on entering Play (enterPlay full-heals).

**State / data**
- Editor scene persistence on Exit/unmount must use `flushScene()` (sync), not `setScene()` (async) — else `logout()`/`saveGame()` reads a stale save and drops edits.
- Lobby membership lives in **two places that must stay in lockstep**: the `requireAuth` lobby HTTP routes AND the WS handshake.
- NPC reply `max_tokens` stays small (512) — replies are 1–3 sentences.
- Regenerating block metadata ⇒ **re-seed the DB** (the TS file and DB share one generator, but the DB won't update itself).
- The api-server must set `trust proxy` or per-IP rate limiters bucket all Replit users together (mass 429s in prod) — see `.agents/memory/api-rate-limit-proxy.md`.
- Tests pin `NODE_ENV=test`; the env sets `NODE_ENV=production` globally and React's prod build has no `act` — see `.agents/memory/vitest-node-env.md`.

---

## 3. Architecture (key decisions)

- **Identity = Grudge ID** (hosted SSO, not Clerk). `artifacts/voxelcraft/src/lib/grudgeAuth.ts`: popup → `postMessage {token,user}` (origin-checked) → exchange launch token at `/api/auth/session/exchange` for a **session token** → stored in `AccountState.sessionToken`, attached as bearer on every API call via `setAuthTokenGetter`. Popup-blocked fallback = full-page `?grudge_token=` redirect. Offline "guest" path is pure localStorage. **Two token assumptions are unverified without a live account** (exchange returns token in JSON body; `/api/auth/me` accepts `X-Session-Token`/`Authorization`) — suspect them first on auth bugs. See `.agents/memory/voxel-grudge-auth.md`.
- **Server identifies player per request.** `artifacts/api-server/src/lib/grudge.ts verifyGrudgeSession()` (60s cache) → `artifacts/api-server/src/middlewares/requireAuth.ts` verifies, **upserts the `players` row**, sets `req.player`; `GET /api/me` (OpenAPI-first) exposes the profile. Unauth → 401.
- **Saves are client-side localStorage**, keyed by stable identity. `saveIdOf(account)` = `grudge:<user.id>` for Grudge accounts (survives name changes), legacy lowercased-username for offline. First Grudge login adopts a matching legacy save so no progress is lost. The `players` table is identity only.
- **Lobby = multi-room world server.** One always-on PUBLIC world (`MAIN_WORLD_ID`, seeded at boot via `ensurePublicWorld`) + player-owned PRIVATE worlds. Rooms load on first join, flush+evict when idle (public never evicted). Persistence in `artifacts/api-server/src/world/persistence.ts`. Server-authoritative shared world (WS+Postgres) coexists with P2P co-op (Trystero) — relays route to BOTH. See `.agents/memory/voxel-lobby-worlds.md`, `voxel-persistent-world.md`, `voxel-coop.md`.
- **The 3D engine is a hand-ported class** (not React-managed). `VoxelCanvas` constructs it on mount, `dispose()` on unmount, exposes the instance via ref for imperative calls. WebGL context-creation failure AND runtime context-loss are both handled (fallback UI / reload-prompt overlay; RAF halts — reload, never rebuild). Physics is custom (NO Rapier — user decision). See `.agents/memory/voxel-deployment-hardening.md`.
- **World Editor + Play mode are the same engine class** (`EngineMode = "view" | "editor" | "play"`). Authored `SceneDoc` (props/npcs/colliders/triggers/paths/blockEdits/spawn) layers on the procedural world. Play mode = pointer-lock FP controller (gravity, per-axis AABB collision, triggers, paths) with melee + ranged ADS combat, awareness-driven foes, boats, parachute, swimming, chests, blacksmith forge, first/third-person + lock-on.
- **In-world humanoids share one rigged GLB** (`box_hero`) driven by a per-instance `CharacterAnimator` (crossfade state machine); role only selects tint + attack style. **Animals** are self-contained skinned GLBs animated by per-clone `AnimationMixer` (`critters[]` procedural, `authoredMixers[]` editor-placed).
- **Pre-made "arena" maps live in `SceneDoc.map`** (a `MapSpec`, NOT `engineConfig` — that's never applied to the engine and multiplayer snapshots don't carry it). When `scene_.map.kind === "arena"`, `genWorld` early-branches to `genArena(seed, map)` (same return shape) building a finite containment box: unbreakable bedrock/walls, mineable ore/stone lining, flat grass surface, sunken water pool. `populateModels` early-returns (no procedural scatter); NPCs/animals/props come only from the authored scene. Templates in `artifacts/voxelcraft/src/lib/mapTemplates.ts` (first = "Starter Village", Medium 128); the Lobby "Pre-made Maps" row loads one into the solo save and enters `/play`. Because the spec rides the scene, it flows through solo localStorage + multiplayer for free. Boss arenas extend this. See `.agents/memory/voxel-arena-maps.md`, `voxel-boss-arena.md`.
- **Block Codex is contract-first & DB-backed** — the production data layer: offline metadata generator → Postgres → `/api/blocks` → Codex → engine drops. See §4 "Block Catalog" + `.agents/memory/voxel-block-catalog.md`.
- **API hardening** (`artifacts/api-server/src/app.ts`): JSON 404 + global error middleware after the `/api` router (clean `{error}` JSON, full error logged via `req.log`); per-IP rate limiting + payload caps on chat/blocks; output-validated with generated Zod. Runtime spine = in-process event bus + in-memory AI job worker; shutdown order scheduler→jobs→world-flush→http MUST keep world flush before exit. See `.agents/memory/voxel-runtime-spine.md`.

---

## 4. Where things live

**Engine & rendering** — all under `artifacts/voxelcraft/src/lib/`
- `voxelEngine.ts` — the whole engine: noise terrain, biomes, 3D-noise caves, the negative-Y underground realm (bedrock floor, lava, dungeons), meshing, sky/TOD, streaming, procedural model placement, Editor + Play modes, combat. **Source of truth for rendering.**
- `modelLibrary.ts` — FBX/OBJ/MTL/GLB/efjson loaders, bbox-normalize to voxel scale, template cache + `instantiate()`, `resolveAssetBase()`/`ASSET_BASE`, meshopt decoder. Catalogs: `CHARACTERS`(+`box_hero`)/`PROPS`(props + `stations/` crafting + `structures/` hero builds + `cosmetics/` decor)/`ANIMALS`/`CREATURES`(editor-only monsters + static villagers)/`TOOLS`(extruded-pixel GLBs + `weapons/`)/`WEAPONS`(OBJ); `findModelDef` spans all. Model catalogs re-export from `@workspace/asset-catalog`.
- `characterAnimator.ts` — crossfade animator (`setBase`, clamped `playOnce`, `forceBase`, `fit`/`hold`). `epicFightLoader.ts` — Epic Fight Blender-JSON (`format:"efjson"`) loader, pure parse fns unit-tested headlessly. `crosshairs.ts` — Play-mode crosshair catalog + `resolveCrosshair`.

**Assets** — all under `artifacts/voxelcraft/public/assets/…`
- `characters/box_hero.glb` — rigged humanoid, ~23 clips (baked by `artifacts/voxelcraft/.local/bake_character.mjs`); used for ALL procedural humanoids.
- `animals/*.glb`, `creatures/*.glb` — self-animated skinned GLBs. `blocks/atlas.png` — terrain tile atlas. `blocks/catalog_atlas.png` — 250-block face tiles. `tools/*.glb` — pixel tools. Plus `props/dungeon/blacksmith/rpg_weapons/crosshairs/block-icons/item-icons/cosmetics`.
- Offline pipelines (all under `artifacts/voxelcraft/scripts/`): `build_pixel_tools.mjs`, `build_block_icons.mjs`, `build_block_metadata.mjs`, `build_item_catalog.mjs`, `optimize_models.mjs` (GLB onboarder/compressor); one-offs in `artifacts/voxelcraft/.local/`. See §5 + `.agents/memory/voxel-asset-onboarding.md`, `voxel-pixel-tools.md`, `voxel-bbmodel-conversion.md`.

**Block Catalog — production data layer** (the Codex's spine; details in `.agents/memory/voxel-block-catalog.md`)
- `artifacts/voxelcraft/scripts/build_block_metadata.mjs` — **single source of truth** offline generator; per block synthesizes `{uuid,id,name,category,summary,job,stats,resources,rpg,mission,editor,multiplayer,ui,customCode,tags}`. Emits BOTH `artifacts/voxelcraft/src/lib/blockCatalogMeta.ts` (engine) and the DB seed `lib/db/src/seed/blockCatalog.generated.json`. **Regenerate ⇒ re-seed the DB.**
- `lib/db/src/schema/blocks.ts` — `blocks` table. Seed: `lib/db/src/seed/seedBlocks.ts` (idempotent upsert) + boot-time `ensureBlockCatalog` in the api-server (fresh prod DB self-seeds).
- API: `lib/api-spec/openapi.yaml` → `GET /api/blocks` (filters `category/role/rarity/q/limit`) + `GET /api/blocks/{slug}`; served by `artifacts/api-server/src/routes/blocks.ts` (in-memory cache, rate-limited, in+out validated).
- Engine wiring (`artifacts/voxelcraft/src/lib/items.ts`): `rollBlockDrops("cat:<id>")` + `blockMineHits` (denser blocks = more swings); `voxelEngine.tryMineBlock` tracks per-cell progress + chip FX, emits drops via `onLoot`.
- UI: `artifacts/voxelcraft/src/components/BlockCatalog.tsx` + the 🧱 Blocks view in `artifacts/voxelcraft/src/pages/Defs.tsx`.

**Other catalogs & data**
- `artifacts/voxelcraft/scripts/build_block_icons.mjs` — derives per-block Codex thumbnails (`block-icons/<id>.png`) by slicing the committed in-world face atlas `blocks/catalog_atlas.png` (SAME tiles the engine paints), so the Codex icon can't drift from the placed block. `catalog_atlas.png` + `artifacts/voxelcraft/src/lib/blockCatalogData.ts` are the committed source of truth.
- **Item Catalog (reference only):** `artifacts/voxelcraft/scripts/build_item_catalog.mjs` → `artifacts/voxelcraft/src/lib/itemCatalogData.ts`; `artifacts/voxelcraft/src/components/ItemCatalog.tsx`. NOT wired into recipes/inventory yet.
- `artifacts/api-server/src/data/gameDefs.ts` — game-definitions catalog (11 categories) behind the Codex Mechanics view; `artifacts/api-server/src/routes/definitions.ts` serves it (Zod output-validated). `artifacts/api-server/src/routes/npc.ts` — NPC defs + `POST /api/npc/chat`.

**Frontend app** — all under `artifacts/voxelcraft/src/`
- `lib/editorTypes.ts` — `SceneDoc` model + helpers. `hooks/useGame.tsx` — `GameProvider` (player/world/inventory/quests/scene + 20s localStorage autosave; `flushScene()` sync write on Exit). `lib/{npcs,items,recipes,gameTypes,storage}.ts`.
- `components/` — `VoxelCanvas`, `EditorUI`, `HUD`, `InventoryPanel`, `NpcChat`, `QuestLog`, `WorldControls`, `CraftingBench`, `BlockCatalog`, `ItemCatalog`. `pages/` — `Login`, `Lobby`, `Join`, `Game`, `Defs`.
- **Branding:** optimized 256px `artifacts/voxelcraft/src/assets/grudge-logo.png` in the Login footer.

---

## 5. Assets & CDN

- **Runtime asset base:** `modelLibrary.resolveAssetBase()` builds `ASSET_BASE` from `VITE_ASSET_BASE_URL` (trailing slash enforced), defaulting to `${BASE_URL}assets/`. **All** model/atlas/crosshair/item-icon fetches route through it, so prod assets flip to R2/CDN purely via that env var.
- **glTF compression = meshopt, NOT Draco.** GLBs decode via `GLTFLoader` + pure-JS MeshoptDecoder (`three/examples/jsm/libs/meshopt_decoder.module.js`, wired in `modelLibrary.ts`); uncompressed GLBs still work. No `public/draco/`, no WASM. Offline onboarder/compressor = `artifacts/voxelcraft/scripts/optimize_models.mjs` (manifest-driven gltf-transform: dedup/prune/weld + animation resample + texture downscale→webp via `sharp` + meshopt; reads raw GLBs from `attached_assets/`, writes web-sized GLBs into `public/assets/<dir>/`). Add rows to its `MANIFEST` and re-run (idempotent). Curated batch shrank 95MB→20MB (−79%).
- **Block images on R2:** sliced block-icon PNGs live in the R2 bucket `grudge-assets` (`block-icons/<slug>.png` + `catalog_atlas.png`), served from `assets.grudge-studio.com`, uploaded via the Cloudflare REST API (`artifacts/voxelcraft/scripts/upload_blocks_r2.mjs`). **No `@aws-sdk/client-s3` dependency — do not re-add it.** The API builds `imageUrl` from `OBJECT_STORAGE_PUBLIC_URL`; the Codex `<img>` falls back to the bundled local icon on error.
- **Public asset distribution API** — read-only `/api/assets` (list/single/manifest/zip-pack/license) for outside devs; model catalogs live in `@workspace/asset-catalog`. Docs: `artifacts/api-server/PUBLIC_ASSETS.md`; license placeholder: `LICENSE-ASSETS.md` + `lib/asset-catalog/src/license.ts`. See `.agents/memory/voxel-asset-distribution-api.md`.

---

## 6. Deployment & Ops (always-on Reserved VM)

- **Reserved VM is REQUIRED, not autoscale.** The api-server holds the authoritative in-memory world; autoscale sleeps when idle and runs multiple stateless instances, which would split/lose state. ⚠️ The committed `.replit` currently has `deploymentTarget = "autoscale"` — the deploy target is **chosen in the Publish UI at publish time** (the `.replit` value is not authoritative for this), so before going live you MUST select **Reserved VM** there. `.replit` also sets `router = "application"` (composite deploy, see next bullet).
- **Composite deployment:** `router = "application"` serves the static `voxelcraft` frontend (`serve = "static"`, `dist/public`) AND runs the api-server node process (`node dist/index.mjs`, reads `PORT`). The api-server hosts the Express `/api` routes and the world WebSocket (`/api/world`) on one port via `http.createServer` + `attachWorldServer`.
- **Prod schema = dev→prod diff at publish time.** Keep dev DB in sync first (`db push`). **No DDL at startup**; never put `db push` in a build/deploy hook.
- **Restart-safety:** startup health check `/api/healthz`; graceful `SIGTERM`/`SIGINT` waits for the in-flight flush, runs a final `flushAll()`, then drops connections — world state survives redeploy and reloads from Postgres on boot. Reference data (`blocks`) re-seeds idempotently on boot.
- **Auth:** Grudge ID (hosted SSO) — nothing to provision; the Grudge session token is the prod credential.
- **Custom domain `metaverse.grudge-studio.com`:** Publish → Settings → Custom domain; add the domain, create the records Replit shows at the registrar (per-domain `CNAME`/`A` + `TXT` verify), wait for "verified". Live entry: `https://metaverse.grudge-studio.com/#/lobby` (hash routing). DNS is the user's manual step.
- **Self-hosting** (Docker/VPS/clean clone) needs `BASE_PATH` + `PORT`; bundled-asset imports must live in `src/assets`, never `attached_assets`. See `SELF_HOSTING.md`, `Dockerfile`, `docker-compose.yml`, `.agents/memory/voxel-build-env.md`.

### Production Readiness Checklist (run top to bottom before publishing)
1. **Typecheck + tests green** — `pnpm run typecheck` and `pnpm -r --if-present run test`.
2. **Dev DB synced** — `pnpm --filter @workspace/db run push` (prod schema is a dev→prod diff at publish).
3. **Reference data present in prod** — `blocks` (250 rows) self-seeds on api-server boot (`ensureBlockCatalog`). After deploy, sanity-check `GET /api/blocks` returns rows with image URLs.
4. **Deploy target = Reserved VM** (NOT autoscale) — select it in the Publish UI; the committed `.replit` `deploymentTarget` is `autoscale` and must be overridden at publish time (§6).
5. **Assets on CDN (recommended)** — set `VITE_ASSET_BASE_URL` to the Cloudflare host. Default (unset) = bundled local assets, still valid.
6. **Secrets set in prod** — `DATABASE_URL`, `OBJECT_STORAGE_PUBLIC_URL`, Grudge hosts. Never log or echo secret values.
7. **Security clean** — dependency audit clean (the `qs` ReDoS advisory is patched via a `pnpm-workspace.yaml` override, `qs: 6.15.2`). Run the `security_scan` skill before a major release.
8. **Custom domain** (optional) — see above.
9. **Smoke test prod** — load the live domain, sign in, enter a world, open the Codex (🧱 Blocks loads from DB/CDN), mine a block. Then pull deployment logs (§7).

---

## 7. Debug & Review Runbook

**Reviewing a change for production** — after any non-trivial change, run the **architect** code review (`code_review` skill, `includeGitDiff: true`) and fix severe findings. Contract changes are OpenAPI-first (§1).

**Where the signal is**
- **Dev:** workflow console logs via `refresh_all_logs` (server = pino `req.log`; **never** `console.log` in server code). Browser console for frontend/WebGL.
- **Production:** `fetch_deployment_logs` (filter `ERROR|Exception|failed`). Liveness `/api/healthz`; readiness (DB-backed, 503 when down) `/api/readyz`; runtime `/api/metrics` (uptime + event-bus counters + job-queue stats). Async AI jobs: `POST /api/jobs/ai` → poll `GET /api/jobs/{id}`.
- **Prod data:** the `database` skill with `environment: "production"` (read-only) to confirm rows exist (e.g. empty `blocks` ⇒ boot seed didn't run).
- **Static errors:** the `diagnostics` skill (LSP). If editor and CLI disagree, trust `pnpm run typecheck`.

**Common failure → first thing to check**
- Preview blank / wrong port → artifact must read `PORT` (no hard-coded port); workflow restarted after changes.
- Codex Blocks view empty in prod → `blocks` table empty (boot seed) or `OBJECT_STORAGE_PUBLIC_URL` unset (images 404 but rows should still list).
- Models invisible / untextured → asset fetch path (`ASSET_BASE`/`VITE_ASSET_BASE_URL`), atlas fallback in `getTexKey`, or "Multiple instances of Three.js" (dedupe, §2).
- World state lost on redeploy → confirm Reserved VM + graceful shutdown flush (§6).
- 401 on API → Grudge session token not attached / `/api/auth/me` rejected (§3 auth).
- Stale-build WS 404 on `/api/world` → api-server wasn't rebuilt/restarted (see `.agents/memory/voxel-persistent-world.md`).

---

## 8. Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9 (strict).
- **Frontend:** React + Vite + wouter (hash routing) + Tailwind + shadcn/ui; THREE.js (`three` ^0.184) voxel engine.
- **API:** Express 5; AI via `@workspace/integrations-anthropic-ai` (`claude-sonnet-4-6`); pino logging.
- **Data:** Postgres via drizzle (`@workspace/db`). Validation: Zod (`zod/v4`). Contract: OpenAPI → Orval (React Query hooks + Zod). See the `pnpm-workspace` skill for structure/codegen.
- **Assets:** local `public/assets` by default; flip to Cloudflare R2/CDN via `VITE_ASSET_BASE_URL`. Block images on R2 (`assets.grudge-studio.com`).

---

## 9. User preferences

- Wants **light, modern, easily-usable** API and game/deployment systems — prefer self-healing/idempotent over manual steps; keep the deploy lean.

_Add explicit, durable user instructions here as they come up._

---

## 10. Pointers

- `pnpm-workspace` skill — workspace structure, TypeScript project refs, OpenAPI codegen, server/logging conventions.
- `database` skill — dev/prod DB ops (use `environment: "production"` for read-only prod checks).
- `deployment` skill — publish flow, deployment logs.
- `.agents/memory/` — durable cross-session notes; start at `MEMORY.md` (index), then the topic file for the system you're touching (engine, underground, ammo, audio-fx, block-catalog, arena/boss maps, asset onboarding, auth, lobby/worlds, co-op, persistent world, runtime spine, etc.).
