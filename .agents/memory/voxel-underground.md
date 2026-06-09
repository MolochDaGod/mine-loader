---
name: Voxel underground realm
description: Durable rules for the negative-Y underground realm, lava block, Y-pinned foes, fluid swimming, and camera collision in artifacts/voxelcraft voxelEngine.ts.
---

# Voxel Realms — underground realm + fluid/camera rules

The engine (`artifacts/voxelcraft/src/lib/voxelEngine.ts`) extends terrain BELOW y=0 into an
underground realm. Key invariants future work must preserve:

- **Negative-Y plumbing is gated by a floor constant.** Column generation and
  `makeLookup` must allow y down to the world-floor constant. If you add any guard
  that assumes `y >= 0`, the underground realm silently disappears. The kill/respawn
  plane MUST stay BELOW the world floor, or players fall through the realm and die.

- **Lava is non-solid for collision but opaque visually.** This asymmetry is
  intentional: `solidAtCell` treats lava like water (you can fall/swim into it), but it
  renders as an emissive opaque terrain block. Don't "fix" one side to match the other.

- **The play-mode fluid block handles BOTH sea water and lava in one path.** Water is
  detected from the terrain column vs `waterLevel`; lava is sampled per-cell via the
  block lookup at the player's feet/knees and floats the player to the lava-column top.
  Space = swim up, `C` = swim down. `C` is NOT swallowed in `onKeyDown` (only e/v/f/q/r
  are intercepted) — it falls through to the `playKeys` map. Lava applies damage-over-time
  on an accumulator (don't forget to reset the accumulator when leaving lava).

- **Underground entities are Y-pinned, surface entities terrain-follow.** Spawn helpers
  take an optional `forceY` that pins Y and skips the surface/water gating; patrols carry
  a fixed-Y and foes a `groundY`. When pinned, patrol-wander and `stepFoeToward` must skip
  the surface-snap AND the cliff/water walkability test, and foe LOS goes distance-only.
  **Why:** the cliff/water tests and surfaceY snapping assume a heightmap surface and would
  yank cave foes up to the surface or jam them. Keep these guards behind the pinned check so
  surface foes are never affected.

- **Foe engagement is horizontal-distance only — gate it vertically.** `updateFoes`
  measures `dist = hypot(dx,dz)` (no Y). Aggro/LOS/strike must ALSO require the player and
  foe to be within a small vertical band (`inVertRange = |playerY - foeY| < ~5`).
  **Why:** Y-pinned underground foes use distance-only awareness (no terrain LOS), so a foe
  far below the player's X/Z column would otherwise aggro, "reach", and strike UP THROUGH the
  floor on cooldown — invisible, constant, source-less health drain (reads as "blocks hurt me").
  **How to apply:** keep the vertical gate on the `los` condition AND both strike-damage
  branches (melee + boss AOE). Surface foes terrain-follow so their dy is naturally small —
  the gate never affects them.

- **Camera collision must sample full 3D solids, not the heightmap.** `cameraCollide`
  marches the boom back testing `solidAtCell(floor x,y,z)` so the third-person camera
  doesn't clip through cave ceilings/walls underground. It returns a hard minimum (≈1.4) so
  the boom can't collapse to zero. A surfaceY-only version (the old one) fails underground.

- **Boats need a non-FPS camera to see over the bow.** The boat update supports a raised
  first-person eye AND a third-person chase camera positioned behind/above `boatHeading`,
  selected by the same `camView` toggle (V) as on-foot.
