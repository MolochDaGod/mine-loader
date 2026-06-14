---
name: Persistent world server
description: Server-authoritative shared voxel world (WS + Postgres) that coexists with P2P co-op — coexistence rule + stale-build debugging tell.
---

# Persistent world server (api-server WS)

A server-authoritative ONE shared world: WS at `/api/world` on the api-server,
world + per-player progress in Postgres, protocol adapted from the Trystero
co-op message shapes. It does NOT replace P2P co-op — both coexist.

## Coexistence rule (decision)
The engine's relay callbacks (onBlockEdit / onCoop* / onSceneChange / tod) are
routed to BOTH the co-op session and the persistent-world session. Each relay is
a no-op when its own session is inactive, so wiring both side-by-side is safe and
neither path swaps the other out.
**Why:** the task required keeping P2P co-op intact while adding the server world.
**How to apply:** when adding a new engine relay, wire it to both `coop.relay*`
and `worldNet.relay*`, don't pick one.

## Auth
WS handshake authenticates via a `?token=` query param (browsers cannot set an
Authorization header on a WebSocket handshake). Server verifies the Grudge
session, upserts the players row, then completes the upgrade. Offline guests have
no session token and cannot join.

## Foe authority
First-joined connection is elected foe-sim authority; on its disconnect the
next-oldest is promoted via a `role` message. Same model as co-op (host).

## Position restore (decision)
Server-saved player position is restored via `engine.restorePlayerTransform`:
applied immediately if already in Play, else stashed as a one-shot override
consumed by the next `enterPlay` (overrides the scene spawn for that entry only).
**Why:** persisting position is pointless unless the client re-spawns there; a
welcome can arrive before Play starts, so it must defer to the next entry.

## Crash-safe flush (decision)
The batched DB flush writes each piece (blocks/meta/scene/progress)
independently, and re-queues that piece into the room on a failed write — dirty
state is only cleared once its write commits. `take*()` clears the dirty queue,
so a naive flush that clears-then-writes loses data permanently on any transient
DB error. Progress requeue must NOT clobber a newer write that arrived for the
same player between the take and the failed flush.
Flush cycles must also be **serialized** (never overlap): a call made while one
is in flight awaits the in-flight one rather than starting a racing pass, or a
slow flush A can `requeue*` a stale snapshot over a newer value that flush B
already committed. Shutdown waits for the in-flight flush, then runs one final
guaranteed pass before dropping connections.
**Why:** a single brief DB hiccup (or an overlapping cycle) must not silently
drop or roll back authoritative world/player state. **How to apply:** any new
flushable dirty queue needs a matching `requeue*` and a failure-path test, and
must run inside the single serialized flush.

## Disconnect must persist progress on BOTH ends (decision)
Per-player progress is sent on a periodic interval, but that alone strands the
last few seconds of inventory/stats/position on logout. Both sides flush:
client flushes a final progress snapshot on hook unmount BEFORE closing the
socket (queued while OPEN, then `ws.close()` transmits it); server, on ws
"close", immediately persists that player's latest pending progress
(`takePlayerProgress(playerId)` → flush, requeue on failure) rather than waiting
for the periodic loop. `removePlayer` does NOT drop pendingProgress (keyed by
playerId, not connId), so a not-yet-flushed snapshot still survives to the
periodic loop as a backstop.
**Why:** "persist on change AND on disconnect" — the interval covers neither the
client's unsent tail nor immediate durability if the process restarts right
after a disconnect.

## Single-world milestone (decision)
The `?world=` query param is plumbed end-to-end so multiple rooms can be enabled
later, but for this milestone the WS upgrade refuses any id other than the one
shared world (`MAIN_WORLD_ID`) with a 403. **Why:** lazy `loadOrCreateWorld`
would otherwise let any authenticated user spin up unlimited world rows/rooms
(resource abuse). Re-enable multi-room by relaxing this gate + adding limits.

## Debugging tell: a WS upgrade returning 404 means stale server wiring
A WS connect that returns **HTTP 404** (rather than 401 for a bad token) means
the upgrade fell through to Express as a plain GET — i.e. the running process
predates the `http.createServer + attachWorldServer` wiring. Restart the
api-server workflow to pick up server-side changes; client (Vite) edits hot-
reload, but the bundled api-server does not.
