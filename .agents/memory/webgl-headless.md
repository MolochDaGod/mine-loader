---
name: WebGL in headless test/screenshot browsers
description: The runTest (Playwright) and screenshot headless browsers lack a WebGL context; THREE.js apps must handle this.
---

# WebGL not available in headless browsers

The `runTest` (Playwright) and `app_preview` screenshot environments run a headless browser with NO WebGL context. `new THREE.WebGLRenderer(...)` throws "Error creating WebGL context", which Vite surfaces as a runtime-error overlay that blocks the whole page.

**How to apply:**
- Wrap engine/renderer construction (and async `generate()`) in try/catch and render a DOM fallback so the rest of the app stays testable.
- When writing test plans for THREE.js apps, tell the tester the 3D area showing a fallback is EXPECTED, and verify the surrounding DOM UI + API flows instead. The real user's browser has WebGL and renders fine.
