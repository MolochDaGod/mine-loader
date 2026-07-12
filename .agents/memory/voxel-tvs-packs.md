---
name: TVS voxel packs (The Voxel Store)
description: 7 purchased itch.io medieval packs — bake pipeline, in-game wiring, and the licensing boundary that keeps them out of the public asset API.
---

# TVS voxel packs

7 purchased packs from the-voxel-store.itch.io (Village, Knights, Farm, Palace, Cathedral, Wizards, Rangers) → 183 meshopt GLBs in `public/assets/tvs/` via the offline `bake_tvs_packs.mjs` pipeline (packs source at `/tmp/tvs_packs`; bake is idempotent).

## Licensing boundary (the rule)
TVS assets are **in-game use only — never redistributed** through the public `/api/assets` distribution API.
**Why:** their itch.io store license grants game use, not raw-asset resale; the pack pages state no redistribution terms and the public API ships raw files under our own `grudge-assets-1.0` license.
**How to apply:** exclusion is a single `dir.startsWith("tvs/")` filter in the asset-catalog distribution source builder — any future third-party pack should get the same dir-prefix treatment. All API routes (list/single/manifest/zip pack) consume the same filtered source list, so one filter covers everything.

## Villager roster derivation (anti-drift)
The AI villager-generation route's model allowlist and the game's `VILLAGER_MODELS` both include the TVS characters. The server side **derives** them from `@workspace/asset-catalog` `CHARACTERS` filtered by the `tvs/` dir prefix rather than hardcoding — new pack characters can't drift out of sync. The clamp for hostile AI replies falls back to a *random* valid model, so tests asserting the clamp must check membership in the full derived list, not a hardcoded six.

## Rendering rules for TVS characters
TVS characters are self-animated GLBs (Idle/Walk/Jump/Sit + role clips like Barter/Slash/Praying). When a roster villager uses one, the engine must skip all box_hero-specific paths: no `tintHumanoid`, no `HUMANOID_FACE_YAW`, no `attachStyleWeapon`; fall back to box_hero if the template has no clips. Combat allies and procedural foes intentionally stay box_hero (they need the full combat clip set).
