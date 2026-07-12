---
name: World-linked villager roster
description: Per-world villager roster on SceneDoc.villagers — semantics, live respawn path, and multiplayer/Setup plumbing rules.
---

# World-linked villagers

**Semantics:** `SceneDoc.villagers` is `null` = "never customized" (classic 5-persona default cast applies) vs `[]` = deliberately empty. Always resolve through `resolveRoster()`; never treat null and [] the same.

**Chat routing rule:** unmodified default-cast members (same id+name+role+personality as the defaults, ids `blacksmith/witch/explorer/librarian/trader`) chat WITHOUT a persona so the server's richer quest-aware built-in defs apply; any customized/generated villager must send its persona or the server 400s on the unknown npcId.
**Why:** keeps the classic cast's quest hooks intact while letting arbitrary AI-generated villagers chat with zero server-side registration.

**Live roster respawn:** roster villagers spawn inside `populateModels` (procedural scatter), NOT the authored path. A live edit re-runs `populateModels` with the engine's stored last-populate inputs (no terrain regen) and must be followed by `clearRemoteAvatarMeshes()` (populate clears entityGroup incl. remote avatars). Skip the respawn mid-Play — live foes reference procedural patrol holders. Remote roster changes need the same respawn in `applyRemoteScene` (villagers-sig compare) or joiners keep the old cast.

**Setup screen rule:** the pre-game Setup only persists/stashes the roster when the user actually touched it (dirty flag). An untouched tab must NOT write `villagers` into the shared-world pending stash, or the owner's stale local copy overwrites the server-side roster on adoption. Pending payload uses "key absent = untouched" vs "key present (array/null) = apply".

**Home villages:** entry `homeVillage` is resolved modulo the world's actual village count at spawn, so a roster survives regeneration into worlds with fewer villages.
