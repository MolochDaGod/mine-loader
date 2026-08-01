# Voxel Studio — Mine-Loader + GRUDOX + GrudgeBlox

**Source zip:** `D:\Games\Models\voxel-studio.zip`  
**Working extract:** `D:\Games\Models\voxel-studio`  
**Monorepo home:** `artifacts/voxel-studio` (`@workspace/voxel-studio`)  
**GitHub peers:** [Mine-Loader](https://github.com/MolochDaGod/mine-loader) · [grudox](https://github.com/MolochDaGod/grudox) · [grudgeblox](https://github.com/MolochDaGod/grudgeblox)

Creative Sandbox **Voxel Studio** is the production tool for:

- World lobby + character select + multiplayer codes  
- Game modes (Onslaught, Survival, Boss, RTS, MOBA, RPG, …)  
- Voxel edit / generation / AI director hooks  
- Fleet handoffs to Mine play, GrudgeBlox, GRUDOX hub  

Mine-Loader **voxelcraft** remains the SSOT for Codex blocks, seed worlds, and `#/play` / `#/lobby` realms. Studio is the **maker / mode / tool** surface — not a second Codex.

---

## Package layout

```
Mine-Loader/
  artifacts/voxel-studio/     # this app (src + public assets)
  lib/ai-prompts/
  lib/arsenal/
  lib/items/
  lib/net-protocol/
  scripts/build-voxel-studio-grudox.mjs
  scripts/sync-voxel-studio-to-grudox.mjs
```

Workspace deps are listed in `package.json` as `workspace:*` and resolve via pnpm.

---

## Local dev

```bash
cd F:\GitHub\Mine-Loader
corepack enable
pnpm install
pnpm --filter @workspace/voxel-studio run dev
# → http://localhost:23231/
```

---

## Deploy to GRUDOX `/studio/`

Studio ships under **BASE_PATH=/studio/** so it sits next to the GRUDOX hub:

| Host | Path | Role |
|------|------|------|
| grudox.grudge-studio.com | `/studio/` | Production Voxel Studio SPA |
| mine.grudge-studio.com | (voxelcraft) | Realms lobby / play / Codex |
| blox.grudge-studio.com | `/play/*` | GrudgeBlox Notblox multiplayer |

### Recommended (prebuilt from zip — avoids local OOM)

Local `vite build` of this package can OOM (~1 GB native alloc) on mid-RAM machines.
Ship the **already-built** SPA from the zip with path rewrites:

```bash
cd F:\GitHub\Mine-Loader
# after Expand-Archive voxel-studio.zip → D:\Games\Models\voxel-studio
node scripts/ship-voxel-studio-prebuilt.mjs
# → F:\GitHub\grudox\dist\studio  (257 MB, BASE rewritten to /studio/)

cd F:\GitHub\grudox
vercel --prod --yes
```

### Source rebuild (when RAM allows)

```bash
cd F:\GitHub\Mine-Loader
pnpm install
node scripts/build-voxel-studio-grudox.mjs   # BASE_PATH=/studio/
node scripts/sync-voxel-studio-to-grudox.mjs
```

Source still lives in `artifacts/voxel-studio` with **fleetBridge** + lobby fleet chips for the next clean rebuild.

Vendor mirror (source for agents, no `node_modules` / `dist`):

`grudox/vendor/creative-sandbox-engine/artifacts/voxel-studio/`

---

## Fleet wiring

| Surface | Link |
|---------|------|
| Studio lobby footer | Mine Lobby · Mine Play · GrudgeBlox · GRUDOX · Foundry |
| GrudgeBlox navbar / select / HUD | `FLEET.grudoxStudio` → `/studio/` |
| Shared storage | `grudge_active_character`, `grudge_auth_token` |

Code: `artifacts/voxel-studio/src/lib/fleetBridge.ts`  
GrudgeBlox: `front/lib/fleetConfig.ts` (`mineStudio`, `grudoxStudio`)

---

## Unzip refresh

When a new zip lands:

```powershell
Expand-Archive D:\Games\Models\voxel-studio.zip -DestinationPath D:\Games\Models -Force
# re-copy source (exclude dist / design-reference / node_modules):
robocopy D:\Games\Models\voxel-studio F:\GitHub\Mine-Loader\artifacts\voxel-studio /E `
  /XD dist node_modules .local design-reference /XF .tsbuildinfo
# re-apply fleetBridge + LobbyScreen fleet strip if overwrite wiped them
```

**Do not** commit multi-GB `attached_assets` from the full Creative Sandbox kit — only `public/assets` already curated in the zip (~82 MB catalog). Oversized island shells stay on R2/CDN.

---

## Related

- `docs/NEXUS_VOXEL_SSOT.md` — Codex / chunks / Railway  
- `docs/FLEET_DEPLOY.md` — mine.grudge-studio.com edge  
- GRUDOX `docs/BEST_OF_MIGRATION_CONTROLLER_SANDBOX.md` — kit map  
- GrudgeBlox `docs/LOBBY_CHARACTER_DEPLOY.md` — Notblox lobby + avatars  
