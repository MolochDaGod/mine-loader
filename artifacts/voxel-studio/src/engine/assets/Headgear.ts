import * as THREE from "three";

// ---------------------------------------------------------------------------
// Headgear — procedural voxel helmet props attached to a character's head bone.
// We deliberately build the helmet from real boxes (voxel-styled) instead of
// pasting the flat 2D emblem onto the 3D head: a billboarded PNG looks wrong on
// a moving character, while a chunky gold helm reads correctly from every angle
// and matches the game's voxel aesthetic. The 2D emblem stays as the inventory
// icon; this is its in-world 3D form.
//
// The mesh is built around the origin in a ~1.6-unit-wide local space; the
// caller attaches it with `fitWorldSize` so it is scaled to the head regardless
// of how much the host rig was scaled.
// ---------------------------------------------------------------------------

export interface HelmetMesh {
  object: THREE.Object3D;
  dispose: () => void;
}

const GOLD = "#e0a92e";
const GOLD_DARK = "#b07d1d";
const HORN = "#f3dda0";

/** Build a gold horned voxel helmet centered on the origin. */
export function buildVoxelHelmet(): HelmetMesh {
  const group = new THREE.Group();
  group.name = "voxel-helmet";

  const unit = new THREE.BoxGeometry(1, 1, 1);
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.55, roughness: 0.35 });
  const goldDark = new THREE.MeshStandardMaterial({ color: GOLD_DARK, metalness: 0.6, roughness: 0.4 });
  const horn = new THREE.MeshStandardMaterial({ color: HORN, metalness: 0.3, roughness: 0.5 });

  const add = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(unit, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    group.add(m);
  };

  // Skull cap (rounded by stacking narrower blocks toward the crown).
  add(gold, 0, 0.5, -0.02, 0.66, 0.22, 0.66);
  add(gold, 0, 0.3, 0, 0.84, 0.26, 0.86);
  add(goldDark, 0, 0.08, -0.12, 0.86, 0.34, 0.58);

  // Brow / visor band across the front.
  add(goldDark, 0, 0.16, 0.38, 0.86, 0.2, 0.16);
  // Nose guard down the middle of the face.
  add(gold, 0, -0.04, 0.45, 0.12, 0.42, 0.12);

  // Two stepped horns sweeping up and out from each temple.
  const buildHorn = (s: number) => {
    add(goldDark, s * 0.46, 0.36, 0.02, 0.2, 0.2, 0.2);
    add(horn, s * 0.6, 0.56, 0.02, 0.17, 0.18, 0.17);
    add(horn, s * 0.71, 0.78, 0.02, 0.14, 0.18, 0.14);
    add(horn, s * 0.78, 1.0, 0.02, 0.11, 0.2, 0.11);
  };
  buildHorn(1);
  buildHorn(-1);

  const dispose = () => {
    unit.dispose();
    gold.dispose();
    goldDark.dispose();
    horn.dispose();
  };

  return { object: group, dispose };
}
