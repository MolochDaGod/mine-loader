# Pipeline verification — Mine-Loader (Nexus voxel)

Last verified: 2026-07-16 (local unit tests + live API probes).

## Live hosts

| Surface | Status | Notes |
|---------|--------|--------|
| Railway API `/api/healthz` | OK | `{"status":"ok"}` |
| Railway API `/api/readyz` | OK | `database: true` |
| Railway API `/api/ssot` | OK | `era=nexus`, `role=source_of_truth`, Three `0.184.x`, default `chunkIdx=5` |
| Vercel rewrite `/api/ssot` | OK | Proxies to Railway |
| Vercel SPA JS | **Lagging** | Still `index-B2r_ZmJ_.js` (pre-scale-fix); **source** has `computePlacementScale` |
| Static assets (box_hero, mc_chest, catalog_atlas, TVS) | OK | 200 from `mine-loader.vercel.app/assets/*` |

## Unit tests (local)

```
content SSOT + held + recipes (2026-07-16):
- content/content.test.ts (10) — create/assign/render/script registry
- heldItemState.test.ts (11) — place/cat:/combat behaviors + modelMap
- recipes.test.ts + itemPicker.test.ts (19)
Also: modelLibrary.scale, chunkWorld, characterEquipment, allyRoles, epicFight, dungeonNav, worldSites
```

## Content pipeline (create → assign → render → script)

| Step | API | Surface |
|------|-----|---------|
| Create | `createInventoryItem` / `createItem` | Codex Grant, loot, missions |
| Assign | `assignItemToInventory` · `grantContent` | useGame + Codex cards |
| Render | `resolveHeldFromContent` → `modelKey` | Game.tsx `setHeldItem` |
| Script | `HeldBehavior` + placeType/trap/throw/consume | engine primary action |

See `docs/CONTENT_SSOT.md`.

## Subsystem matrix

| Subsystem | Source of truth | Accuracy | Evidence |
|-----------|-----------------|----------|----------|
| **Scale (props/chars)** | `computePlacementScale` in `modelLibrary.ts` | **Correct in main**; **not yet on SPA** | Tests pass; live SPA still has old `unitFix` path → 100× risk until redeploy |
| **Seed / chunks** | `chunkWorld/*`, `NOISE_REF=1024`, `MC_CHUNK_SIZE=16` | Correct | Tests + SSOT contract `defaultChunkIdx=5` (256²) |
| **Textures (voxels)** | `catalog_atlas.png` + NearestFilter | Correct | Atlas 200 + ~3MB; engine tiles Codex faces |
| **Textures (models)** | Palette override + NearestFilter on maps | Correct | `modelLibrary.pixelateTextures` / FBX palette |
| **Skeleton** | box_hero Mixamo + SkeletonUtils.clone; EpicFight optional | Correct | `HUMANOID_FACE_YAW`; epicFightLoader tests |
| **Animations** | `CharacterAnimator` (base crossfade + one-shot) | Correct | Idle/Walk/Run + Attack/Hit/Death overlay |
| **Controller** | Pointer-lock + remappable bindings | Correct | `updatePlay`: WASD/sprint, jump, parry, dodge, aim, place/attack |
| **AI (foes)** | `Foe` state machine + optional dungeon A* | Correct | idle/chase/windup/strike/recover/stagger/dead; aggro/LOS memory |
| **AI (allies)** | Role-based chase/kite/heal | Correct | `updateAllies` melee/ranged/support |
| **AI (wildlife)** | Idle↔walk roam | Correct | Animal mixers in populateModels |
| **Codex blocks** | Railway Postgres + `/api/blocks` | Correct | Live catalog; place as `cat:<slug>` |
| **Identity** | Grudge JWT → Builder | Correct | `GRUDGE_API_BASE` + `/api/me` |

## Critical gap: SPA production lag

| | |
|--|--|
| **Problem** | Production SPA bundle predates scale fix (`unitFix` still present; no `displayOnly`) |
| **Impact** | Some GLBs can still render ~100× tall / map dioramas mis-scaled in **browser** |
| **Fix in git** | `0ca6245` + later — `computePlacementScale` |
| **Unblock** | Successful Vercel production build from `main` (install uses `--no-frozen-lockfile`; project node **24.x**) |

## Cache + world fleet (2026-07-29)

| | |
|--|--|
| **Client** | `fleetCache.ts` — Settings clear, `?clearCache=1\|all`, boot SSOT/stamp epoch |
| **CDN bust** | `?v=<deployEpoch>` on model URLs via `withAssetCacheBust` |
| **Stamp** | `/assets/islands/world_deploy_stamp.json` (completeness + SI 1.8 m) |
| **Deploy** | `pnpm deploy:world-fleet` → bake → stamp → R2 → CDN HEAD |
| **Docs** | [WORLD_CACHE_AND_DEPLOY.md](./WORLD_CACHE_AND_DEPLOY.md) |

## How to re-verify after SPA ships

1. Network tab: JS hash ≠ `index-B2r_ZmJ_.js`
2. Bundle search: no decade `unitFix` / `log10(target/h)` path; has footprint / displayOnly logic
3. Play: humanoids ~2.4 blocks; palms ~9; chests ~1.4; no continent-sized block sheets
4. `GET /api/ssot` still `era=nexus`
5. `pnpm --filter @workspace/voxelcraft test` green

## Env (production)

See Railway vars (API) and Vercel env (`VITE_GRUDGE_ID_URL`, `ENABLE_EXPERIMENTAL_COREPACK`, Node 24). Secrets: only `DATABASE_URL` is secret (Postgres plugin).
