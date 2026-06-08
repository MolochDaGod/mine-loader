---
name: Held first-person view-model (THREE.js)
description: Why a first-person held item must be a child of the camera AND the camera must be in the scene graph.
---

THREE.js only renders objects reachable from the `Scene` graph. A `PerspectiveCamera` is NOT in the scene by default, so any object you parent to the camera will silently not render until you also `scene.add(camera)`.

**Rule:** To show a first-person held item (tool/weapon view-model) that tracks head movement, parent a holder Group to the camera, and add the camera to the scene once at construction.

**Why:** Parenting to the camera makes the item follow yaw/pitch automatically (no per-frame transform copy). But without the camera being in the graph, the child never draws — a confusing "no error, just invisible" failure.

**How to apply:** In the engine constructor: create `heldHolder` Group, `camera.add(heldHolder)`, and `scene.add(camera)`. Toggle `heldHolder.visible` per mode (e.g. only in first-person Play). Guard async model loads with a monotonic token so a stale template resolve doesn't reattach an old model. Keep clones detach-only (shared cached templates — never dispose).
