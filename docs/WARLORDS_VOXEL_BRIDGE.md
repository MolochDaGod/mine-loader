# Warlords ↔ Voxel (Mine-Loader) bridge

**Strengthen shared systems:** one account, one hero table, two play surfaces.

| Era | Play hosts | Character body |
|-----|------------|----------------|
| **Warlords** | [grudgewarlords.com](https://grudgewarlords.com) · [client.grudge-studio.com](https://client.grudge-studio.com) | grudge6 race kits · SI **1.8 m** human |
| **Voxel / Realms** | [mineloader.grudge-studio.com](https://mineloader.grudge-studio.com) | **box_hero / explorer** · **1 cube = 1 m** · same 1.8 m avatar |

Code: `characterEras.ts` · `fleetCharacters.ts` · `fleetEraBridge.ts` · `worldScale.ts` · `playHandoff.ts`

---

## 1. Shared law (do not fork)

```
Grudge ID (JWT)
    │
    ├─► Builder Postgres  /api/characters?era=warlords|voxel
    │         │
    │         ├─ Warlords client (grudgewarlords.com)
    │         └─ Mine-Loader lobby (mineloader)  ← reads warlords ∪ voxel
    │
    ├─► Account bag / wallet  /api/account · /api/wallet
    │
    └─► Worlds only on Mine-Loader Railway (1 replica)
              (Warlords islands/Colyseus stay on their servers)
```

| Concern | SSOT | Both eras |
|---------|------|-----------|
| Login | `id.grudge-studio.com` | Same |
| Heroes | Railway `grudge-api` characters | Same table, era tags |
| Create | Foundry `character.grudge-studio.com?era=` | warlords primary; voxel optional |
| Active id | `grudge.open.selectedCharacterId` + per-era map | Shared |
| Token keys | `sso_token` · `grudge_auth_token` · … | Shared |
| Human height | **1.8 m** | Warlords SI + Voxel `worldScale` |
| Cube grid | Voxel only | 1 m cubes — never rescale per map |

**Anti-patterns:** second character DB in Realms · bag on D1 · overwriting `saveData.warlords` from Realms · treating Puter as Warlords prod.

---

## 2. Roster fetch (Mine-Loader)

Order (first wins on id merge):

1. `GET /api/characters?era=warlords` — **Foundry flagship heroes**
2. `GET /api/characters?era=voxel` — voxel-native 4-slot (if any)
3. `GET /api/characters?era=nexus` — optional share
4. Unscoped `/api/characters` fallback
5. Local cache `grudge_realms_fleet_roster_v2` on 401/offline

`mergeEraRosters` · `fourSlotRoster` · `pickActiveCharacter` keep 4-slot UX aligned with Foundry.

---

## 3. Deep links

### Warlords → Voxel Realms

```
https://mineloader.grudge-studio.com/
  ?sso_token=…&characterId=…&baseId=explorer&era=voxel&mode=harvest|drc&open=1&from=warlords
  #/play?mode=harvest
```

Helper: `launchVoxelRealmsUrl({ character, mode: "drc" })`.

### Voxel → Warlords

```
https://grudgewarlords.com/
  ?sso_token=…&characterId=…&baseId=…&era=warlords&open=1&from=mine-loader
```

Helper: `launchWarlordsUrl({ character })` · Lobby **Open Warlords** button.

### Foundry

```
https://character.grudge-studio.com/foundry?era=warlords&mode=create
https://character.grudge-studio.com/foundry?era=voxel&mode=create
```

---

## 4. saveData namespaces

| Key | Owner | Written by |
|-----|--------|------------|
| `saveData.open` | Open Danger / loadout | gameopen |
| `saveData.realms` | Realms bag / voxel progress | mine-loader only |
| `saveData.warlords` | Professions / island progress | Warlords client only |

PATCH must **merge** and never replace the whole object without preserving other keys.

---

## 5. Scale consistency (gameplay)

| System | Yardstick |
|--------|-----------|
| Voxel cubes | 1 cube = 1 m (`VOXEL_SIZE_M`) |
| Explorer / box_hero | 1.8 m (`HUMANOID_TARGET_HEIGHT_M`) |
| Warlords heroes | SI 1.8 m average human (grudge-world-scale) |
| Dungeon cell | 6 cubes corridor — not a cube rescale |

Explorer avatars on Mine-Loader maps must stay walkable in 1 m corridors (door height ≥ 2 cubes, cellSize ≥ 2).

---

## 6. Open launcher

`open.grudge-studio.com` library cards:

- **Grudge Warlords** → `grudgewarlords.com` / client (fleet_satellite)
- **Mine-Loader Realms** → `mineloader.grudge-studio.com` with SSO + characterId

Both use the same handoff query vocabulary (`sso_token`, `characterId`, `baseId`, `era`, `mode`).

---

## 7. Verify

```bash
# Mine-Loader
node scripts/smoke-mineloader-prod.mjs
# Auth + characters (with token in browser):
#   Lobby shows Warlords-era heroes · Open Warlords link · harvest/DRC auto-play
```

Live: sign in once → select Foundry warlords hero → play Realms → Open Warlords with same `characterId`.
