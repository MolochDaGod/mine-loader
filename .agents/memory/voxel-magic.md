---
name: Voxel mage abilities (mana + 5 spells)
description: Spell system design rules — mana, cooldowns, barrier ordering, blizzard zones, co-op relay shape, and reset/dispose hooks.
---

# Mage kit: fireball, blizzard, heal, barrier, force push

Unlocked by holding a magic weapon (`magic: true` held-item meta). Mana regenerates;
each spell has an independent cooldown. Defaults Z/X/H/B/G — but **all casts route
through the keybindings map** (`GameAction`s), never hardcoded keys (§2 invariant).

**Rules that must not regress:**
- `updateMagic` (mana regen, cooldowns, blizzard ticks, barrier decay) is called from
  BOTH `updatePlay` and `updateBoat` — same dual-path rule as projectiles/bolt drops.
- `clearSpellFx(true)` runs in `enterPlay`, `exitPlay`, and `respawnPlayer`; `dispose()`
  frees all spell/arrow geometry+materials (GPU leak invariant).
- **Barrier absorbs BEFORE armor** in `damagePlayer` — keep that ordering.
- Fireball is a projectile of kind `"fire"`: explodes via `explodeSpell` (AOE with
  distance falloff), and NEVER drops as a pickup (unlike bolts/arrows).
- Blizzard zones slow foes (`slowT`) + DoT. Remote casters' zones are `visual:true` —
  render-only, no damage — because **PvE damage stays host-authoritative and PvP
  attacker-authoritative**; spells did not change the authority model.
- Heal at full HP is a free no-op (no mana burn).
- Co-op relay: the `"spell"` ActionMsg variant (spell enum + origin + direction) must
  exist in the engine, `coop.ts`, AND `lib/world-protocol` (TS type + zod
  discriminatedUnion) — the relay strips unknown kinds, so a missing zod branch
  silently drops spells for lobby players. `applyRemoteAction` renders visual-only FX.
- HUD spell bar shows when `combat.magic`; spell key labels are currently static
  Z/X/H/B/G even though actions are rebindable (known cosmetic gap).

**Why:** spells reuse the projectile/FX plumbing on purpose; keeping them inside the
existing authority + dual-update-path + dispose invariants means multiplayer, boats,
and GPU lifecycle need no special cases.
