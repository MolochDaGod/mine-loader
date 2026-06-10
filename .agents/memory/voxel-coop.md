---
name: Voxel co-op multiplayer (WebRTC P2P)
description: Browser-hosted serverless co-op for Voxel Realms — Trystero P2P, host-authority handshake, and the invariants that keep it safe.
---

# Browser-hosted co-op (no game server)

Co-op is peer-to-peer over WebRTC via **Trystero** (`trystero/nostr`), signaling on
public relays — there is NO Replit/Node server in the loop. The host's browser is
the world authority. This was a deliberate user choice (co-op now, PvP later;
self-host from each player's browser, no ngrok).

## Trystero API shape (the modern one)
- `room.makeAction(ns)` returns an **object** `{ send, onMessage }` — NOT the classic
  `[send, get]` tuple. `onMessage` is an assignable property. `send(data,{target?})`.
- `room.onPeerJoin` / `onPeerLeave` are assignable props; `joinRoom({appId}, code)`; `selfId`.
- No bundled `.d.ts` — we ship an ambient module decl. Do NOT constrain action
  payloads to a `DataPayload`/string-index type; that rejects plain typed
  interfaces for no runtime benefit (Trystero serializes any JSON-able value).

## World-authority handshake (don't regress)
- Joiner sends a `req` to peers on join; the **host** (and only the host, gated by
  `isHost`) replies with a `world` snapshot targeted to that peer.
- Joiner accepts `world` only from the **first responder** (locked into `hostId`)
  and only once. Any later or non-host `world` push is ignored. Without this lock,
  any peer could force a world-regenerate on other joiners.

## Invariants that bite if broken
- **Gate every inbound action `onMessage` with `if (this.left) return`.** Trystero
  packets can arrive during/after `room.leave()`; un-gated handlers mutate engine
  state after leaving or bleed into the next session.
- The engine deliberately does **not** import `coop.ts` (it declares its own
  `RemotePlayerState`/`RemoteBlockEdit`, structurally identical to coop's
  `PeerTransform`/`BlockMsg`). Keeps Trystero out of the headless vitest module
  graph. Keep these shapes in lockstep.
- Local block edits relay through the engine's `onBlockEdit` choke-point, guarded
  by `applyingRemote` so a remotely-applied block never re-broadcasts (echo loop).
- There are THREE host→peer world channels, keep them distinct: `world` (full
  snapshot: params + scene, on join + regenerate/TOD), `block` (single live
  terrain edit), and `scene` (live authored content — props/npcs/colliders/
  triggers/paths/spawn, host-only, **blockEdits stripped** since terrain owns its
  own `block` channel). `scene` mirrors `world`'s authority lock (only the locked
  host accepted; joiners never send). Joiner applies via `applyRemoteScene`, which
  adopts authored content but **preserves the joiner's local blockEdits**.
- Remote avatars are tinted `box_hero` clones — **detach, never dispose** (shared
  templates). Only the per-avatar name-label sprite/texture/material are owned and
  disposed on teardown. `generate()` wipes `entityGroup`, so avatar meshes are
  cleared and rebuilt by the render tick from the kept `remoteStates`.
- The React `relayBlock` callback is set **once** on `engine.onBlockEdit`, so it
  must be stable (`useCallback([])`) and read the live session via a ref.

## Combat sync (host-authority foes)
- **Foe array indices are the cross-peer identity.** Host and peer both build `foes[]`
  in the same deterministic `buildFoes` order (procedural patrols, then authored), so
  a snapshot/hit referenced by index `i` lines up on both sides. No per-foe UUIDs.
- Host is the foe authority: it runs `updateFoes` AI, then broadcasts
  `getFoeSnapshots()` (live/visible foes only) at the same 15Hz transform interval.
  Peers' `updateFoes` short-circuits to `applyRemoteFoeStates` (lerp pos/yaw, adopt
  hp/state) — peers NEVER run foe AI.
- Damage flows one way: a **peer** that lands a melee/projectile hit does NOT damage
  its local foe — it fires `onCoopHit{i,dmg}` (relayed to host, targeted at `hostId`),
  plays only local hit FX, and lets the host's next snapshot reflect the new hp/death.
  The **host** applies relayed hits via `applyRemoteHit` (real `damageFoe`).
- Player attacks/shots broadcast as `onCoopAction` (melee/shoot) → peers render a
  cosmetic-only `coopProjectiles[]` + remote-avatar attack anim (no damage on the
  peer side). Transient (non-persistent) mining broadcasts via `onCoopTransient`
  (distinct from the persistent-edit `onBlockEdit` choke-point).
- Engine still doesn't import `coop.ts`: it declares its own `FoeSnapshot`/`CoopAction`/
  `CoopHit`; coop.ts mirrors them as `FoeSnapMsg`/`ActionMsg`/`HitMsg`. Keep in lockstep.
- `setCoopRole(active, isHost)` toggles the peer/host gates; reset to `(false,false)`
  on leave and cleared in enterPlay/exitPlay/dispose.

## Foe→player targeting (multi-player)
- The host (foe authority) targets ANY connected player: its own local player plus
  every **embodied + alive** peer (from the broadcast transforms). Each foe picks the
  nearest player per tick. A foe's strike routes damage to whoever it hit.
- Local-player hits apply on the host (its own armor / dodge i-frames / parry-stagger).
  Peer hits are relayed host→peer via a **targeted** `phit` action (`onCoopPlayerHit`
  → `applyRemotePlayerHit`); the PEER applies it with its own `damagePlayer`, so peer
  armor + dodge i-frames work. `phit` carries `{i (foe index), dmg, aoe}`. Peer
  death/respawn run locally and mirror back via `dead` in the transform, so the host
  stops targeting a dead peer until it respawns.
- **Peer parry now staggers the foe.** When a relayed `phit` arrives and the peer's
  parry window (`playParryT > 0`) is still open (and it's not an unblockable `aoe`
  slam), the peer negates the blow and reports back via a **peer→host** `pparry`
  action (`onCoopPlayerParry` → `applyRemotePlayerParry`); the host (foe authority)
  staggers that foe and re-broadcasts. Works because the host→peer windup snapshot
  and the peer→host parry report cancel one-way latency, so the peer's window-vs-strike
  timing matches a local player's. AOE slams stay dodge-only (parry ignored).
- `phit` is host-authoritative the same way `foes` is: peers accept it only from the
  locked `hostId`. `pparry` mirrors `hit` (peer→host, host-only, targeted at `hostId`).
  Keep `PlayerHitMsg`/`PlayerParryMsg` (coop.ts) in lockstep with the engine callbacks.

## Player-vs-player (party-gated PvP)
- PvP is **symmetric and NOT host-authoritative** (unlike foe→player `phit`): any peer
  may damage any other peer. The attacker's client is the authority on its own swing —
  it detects the hit locally and relays a targeted `pvp`/`PvpHitMsg{dmg}` to the victim,
  who applies it with its **own** `damagePlayer` (own armor / dodge i-frames / death).
  No host/peer role gate on send or receive — only `if (this.left) return`.
- **Party rule:** two players are friendly iff they share the same NON-empty party tag.
  Null/empty party = no team = open to PvP vs everyone (including other solo players).
  Friendlies are filtered at the ATTACKER's side (`samePartyAs`) so a friendly hit is
  never even relayed. The local tag lives in the engine (`localParty`, set via
  `setLocalParty`) and rides along in the player transform (`PeerTransform.party` ↔
  `RemotePlayerState.party`) so every peer knows everyone's team.
- All three player-sourced damage paths route through ONE helper `hitRemotePlayers(dmg,
  test)` (skips !embodied/dead/same-party, prefers smoothed avatar pos): melee cone
  (aimForward + ATTACK_REACH/ARC), projectiles (radius ~1.1, before terrain test —
  only the REAL `updateProjectiles`, never the cosmetic `updateCoopProjectiles`), and
  traps (bomb AOE / fire DoT / spike-snare via `pvpNearTrap` arming + in-radius damage).
- UI: party tag input in `CoopPanel` (live/in-room section) → `useCoop.setParty`. Tag is
  uppercased/alnum/≤12. Party persists across leave (a player preference, not reset).

## Implemented (formerly excluded)
- PvP (player-vs-player damage) is IN via the party system above.
- Peer parry staggering a foe is IN: a peer reports a perfect parry of a foe to the
  host (the foe authority) via the `pparry` channel / `onCoopPlayerParry` →
  `applyRemotePlayerParry`, which staggers the foe and re-broadcasts its state,
  mirroring the local player's parry-stagger.
