# Danger Room play parity — Mine-Loader `#/play`

**Live:** https://mine-loader.vercel.app/#/play  
**Module:** `artifacts/voxelcraft/src/lib/dangerRoom/`  
**Engine hooks:** `voxelEngine.ts` (enterPlay / performAttack / applyMeleeHit / lock-on)

## What this is

Bring **danger-room combat feel** into Realms play without replacing the whole
voxel stack:

| Danger-room system | Mine-Loader wiring |
|--------------------|--------------------|
| **Player character** | **Fleet Builder 4-slot** (`/api/characters?era=voxel`) via `setFleetPlayer` — Realms/explorer body on voxel maps (Warlords era=warlords is a separate game) |
| **Controller** | Existing Play pointer-lock + WASD + jump/sprint/parry/dodge |
| **Camera** | `V` first/third; fleet/grudge6 + boss tests prefer **third** |
| **Animations** | `CharacterAnimator` + clip aliases (box_hero / grudge6 / TVS) |
| **Weapon skills** | 1–5 skills · F class · R ult · spells as bound |
| **Effects** | Beam palette from race/class (`gunCombat.beamColorForCharacter`) |
| **Motion-Math (MM)** | `MotionDash` on LMB melee — combo stages 0→1→2 (advance / lunge-rebound / poke) |
| **Soft lock** | **Tab** cycles **god-dragon hot zones** / foes (not R — R is ultimate) |
| **RMB focus** | Short RMB click toggles **hard focus**; hold RMB = ADS |
| **UI** | **I** Main panel · **O** Settings · **C** Parry only |
| **Boss bar** | `CombatHUD` via `CombatState.boss` (god-aspect kits or Hollow arena) |

### Character resolution (`playerAvatarResolve.ts`)

1. `character.model3d` → absolute/CDN path  
2. `raceId` ∈ human/orc/elf/dwarf/undead/barbarian → `models/grudge6/{race}.glb`  
3. `config.avatarKey` or class map → TVS voxel keys (`knight`, `wizard`, …)  
4. Fallback → local `box_hero.glb` + race tint  

Roster is the same Postgres 4-slot as Foundry / Open (max 4 heroes per account).

## Test URLs

```
https://mine-loader.vercel.app/#/play?boss=usurper
https://mine-loader.vercel.app/#/play?boss=nightmare
https://mine-loader.vercel.app/#/play?boss=soul_eater
https://mine-loader.vercel.app/#/play?boss=boar
https://mine-loader.vercel.app/#/play?boss=terror_bringer
https://mine-loader.vercel.app/#/play?boss=namma
https://mine-loader.vercel.app/#/play?boss=all
https://mine-loader.vercel.app/#/play?danger=1
```

Aliases: `fire`→usurper, `frost`→nightmare, `void`→soul_eater, `leviathan`→namma, `molochy`→terror_bringer.

## How to fight

1. **Sign in** with Grudge ID → roster loads (up to 4 Foundry/Warlords heroes).
2. Pick hero on Hero tab if needed (`selectFleetCharacter`).
3. Enter **Play** (or open a boss URL — arena spawns around player).
4. **LMB** — melee + MM lunge (combo chains every ~0.9s window).
5. **Tab** — soft-lock onto cyan **hot zones** / foes.
6. **Short RMB** — hard **focus** (strafe tracks soft-lock); hold RMB = aim.
7. **E** block · **C** parry · **F** class · **R** ultimate · **Q** mode/swap.
8. Boss bar shows aspect name, stage (HP thirds), and focus hint.

## Boss kits

Stand-in capsule meshes until CDN god-aspect / Namma GLBs ship. Kits match
GrudgeBuilder `dragonBossCombat` / Namma lore (pace, hot zones, HP).

| id | Element | Hot zones (high mult) |
|----|---------|------------------------|
| usurper | fire | throat, horn |
| nightmare | frost | belly core, head |
| soul_eater | shadow | heart_core, maw |
| boar | earth | belly, horn |
| terror_bringer | apocalypse | heart_core, head |
| namma | water | fin_crest, maw |

## Local dev

```bash
cd artifacts/voxelcraft
pnpm dev
# open http://localhost:5173/#/play?boss=usurper
```

## Deploy

Ship `artifacts/voxelcraft` via existing Mine-Loader Vercel pipeline
(`scripts/vercel-build.mjs` / fleet deploy docs).

## Future

- Load production GLB adults from `assets.grudge-studio.com/models/grudge6/dragons/*`
- Rapier sensor impacts (parity with GrudgeBuilder `BossCombatPhysics`)
- Rebound projectiles on void/fire breath
- Pull explorer loadout from gameopen `saveData.open`
