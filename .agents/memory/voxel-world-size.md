---
name: Voxel world size & render distance
description: How playable-area size and render distance are configured, and the non-obvious places world size is (and isn't) set.
---

# World size

- The world is a **finite square** of side `CHUNK_SIZES[chunkIdx]` (`CHUNK_SIZES = [16,32,64,96,128,256,512,1024]`), **fully pre-generated client-side** (not streamed). Beyond the square is void, so the square *is* "the area you're allowed to be in."
- Stepping `chunkIdx` **+1 = 2× per side = 4× area**. So "make the map 4× larger" = `chunkIdx += 1`. Max idx 7 = 1024².
  - **Why it matters:** gen precomputes full-world arrays (`heights`/`biome`/`colMap`) for the whole square, so each +1 step ~4×s load time + memory. 1024² is the supported ceiling but is heavy on weak devices.

- **Client default world size** lives in THREE places that must move together: engine `DEFAULTS.chunkIdx` (voxelEngine.ts), `storage.ts defaultWorld()`, `worldShare.ts DEFAULT_WORLD`. Existing saves keep their stored `chunkIdx` — changing the default only affects new/default worlds.

- **Server (multiplayer) world size is set ONLY at creation** in `api-server/.../world/persistence.ts` (`loadOrCreateWorld`, `ensurePublicWorld`, `createPrivateWorld`). These historically defaulted to `chunkIdx: 0` (a tiny 16² world — a latent bug).
  - **Gotcha:** clients can NEVER change `chunkIdx` after creation — the `wmeta` message only carries `tod`. So if the creation default is wrong, every server world is wrong forever.
  - The always-on public world row is reasserted each boot via `ensurePublicWorld`'s `onConflictDoUpdate`; self-heal its size with `chunkIdx: sql\`GREATEST(<col>, N)\`` — **enlarge only** (shrinking would orphan out-of-bounds block edits).

# Render distance

- Single knob: `VIEW_DIST` in voxelEngine.ts. `FOG_NEAR/FOG_FAR`, `CAMERA_FAR`, the shadow camera bounds (±VIEW_DIST), and entity/prop distance-culling all derive from it.
  - **Why care:** raising it also enlarges the shadow-camera area (same shadow-map texture → softer shadows) and draw count. There is no FPS-adaptive logic — it's a fixed tuned value.
