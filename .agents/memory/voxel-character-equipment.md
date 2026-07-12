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
