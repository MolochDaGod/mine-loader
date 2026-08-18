# Production systems + compression (Mine-Loader)

**Rule:** Use **fleet tools only**. No parallel sky/AI/compress stacks. Offline bake → CDN → runtime decode.

---

## 1. Compression (production law)

| Stage | Tool | Setting |
|-------|------|---------|
| FBX → raw | ObjectStore `npm run convert -- fbx2gltf … --no-meshopt` | intermediate |
| Production GLB | `glb2glb --height N --texture-size N` | **meshopt ON**, WebP |
| Onboard attached | `pnpm run optimize-models` | meshopt medium + webp |
| Bandits | `pnpm run bake-bandits` | convert SI 1.8 |
| Decode Meshopt | `renderPipeline` MeshoptDecoder | always |
| Decode Draco | `public/draco/gltf/` via `pnpm run vendor-draco` | **self-hosted only** |
| Encode Draco | **off** by default | only foreign packs |

See `docs/ASSET_LOAD_COMPRESS_SSOT.md`.

---

## 1b. Recipes (account book + server ban)

| Layer | Store | API |
|-------|--------|-----|
| Definitions | `gridCraft.ts` + ObjectStore master-recipes | not ownership |
| Learned / hidden | **Account** Railway `account_learned_recipes` | `GET/POST /api/account/recipes` |
| Profession XP | Character | `/api/characters/:id/progress` |
| Server ban | World `scene.rules.bannedRecipeIds` | `GET/POST /api/lobby/worlds/:id/rules` |
| FE→BE check | Mine-Loader API | `POST /api/play/craft-check` |

UI: known / `???` / banned-here. Same Grudge account sees the book on every server unless that world bans the id.

```
pnpm exec vitest run src/lib/recipeBookLaw.test.ts src/lib/gridCraft.test.ts --pool=threads
node scripts/smoke-mineloader-prod.mjs
```

---

## 2. Game systems (production SSOT — extend, don’t replace)

| System | Module | Production use |
|--------|--------|----------------|
| Asset catalog | `@workspace/asset-catalog` | keys + `cdnKey` + structure |
| Load / cache | `modelLibrary` + `renderPipeline` | CDN first, local fallback |
| Preload | `productionAssets` | chars, weapons, market, **bandits default ON** |
| Structure pad/door | `sitePrep` | buildings with interior/exterior |
| Building discovery | `buildingInteriorCatalog` | AI find enterable shells |
| Pathfind / aggro data | `buildingNavBake` | market/vendor zones |
| Market / vendors | `marketPrefab` | map `market-plaza` |
| Bandit PVE | `banditCamp` + `foeBrains` | map `bandit-camp` |
| Lore sky | `loreSky` + `setLoreSkyProfile` | canvas TOD palettes |
| Combat AI | `foeBrains` + `stepFoeToward` | no second AI stack |
| Physics | Rapier (`WorldPhysics`) | one physics world |

---

## 3. Order of operations (production ship)

```text
A. CONTENT
   bake-bandits | optimize-models | bake_tvs (if needed)
   ObjectStore convert for new packs

B. VERIFY LOCAL
   pnpm run production-prepare     # vendor-draco + production-gate
   pnpm run audit-assets
   pnpm run verify-map-fleet

C. CDN
   pnpm run upload-pve-content     # market + bandits → R2 models/mineloader/**
   pnpm run upload-world-fleet     # islands if changed
   pnpm run production-gate:live   # HEAD CDN

D. BUILD / DEPLOY
   pnpm run build:web              # vendor-draco + gate + vite (vercel-build.mjs)
   # Vercel: auto via build:web
   # Env: VITE_CDN_BASE=https://assets.grudge-studio.com

E. SMOKE
   Lobby → Market Plaza (lore sky market_plaza, vendors)
   Lobby → Bandit Camp (lore sky bandit_camp, foe brains)
   Network tab: GLB from assets.grudge-studio.com when cdnKey set
   No gstatic.com/draco requests
```

---

## 4. Fleet tool commands (cheat sheet)

| Intent | Command |
|--------|---------|
| Self-host Draco | `pnpm --filter @workspace/voxelcraft vendor-draco` |
| Production gate | `pnpm run production:gate` |
| Gate + CDN HEAD | `pnpm run production:gate:live` |
| Bake bandits | `pnpm --filter @workspace/voxelcraft bake-bandits` |
| Meshopt onboard | `pnpm --filter @workspace/voxelcraft optimize-models` |
| Upload PVE | `pnpm run upload:pve` |
| Audit files | `pnpm --filter @workspace/voxelcraft audit-assets` |
| Map templates | `pnpm --filter @workspace/voxelcraft verify-map-fleet` |
| SI convert | `cd ObjectStore && npm run convert -- glb2glb in.glb -o out.glb --height 1.8` |
| Web deploy build | `pnpm run build:web` |

---

## 5. Runtime production path

```text
getGltfLoader()  → Meshopt + self Draco
preloadProductionAssets()  → box_hero, weapons, market shells, bandits
getTemplate(def)  → cdnKey → assets.grudge-studio.com → local /assets
map WorldFile.loreSky  → setLoreSkyProfile
map NPCs  → spawnAuthored / foeBrains / vendor idle
```

---

## 6. Hard bans (production)

- ❌ Draco encode as fleet default  
- ❌ Google gstatic Draco in production  
- ❌ Second physics / second foe AI / second sky package  
- ❌ Raw FBX as production browser path  
- ❌ localStorage-only production characters (Railway SSOT)  
- ❌ Inventing parallel `*2` compress or camp systems  

---

## 7. Related docs

- `docs/ASSET_LOAD_COMPRESS_SSOT.md`  
- `docs/LORE_SKY_SSOT.md`  
- `docs/MARKET_VENDOR_PREFABS.md`  
- `docs/BANDIT_CAMP_PVE.md`  
- `artifacts/api-server/PUBLIC_ASSETS.md`  
