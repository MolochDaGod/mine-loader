---
name: Voxel third-person true-aim crosshair
description: How aim must be derived so the screen-center crosshair matches where shots/mining actually land in both first- and third-person.
---

# Third-person true-aim (crosshair parallax)

**Rule:** any aim-dependent action (projectile fire, mining/voxel raycast, melee
heading) must be derived from a ray whose ORIGIN is the camera position and whose
direction is `camera.getWorldDirection()` — i.e. the ray that actually passes
through the screen-center crosshair. Then fire/act from the muzzle/player toward
the first REAL hit along that ray (`crosshairTarget()`), not toward a fixed-distance
point and not along a player-eye ray.

**Why:** in third-person the camera sits behind + to the side of the player
(`CAM_SHOULDER` lateral + `camDist` back). Two earlier approaches both drifted:
- raycasting from the player eye along camera direction (parallel ray, offset
  origin) → mines/aims the wrong cell.
- aiming a projectile at a fixed point N units along the camera ray, then firing
  from the eye → only crosshair-true at exactly that one distance.
First-person is naturally correct because the camera ≈ the eye.

**How to apply:**
- `crosshairTarget(maxDist)` marches the camera ray vs terrain (voxel DDA) + foes
  (ray-sphere), returns the nearest real hit (far-point fallback). Projectiles fire
  eye→target; this converges on whatever the reticle covers at ANY distance.
- Mining (`raycastVoxel`) casts from the camera but gates the hit by distance from
  the PLAYER eye (`reachSq`) so the over-the-shoulder offset never extends dig range.
- `aimForward()` (melee cone / per-frame "can-hit" HUD / trap placement) is
  short-range, so it uses a short `crosshairTarget(40)` march — it runs every frame
  from `computeAiming()`, so don't give the per-frame path the full long march.
