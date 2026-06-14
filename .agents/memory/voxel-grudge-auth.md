---
name: Voxel Realms Grudge ID auth
description: Why auth is the hosted Grudge ID page (not Clerk), and the unverified token assumptions to suspect first on auth bugs.
---

# Grudge ID player identity

**Decision:** Voxel Realms authenticates via the **hosted Grudge ID page**, not
Replit-managed Clerk. The user chose this explicitly during planning, overriding
the original task's Clerk default. **Why it matters:** a code-review/heuristic
check that only sees the task spec will flag this as "should be Clerk" — it is
intentional drift, not a mistake. Don't switch to Clerk without a fresh user
decision.

The credential is the **session token** obtained by exchanging the short-lived
launch token (delivered via `postMessage`/redirect from the hosted page), not the
launch token itself.

## Unverified assumptions — suspect these FIRST on auth bugs
Built without a live Grudge account, so two things are assumed and must be
re-checked the moment a real login exists:
1. The launch-token exchange returns the session token **in its JSON body** (not
   only a Set-Cookie); the token field name is detected tolerantly.
2. Grudge's "who am I" endpoint accepts that token via `X-Session-Token` and/or
   `Authorization: Bearer` (both are sent for safety).

**How to apply:** if sign-in "works in the popup but the game never logs in" or
the server always 401s, debug these two assumptions before touching client wiring.

## Save identity
Player saves are keyed by stable Grudge user id (`grudge:<id>`) so they survive
display-name changes; first login adopts a legacy name-keyed save so no progress
is lost. The Postgres `players` table is **identity only** — saves stay
client-side localStorage (server-side save sync is a separate future task).
