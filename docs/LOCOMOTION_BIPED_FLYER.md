# Locomotion SSOT: biped feet vs flyers

Two pipelines — do not mix.

## 1. Biped characters (shared bake)

**Who:** players, humanoid NPCs, biped foes/allies, grudge6, voxel avatars, Explorer.

**Needs (bake targets):**

| Need | Source |
|------|--------|
| Weapon skills | `weaponSkills.ts` + clip aliases (`SwordAttack`, `BowDraw`, …) |
| Location | feet on terrain (`placeFeetOnTerrain` + `terrainFeetY`) |
| AI role | `allyRoles` / `foeBrains` (tank/melee/ranged/support/swarm/…) |
| Ownership | fleet `characterId` / guest Explorer |

**Scripts:**

1. `prepareClipsForGroundedKit` — strip hip **position** tracks  
2. `deployGroundHumanoid` — local feet at Y=0 from **skinned min.y** (not pelvis)  
3. `CharacterAnimator` + re-ground after skill one-shots  
4. Every step: `placeFeetOnTerrain(holder, terrainY)`  

**Bones:** Mixamo / Bip001 aliases in `animRetarget.ts` — one vocabulary for all bipeds.

---

## 2. Flyers (own skeleton)

**Who:** dragons (god-aspect bosses, ender/mini dragon GLBs), birds (owl…), flying mounts (pegasus/griffin when added).

**Do:**

- Cruise altitude = `terrainFeet + flightAlt` (+ bob)  
- Orbit / strafe in XZ; bank toward turn  
- Own clips: `Fly`, `Idle_Fly`, `Glide` — **no** biped weapon pack strip  
- God dragons: `kit.flightAlt` + hover/orbit in `GodDragonBoss.update`  

**Do not:**

- `placeFeetOnTerrain`  
- Biped hip strip on dragon tracks  
- Share sword_shield Mixamo packs onto flyer skeletons  

**Code:** `locomotionClass.ts` · `flightLocomotion.ts` · critter `flyer` branch · `BossKit.flightAlt`

---

## 3. Ground animals / non-flying mounts

**Who:** horse, wolf, pig, cow…

**Do:** own skeleton + clips; snap **body to terrain surface** (feet/belly).  
**Do not:** biped clip strip or weapon skill packs.

---

## Decision table

| Asset | Class | Terrain | Clips |
|-------|--------|---------|-------|
| Explorer / grudge6 / TVS humanoid | **biped** | feet | shared pack + strip |
| Biped enemy / ally | **biped** | feet | shared pack + strip |
| Horse / wolf / pig | **ground_animal** | feet | own |
| Owl / mini dragon / ender dragon | **flyer** | altitude | own |
| God-aspect / Namma roost | **flyer** | altitude | stand-in / kit |

```ts
import { locomotionClassFor, isFlyerKey } from "./locomotionClass";
const cls = locomotionClassFor(def.kind, def.key);
// biped → animGrounding + CharacterAnimator
// flyer → flightLocomotion / kit.flightAlt
// ground_animal → terrain Y only, own mixer
```
