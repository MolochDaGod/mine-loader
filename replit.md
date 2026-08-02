# Grudge Realms (Voxel Realms)

A Minecraft-style THREE.js voxel world wrapped in a full game UI: procedural terrain (biomes, caves, a negative-Y underground realm with lava & dungeons), AI villager NPCs, quests, 5×5 grid crafting with blueprint discovery, melee + ranged combat with PvP & parties, a World Editor + first-person Play mode, an in-game Creator (custom foes/bosses/missions/movement), P2P co-op AND a persistent multiplayer lobby, and a 250-block production Codex. A **Grudge Studio** title; players sign in with **Grudge ID**.

> **Start here for fleet deploys & links:** [README.md](README.md) · [docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md)  
> **Play:** [mineloader.grudge-studio.com](https://mineloader.grudge-studio.com) · [mine.grudge-studio.com](https://mine.grudge-studio.com) · [mine-loader.vercel.app](https://mine-loader.vercel.app)  
> **Scale:** 1 cube = 1 m · explorer = 1.8 m (`worldScale.ts`) · dungeon cell = 6 cubes
> **Origin:** [github.com/MolochDaGod/mine-loader](https://github.com/MolochDaGod/mine-loader) (`main` only)

**This file is the map for reviewing, debugging, and shipping.** Scan §1–§3 before touching anything, then read the §4/§5 entry for the system you're changing. Deep per-system detail lives in `.agents/memory/` — this file points, it doesn't duplicate.

---

## 1. Run & Verify (dev)

Apps run via **Replit workflows**, never root `pnpm dev` (each artifact needs workflow-injected `PORT`/`BASE_PATH`). Artifacts: `voxelcraft` (web, workflow **web**), `api-server` (api, workflow **API Server**), `mockup-sandbox` (design).

| Command | What it does |
| --- | --- |
| `pnpm --filter @workspace/api-server run dev` | API server (`/api` routes + persistent-world WebSocket) — workflow **API Server** |
| `pnpm --filter @workspace/voxelcraft run dev` | Game frontend (Vite) — workflow **web** |
| `pnpm run typecheck` | Full typecheck across all packages — **the canonical check** |
| `pnpm -r --if-present run test` | All package test suites |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate React Query hooks + Zod from `lib/api-spec/openapi.yaml` |
| `pnpm --filter @workspace/db run push` / `push-force` | Apply dev DB schema (drizzle) |
| `pnpm --filter @workspace/db run seed:blocks` | Re-seed the 250-block catalog (idempotent upsert) |
| `node lib/asset-catalog/scripts/build_asset_sizes.mjs` | Regenerate `assetSizes.generated.json` after asset files change |
| `pnpm run build` | Typecheck + build all packages |

- **Verify an artifact with `pnpm --filter @workspace/<name> run typecheck`, NOT `build`** (build needs workflow env). Trust root `typecheck` over editor/LSP if they disagree.
- **Required env:** `DATABASE_URL` (Postgres). NPC chat uses the Replit Anthropic AI integration (no key needed).
- **Optional env:** `VITE_ASSET_BASE_URL` (CDN assets root), `OBJECT_STORAGE_PUBLIC_URL` (R2 base for block images), `VITE_GRUDGE_ID_URL` / `VITE_GRUDGE_API_BASE` (auth hosts).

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
- Animated humanoids use the rigged `box_hero` GLB (23 clips), NOT the static character FBX (no skeleton/mesh → mixer animates nothing). New clip ⇒ re-bake `box_hero.glb`. The animator resolves ordered fallback lists (e.g. `["Swim","Walk","Idle"]`) — `Swim` and `Stagger` are referenced but NOT baked yet (see §5 re-bake notes).
- `CharacterAnimator.playOnce(..., {hold:true})` (Death) must be honored in `handleFinished` (don't fade base back) or the corpse pops upright. Cleared only by `forceBase()`.
- Facing constants (`HUMANOID_FACE_YAW`) and efjson up/facing were **reasoned, not visually verified** — re-check in a real browser and tweak by ±PI/2.

**Play mode / combat / fluids**
- Boating early-returns `updatePlay`→`updateBoat`: any per-frame sim needed in both (e.g. `updateProjectiles`, `updateBoltDrops`) must be called from BOTH paths. Anything ending on-foot control must clear `mountedBoat`.
- The kill plane must stay at `WORLD_FLOOR` or players fall through the underground realm. Lava is non-solid for collision but rendered opaque/emissive (intentional asymmetry; DoT applies).
- Foe engagement distance is **horizontal only** + a vertical band (`FOE_VERT_RANGE`) — without the vertical gate, Y-pinned underground foes hit the player up through the floor.
- `cameraCollide` samples `solidAtCell` in full 3D (not just heightmap) with a hard minimum so the third-person boom can't clip cave walls or collapse to zero.
- `onCombat` throttle must use real frame `dt` (not a hardcoded step) or the HUD emit cadence becomes FPS-dependent. Resync `lastHealthRef` on entering Play (enterPlay full-heals).
- **All Play-mode input goes through the keybindings map** (`keybindings.ts`) — never hardcode a key check in the engine; add a `GameAction` and route through the bindings.
- **PvP is attacker-authoritative, PvE is host-authoritative** (co-op). Party friendlies are filtered at the attacker; the victim applies damage locally (armor + i-frames). Don't collapse the two paths.

**State / data**
- Editor scene persistence on Exit/unmount must use `flushScene()` (sync), not `setScene()` (async) — else `logout()`/`saveGame()` reads a stale save and drops edits.
- Lobby membership lives in **two places that must stay in lockstep**: the `requireAuth` lobby HTTP routes AND the WS handshake.
- Never mix functional `setInventory` with from-ref object writes in one event — fold multi-mutations into one saveRef helper (`.agents/memory/voxel-save-transactions.md`).
- Creator content (`SceneDoc.custom`) is **clamp-normalized on load** (`customContent.ts`) — any new field needs a clamped normalizer so hostile blobs can't drive NaN physics or unbounded arrays.
- Regenerating block metadata ⇒ **re-seed the DB** (the TS file and DB share one generator, but the DB won't update itself).
- The api-server must set `trust proxy` or per-IP rate limiters bucket all Replit users together (mass 429s in prod).
- Tests pin `NODE_ENV=test`; the env sets `NODE_ENV=production` globally and React's prod build has no `act`.

---

## 3. Architecture (key decisions)

- **Identity = Grudge ID** (hosted SSO, not Clerk). `artifacts/voxelcraft/src/lib/grudgeAuth.ts`: popup → `postMessage {token,user}` → exchange launch token at `/api/auth/session/exchange` for a session token → bearer on every API call. Offline "guest" path is pure localStorage. Two token assumptions unverified without a live account — suspect them first on auth bugs. See `.agents/memory/voxel-grudge-auth.md`.
- **Server identifies player per request:** `verifyGrudgeSession()` (60s cache) → `requireAuth` middleware upserts the `players` row, sets `req.player`; `GET /api/me` exposes the profile.
- **Saves are client-side localStorage**, keyed by stable identity (`grudge:<user.id>`; legacy offline saves adopted on first login). Includes inventory, quests, discovered recipes, keybindings, and the authored scene. The `players` table is identity only; shared lobby worlds persist server-side.
- **Two multiplayer systems coexist.** (1) **P2P co-op** (Trystero/WebRTC, serverless): host = world+foe authority (~15Hz foe snapshots, scene push); joiners relay transforms + combat actions; 6-char room codes. (2) **Lobby = multi-room persistent world server** (WS+Postgres): one always-on PUBLIC world + player-owned PRIVATE worlds; rooms load on first join, flush+evict when idle. Relays route to BOTH. See `.agents/memory/voxel-coop.md`, `voxel-lobby-worlds.md`, `voxel-persistent-world.md`.
- **PvP + parties:** players sharing a non-empty party tag can't damage each other; no party = open PvP. Attacker-authoritative hits, victim-applied damage (defense = 4%/pt, 80% cap).
- **Crafting is a 5×5 shaped grid** (`gridCraft.ts`): placement-invariant normalized patterns; "experiment" recipes reveal on first craft, premium gear is locked behind `blueprint:<recipeId>` loot items that teach the recipe on pickup. Chests open a container window (`ContainerPanel`) with per-stack take / Take All / Learn.
- **Creator content rides `SceneDoc.custom`** (`customContent.ts`): custom foes/bosses (clamped stats, up to 3 enrage stages, AOE slams, loot tables), missions (kill/collect/reach → quest log via pure `missions.ts` reducers), and movement presets — max 32 defs per type; flows through saves, exports, share links, and co-op for free.
- **The 3D engine is a hand-ported class** (not React-managed). `VoxelCanvas` constructs on mount, `dispose()` on unmount. WebGL context-creation failure AND runtime context-loss handled (reload, never rebuild). Physics is custom (NO Rapier — user decision).
- **World Editor + Play mode are the same engine class** (`EngineMode = "view" | "editor" | "play"`). Authored `SceneDoc` layers on the procedural world. Play mode = pointer-lock FP controller with melee + ranged ADS combat, awareness foes, boats, parachute, swimming, chests, forge, first/third-person + lock-on — all inputs remappable.
- **Pre-made maps live in `SceneDoc.map`** (`MapSpec`): `genWorld` early-branches to `genArena`/`genDungeon` (same return shape) for bounded arena boxes, ASCII-grid dungeons, and boss arenas. Templates in `mapTemplates.ts`. See `.agents/memory/voxel-arena-maps.md`, `voxel-dungeons.md`, `voxel-boss-arena.md`.
- **In-world humanoids share one rigged GLB** (`box_hero`, 23 clips) driven by per-instance `CharacterAnimator` (crossfade state machine); role selects tint + attack style only. **Animals** are self-contained skinned GLBs with per-clone mixers.
- **Block Codex is contract-first & DB-backed:** offline metadata generator → Postgres → `/api/blocks` → Codex → engine drops. The Mechanics Codex is served from `gameDefs.ts` (14 categories) via `/api/definitions`.
- **API hardening** (`app.ts`): JSON 404 + global error middleware, per-IP rate limits + payload caps, generated-Zod output validation. Runtime spine = in-process event bus + in-memory AI job worker; shutdown order scheduler→jobs→world-flush→http MUST keep world flush before exit.

---

## 4. Where things live

**Engine & rendering** — `artifacts/voxelcraft/src/lib/`
- `voxelEngine.ts` — the whole engine: terrain/biomes/caves/underground, meshing, sky/TOD, streaming, model placement, Editor + Play modes, combat, projectiles, allies/foes. **Source of truth for rendering.**
- `modelLibrary.ts` — FBX/OBJ/MTL/GLB/efjson loaders, bbox-normalize, template cache + `instantiate()`, `ASSET_BASE`, meshopt decoder. Catalogs re-export from `@workspace/asset-catalog`: `CHARACTERS` (8 incl. `box_hero`) / `PROPS` (62) / `ANIMALS` (17) / `CREATURES` (16) / `TOOLS` (25) / `WEAPONS` (11).
- `characterAnimator.ts` — crossfade animator (`setBase`, clamped `playOnce`, `forceBase`, `fit`/`hold`). `epicFightLoader.ts` — efjson loader. `crosshairs.ts` — crosshair catalog.

**Gameplay data & systems** — `artifacts/voxelcraft/src/lib/`
- `gridCraft.ts` — 5×5 grid recipes + discovery + blueprints. `items.ts` / `recipes.ts` — item defs, drops, defense math. `keybindings.ts` — rebindable action map. `customContent.ts` + `missions.ts` — Creator defs + mission reducers. `allyRoles.ts` — friendly combat NPC brains. `dungeonBuilder.ts` / `dungeonNav.ts` — dungeon kit. `mapTemplates.ts` — arena/boss map specs.
- `coop.ts` — Trystero P2P co-op + PvP relay. `worldNet.ts` — persistent-world WS client. `worldShare.ts` — share/export. `grudgeAuth.ts` — Grudge ID. `storage.ts` / `gameTypes.ts` / `editorTypes.ts` — saves + `SceneDoc`.

**Frontend app** — `artifacts/voxelcraft/src/`
- `hooks/useGame.tsx` — `GameProvider` (player/world/inventory/quests/scene + 20s autosave; `flushScene()` sync on Exit).
- `components/` — `VoxelCanvas`, `EditorUI`, `HUD`, `CombatHUD`, `PlayHotbar`, `InventoryPanel`, `CraftingBench` (5×5 grid UI), `ContainerPanel` (chests), `ControlsPanel` (keybinds), `SettingsOverlay`, `CoopPanel`, `WorldServerPanel`, `NpcChat`, `QuestLog`, `WorldControls`, `BlockCatalog`, `ItemCatalog`, `DungeonMinimap`, `HelpOverlay`. `pages/` — `Login`, `Lobby`, `Join`, `Game`, `Defs` (Codex).

**API server** — `artifacts/api-server/src/`
- `data/gameDefs.ts` — Mechanics Codex catalog (14 categories) → `routes/definitions.ts` (Zod output-validated). `routes/npc.ts` — NPC defs + AI chat. `routes/blocks.ts` — DB-backed block catalog. `world/` — persistent multi-room world server + persistence. `lib/grudge.ts` + `middlewares/requireAuth.ts` — auth.

**Block Catalog pipeline** (details in `.agents/memory/voxel-block-catalog.md`)
- `artifacts/voxelcraft/scripts/build_block_metadata.mjs` — single source of truth; emits `blockCatalogMeta.ts` (engine) AND the DB seed JSON. **Regenerate ⇒ re-seed the DB.** Boot-time `ensureBlockCatalog` self-seeds fresh prod DBs. API: `GET /api/blocks` (+`/{slug}`), OpenAPI-first.
- `build_block_icons.mjs` slices Codex thumbnails from the same committed atlas the engine paints, so icons can't drift.

---

## 5. Assets & CDN

- **Runtime asset base:** `resolveAssetBase()` builds `ASSET_BASE` from `VITE_ASSET_BASE_URL` (trailing slash enforced), defaulting to `${BASE_URL}assets/`. All model/atlas/crosshair/icon fetches route through it — prod flips to R2/CDN purely via env.
- **glTF compression = meshopt, NOT Draco** (pure-JS decoder, no WASM). Offline onboarder = `artifacts/voxelcraft/scripts/optimize_models.mjs` (manifest-driven gltf-transform; add rows to `MANIFEST`, re-run, idempotent).
- **Key assets** (`artifacts/voxelcraft/public/assets/…`): `characters/box_hero.glb` — the shared humanoid rig, **23 clips** (Idle, Walk, WalkBack, Run, StrafeLeft/Right, Jump, Dodge, Punch, Kick, Hit, Death, SwordIdle/Run/Attack/Block, GreatSword, MagicCast, MagicArea, RifleIdle/Run, BowAim, BowDraw; baked by `.local/bake_character.mjs`). `animals/*.glb`, `creatures/*.glb` — self-animated. `blocks/atlas.png` + `blocks/catalog_atlas.png`. `tools/*.glb` — extruded-pixel tools (`build_pixel_tools.mjs`).
- **Re-bake watchlist (findings, not yet done):** `box_hero.glb` lacks `Swim` and `Stagger` clips that the engine requests (falls back to Walk/Hit — swimming plays a walk cycle). Several animal GLBs are single-clip or oddly named (`Axolotl` "Take 001", `Cheetah` jump-only, `Owl` "rotata", `Buffalo` stunned/walk only, `GlowSquid` "Movement") so they can't idle↔walk properly. Static FBX characters (hero/zombie/villagers) have no skeleton — motion is holder-transform only by design.
- **Block images on R2:** bucket `grudge-assets`, served from `assets.grudge-studio.com`, uploaded via Cloudflare REST (`upload_blocks_r2.mjs`). **No `@aws-sdk/client-s3` — do not re-add.** API builds `imageUrl` from `OBJECT_STORAGE_PUBLIC_URL`; Codex falls back to bundled icons.
- **Public asset distribution API** — read-only `/api/assets` (list/manifest/zip/license); docs `artifacts/api-server/PUBLIC_ASSETS.md`.

---

## 6. Node & scripting best practices (the conventions this repo actually follows)

- **Runtime:** Node.js 24 (latest available module), TypeScript 5.9 strict, pnpm workspaces. Bump Node via the platform module system, never by hand-editing `.replit`.
- **Contract-first API:** every route starts in `lib/api-spec/openapi.yaml` → `pnpm --filter @workspace/api-spec run codegen` → server validates in/out with generated Zod, client uses generated React Query hooks. **Never hand-edit generated files.**
- **Offline asset pipelines are `.mjs` scripts**, not runtime code: deterministic, idempotent, committed outputs (`build_block_metadata.mjs`, `build_pixel_tools.mjs`, `optimize_models.mjs`, `bake_character.mjs`). If an asset needs transforming, write/extend a script — never transform at runtime in the browser.
- **One generator, many outputs:** when data feeds both the engine and the DB (block metadata), a single script emits both so they can't drift — and regeneration implies re-seeding.
- **Server logging = pino only:** `req.log` in routes, the singleton `logger` elsewhere. **Never `console.log` in server code.**
- **Pure logic modules for testability:** gameplay rules that need tests (`gridCraft`, `missions`, `customContent`, `keybindings`, `allyRoles`, dungeon builders) are engine/React-free pure functions with colocated vitest suites, runnable headlessly.
- **Untrusted data is clamp-normalized at the boundary** (`normalizeBindings`, `normalizeCustom`, map normalizers): coerce, clamp ranges, cap array lengths — garbage in can never become NaN physics or unbounded state.
- **Workspace rules:** libs are composite (`tsc --build`), artifacts are leaf `--noEmit` packages; artifacts never import each other — share via a `lib/*` package. `pnpm run typecheck` is canonical. Dependency updates are conservative (`pnpm update` within semver ranges); security pins go in the `pnpm-workspace.yaml` overrides (e.g. `qs`).

---

## 7. Deployment & Ops (always-on Reserved VM)

- **Reserved VM is REQUIRED, not autoscale** — the api-server holds the authoritative in-memory world. ⚠️ The committed `.replit` says `deploymentTarget = "autoscale"`; the real target is chosen in the Publish UI — **select Reserved VM there before going live.**
- **Composite deployment:** `router = "application"` serves the static frontend (`dist/public`) AND runs the api-server (`node dist/index.mjs`, reads `PORT`; Express `/api` + world WebSocket `/api/world` on one port).
- **Prod schema = dev→prod diff at publish time.** Keep dev DB synced (`db push`) first; **no DDL at startup**, never `db push` in a build hook.
- **Restart-safety:** `/api/healthz` liveness, `/api/readyz` readiness; graceful shutdown runs a final world `flushAll()` — state survives redeploys. `blocks` re-seeds idempotently on boot.
- **Custom domain** `metaverse.grudge-studio.com` (live entry `/#/lobby`, hash routing). **Self-hosting** needs `BASE_PATH` + `PORT` — see `SELF_HOSTING.md`, `Dockerfile`.

### Pre-publish checklist
1. `pnpm run typecheck` + `pnpm -r --if-present run test` green.
2. Dev DB synced (`db push`).
3. Deploy target = **Reserved VM** in the Publish UI.
4. Secrets set in prod: `DATABASE_URL`, `OBJECT_STORAGE_PUBLIC_URL`, Grudge hosts. Optional CDN: `VITE_ASSET_BASE_URL`.
5. Security clean (run the `security_scan` skill before a major release).
6. Smoke test: sign in, enter a world, open the Codex, mine a block, then pull deployment logs.

---

## 8. Debug & Review Runbook

**After any non-trivial change:** run the architect code review (`code_review` skill, `includeGitDiff: true`) and fix severe findings.

**Where the signal is** — Dev: `refresh_all_logs` (server = pino) + browser console (WebGL). Prod: `fetch_deployment_logs` (filter `ERROR|Exception|failed`), `/api/healthz`, `/api/readyz`, `/api/metrics`; prod data via the `database` skill (`environment: "production"`, read-only). Static errors: `diagnostics` skill; trust `pnpm run typecheck` over the editor.

**Common failure → first check**
- Preview blank / wrong port → artifact must read `PORT`; restart the workflow.
- Codex Blocks empty in prod → `blocks` table empty (boot seed) or `OBJECT_STORAGE_PUBLIC_URL` unset.
- Models invisible/untextured → `ASSET_BASE` fetch path, atlas fallback, or "Multiple instances of Three.js" (dedupe, §2).
- World state lost on redeploy → confirm Reserved VM + graceful shutdown flush.
- 401 on API → Grudge session token not attached (§3 auth).
- Stale-build WS 404 on `/api/world` → api-server wasn't rebuilt/restarted.

---

## 9. Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9 (strict).
- **Frontend:** React 19 + Vite + wouter (hash routing) + Tailwind + shadcn/ui; THREE.js voxel engine; Trystero (WebRTC co-op).
- **API:** Express 5; AI via `@workspace/integrations-anthropic-ai` (`claude-sonnet-4-6`); pino logging; `ws` world server.
- **Data:** Postgres via drizzle (`@workspace/db`); Zod (`zod/v4`); OpenAPI → Orval codegen.
- **Assets:** local `public/assets` by default; Cloudflare R2/CDN via `VITE_ASSET_BASE_URL`.

---

## 10. User preferences

- Wants **light, modern, easily-usable** API and game/deployment systems — prefer self-healing/idempotent over manual steps; keep the deploy lean.

_Add explicit, durable user instructions here as they come up._

---

## 11. Pointers

- `pnpm-workspace` skill — workspace structure, TS project refs, codegen, server conventions. `database` / `deployment` skills — DB + publish ops.
- `.agents/memory/` — durable cross-session notes; start at `MEMORY.md` (index), then the topic file for the system you're touching.
