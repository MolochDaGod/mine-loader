---
name: API rate limiting behind Replit's proxy
description: Why the Express api-server must set `trust proxy` for its per-IP rate limiters to work in production.
---

The api-server rate-limits some routes (NPC chat, world shares) by `req.ip`.

**Rule:** `app.set("trust proxy", true)` MUST be set in `app.ts` before those
limiters run.

**Why:** All Replit traffic (dev preview AND published deployment) arrives through
a shared reverse proxy. Without `trust proxy`, Express reports the proxy's IP as
`req.ip` for every request, so all users collapse into a single rate-limit bucket —
in production this throttles everyone together (mass spurious 429s) and makes the
abuse control useless. The route unit tests already assumed this by calling
`app.set("trust proxy", true)` on their minimal test apps; the real app was missing it.

**How to apply:** Keep `trust proxy` set whenever any route keys behavior off
`req.ip` (rate limiting, per-client throttles). Don't remove it.
