# Production delivery — Mine-Loader / Voxel Realms

## Stack (do not change without fleet review)

| Layer | Platform | Project |
|-------|----------|---------|
| SPA | **Vercel** | `mine-loader` → https://mine-loader.vercel.app |
| API + world WS | **Railway** | `mine-loader-api-production` |
| Assets CDN | **R2** | https://assets.grudge-studio.com |
| Identity | Grudge ID | https://id.grudge-studio.com |
| Characters | Builder API | grudge-api-production Railway |

## Deploy commands

```bash
# SPA (auto on push main → Vercel)
git push origin main

# API (auto on push main → Railway Dockerfile.api)
# After first schema: railway run pnpm --filter @workspace/db run push-force

# Edge CF Worker (optional)
pnpm run deploy:edge
```

## Build-time SPA env (Vercel)

Set in Project Settings or rely on `scripts/vercel-build.mjs` defaults:

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_CDN_BASE` | `https://assets.grudge-studio.com` | grudge6 / races / shells |
| `VITE_GRUDGE_ID_URL` | `https://id.grudge-studio.com` | SSO |
| `VITE_GRUDGE_API_BASE` | Builder Railway | `/api/characters` origin (also via rewrites) |
| `BASE_PATH` | `/` | SPA base |

Local assets under `artifacts/voxelcraft/public/assets/` ship with the SPA (box_hero, TVS, structures, UI). CDN is fallback for catalog `cdnKey` models.

## Quality gates before READY

1. Preload production assets (explorer, races, weapons, buildings)
2. Mesh center terrain tile
3. `populateModels` (NPCs, foes, props)
4. `applyScene` (buildings, authored nodes)
5. Then `onReady` → loader dismisses

Play combat layer (async):

1. Fleet/guest avatar (identity-preserving Explorer combat body if no clips)
2. Patrol foes + authored foes with **animated** Mixamo combat bodies
3. Ally crew
4. Default held weapon from `weaponStyle`

## Asset ownership

| Content | Source of truth |
|---------|-----------------|
| box_hero Explorer | SPA `/assets/characters/box_hero.glb` |
| grudge6 races | CDN `models/grudge6/*.glb` |
| TVS voxel packs | SPA `/assets/tvs/` |
| Buildings / kit | SPA `/assets/structures`, `/assets/kit` + CDN keys |
| UI (Craftpix, MMO) | SPA `/assets/ui/` |
| Block codex | API `/api/blocks` + local catalog |

## UI deploy practices

- Prefer same-origin `/api/*` rewrites (cookies, CORS)
- Hash router (`#/play`) for deep links under any base path
- Loading copy via `refineLoadMessage` — never blank spinner
- Equipment paper-doll in inventory; combat skills on PlayModeHud
- Soft-fail roster cache when Builder is flaky

## Checklist for a content PR

- [ ] Model in catalog with `targetHeight` (SI ~1.8–2.4 m human)
- [ ] Local file under `public/assets/` **or** valid `cdnKey` on R2
- [ ] Characters have clips **or** accept Explorer combat body + race tint
- [ ] Enemy/boss nodes animate (authored path promotes to box_hero combat)
- [ ] Vercel build green; smoke `/#/play` third-person body + load complete
