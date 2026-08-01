# VoxelForge icon catalog

Sliced from 22 icon-grid sheets into 550 individual, compressed 256×256 PNGs.

## Files
- `index.html` — open in a browser for a searchable, **editable** catalog (filter by category/pack/tier/slot, edit name/use/crafting/resource/mining text, export an updated CSV). Served at `/assets/ui/icons/`.
- `voxel-icons.csv` — full catalog (columns: name, category, slot, use, set, tier, craft_role, crafting, resource_info, mining_info, theme, pack, slug, url).
- `DUPLICATES.md` — source-file dup + same-name-across-grids report.
- `<pack>/<slug>.png` — the individual icons.

## How the catalog is organized
- **tier** — for set lines: fantasy/tactical use `common/rare/epic/legendary`; the sci-fi Field-Ops line uses `T1`–`T6`. A tier is a craftable **set** that upgrades the matching gear slot.
- **set** — the material/line a piece belongs to (e.g. `Crystal`, `Field-Ops`, `Tactical`).
- **slot** — `hand / chest / head / feet / weapon / tool` where applicable.
- **craft_role** — how the item is obtained/used: `set piece (upgrades gear)`, `craftable recipe`, `research recipe`, `crafting station`, `gathered material`, `craftable consumable`, `craftable ordnance`, `reward`, `ui action`, etc.
- **use** — the gameplay reason to craft it (a buff, movement benefit, or utility).

## Packs
- `mining-ops` — Mining & Game UI (25 icons)
- `command-actions` — RTS / RPG Command Actions (25 icons)
- `mining-blocks` — Mining Blocks & Items (25 icons)
- `mining-gear` — Mining Gear & Stations (25 icons)
- `crafting-stations` — Crafting & Sci-fi Stations (25 icons)
- `industrial-gear` — Industrial Gear (25 icons)
- `heavy-gear` — Heavy Industrial Gear (25 icons)
- `ops-tier-1` — Field-Ops Line (Tier 1) (25 icons), tier `T1`
- `ops-tier-2` — Field-Ops Line (Tier 2) (25 icons), tier `T2`
- `ops-tier-3` — Field-Ops Line (Tier 3) (25 icons), tier `T3`
- `ops-tier-4` — Field-Ops Line (Tier 4) (25 icons), tier `T4`
- `ops-tier-5` — Field-Ops Line (Tier 5) (25 icons), tier `T5`
- `ops-tier-6` — Field-Ops Line (Tier 6) (25 icons), tier `T6`
- `fantasy-common` — Fantasy Set — Common (25 icons), tier `common`
- `fantasy-rare` — Fantasy Set — Rare (25 icons), tier `rare`
- `fantasy-epic` — Fantasy Set — Epic (25 icons), tier `epic`
- `fantasy-legendary` — Fantasy Set — Legendary (25 icons), tier `legendary`
- `tactical-common` — Tactical Set — Common (25 icons), tier `common`
- `tactical-rare` — Tactical Set — Rare (25 icons), tier `rare`
- `tactical-epic` — Tactical Set — Epic (25 icons), tier `epic`
- `tactical-legendary` — Tactical Set — Legendary (25 icons), tier `legendary`
- `projectiles-fx` — Projectiles & Combat FX (25 icons)

## URLs
Each `url` resolves to the running voxel-studio app (served at `/`). Current dev base: `https://9afbd236-7d37-4308-a43c-ac6aaeefcf0c-00-1ds7vdxuwq1ua.kirk.replit.dev`. Paths are stable, so they also work on the published domain.
