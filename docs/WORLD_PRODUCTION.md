# Mine-Loader — world production & Open integration

**GitHub SSOT:** https://github.com/MolochDaGod/mine-loader  
**Fleet deploy:** [FLEET_DEPLOY.md](./FLEET_DEPLOY.md)  
**Open hub:** https://open.grudge-studio.com  
**Open ↔ Realms contract:** gameopen `docs/MINE_LOADER_SSOT.md` + `lib/voxel-canonical`

---

## Role in the fleet

Mine-Loader is the **authoritative voxel world stack**:

| Piece | Path |
|-------|------|
| Client SPA | `artifacts/voxelcraft` |
| World + REST + WS | `artifacts/api-server` (**1 replica**) |
| Block catalog / DB | `lib/db` + Postgres |
| Wire protocol | `lib/world-protocol` |
| Edge | `infra/cloudflare/mine` |
| Package release | `scripts/package-local-release.mjs` |

Open (`gameopen`) owns **combat labs** (Danger Room, T0 skills) and a **map editor** that **exports** into this format. Promote editor features and world APIs **here**, not as a second server inside gameopen.

---

## Constants & scripts to keep organized

| Kind | Location |
|------|----------|
| Fleet deploy | `docs/FLEET_DEPLOY.md`, `vercel.json`, `railway.toml`, `Dockerfile.api` |
| Build client | `scripts/vercel-build.mjs` |
| Local zip | `scripts/package-local-release.mjs` |
| World messages | `lib/world-protocol/src/index.ts` (`MAIN_WORLD_ID`, peer transform, actions) |
| Block seed | API boot self-seed + `pnpm --filter @workspace/db run push-force` |

---

## Database

| Store | Use |
|-------|-----|
| Railway **Postgres** | Worlds, catalog tables, durable flush |
| **Not** ObjectStore D1 | Character state (Builder Postgres via Open/Realms SSO) |

Single-replica rule: in-memory world authority + periodic flush. Multi-replica splits the world.

---

## Deploy worlds → lobby

1. Ensure API healthy: `GET /api/healthz`, `GET /api/blocks?limit=1`.  
2. Client opens `#/lobby` or `#/play` with SSO from Open.  
3. Handoff query: `sso_token`, `characterId`, `open=1`, `from=gameopen`.  
4. Peer `eq` equipment blob is optional visual only (bounded server-side).

### Complete scaled shells (world fleet)

1. `pnpm deploy:world-fleet` — bake, completeness stamp, R2, CDN check.  
2. Set Railway `WORLD_FLEET_VERSION` to stamp version; redeploy SPA.  
3. Clients auto-sync epoch from `/api/ssot` + `world_deploy_stamp.json` and bust mesh caches.  
4. Manual: Settings → **Clear asset cache**, or `?clearCache=1`.  

Details: [WORLD_CACHE_AND_DEPLOY.md](./WORLD_CACHE_AND_DEPLOY.md).

---

## Interchange from Open `/voxel`

Open maps (v2 + deployables) convert via `@workspace/voxel-canonical` to Realms `scene`:

- `blockEdits[].type` = canonical id (`stone`, `cat:alloy-frame`, …)  
- `spawn` from player-start deployable  
- `colliders` / `props` / `npcs` as scene allows  

Premade Danger Room templates in Open are **authoring seeds** — playtest combat locally, then export to Realms for shared lobby.

---

## PvP & Danger Room

| Activity | Where |
|----------|--------|
| Sparring, T0 weapons, parry/block labs | **Open** `/danger` (or map playtest) |
| Persistent shared world PvP / parties | **Mine-Loader** lobby/play |
| Combat timing SSOT | gameopen `epicfight` + `t0WeaponSkills` |

Do not reimplement full epicfight inside mine-loader unless promoting a shared package; call Open for labs, Realms for world.

---

## Physics / colliders (when adding client systems)

Align with Open production constants (`productionRuntime.ts` mirror):

- Fixed **60 Hz** sim steps  
- Static trimesh bake **after** world matrix final  
- Player capsule ~2 m tall  
- Server remains authority for block edits and peer positions  

---

## Anti-patterns

- Replit production  
- Multi-replica API  
- Free-color maps without type ids  
- Dual world authority (Open + Realms both authoritative for same room)  
