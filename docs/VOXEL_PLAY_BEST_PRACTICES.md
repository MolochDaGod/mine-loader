# Voxel play best practices (Mine-Loader)

Canonical rules for characters, enemies, skills, HUD, loading, and REST.

## Characters

1. **Always spawn a body.** Guest / empty roster → `guest_explorer` (`box_hero` + full Mixamo clips under `/assets/characters/box_hero.glb`).
2. **Fall back if no clips.** Race meshes without Idle/Walk → Explorer automatically (keep fleet name/race for HUD/VFX).
3. **Last selected 4-slot hero** is used for every map, boss island, room, and join (`/#/characters`, lobby selector, `localStorage` character id).
4. **Third person default** for mesh readability; **V toggles first person**.
   FPS FOV / view-model rest / swing / reach come from `mcClonePatterns.MC_FP_VIEW`
   (ported from [minecraft-threejs-clone](https://github.com/dgreenheck/minecraft-threejs-clone)).
5. **Weapons attach via bone aliases** (`handR` / `handL` Mixamo + Bip001 lists) — never a single hard-coded bone.
6. **Scale** toward human ~1.8 m (`targetHeight` 1.85–2.4); template offset grounds feet.
7. **Controller + loco mixer** — `VoxelEngine` play capsule (WASD/jump/swim/climb/dodge) drives `playerLocomotion` → `CharacterAnimator` base clips on every `#/play` mode. One-shots (attack/jump/hit) overlay; mesh follow is non-fatal if clips fail.
8. **Bind order** — `pushPlayCharacter` / `setFleetPlayer` runs on engine ready, before `setMode("play")`, and on roster/selection change so enterPlay never races an empty identity.

## Skills & combat

| Input | Action |
|-------|--------|
| Hold Q | Radial: **top Combat** / **bottom Harvest** |
| Tap Q | Weapon / tool hotbar swap |
| 1–5 (combat mode) | Weapon skill kit |
| F | Class skill |
| R | Ultimate |
| E / C | Block / Parry |
| AA · DD / X | Dodge / Roll |

Style packs: sword · bow · magic · gun · unarmed (`weaponSkills.ts`).

## Enemies & AI

- Pure brain `foeBrains.ts` → role (swarm / bruiser / skirmisher / caster / boss).
- Stage scales boss HP/dmg and shortens windup; stage 2+ telegraphs.
- Anim style drives clip pack (sword / punch / magic / bow).
- Allies use `allyRoles.ts` (Bulwark / Marksman / Mender).

## HUD & equipment

- Craftpix play bars: harvest meters + combat HP/MP wings sized for AB3 frames.
- Character panel shows equipment slots + skill kit emojis.
- Mode chip documents Hold Q radial.

## Loading & REST

Phases: session → roster → assets → terrain → entities → ready.

| Endpoint | Purpose |
|----------|---------|
| `GET /api/play/bootstrap` | Explorer defaults, skills, party, practices |
| `GET /api/ssot` | Full Nexus voxel SSOT + play block |
| `GET /api/me` | Authenticated player upsert |
| `GET /api/lobby/worlds` | Shared worlds |

Fleet characters remain Builder Postgres (`/api/characters` rewrite).

## Avatar editor

Shared account assets: https://threejs-rapier-react-three-controll.vercel.app/avatar  
Foundry roster (Realms): https://character.grudge-studio.com/foundry?era=voxel&mode=create
