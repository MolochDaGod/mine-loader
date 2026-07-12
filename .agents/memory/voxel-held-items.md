---
name: Held-item state manager & throwables/consumables
description: One pure resolver for what's in the hand; single-damage-path rule for explosive projectiles.
---

# Held-item state manager

- `heldItemState.ts` (`resolveHeldItem`) is the ONLY place that decides what a hotbar item looks like in hand and what the primary action does (behavior: none/melee/ranged/magic/trap/throw/consume). Game.tsx passes the resolved state to `setHeldItem` — never plumb ad-hoc per-field item flags again; extend the resolver.
- Smart-mesh tables map item ids without a `model` field to catalog hand meshes; items with NO catalog model (bomb) use a procedural view-model via a sentinel visKey (`"__bomb__"`, crossbow pattern). Sentinel keys must be guarded out of the template-cache load path.
- Consume/throw specs live in the resolver tables (not on items) so chest loot and legacy saves become usable without data migration.

## Rules learned

- **Explosive projectiles must have exactly one damage path**: body contact only *detonates* (sets hit, skips direct damageFoe/hitRemotePlayers); ALL damage flows through the blast (`explodeSpell`, which already handles foes, peer relay, and PvP at 0.75×). Applying direct hit + AOE double-damages the contacted target.
  **How to apply:** any new thrown/impact-AOE weapon — gate the direct-hit branch on `aoe > 0`.
- Consume timing: effect applies when the sip timer expires; item swap mid-sip must cancel the timer; gate at full HP/mana so items aren't wasted; tick the timer in BOTH the on-foot and boat update paths (same invariant as updateProjectiles).
- `onItemUsed(itemId)` mirrors the `onTrapPlaced` contract: engine decrements its local count, React removes one from inventory via functional setInventory.
- There is no `remotePlayers` map in the engine — peer bodies live in `remoteStates` (+ `remoteAvatars` for smoothed positions, `embodied`/`dead` flags).
