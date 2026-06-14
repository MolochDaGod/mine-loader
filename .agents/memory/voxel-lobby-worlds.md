---
name: Voxel lobby & multi-world
description: How public/private worlds, membership, and invite links are gated across the lobby API and the realtime WS handshake.
---

# Lobby: public & private worlds

Voxel Realms has one always-on PUBLIC world (id = MAIN_WORLD_ID from
@workspace/world-protocol) plus player-owned PRIVATE worlds (id = randomUUID).
`ensurePublicWorld(MAIN_WORLD_ID, ...)` is called at server boot.

## Membership is enforced in TWO places — keep them in lockstep
1. The lobby HTTP API (`POST /lobby/join`, etc.) — requireAuth + canAccessWorld.
2. The realtime WS handshake in the persistent-world server — after auth it
   calls `canAccessWorld`. **Why:** the old code only 403'd non-main rooms; a
   client could otherwise open a WS straight to a private world id and bypass
   the HTTP join. Any new access rule must be added to BOTH paths or it's a hole.

**Why:** access control split across HTTP + WS is the easiest thing to regress.

## Invite links use hash routing on purpose
Frontend uses wouter `useHashLocation` (`wouter/use-hash-location`). Invite URLs
are `${origin}${pathname}#/join/<code>`. **Why:** hash routes are independent of
the artifact's mount/base path, so invite deep links survive any base prefix
(the artifact isn't always served from `/`).

## Auth → routing
- Grudge sign-in → `/lobby` (unless a `?w=` share link is present → `/play`).
- Offline guest → `/play` directly (lobby is a signed-in-only feature; it shows
  a "sign in to browse worlds" shell for guests).
- `currentWorld` (id/name/isPublic) persists to localStorage and is plumbed
  through useWorldServer → worldNet `worldId`; Game auto-joins it on WS ready.

## Rooms: load on demand, unload when idle
The world server loads a room into memory on first join and evicts it after it
sits empty past an idle window — EXCEPT the public world, which stays resident
("always-on"). **Why:** without eviction the room map grows unbounded as private
worlds accumulate. **How to apply:** eviction must flush dirty state first AND
re-check (empty + not dirty + still past idle) after the async flush, or a
just-rejoined room / a room whose flush re-queued on failure loses data.

## Gotchas worth keeping
- The orval-generated `useGet*` query hooks have no default queryKey — you must
  pass one in the hook's `query` options or typecheck fails.
- Express `req.params.*` is typed `string | string[]`; coerce before passing to
  DB helpers that expect a string.
