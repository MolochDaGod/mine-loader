# Lore sky generation (easy skybox recipe)

## Reference (do not vendor whole package)

| Source | Role |
|--------|------|
| [CodePen MYKRZNN](https://codepen.io/the-red-reddington/pen/MYKRZNN) | Live demo — Complete Sky System |
| [Discourse write-up](https://discourse.threejs.org/t/complete-sky-system-for-three-js-skybox-sun-moon-day-night-cycle-clouds-stars-lensflares/88311) | Features + design notes (red-reddington) |

**Pen recipe (easy):**

- Cube skybox + **vertical direction blend** (reads as a dome without heavy Preetham)
- Manual **color lerp** across day (light GPU; author said no Preetham by default)
- Sun/moon arcs + intensity ramps
- Stars + scrolling cloud layers
- DirectionalLight synced to sun; lensflare optional

## What we do in Mine-Loader (no second sky engine)

| Concern | Implementation |
|---------|----------------|
| Gradient sky | Existing **canvas underlay** `drawSky()` (top→bot) — same cheap “dome” read |
| Day/night | Existing `cfg.tod` + `sampleSky` / `applyTOD` |
| Sun/moon lights | Existing `sunLight` / `moonLight` / hemi / fog |
| Clouds | Existing `buildClouds()` voxel clouds |
| **Lore palettes** | Pure `loreSky.ts` keyframe tables + `setLoreSkyProfile` |

**Do not:** import the CodePen as a package, add a second AnimationMixer-style sky stack, or replace TOD with a free-floating skybox mesh unless we measure benefit.

## Lore profiles (agent generators)

| id | Use | defaultTod |
|----|-----|------------|
| `default` | Open world | 12 |
| `market_plaza` | Market / vendor maps | 14 |
| `bandit_camp` | PVE bandit camps | 17.5 |
| `dragon_roost` | Dragon islands | 16 |
| `coastal` | Shore / pirate | 17 |

```ts
import {
  generateLoreSkyKeys,
  loreSkyForMapTemplate,
  listLoreSkyProfiles,
  sampleLoreSky,
} from "./loreSky";

// AI / map load
const profile = loreSkyForMapTemplate("market-plaza");
const keys = generateLoreSkyKeys(profile.id, { seed: 88021 });
// engine.setLoreSkyProfile(profile.id, seed)
```

Map template → profile: `LORE_SKY_BY_MAP` (`market-plaza`, `bandit-camp`, …).

## Order of operations

```text
1. Map template / camp id chosen
2. loreSkyForMapTemplate(id) → profile
3. generateLoreSkyKeys(profile.id, { seed })
4. engine.setLoreSkyProfile(...)  // swaps SKY_KEYS, optional cloud bias
5. setTimeOfDay(profile.defaultTod) or authored tod
6. applyTOD → drawSky + lights (existing path)
```

## Generating new lore skies (for agents)

1. Pick 6–10 hours (0, dawn, morning, noon, golden, dusk, night, 24).
2. Set `top` (zenith), `bot` (horizon), `fog`, `sc` (sun tint), `hs` (hemi).
3. Ramp `sun` 0→1→0 and `moon` inverse; `amb` stays ≥0.1 at night.
4. Add `blurb` for catalog/docs.
5. Register in `LORE_SKY_PROFILES` + `LORE_SKY_BY_MAP` if map-bound.
6. Unit-test `sampleLoreSky(12)` returns finite colors.

Optional seed tint only nudges **day** blue channel — keeps lore readable.

## Optional future (only if canvas sky is not enough)

- Cube skybox mesh with same keyframe uniforms (pen style) behind canvas — **one** path, still driven by `loreSky` keys
- Preetham / `Sky` shader for photoreal islands only (heavier; not default)

## See also

- `voxelEngine.drawSky` / `applyTOD` / `buildClouds`
- `docs/ASSET_LOAD_COMPRESS_SSOT.md` (no sky textures required for lore keys)
