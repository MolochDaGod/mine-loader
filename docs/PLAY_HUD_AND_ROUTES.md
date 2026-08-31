# Mine-Loader play HUD, routes, API, packages

**Live:** https://mineloader.grudge-studio.com/  
**App:** `artifacts/voxelcraft` (hash router) · **API:** Railway `@workspace/api-server` · **Auth:** Grudge ID

World gold for terraform / blocks / play HUD density: **GRUDOX Studio** `https://grudox.grudge-studio.com/studio/` (`@workspace/voxel-engine`). Mine-Loader does not invent a second planet or a second Codex of 250 unused slices.

---

## Routes (hash)

| Path | Role |
|------|------|
| `/#/` | Login / Grudge ID handoff |
| `/#/lobby` | Maps, seeds, co-op join codes |
| `/#/characters` | Fleet 4-slot roster |
| `/#/join/:code` | Co-op invite deep link |
| `/#/setup` | Pre-game content gates |
| `/#/play` | Voxel play. Seeds: `?deploymentId=` / `?seed=` / `?mapId=`. Modes: `harvest` · `drc` · `free`. |
| `/#/defs` | Codex / definitions |
| `/#/equipdebug` | Equip mesh debug |

Hash routing keeps deep links independent of Vercel SPA rewrites.

---

## API / database (best practices)

| Layer | Usage | Practice |
|-------|--------|----------|
| **Grudge ID** | `id.grudge-studio.com` + same-origin `/api/auth/*` rewrites | Full-page SSO, Bearer JWT, dual-write token keys |
| **Characters** | Builder Postgres via `/api/characters?era=voxel` | Realms 4-slot only (not Warlords heroes) |
| **Saves** | Local `localStorage` + optional server world share | Flush scene on portal / logout |
| **Co-op** | WebSocket rooms (Railway / Trystero) | Host authority for foes |
| **CDN** | `assets.grudge-studio.com` | grudge6 races, props — never git megameshes |
| **D1 / R2** | Asset registry + binaries | Definitions ObjectStore, not client DB |

**Improvements worth doing later**

1. Server-authoritative harvest profession XP (today client-side).  
2. Explicit OpenAPI for Realms world share + chest loot.  
3. Rate-limit unauthenticated codex `/api/ssot` if public.  
4. Prefer one JWT key read order (already multi-key fleet write).

---

## Packages (have / missing)

### Have (workspace)

| Package | Role |
|---------|------|
| `three` r185 + `@types/three` | Render |
| `wouter` | Hash routes |
| `@tanstack/react-query` | Data fetch |
| `drizzle-orm` + `@workspace/db` | API DB |
| `express` + `ws` | API / co-op |
| `vitest` + jsdom | Tests |
| `vite` + React 18 | SPA |
| `meshoptimizer` / gltf-transform | Offline bake scripts |
| Radix + Tailwind | UI chrome |

### Missing or optional upgrades

| Need | Why |
|------|-----|
| **`@dimforge/rapier3d-compat`** (optional in Realms) | Full KCC parity with Open; voxel uses custom colliders today |
| **Sentry / OpenTelemetry** | Prod error + span traces on Vercel + Railway |
| **Zod client schemas** | Already on API; mirror for fleet character payloads |
| **Playwright** | E2E smoke for `#/play?boss=` + login |
| **`@grudge-studio/*` npm** | When fleet SDK is the SSOT for anim/assets — optional monorepo link |

Do **not** add second auth libraries (Clerk/Auth0) — Grudge ID is SSOT.

---

## Canonical hotkeys (resolved conflicts)

| Key | Action |
|-----|--------|
| **C** | **Parry only** |
| **I** | **Main panel** (equipment, professions Mine/Wood/Farm/Build, inventory) |
| **O** | **Settings** |
| **R** | **Ultimate** (not focus / not soft-lock) |
| **RMB** | Short = hard **focus**; hold = ADS aim |
| **Tab** | Soft-lock next (foes + dragon hot zones) |
| **E** | Block (hold) |
| **F** | Class ability |
| **Q** | Hold = mode radial; tap = weapon/tool swap |
| **T** | Interact |
| **V** | Camera 1st/3rd |
| **1–5** | Combat skills (combat HUD mode) |

---

## Harvest HUD layout

| Side | Content |
|------|---------|
| **Left** | MOBA action bar — **large equipped tool** + abilities + pots + HP/STA |
| **Right** | Avatar plate + 6-tool rack + gold · profession ranks → **I panel** |

Slot geometry is percentage-aligned to Craftpix `mab_frame` / `mis_main_frame` art under `public/assets/ui/rpg-game-ui/`.

---

## Related code

- `keybindings.ts` — engine binds  
- `NexusMainPanel.tsx` — I / O UI hotkeys  
- `PlayModeHud.tsx` + `play-hud.css` — harvest/combat chrome  
- `grudgeAuth.ts` — SSO + fleet fetch  
- `docs/DANGER_ROOM_PLAY.md` — boss playtests  
