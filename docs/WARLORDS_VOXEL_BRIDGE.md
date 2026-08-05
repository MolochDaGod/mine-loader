# Warlords ↔ Voxel — account bridge (NOT the same playable heroes)

**Corrected product law**

| | Warlords era | Voxel / Realms era |
|--|--------------|-------------------|
| **Play host** | **grudgewarlords.com** = **full MMO SPA** (GrudgeBuilder) · client.* legacy | mineloader.grudge-studio.com |
| **What that host is** | Entire Warlords game: WCS craft, islands, 9 sectors, water/boats/deck, monsters/bosses, weapon skills, professions, home/conquerable islands, tutorial, auto-harvest, claim flags, main panel, lore via info.* | Voxel maps / Realms only |
| **Characters** | `era=warlords` Foundry heroes (grudge6) | `era=voxel` Realms heroes (explorer / box_hero) |
| **Play on each other’s maps?** | **No** | **No** |
| **Shared** | Grudge ID login, account bag/wallet, same Railway API | Same |

Warlords-era characters are **not** “the same hero as an explorer on Mine-Loader.”  
They are a **different era roster**. Same account, different game, different playable body.

Full Warlords product inventory: GrudgeBuilder `docs/WARLORDS_MMO_PRODUCT.md`.

---

## 1. What is shared

```
Grudge ID (one human / JWT)
    │
    ├─ Account bag / GBUX / wallet / cNFT list   ← account scope
    │
    ├─ Characters era=warlords  → play ONLY on Warlords hosts
    │
    └─ Characters era=voxel     → play ONLY on Mine-Loader maps
```

| Shared | Not shared |
|--------|------------|
| Login (`id.grudge-studio.com`) | Playable roster between eras |
| Railway character **API** | Warlords hero walking voxel maps |
| Account inventory / wallet | Island world vs block world |
| Foundry create UI pattern (4 slots per era) | Mesh (grudge6 vs explorer) |

---

## 2. What each game loads for play

### Warlords
- `GET /api/characters?era=warlords`
- Body: grudge6 race kits, SI 1.8 m
- Worlds: home island, sectors, Colyseus, etc.

### Mine-Loader Realms
- `GET /api/characters?era=voxel` only (see `APP_ROSTER_FETCH_ERAS`)
- Body: explorer / box_hero, 1 cube = 1 m
- Worlds: blocks, lobby rooms, self-hosted maps
- Guest / empty roster → guest explorer (map play), not a Warlords import

---

## 3. Deep links that are valid

| From → To | Meaning |
|-----------|---------|
| Open → Warlords | Launch Warlords **with warlords characterId** |
| Open → Mine-Loader | Launch Realms **with voxel characterId** (or guest) |
| Lobby “Open Warlords” | Leave Realms and open the **Warlords game** (account still signed in) — not “take this Realms body into Warlords maps” as a merge |

Invalid product story (do not document or implement):

- “Use my Warlords Foundry hero as the avatar on a Mine-Loader dungeon map.”

---

## 4. saveData namespaces

| Key | Owner |
|-----|--------|
| `saveData.warlords` | Warlords client only |
| `saveData.realms` / `voxel` | Mine-Loader only |
| `saveData.open` | Open / Danger only |

---

## 5. Code pointers

| File | Role |
|------|------|
| `characterEras.ts` | `shareFrom: ["voxel"]` only for Realms; warlords playHosts are Warlords only |
| `fleetCharacters.ts` | Fetches **voxel** era; filters out warlords rows |
| `fleetEraBridge.ts` | Account handoff / open other game — not cross-play avatars |
| `worldScale.ts` | Voxel cube + explorer height SSOT |
| `voxelRaceCatalog.ts` | **avatarbaseraces** defaults + portraits (Avatar Explorer) |
| `playerAvatarResolve.ts` | box_hero / TVS only — **never** grudge6 player body |
| `docs/AVATAR_BASE_RACES.md` | Pack layout + Open connections |

---

## 6. One sentence

**Same Grudge account signs into both games; Warlords-era characters only play Warlords; Voxel-era characters only play Mine-Loader maps.**
