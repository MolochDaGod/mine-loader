# Multi-era character sharing (fleet outline)

**Problem fixed:** `GET /api/characters?era=warlords` → **401** means missing/expired JWT, not a wrong era. Empty roster without sign-in is expected. This doc is the **larger product model** for sharing (or isolating) characters across Grudge titles.

---

## 1. Cosmology (one account, many systems)

```
                    ┌─────────────────────────┐
                    │   Grudge ID (human)     │
                    │   one account / JWT     │
                    └───────────┬─────────────┘
                                │
          ┌─────────────────────┼─────────────────────┐
          │                     │                     │
          ▼                     ▼                     ▼
   SHARED FLEET            SHARED FLEET         INDEPENDENT
   Builder Postgres        Builder Postgres     Game-owned DB
   gameEra = warlords      gameEra = voxel…     (Flare heroes…)
   · nexus · armada · game
          │                     │                     │
          └──────── 4 slots ────┘                     │
                    per era                           │
                                                    4 slots
                                                 (own scene)
```

| System | Storage | Shares with Warlords? | 4-slot scene |
|--------|---------|----------------------|--------------|
| **warlords** | Builder `/api/characters?era=warlords` | Self (primary) | Foundry `/` + `?era=warlords` |
| **voxel** (Mine-Loader) | Builder `era=voxel` only | **No** — separate play roster | In-app + Foundry `era=voxel` |
| **nexus** | Builder `era=nexus` | Optional share warlords | Foundry `?era=nexus` |
| **armada** | Builder `era=armada` | Optional | Foundry `?era=armada` |
| **game** | Builder `era=game` | Optional | Foundry `?era=game` |
| **flare** (example) | **Independent API** | **No** | Flare's own 4-slot UI |
| **independent** | Template | **No** | Game implements scene |

**Rule:** Independent titles use Grudge ID only for **login**. Their heroes never appear in `/api/characters?era=*`.

---

## 2. 4-slot scene (every era)

```
┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│  Slot 0  │ │  Slot 1  │ │  Slot 2  │ │  Slot 3  │
│  empty / │ │  hero    │ │  hero    │ │  empty   │
│  Create  │ │  Select  │ │  Enter   │ │  Create  │
└──────────┘ └──────────┘ └──────────┘ └──────────┘
     │              │
     ▼              ▼
  Foundry create   enter play with characterId
  ?era=<era>       + returnTo app play URL
```

| Action | Shared fleet | Independent (Flare) |
|--------|--------------|---------------------|
| Empty slot | → Foundry create `?era=` | → Game create UI |
| Select | `setSelectedCharacterId` + per-era map | Game local active id |
| Enter play | App play host + `characterId` | Game world entry |
| Delete | `DELETE /api/characters/:id` | Game API |

**Slot index:** Prefer server `slotIndex` 0–3; else fill order. Max **4** heroes per era on Foundry product rules.

---

## 3. Namespaced progress (no clobber)

| Key on `character.saveData` | Owner |
|----------------------------|--------|
| `open` | Open / Danger Room loadout |
| `realms` / `voxel` | Mine-Loader bag / Realms |
| `warlords` professions | Warlords progress API |
| `nexus` / `armada` | Era-specific blobs |

**Never** overwrite another era's namespace on PATCH.

Account bag / GBUX stays on **`/api/account/*`** (account scope), not character.

---

## 4. Auth + 401 playbook

```
Browser  Authorization: Bearer <session JWT>
   → same-origin /api/characters?era=warlords
   → Vercel rewrite → grudge-api-production
```

| Status | Meaning | Client action |
|--------|---------|----------------|
| **401 / 403** | No/expired token | Prompt re-login; use **roster cache**; guest Explorer for play |
| **200 []** | Logged in, zero heroes | Link Foundry create |
| **200 […]** | Roster | Fill 4-slot scene |
| Network fail | Offline | Cache + Explorer |

Mine-Loader **play** roster:

1. `era=voxel` only  
2. unscoped fallback still filters out `gameEra=warlords`  
3. local cache `grudge_realms_fleet_roster_v2` (voxel-only)

Code: `fleetCharacters.ts` · `characterEras.ts` · `grudgeAuth.fleetApiFetch`.

**Warlords heroes never become Realms map avatars.**

---

## 5. App integration matrix

| App | System id | Fetch eras for play | Create |
|-----|-----------|---------------------|--------|
| grudgewarlords.com / client.* | warlords | warlords | Foundry warlords |
| mine-loader (Realms) | **voxel** | **voxel only** | Foundry voxel |
| open.grudge-studio.com | hub | per destination era | Foundry matching era |
| Flare / custom | independent | **own API only** | Own create |

### Account bridge (not cross-play)

See **[WARLORDS_VOXEL_BRIDGE.md](./WARLORDS_VOXEL_BRIDGE.md)**:

- Same JWT / account bag / wallet  
- Separate playable rosters per era  
- Deep links open the **other game**, they do not merge heroes onto maps

---

## 6. Wiring a new shared-era game

```
[ ] Pick FleetEraId or independent
[ ] If fleet: Foundry createUrl ?era=
[ ] 4-slot scene (Foundry hub and/or in-app)
[ ] GET /api/characters?era= with Bearer
[ ] Per-era selected id: grudge.selectedCharacterByEra
[ ] saveData.<appNs> for progress
[ ] Vercel rewrite /api/characters → Builder Railway
[ ] CORS + SSO allowlist for origin
[ ] Never invent a second character Postgres for fleet eras
```

Independent game checklist:

```
[ ] Own character CRUD
[ ] Optional: Grudge ID SSO for account linking only
[ ] Own 4-slot UI (same UX outline, different API)
[ ] Do not call /api/characters?era=flare
```

---

## 7. Code SSOT (this repo)

| File | Role |
|------|------|
| `lib/characterEras.ts` | Era policies, 4-slot outline, per-era selection |
| `lib/fleetCharacters.ts` | Multi-era fetch, merge, cache, 401 soft-fail |
| `lib/grudgeAuth.ts` | JWT + `fleetApiFetch` |
| `pages/Characters.tsx` | In-app 4-slot UI |
| `vercel.json` | `/api/characters*` → Builder |

---

## 8. Smoke

```bash
# Expect 401 without token (proves rewrite → Builder, not Realms 404)
curl -s -o NUL -w "%{http_code}\n" https://mineloader.grudge-studio.com/api/characters?era=voxel

# With session (browser DevTools → copy Authorization)
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://mineloader.grudge-studio.com/api/characters?era=voxel"
```

Manual: Sign in → `#/characters` shows up to 4 **voxel UUID** heroes (or Foundry CTA `era=voxel`) → select → `#/play` third-person **Mixamo explorer** (`grudge_explorer`). Warlords heroes never appear as the play body.
