---
name: Voxel engine headless testing
description: How to unit-test the voxel engine and game persistence under vitest/jsdom.
---

# Testing the voxel engine + game state

The voxelcraft package runs vitest in jsdom (`vitest.config.ts` uses the react
plugin for JSX and a setup file). Two non-obvious hurdles when testing the 3D
engine headlessly — both are already solved, keep them in place:

**Mock `THREE.WebGLRenderer`.** jsdom has no GPU/WebGL, so the real renderer
throws in its constructor. The engine test uses `vi.mock("three", ...)` that
spreads `importActual` and replaces only `WebGLRenderer` with a no-op class
(setSize/render/dispose/getContext stubs). Everything else (scene graph,
listeners, mode logic) stays real.

**Stub the 2D canvas context.** `HTMLCanvasElement.getContext("2d")` returns
null in jsdom, but the engine draws its sky gradient during construction
(`resize()` → `drawSky()`). The setup file (`src/test/setup.ts`) overrides
`getContext` to return a Proxy that no-ops every method and returns a
gradient-like object for `createLinearGradient`. Don't call `generate()` in
tests — that path does heavy 2D texture work; constructing + setMode is enough.

**Why:** these tests guard the two invariants that were real bugs — `dispose()`
must remove every window/document listener it added and release pointer lock,
and `flushScene()` must write through to localStorage synchronously so an
immediate logout/autosave can't persist a stale (pre-edit) scene.

**How to apply:** the dispose test spies on window/document add/removeEventListener
and asserts symmetry. The persistence test drives `useGame` via
`renderHook`/`act`. Run with `pnpm --filter @workspace/voxelcraft run test`;
it's registered as the `test` validation alongside `typecheck`.
