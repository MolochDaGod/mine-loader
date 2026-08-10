# Free Low Poly Resources Pack — craft stages (voxel)

**Source zip:** `Documents/Free Low Poly Resources Pack.zip` (d1mee, commercial OK)  
**Baked assets:** `artifacts/voxelcraft/public/assets/resources/lp/*.glb`  
**Catalog:** `lib/asset-catalog/src/modelCatalog.ts` → `PROPS` keys `lp_*`  
**Open mirror:** `gameopen/artifacts/animator/public/models/voxel/resources/lp/`  

**What this pack is:** static low-poly **resource props** (vertex color).  
**What it is not:** tools, weapons, or skeletal animations. Do **not** retarget these onto the voxel avatar — they have no rig.

| Stage | Role | Models | Typical craft |
|-------|------|--------|---------------|
| **0 Fuel / raw** | Drop / mine fuel | `lp_coal_1`, `lp_coal_2` | Fuel for furnace |
| **1 Ore** | Mine node / bag raw | `lp_ore_coal_*`, `lp_ore_copper_*`, `lp_ore_iron_*`, `lp_ore_gold_*` | Smelt → ingot |
| **2 Ingot** | Smelted bar (stack 1–3 art) | `lp_ingot_copper_*`, `lp_ingot_iron_*`, `lp_ingot_gold_*` | Forge tools / gear |

Ingot suffixes `_1` / `_2` / `_3` are **visual stack size**, not different metals.

## Load path (existing systems)

```
modelCatalog PROPS lp_*
  → modelLibrary.ts ASSET_BASE + resources/lp/<file>
  → place as prop / world drop / station output mesh
```

Do **not** invent a second resource registry. Use Codex item icons for UI when available; 3D keys stay `lp_*`.

## Scale

| Kind | `targetHeight` (blocks) |
|------|-------------------------|
| Coal lump | 0.35 |
| Ore chunk | 0.55 |
| Ingot | 0.18–0.28 |

1 world unit ≈ 1 voxel block.

## Tools / anims (other packs)

Held tools remain:

- Pixel tools: `assets/tools/*.glb` (`build_pixel_tools.mjs`)
- TVS weapons: `assets/tvs/weapons/*`
- RPG OBJ: `assets/rpg_weapons/*`

Avatar motion: explorer / TVS / Mixamo paths — **not** this resource pack.

Nearby zips if you want tools + characters next:

- `Low Poly Fantasy Weapon Asset Pack (Lite Version).zip`
- `Low Poly Weapon Pack with Image Texture…zip`
- `Low Poly - Character Customization.zip`

## Bake command (re-run)

```powershell
# Staging already at Documents\_staging\free-low-poly-resources
& "$env:USERPROFILE\tools\Blender\blender.exe" --background --python `
  C:\Users\nugye\Documents\_staging\free-low-poly-resources\fbx2glb_batch.py -- `
  "C:\Users\nugye\Documents\_staging\free-low-poly-resources\Free Low Poly Resources Pack\fbx" `
  "C:\Users\nugye\Documents\_staging\free-low-poly-resources\glb"
# then copy glb → public/assets/resources/lp
```

## License

See `resources/lp/LICENSE.txt` in assets (attribution appreciated, not required).
