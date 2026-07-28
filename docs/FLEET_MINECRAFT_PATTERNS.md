# Fleet Minecraft patterns (dgreenheck clone → Mine-Loader)

**Upstream:** [dgreenheck/minecraft-threejs-clone](https://github.com/dgreenheck/minecraft-threejs-clone)  
**Demo:** https://dgreenheck.github.io/minecraft-threejs-clone/  
**Production SSOT:** Mine-Loader `artifacts/voxelcraft` (Codex, chunks, craft, FPS)  
**Code bridge:** `src/lib/mcClonePatterns.ts`

Do **not** ship a second voxel client. Port **scripting patterns, blocks, game flow, and deploy assets** into voxelcraft + Codex, then deploy `mine-loader.vercel.app` + Railway API.

---

## What the clone gives us

| Clone module | Pattern | Ours |
|--------------|---------|------|
| `main.js` | Renderer, fog, sun tracks player, pointer-lock gate | `VoxelEngine` play loop |
| `player.js` | FPS capsule, pointer lock, center raycast, toolbar 0–8, tool on camera | `MC_FP_VIEW` + heldHolder + hotbar 1–9 |
| `physics.js` | Gravity, ground, collisions | play capsule physics |
| `world.js` / `worldChunk.js` | Chunk mesh, biomes, trees, ores, clouds, dataStore | `chunkWorld/*` + seed protocol |
| `blocks.js` | Textured block defs + resource scarcity | Codex + `MC_CLONE_BLOCKS` map |
| `dataStore.js` | Per-chunk player edits | worldShare / lobby worlds |
| `modelLoader.js` | Pickaxe GLB in hand | `setHeldItem` + tools GLB |
| Inventory / craft | **TODO upstream** | **CraftingBench + gridCraft + recipes** (we complete this) |

---

## Game flow (production)

```
Lobby (/#/lobby)
  → Character select (fleet roster / guest explorer)
  → Mine loader beat (assets + terrain)
  → Play (/#/play) pointer-lock FPS or V = third person
  → Dig / place / craft / combat
  → Persist (share code / lobby world / Railway)
```

Codex: `/#/defs` · Blocks `cat:<slug>` · Catalog items · Mechanics docs.

---

## First-person improvements (shipped)

From `MC_FP_VIEW` (hybrid of clone tool pose + combat readability):

| Param | Value |
|-------|--------|
| FPS FOV | 72° (clone 70°) |
| Third FOV | 58° |
| View-model rest | (0.38, −0.32, −0.52) |
| Swing amp | 1.65 rad |
| Block / mine reach | 4.5 m |
| Capsule | h 1.75 m, r 0.4 m |

Toggle: **V** first ↔ third (existing).

---

## Blocks & resources

Clone ids → terrain / materials (`MC_CLONE_BLOCKS`):

- grass / dirt / stone / sand / snow / log / cactus  
- **coal_ore → coal**, **iron_ore → raw_iron**  
- smelt: raw_iron + coal → iron_ingot (grid + book)

`BLOCK_DROPS` now rolls coal / raw_iron on surface stone; deep band richer.

---

## Crafting expansions

**5×5 grid:** planks from log, coal torches, smelt iron, cobble furnace ring.  
**Recipe book:** same resource-loop recipes under Tools.

Weapons / armor / forged already use Codex materials + tiers.

---

## Deployment assets

| Asset | Path / host |
|-------|-------------|
| Block atlas / icons | `public/assets/blocks/*`, `block-icons/` |
| Item icons (550) | `public/assets/item-icons/` |
| Tools GLB | `public/assets/tools/` |
| Weapons | `public/assets/weapons/`, `rpg_weapons/` |
| Stations | `public/assets/stations/` |
| CDN | `assets.grudge-studio.com` optional R2 upload scripts |

Pipeline ledger: [grudge-pipeline.vercel.app](https://grudge-pipeline.vercel.app/) Fleet needs (extend with minecraft track).

---

## Production checklist

See `MC_PRODUCTION_CHECKLIST` in `mcClonePatterns.ts`.

Live:

- SPA: https://mine-loader.vercel.app  
- API SSOT: `GET /api/ssot`  
- Blocks: `GET /api/blocks`

---

## Pirate water loop (related)

Also see `docs/PIRATE_TEST_ISLAND.md` for:

- Cannonball VFX (`cannonVfx.ts`)
- Ocean polish plane (`oceanWaterPolish.ts`)
- shipCatalog ↔ raft bridge (`shipCatalogBridge.ts`)
- Enemy watercraft AI (`enemyWatercraft.ts`)

Showcase reference: https://adapt-three-js-water-bmff.bolt.host/?ref=threejsresources

## Adding more from the clone

1. Port texture/pack only if Codex face art missing — prefer catalog atlas.  
2. Append maps in `mcClonePatterns.ts`.  
3. Wire drops / placeable / craft.  
4. Smoke `/#/play` FPS dig + craft.  
5. Redeploy Vercel voxelcraft + Railway if API changes.
