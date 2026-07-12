---
name: Voxel character equipment
description: Visual equipment system (held weapons, tier-tinted armor, cosmetics) on rigged humanoids — attach rules, network plumbing pitfalls, unverified transforms.
---

# Visual equipment on rigged humanoids

The pure half lives in `characterEquipment.ts` (summary shape, normalizer, bone lookup, attach specs); the engine consumes it via a single `applyEquipmentTo(root, rawEq, heldKey)` entry that is key-deduped (`equipmentKey`), token-guarded for async model loads, and **detach-only** (template-cache invariant). NPCs use `attachStyleWeapon(holder, style, weaponModel?)` — Creator `weaponModel` overrides the style default (sword→knight_sword, magic→runed_staff, unarmed→nothing).

**Rules / lessons:**

- **Zod strips unknown keys on the shared-world relay.** Any new field riding `PeerTransform` (like `eq`) MUST be added to BOTH the `@workspace/world-protocol` interface AND its Zod `peerTransform` schema, or the server silently drops it before re-broadcast. P2P co-op (Trystero) relays raw JSON so it "works there but not in the lobby" — that asymmetry is the tell.
- **Wire types for equipment are deliberately loose** (`Record<string, string | undefined>` maps, `eq?: ... | null`) so `EquipmentSummary` (mapped `Partial<Record<Slot,string>>`) is assignable in both directions across coop.ts / world-protocol / engine `RemotePlayerState`. Don't tighten them to the summary type — strict mapped-vs-record assignability breaks the send path.
- Normalization happens **at the render boundary**: `applyEquipmentTo` runs `normalizeEquipmentSummary` on every raw blob (unknown slots dropped, tiers clamped to known tints, key lengths capped). Server only bounds-checks (≤8 slots, short strings). Keep both layers.
- Tint before apply: avatar tinting replaces materials, so equipment attach must run AFTER tint at every build site.
- `HAND_GRIP`, armor piece offsets, and cosmetic attach transforms are **REASONED, NOT VISUALLY VERIFIED** (same caveat as HUMANOID_FACE_YAW). Tune in characterEquipment.ts only — single source; expect ±90° / small-offset fixes after real-browser checks.
- Cosmetic items are ordinary inventory items (`kind: "cosmetic"`, `cosmeticSlot`) flowing through `LootStack` → `takeContainerLoot` → bag → CraftingBench loadout UI; the `model` field is the PROPS key rendered on the rig. Exclude `kind === "cosmetic"` from the bench ingredient palette like tools/weapons/armor.
- **Flat/wide cosmetics break height-normalisation.** instantiate() scales every PROPS model so bbox height = targetHeight; a flat-brimmed hat (raw H≪W) blows up sideways (a 0.19-tall straw disc normalised to 0.45 became 2.4 units wide on a 0.5-wide head). Pick targetHeight from the raw W:H aspect so width/depth land near ~0.5, not from "how tall a hat should be".
- **Fit can be verified numerically without WebGL.** The Playwright test browser has no WebGL (engine shows its no-3D fallback), so on-rig visual checks fail there. Instead compute getBounds() of the GLB via gltf-transform, apply targetHeight scale + attach spec, and check on-head W/D ≈0.3–1.0 and top ≤ ~1.0 above the head bone (head is ~0.5 wide, top ~0.45 up). Caught three bad hats that reasoning missed.
- Per-model cosmetic attach tweaks layer over the slot default via `COSMETIC_MODEL_ATTACH` + `resolveCosmeticAttach(slot, modelKey)` — tune per-item fit there, never fork the slot spec.
