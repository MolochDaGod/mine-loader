---
name: WebGL unavailable in e2e tests
description: Playwright/headless test browser has no WebGL, so the 3D engine and anything gated on it can't be exercised in automated UI tests.
---

The voxel engine needs WebGL. The Playwright testing subagent's browser has WebGL disabled, so on `/play` the engine throws during context creation and renders its graceful WebGL fallback message instead of the canvas.

**Consequence:** any UI gated on a live engine instance is unreachable in e2e tests — e.g. the World Editor panel only mounts when `canvasRef.current?.engine` exists, so the editor toolbar/palette/share controls never appear under test. A test failing to "click Edit and see the editor panel" is almost always this environment limitation, NOT a real bug.

**How to verify those flows instead:** test the underlying API with curl (e.g. `POST/GET /api/worlds`) and verify non-engine UI (login, deep-link `?w=CODE` invite banner) via the screenshot tool, which renders fine. Don't chase the "Edit button does nothing" phantom.
