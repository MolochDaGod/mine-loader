---
name: Shared offscreen WebGL icon renderer
description: Pattern + pitfall for rendering 3D models to cached PNG data-URL icons with one reused renderer.
---

Rendering many 3D models to small PNG icons (e.g. inventory/hotbar) is done with ONE shared offscreen `WebGLRenderer` + `Scene` + `Camera`, reused across all icons, with results cached per model key. Init is attempted once; if WebGL is unavailable the renderer stays null and callers fall back to an emoji/text icon.

**Pitfall:** Each render temporarily adds a `holder` to the shared scene, frames the camera to its bbox, renders, and reads `toDataURL()`. The temp holder MUST be removed in a `finally`, not only on the success path.

**Why:** `renderer.render()` or `toDataURL()` can throw (WebGL context loss / driver instability). A success-only `scene.remove()` leaves the holder orphaned in the shared scene, contaminating every subsequent icon render.

**How to apply:** Wrap the add/render/read in `try { scene.add(holder); ... } finally { scene.remove(holder); }`. Keep an outer try/catch returning null for graceful fallback.
