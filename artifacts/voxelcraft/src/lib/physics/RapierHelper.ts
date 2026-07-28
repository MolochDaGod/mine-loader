/**
 * RapierHelper — debug wireframe of Rapier colliders (Mine-Loader + fleet).
 * Gate with ?physicsDebug=1 or localStorage grudge_physics_debug=1.
 */
import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";

const COL = {
  static: 0x44e0ff,
  dynamic: 0xffaa33,
  kinematic: 0x88ff66,
  sensor: 0xff66cc,
};

export class RapierHelper {
  readonly group = new THREE.Group();
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private geo = new THREE.BufferGeometry();
  private mat: THREE.LineBasicMaterial;
  private lines: THREE.LineSegments;
  private maxLines = 8000;
  private enabled = true;
  private colorTmp = new THREE.Color();

  constructor(private getWorld: () => RAPIER.World | null | undefined) {
    this.group.name = "RapierHelper";
    this.mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      depthTest: true,
      transparent: true,
      opacity: 0.9,
    });
    this.lines = new THREE.LineSegments(this.geo, this.mat);
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
  }

  setVisible(v: boolean): void {
    this.enabled = v;
    this.group.visible = v;
  }

  update(): void {
    if (!this.enabled || !this.group.visible) return;
    const world = this.getWorld();
    if (!world) {
      this.geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(new Float32Array(0), 3),
      );
      return;
    }

    this.positions.length = 0;
    this.colors.length = 0;
    let count = 0;

    world.forEachCollider((col) => {
      if (count >= this.maxLines) return;
      const parent = col.parent();
      let kind: keyof typeof COL = "static";
      if (col.isSensor()) kind = "sensor";
      else if (parent?.isDynamic()) kind = "dynamic";
      else if (parent?.isKinematic()) kind = "kinematic";
      this.colorTmp.setHex(COL[kind]);

      const aabb = col.aabb();
      const min = new THREE.Vector3(aabb.mins.x, aabb.mins.y, aabb.mins.z);
      const max = new THREE.Vector3(aabb.maxs.x, aabb.maxs.y, aabb.maxs.z);
      this.pushAabb(min, max);
      count++;
    });

    const pos = new Float32Array(this.positions);
    const col = new Float32Array(this.colors);
    this.geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.geo.computeBoundingSphere();
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.group.clear();
  }

  private pushAabb(min: THREE.Vector3, max: THREE.Vector3): void {
    const c = [
      new THREE.Vector3(min.x, min.y, min.z),
      new THREE.Vector3(max.x, min.y, min.z),
      new THREE.Vector3(max.x, max.y, min.z),
      new THREE.Vector3(min.x, max.y, min.z),
      new THREE.Vector3(min.x, min.y, max.z),
      new THREE.Vector3(max.x, min.y, max.z),
      new THREE.Vector3(max.x, max.y, max.z),
      new THREE.Vector3(min.x, max.y, max.z),
    ];
    const e: [number, number][] = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];
    for (const [a, b] of e) {
      this.positions.push(c[a].x, c[a].y, c[a].z, c[b].x, c[b].y, c[b].z);
      const col = this.colorTmp;
      this.colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
  }
}

export function wantPhysicsDebug(): boolean {
  try {
    if (typeof window === "undefined") return false;
    const q = new URLSearchParams(window.location.search);
    if (q.get("physicsDebug") === "1" || q.get("rapierDebug") === "1") return true;
    if (q.get("physicsDebug") === "0") return false;
    // Editor mode often wants colliders visible
    if (q.get("mode") === "editor" && q.get("physicsDebug") !== "0") {
      return localStorage.getItem("grudge_physics_debug") !== "0";
    }
    return localStorage.getItem("grudge_physics_debug") === "1";
  } catch {
    return false;
  }
}
