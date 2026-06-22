---
name: api-server runtime spine (events, worker, lifecycle)
description: How the api-server's event bus, background job worker, scheduler, lifecycle, and AI worker fit together — plus the shutdown-ordering invariant.
---

The api-server has a small in-process "runtime spine" under `src/runtime/` + `src/ai/` that backs the AI worker, event flow, and production-readiness endpoints.

## Design decisions (and why)
- **Event bus is in-process EventEmitter, NOT Redis/a broker.** The api-server is a single authoritative **Reserved-VM** process (same model as the persistent world). A broker would add ops + a split-brain risk for no gain. Producers `emit`, cross-cutting consumers (`eventLog` → counters → `/metrics`) `on`; they don't know about each other.
- **Job queue is in-memory; job results are ephemeral (lost on restart).** Fine because the only job type is regenerable AI output (`ai.generate`). If a job ever needs durability, that's a real schema/queue change, not a tweak.
- **Config is a LAZY singleton (`getConfig()`), not `export const config = loadConfig()`.** Eager resolution ran validation at import time and threw in tests (no `PORT`), failing any suite that transitively imported the module. Keep module import side-effect-free.
- **AI calls go through `aiService.runCompletion()`** (owns model id `claude-sonnet-4-6`, token default, rate-limit retry). NPC chat and the job worker both call it — don't re-inline `anthropic.messages.create` in routes.

## Shutdown-ordering invariant (don't regress)
All shutdown is centralized in `runtime/lifecycle.ts`: `onShutdown(name, fn)` hooks run in **registration order** on a single SIGTERM/SIGINT handler, then `process.exit(0)`. There must be exactly one signal handler (world/server.ts no longer registers its own `process.once`).

Registration order is load-bearing and is set by where each `onShutdown` call sits in `index.ts` vs `attachWorldServer`:
1. `scheduler` — stop recurring tasks (no new prune/background work)
2. `job-worker` — best-effort `drainJobs(timeout)` so in-flight AI jobs finish
3. `world-server` — registered *inside* `attachWorldServer`; final `flushAll()` so world state survives redeploy (THE persistent-world invariant)
4. `http-server` — `server.close()` last so in-flight requests finish

**Why:** world flush MUST run before http close and before `process.exit`, or a Reserved-VM redeploy loses authoritative world state. If you add new shutdown work, place its `onShutdown` call so it lands in the right slot (calls before `attachWorldServer(server)` run before the world flush; calls after run after).

## Endpoints added (production-readiness)
`/api/readyz` (DB-backed readiness, 503 when down — distinct from `/healthz` liveness), `/api/metrics` (uptime + event counters + queue stats), `/api/jobs/ai` (enqueue → `{id}`) + `/api/jobs/{id}` (poll). All OpenAPI-first + generated-zod validated; `/jobs/ai` is open (no auth) + per-IP rate-limited like `/npc/chat`. Note: orval does NOT generate a response zod for a 202, so the enqueue reply is built inline.
