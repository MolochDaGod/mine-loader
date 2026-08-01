# Playability · Chunks · Seeds · Three.js · Game Loop

**Date:** 2026-08-01  
**Scope:** Mine-Loader / Voxel Realms (`artifacts/voxelcraft` + Railway API)  
**Live:** https://mine.grudge-studio.com · https://mine-loader.vercel.app  
**Related:** [SEED_WORLD_CHUNKS.md](./SEED_WORLD_CHUNKS.md) · [THREE_RENDERING.md](./THREE_RENDERING.md) · [VOXEL_PLAY_BEST_PRACTICES.md](./VOXEL_PLAY_BEST_PRACTICES.md) · [WORLD_PRODUCTION.md](./WORLD_PRODUCTION.md) · fleet skill `threejs-production-best-practices`

This is an **engineering + design review** of chunks, instancing, seed deploys, map gen, world loop, and overall playability — with scores and a fix queue.

---

## Scorecard (0–5)

| Area | Score | Notes |
|------|------:|-------|
| **MC chunk math / seed stability** | **4.5** | `MC_CHUNK_SIZE=16`, `NOISE_REF=1024`, same seed window is deterministic; tests exist |
| **Chunk streaming (load/unload)** | **2.0** | Full window materialised once; tiles mesh in 64² but no infinite stream |
| **Three.js mesh / instance practice** | **3.5** | Instanced palms/rocks, debris pool, sRGB+ACES, dpr cap; shell LOD missing |
| **Seed deployment (Open ↔ Realms)** | **3.5** | Contract + rascals catalog; map_chunk scale SSOT documented; featured seeds curated |
| **Map generation uniqueness** | **3.5** | Fixed 2026-08: unique `sector_0N` shells + arena relief; some GLB MD5 twins remain on disk |
| **Game flow (lobby→play)** | **3.5** | 4-slot hero UI + flow strip; Setup overhead map good; weak mid-play objectives |
| **World game loop** | **3.0** | Harvest/craft/combat present; no clear day-cycle goals, weak “session win” |
| **AI / pathfind / combat** | **3.5** | foeBrains + dungeon A* + **new arena nav**; density/tuning uneven |
| **Overall playability** | **3.2** | Playable prototype → need loop clarity + stream + shell uniqueness |

---

## 1. Chunks (Minecraft-style)

### What works

```
seed (uint32)
  → per-column sampleTerrainColumn(x,z) with UV = x/NOISE_REF
  → generateMcChunk(cx,cz)  // 16×16
  → assembleWorldFromMcChunks(worldSize)
  → computeWorldOverview  // Setup 2D map === genWorld 3D
```

| Constant | Value | Role |
|----------|------:|------|
| `MC_CHUNK_SIZE` | 16 | Generation unit |
| `NOISE_REF` | 1024 | Frequency independent of window size |
| `CHUNK_SIZES[chunkIdx]` | 16…1024 | Loaded **window** only |
| Mesh `TILE` | 64 | Meshing batches (not MC chunks) |

**Law:** `chunkIdx` chooses **how much** of the infinite field is built. Terrain at absolute (x,z) for a seed is stable if the window grows.

### Gaps vs Minecraft / best practice

| Gap | Impact | Fix |
|-----|--------|-----|
| **No stream in/out** | 512–1024 windows are heavy; far tiles still meshed | Chunk ring around player: generate/mesh only |cx−r..cx+r| |
| **Meshing TILE ≠ MC chunk** | Harder to hot-reload a 16×16 | Align mesh tiles to 16 or 32 multiples of MC_CHUNK |
| **Arena maps ignore MC chunks** | Island/sector shells sit on `genArena` pad | OK for pads; label UI “arena shell” vs “seed overworld” |
| **No vertical chunk (sections)** | Tall builds costly | Optional Y-sections later |

### Node vs browser three.js

| Context | Practice |
|---------|----------|
| **Browser (play)** | `three` r185 client only; no Node `Canvas` in tick |
| **Node (bake)** | gltf-transform, process_world_fleet, rascals voxelize — **offline** |
| **Never** | Import `three` in Railway world sim for terrain (keep pure TS noise) |

---

## 2. Instancing & rendering (Three.js)

### Already good (`THREE_RENDERING.md`)

- `powerPreference: high-performance`, `pixelRatio ≤ 1.5`, ACES + sRGB  
- Meshopt + DRACO on GLTFLoader  
- **InstancedMesh** for palm/rock scatter; harvest debris pool  
- Skinned: `frustumCulled = false`  
- Shadow map 1024, tight play frustum  

### Gaps

| Gap | Fix |
|-----|-----|
| Island **shell** one big GLB, no LOD | Bake LOD0/1/2 shells or distance-hide fine detail |
| Instanced batches `frustumCulled = false` whole blob | Split batches by 64² cells or enable sphere bounds |
| Many unique NPC skinned meshes | Cap concurrent foes; pool Mixamo retargets |
| Arena + shell + props = overdraw | Occlusion / simpler shell for mobile |
| No KTX2 yet | When R2 ships BasisU, wire once on shared loader |

### Instance three.js (multiplayer)

| Layer | Authority |
|-------|-----------|
| Terrain seed | Shared seed + chunkIdx (all clients regenerate) |
| Authored scene | Host / Railway room flushes |
| Foes | Host authority (P2P) or server room |
| Characters | Each client loads own `setFleetPlayer` mesh; peers get transform + eq blob |

**Do not** stream full meshes peer-to-peer — only transforms + catalog keys.

---

## 3. Seed deployments

### Paths

| Product | Mechanism |
|---------|-----------|
| **Solo / lobby survival** | Fixed seeds in `mapTemplates` (`survival-classic` seed 42, …) |
| **Island prefabs** | `islandSeeds` + unique shells + scatter |
| **Open → Realms** | `seed-deployments.json`, `mode=seed-overworld`, chunkIdx |
| **Rascals** | 2048 seeds + expand API; **featured list curated** |
| **World fleet** | Shells on R2; stamp version for cache bust |

### Best practices (SSOT)

1. **1 block = 1 m**  
2. **map_chunk** assets: never prop height-fit (was crushing castles)  
3. **prop** assets: height-fit to catalog `targetHeight`  
4. Seed deploy rows: `seed`, `chunkIdx`, `deploymentId`, name, biome tags  
5. Promote from Open only via **export scene**, not a second server  

### Gaps

| Gap | Fix |
|-----|-----|
| Featured seeds vs 2048 rascals noise | Keep featured short; rest catalog-only |
| Arena shells still some MD5 twins on disk | Unique Documents sources + `process-world-fleet` MD5 gate |
| Weak “seed card → what you get” | HUD shows seed + shell + MC chunk count |

---

## 4. Map generation (two pipelines)

```
A) Survival / custom seed
   genWorld → MC chunks → caves/villages/enemies → mesh tiles

B) Lobby island / sector / event / boss
   genArena (walled pad + water + relief) + shell GLB + props/NPCs/harvest
```

| Pipeline | Strength | Weakness |
|----------|----------|----------|
| **A** | Real seed play, Setup map matches 3D | No streaming; big sizes lag |
| **B** | Fast load, content kits, pathfind demos | Felt identical when shells reused — **fixed** with `sector_0N` + relief |

**Playability rule:** Every lobby card must show **shell key + seed** and load a **distinct** identity (`mapIdentity.ts`).

---

## 5. World game loop & flow

### Intended loop

```
Login / guest
  → 4-slot hero (Builder characters or Explorer)
  → Lobby map (unique shell / survival seed)
  → [Setup optional: content gates]
  → Play
       → explore / harvest / craft / fight
       → day cycle + hunger
       → portal / boss / share world
  → Lobby or continue
```

### What works

- Hash routes: `#/lobby`, `#/characters`, `#/setup`, `#/play`, `#/defs`  
- Kits: survival starter / island harvest  
- Combat + harvest radial (Hold Q)  
- Co-op + shared worlds (API 1 replica)  
- `pushPlayCharacter` before enterPlay  

### Gaps (playability)

| Gap | Why it hurts | Fix |
|-----|--------------|-----|
| No session objective | “What do I do?” | First 5 min quest: “Mine 8 stone · Craft table · Survive night” |
| Arena islands feel like pads | Less “world” | Sail channel + second island for home maps only (pirate already) |
| Enemy density random | Some maps empty | min hostiles by archetype (started) |
| Profession XP client-only | No progression SSOT | Railway progress flush |
| Codex separate from loop | Easy to ignore | First craft opens Codex once |
| Death / respawn soft | Low stakes | Clear death screen + kit loss toggle |

---

## 6. Recommended architecture (target)

### Chunk stream (next major)

```
Player cell (cx,cz)
  load MC chunks in radius R=3–5
  mesh dirty chunks (16 or 32 tile)
  unload beyond R+1 (dispose geometry)
  keep seed noise pure/async worker optional
```

### Seed deploy registry

```json
{
  "id": "grudge-plains",
  "seed": 42,
  "chunkIdx": 5,
  "mode": "seed-overworld",
  "tags": ["plains", "starter"],
  "featured": true
}
```

Open + Lobby both read the same file / ObjectStore path.

### Play loop (session)

1. **Boot** — SSO + 4-slot + bootstrap  
2. **Choose** — map identity shown  
3. **Play 10m goals** — harvest / craft / kill  
4. **Night spike** — more foes, light need  
5. **Exit** — save flush, return lobby  

---

## 7. Immediate backlog (priority)

### P0 (shipped)

- [x] Unique sector shells in lobby templates  
- [x] Arena micro-relief + open nav grid  
- [x] 4-slot lobby hero cards + game flow strip  
- [x] Production redeploy (Vercel Ready + Railway)  
- [x] **Player-facing seed / MC-chunk HUD** in Play  
- [x] **Session quest chain** (auto-accept + progress on harvest/mine/kill)  
- [x] **Death overlay** with countdown + kit messaging  
- [x] **Mesh tile stream** — critical near tiles before READY, rest after  

### P1 (playability)

1. ~~Starter quest chain~~  
2. Min 1–2 hostiles on every non-lobby island (partial via mapIdentity)  
3. ~~Death / respawn UX~~  
4. Cap concurrent skinned foes (perf)  
5. Night TOD → survive_dusk progress  

### P2 (chunks / three)

1. ~~Mesh prioritisation / critical ring~~ (foundation)  
2. Full column unload/reload stream (later)  
3. Shell LOD or impostors at distance  
4. Align mesh TILE to MC multiples  
5. KTX2 when CDN ready  

### P3 (deploy)

1. MD5-hard-fail in CI for island GLBs  
2. Seed registry JSON on ObjectStore `/api/v1`  
3. Playwright smoke: lobby → sector 2 vs 8 → different shell prop  

---

## 8. Verify commands

```bash
# Chunk determinism
pnpm --filter @workspace/voxelcraft exec vitest run src/lib/chunkWorld/mcChunk.test.ts

# Content / avatars
pnpm --filter @workspace/voxelcraft exec vitest run src/lib/playerAvatarResolve.test.ts

# Live
curl -s https://mine-loader-api-production.up.railway.app/api/healthz
curl -s "https://mine-loader-api-production.up.railway.app/api/blocks?limit=1"
# Browser: mine.grudge-studio.com/#/lobby  hard refresh + clearCache
```

---

## 9. Bottom line

| Question | Answer |
|----------|--------|
| Are chunks correct? | **Yes** for seed stability; **not** streamed yet |
| Three.js best practices? | **Mostly** (instance scatter, color, loaders); need LOD + stream |
| Seed deploys? | **Contract solid**; featured list + scale SSOT critical |
| Map gen? | Dual pipeline OK; uniqueness **improved** |
| Game loop? | **Playable** but needs session goals for “done right” feel |
| Overall playability? | **3.2/5** → 4.5 after P1 quests + stream + unique shells on CDN |

**Primary playability lever now:** clear mid-session goals + keep every map’s shell/seed identity visible.  
**Primary tech lever:** chunk streaming for large seed windows.
