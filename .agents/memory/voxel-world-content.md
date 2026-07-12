---
name: Pre-game world content setup
description: World content toggles (blocks/armor/weapons/items/NPCs/bosses/aggression) — where they live, how they gate the engine, and the shared-world pitfalls.
---

# Pre-game world content (Setup screen)

Content selections ride `SceneDoc.content` (clamp-normalized in `worldContent.ts` via `normalizeContent`; a fully-default config normalizes to **null** so default saves stay clean). They persist with the save and relay to joiners like any scene change.

## Rules / invariants

- **Engine gating is live-read from `this.scene_?.content`** each frame (loot filtering, aggression scaling) — spawn gating applies only at `generate()` time. `applyRemoteScene` replaces `scene_`, so no extra hooks are needed for multiplayer.
- **Aggression "passive" = scale 0**: foes never initiate, but still retaliate through the wakeFoes/damage → chase path. That asymmetry is intentional.
- **Shared worlds: the setup map must use the SERVER's seed/size**, not the local solo save's seed. The lobby API (`LobbyWorld`) carries `seed` + `chunkIdx` for exactly this; `CurrentWorld` (localStorage) stores them optionally (older blobs lack them — fall back to local seed).
  **Why:** the local `world.seed` is only overwritten by the server's on WS adoption *after* entering Play, so a setup preview drawn before that showed the wrong terrain.
- **Pending-content handoff for shared worlds:** Setup stashes `vr_pending_content:<worldId>` in sessionStorage (one-shot); Game's `onAdoptWorld` merges it into the adopted scene, **primes `lastSceneSig` with the merged sig**, then relays once. `sceneSigOf` must include `content` or the anti-echo signature misses content-only changes.
- **Offline guests route Login → /setup** (share links `?w=` still go straight to /play as joiners). The Lobby is signed-in-only, so /setup is the guests' only entry to content selection.
- Quick Play (lobby button / entering with defaults) bypasses setup; joiners always bypass (they adopt the owner's picks).
