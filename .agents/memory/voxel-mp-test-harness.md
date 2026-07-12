---
name: Headless multiplayer verification harness
description: How to verify two-client shared-world behavior (gear sync etc.) without real Grudge accounts or a GPU browser.
---

# Verifying multiplayer live without real accounts or WebGL

**Auth stub:** the api-server verifies bearer tokens against `GRUDGE_API_BASE/api/auth/me`. Point the dev env var `GRUDGE_API_BASE` at a tiny local HTTP stub (`.local/grudge_stub.mjs`, port 5999) that maps `testtok-<name>` → user `test-<name>`, run it as a temporary workflow, restart the API server. **Remove the workflow + env var and restart the API server when done** — otherwise dev auth stays stubbed.

**Browser client seeding:** the app picks up a session from localStorage key `voxelrealms.account` (an `AccountState` JSON with `sessionToken`), NOT the raw `voxelrealms.grudge` key. Seed it, then navigate to `#/lobby` → "Enter" on the public world → the shared-world panel ("🌐 Enter the shared world").

**Second player:** a Node WS bot (`.local/gear_bot.mjs`) joins `ws://localhost:80/api/world?token=testtok-<name>` (no `world` param = the public MAIN world, same room the lobby's Public "Enter" joins) and cycles state every few seconds. Run it as a temp workflow — plain bash background processes die between tool calls.

**Headless browser constraint:** the testing subagent's browser has NO WebGL → the engine never boots and engine-side hooks never fire. Verify at the network boundary instead: the hooks log `[eq-net] …` and append to `window.__eqNetLog` when a peer's gear changes, gated by localStorage `voxelrealms.debug.eq = "1"` (NOT `import.meta.env.DEV` — see vitest-node-env.md, DEV is false here even under `vite dev`). Have the tester read `window.__eqNetLog` rather than rely on console capture.

**P2P co-op** can't run headlessly (needs the engine on both ends); pin its wiring with the mocked-session unit test (`useCoop.test.tsx`) — Trystero relays JSON opaquely, so the schema-stripping risk exists only on the WS world-server path.

**Why:** first attempt used the wrong localStorage key, second relied on `import.meta.env.DEV`, third on console capture — each failed silently. The combination above is the one that works.
