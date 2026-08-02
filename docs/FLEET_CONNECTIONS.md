# Mine-Loader — fleet connections

This repo is the **Nexus voxel source of truth** (Codex + Realms).

| Link | URL / path |
|------|------------|
| Studio SSOT index | `C:\Users\david\Desktop\SOURCE_OF_TRUTH.md` |
| Fleet code | `Desktop/grudge-builder/shared/fleet/manifest.ts` (`FLEET_URLS.mineLoader*`) |
| Voxel contract | [NEXUS_VOXEL_SSOT.md](./NEXUS_VOXEL_SSOT.md) |
| Deploy | [FLEET_DEPLOY.md](./FLEET_DEPLOY.md) |
| Live discovery | https://mine-loader-api-production.up.railway.app/api/ssot |
| Codex UI | https://mineloader.grudge-studio.com/#/defs |
| Play host | https://mineloader.grudge-studio.com |
| Warlords ↔ Voxel | [WARLORDS_VOXEL_BRIDGE.md](./WARLORDS_VOXEL_BRIDGE.md) |
| Character eras | [CHARACTER_ERAS.md](./CHARACTER_ERAS.md) |

### Related products

| Product | Role vs Mine-Loader |
|---------|---------------------|
| **Warlords** (grudgewarlords.com) | Same Grudge ID + bag; **separate** `era=warlords` heroes (not Realms map avatars) |
| **VoxGrudge** | Consumer of Codex REST — no private block fork |
| **GameOpen** | Library + SSO handoff into Realms; blocks still from this API |
| **GRUDGES (survival)** | Separate surface; shares Grudge ID + assets CDN, **not** the block DB |
| **grudge-games portal** | Lists Mine-Loader as a playable card |

Local path: `D:\GitHub\minegrudge\Mine-Loader` (this machine).
