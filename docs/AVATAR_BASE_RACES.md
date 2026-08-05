# Avatar base races (Explorer) — SSOT

**Folder (author + SPA):**

| Tree | Path |
|------|------|
| Monorepo public | `public/assets/models/avatarbaseraces/` |
| Vite SPA public | `artifacts/voxelcraft/public/assets/models/avatarbaseraces/` |

**Contents**

| File | Role |
|------|------|
| `voxel-race-defaults.json` | 6 Avatar Edit races: config, look, AV1 `code`, heightM, skinTone |
| `{race}-portrait.png` | UI portraits (human, barbarian, orc, undead, dwarf, elf) |

**Live URL**

```
https://mine.grudge-studio.com/assets/models/avatarbaseraces/{race}-portrait.png
https://mine.grudge-studio.com/assets/models/avatarbaseraces/voxel-race-defaults.json
```

---

## Product law

| | Voxel / Realms (this pack) | Warlords |
|--|----------------------------|----------|
| **Roster** | `GET /api/characters?era=voxel` | `era=warlords` |
| **Body mesh** | `box_hero` Explorer (+ optional TVS skin) | grudge6 race GLB |
| **Race assist** | avatarbaseraces look + portrait + tint | atlases / mesh_ids |
| **Play host** | mineloader / mine.grudge-studio.com | grudgewarlords / client |

Do **not** resolve paper race names (`human`, `orc`, …) to grudge6 kits on Mine-Loader maps.

---

## Code connections

| Module | Role |
|--------|------|
| `voxelRaceCatalog.ts` | Load defaults JSON, portrait URLs, tint/height |
| `playerAvatarResolve.ts` | Plan: pipeline box_hero \| voxel_tvs · never grudge6 player |
| `fleetCharacters.ts` | era=voxel roster only |
| Open `mineLoaderConfig.ts` | handoff `era=voxel` + `baseId=explorer` + optional `raceId` |
| Open `characterPortrait.ts` | voxel portraits → mine avatarbaseraces edge |
| Open `RealmsSurface` | no warlords characterId into iframe |

**Avatar editor (create/edit explorers):** Open `/?door=avatar&era=voxel` (see `AVATAR_EDITOR_URL`).

---

## Assist flow

```
Open Avatar Edit / Foundry era=voxel
    → Railway character (config.race, look, avatarId)
    → Mine-Loader Characters / play
         resolvePlayerAvatar()
           → race defaults from avatarbaseraces
           → mesh box_hero (clips)
           → portrait / tint / height for HUD
```

Guest / empty roster → `guest_explorer` + human portrait assist.
