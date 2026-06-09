---
name: Voxel first-person hand/view-model
description: Durable rules for the Play-mode first-person arm + held tool.
---

# First-person hand + held view-model

**Rule:** the persistent first-person arm and the swappable tool are SEPARATE
children of the single animated `heldHolder`. `setHeldItem()` must only
clear/replace the tool sub-holder — never `heldHolder` itself.

**Why:** the arm must survive item swaps (and show as a bare hand when nothing is
equipped). The earlier design cleared `heldHolder` on every swap, which would
delete the arm. Keeping both under one anchor also means every view-model
animation (bob/swing/parry/recoil/equip-dip/idle-sway) drives arm + tool together
for free.

**How to apply:** when adding new held-item behavior, write the animation onto
`heldHolder` (the shared anchor), and route any model swap through the tool
sub-holder. The procedural arm pose is reasoned, NOT WebGL-verified (headless
tests have no GL context — same caveat as `HUMANOID_FACE_YAW`); re-check facing/fit
in a real browser (enter Play, press V) and nudge the pose constants if it reads off.

**Grip alignment (two gotchas that made tools float/clip):**
1. Tool models are normalized vertical with the grip at their base (origin), but
   the `heldToolHolder` defaults to (0,0,0) while the fist (arm's hand block) is at
   ~(0.19,-0.18,-0.12) in heldHolder space — so a tool left at origin floats
   up-LEFT of the fist. Anchor each tool's grip into the hand via per-tool
   `pos` (see `heldGripFor()`).
2. The rest-pose anim block already rotates the whole `heldHolder` (arm + tool) by
   the big lower-right angle. `setHeldItem` must apply only a SMALL per-family grip
   tilt to the tool, NOT re-apply that same pose rotation — doing so double-rotates
   only the tool (the arm gets it once) and they diverge.
**Why:** `heldGripFor(key)` returns `{pos,rot(deg),scale}` per family
(sword/dagger/axe/pickaxe/shovel/heavy/bow/staff + generic). The crossbow is the
exception: its procedural VM is tuned to the holder origin, so it bypasses
`heldGripFor` and stays at (0,0,0). Exact degrees are still reasoned, not
browser-verified — confirm in Play+V.
