# World cache clearing + complete scaled world deploy

**Fleet SSOT:** Mine-Loader (this repo)  
**Live SPA:** https://mine-loader.vercel.app · edge https://mine.grudge-studio.com  
**API SSOT:** `GET /api/ssot` → `version.worldFleet`, `cache`, `worlds`

---

## Problem this solves

| Failure | Cause | Fix |
|---------|--------|-----|
| Old island shells after R2 upload | Browser / CDN long-cache on same-path GLBs | Short TTL on `/assets/islands/*` + client `?v=` epoch |
| SPA looks “stuck” on old scale | Stale model template cache / old JS | HTML `max-age=0` + **Clear asset cache** / `?clearCache=1` |
| Partial fleet in prod | Bake skipped shells | Completeness stamp (`world_deploy_stamp.json`) gates deploy |
| 100× giant props | Old `unitFix` path | `computePlacementScale` + SI stamp (`humanHeightM: 1.8`) |

---

## Cache layers

```
Browser HTML          → revalidate (always pick new hashed JS)
Hashed /assets/*.js   → immutable long cache
World shells GLB      → max-age=300 (SPA) + ?v=deployEpoch on loaders
CDN R2 GLB            → same-path overwrite; client epoch busts
THREE.Cache           → clearFleetCaches()
modelLibrary templates→ clearModelTemplateCache()
localStorage roster   → soft cache (Settings / clearCache)
localStorage saves    → device-only (clear all local)
```

### Client controls

| Action | How |
|--------|-----|
| Clear runtime + roster | Settings → **Clear asset cache**, or `?clearCache=1` |
| Clear + wipe solo saves | Settings → **Clear all local**, or `?clearCache=all` |
| Pull stamp / SSOT epoch | Settings → **Resync world stamp** (also runs on boot) |
| Auto on boot | `bootstrapFleetCache()` compares SSOT `worldFleet` + stamp |

Storage key: `grudge_fleet_deploy_epoch`

### Sibling games (Open, VoxGrudge, …)

1. `GET https://mine-loader-api-production.up.railway.app/api/ssot`  
2. Read `version.worldFleet` (and `version.assetCatalog`)  
3. If device epoch differs → clear Three/model caches, set epoch, append `?v=<epoch>` to CDN model URLs  
4. Optional: fetch `https://assets.grudge-studio.com/models/islands/world-fleet/world_deploy_stamp.json`

---

## Deploy complete scaled worlds

```bash
# Full pipeline: bake → stamp (strict) → R2 upload → CDN HEAD
pnpm deploy:world-fleet

# Already baked
pnpm deploy:world-fleet:skip-bake

# Stamp only (no upload)
node scripts/deploy-world-fleet.mjs --skip-bake --skip-upload

# Live verify
pnpm verify:world-fleet:live
```

### Completeness gate

Required shells (see `write_world_deploy_stamp.mjs`):

- **Home:** pirate test, tropical practice, raft, dock boat, upgraded raft  
- **Sectors:** 1–9  
- **Lobby:** hub + docks  
- **Events / instances:** beach, sky fort, tropical reward, salvage, dungeon, raft encounter  

Scale contract on stamp:

```json
"scale": { "unit": "m", "humanHeightM": 1.8, "placement": "computePlacementScale" }
```

### After upload

1. Set Railway env **`WORLD_FLEET_VERSION=<stamp.version>`** (API SSOT) and redeploy API if needed.  
2. Redeploy Vercel SPA so `/assets/islands/world_deploy_stamp.json` ships.  
3. Optional: `pnpm deploy:edge` so `mine.grudge-studio.com` applies edge cache policy.  
4. Hard-refresh clients once; thereafter epoch auto-sync clears templates.

---

## HTTP headers (Vercel + CF edge)

| Path | Cache-Control |
|------|----------------|
| `/`, `/index.html` | `max-age=0, must-revalidate` |
| `/assets/islands/*` | `max-age=300, stale-while-revalidate=86400` |
| `/assets/*.glb` | `max-age=3600, stale-while-revalidate=86400` |
| `/assets/*.json` | `max-age=120, stale-while-revalidate=3600` |
| other `/assets/*` (hashed) | `max-age=31536000, immutable` |

---

## Code map

| Piece | Path |
|-------|------|
| Client cache API | `artifacts/voxelcraft/src/lib/fleetCache.ts` |
| Model bust + clear | `artifacts/voxelcraft/src/lib/modelLibrary.ts` |
| Settings UI | `artifacts/voxelcraft/src/components/SettingsOverlay.tsx` |
| Boot sync | `artifacts/voxelcraft/src/main.tsx` |
| SSOT contracts | `artifacts/api-server/src/routes/ssot.ts` |
| Stamp writer | `artifacts/voxelcraft/scripts/write_world_deploy_stamp.mjs` |
| Deploy orchestrator | `scripts/deploy-world-fleet.mjs` |
| Verify | `scripts/verify-world-fleet.mjs` |
| Vercel headers | `vercel.json` |
| Edge cache policy | `infra/cloudflare/mine/src/index.js` |

---

## Anti-patterns

- Long-cache identical island paths without epoch or purge  
- Shipping incomplete sector set as “production ocean”  
- Fitting island shells to hero height  
- Dual world authority (Open + Realms both authoritative for same room)  
