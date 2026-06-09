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
