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
- Remote avatars are tinted `box_hero` clones — **detach, never dispose** (shared
  templates). Only the per-avatar name-label sprite/texture/material are owned and
  disposed on teardown. `generate()` wipes `entityGroup`, so avatar meshes are
  cleared and rebuilt by the render tick from the kept `remoteStates`.
- The React `relayBlock` callback is set **once** on `engine.onBlockEdit`, so it
  must be stable (`useCallback([])`) and read the live session via a ref.

## v1 scope (intentionally excluded)
Foes/combat sync, transient play-mode mining sync, and PvP are OUT. Only persistent
editor block-edits + presence transforms + shared-world-on-join are in v1.
