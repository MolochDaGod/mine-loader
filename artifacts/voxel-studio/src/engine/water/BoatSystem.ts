import * as THREE from "three";

// ---------------------------------------------------------------------------
// BoatSystem — a drivable parametric boat that floats on the voxel sea.
// ---------------------------------------------------------------------------
// The hull + benches are procedural meshes (ported from the reference's lathe-
// style geometry builders); the boat is NOT voxelized. Boats sit moored (visible,
// idle) at their harbor berth until the player boards one in play mode; while
// active the boat reads the engine's key set to steer (WASD / arrows) and
// applies lifelike pitch / roll / bobbing.
//
// It does not own a camera — the engine reuses its OrbitControls as a follow
// camera (see Engine.updateBoatRide). No buoyancy/voxel collision (out of
// scope): the boat floats at the voxel ocean's surface height.
// ---------------------------------------------------------------------------

export interface BoatConfig {
  speed: number;
  rotationSpeed: number;
  pitchAmount: number;
  rollAmount: number;
  bobbingHeight: number;
  bobbingSpeed: number;
  dynamicDepth: number;
}

export const DEFAULT_BOAT: BoatConfig = {
  speed: 6.0,
  rotationSpeed: 1.5,
  pitchAmount: 0.08,
  rollAmount: 0.06,
  bobbingHeight: 0.04,
  bobbingSpeed: 2.0,
  dynamicDepth: 0.03,
};

const HULL_CONFIG = {
  length: 2.4,
  width: 1.0,
  depth: 0.15,
  bowSharpness: 2.8,
  bowTaper: 0.98,
  bowStart: 0.2,
  sternSharpness: 4.0,
  sternTaper: 0.45,
  hullCurve: 8,
  segmentsX: 100,
  segmentsY: 50,
  hullThickness: 0.025,
};

export class BoatSystem {
  readonly mesh: THREE.Mesh;
  active = false;

  private readonly cfg: BoatConfig;
  private seaLevelY: number;

  // dynamics state (was userData in the reference)
  private steeringZ = 0;
  private currentPitch = 0;
  private currentRoll = 0;
  private bobbingZ = 0;
  private forwardInput = 0;
  private turnInput = 0;
  private elapsed = 0;

  // scratch (avoid per-frame allocation)
  private readonly _forward = new THREE.Vector3();
  private readonly _move = new THREE.Vector3();
  private readonly _euler = new THREE.Euler();

  constructor(scene: THREE.Scene, seaLevel: number, cfg: Partial<BoatConfig> = {}) {
    this.cfg = { ...DEFAULT_BOAT, ...cfg };
    this.seaLevelY = seaLevel;
    this.mesh = createBoat();
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  get position(): THREE.Vector3 {
    return this.mesh.position;
  }

  setSeaLevel(y: number): void {
    this.seaLevelY = y;
  }

  /** Park the boat visibly at a berth (idle until boarded). */
  moor(x: number, z: number, headingZ = 0): void {
    this.active = false;
    this.mesh.visible = true;
    this.mesh.position.set(x, this.seaLevelY + 0.05, z);
    this.steeringZ = headingZ;
    this.currentPitch = 0;
    this.currentRoll = 0;
    this.bobbingZ = 0;
    this.forwardInput = 0;
    this.turnInput = 0;
    this.mesh.rotation.set(-Math.PI / 2, 0, headingZ);
  }

  /** Hide the boat entirely (no open water to moor in). */
  hide(): void {
    this.active = false;
    this.mesh.visible = false;
  }

  /** Start/stop driving. The boat keeps its position + heading either way. */
  setActive(on: boolean): void {
    this.active = on;
    if (on) {
      this.mesh.visible = true;
      this.currentPitch = 0;
      this.currentRoll = 0;
      this.forwardInput = 0;
      this.turnInput = 0;
    }
  }

  /** Drive + animate the boat for one frame. */
  update(dt: number, keys: Set<string>): void {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;

    this.drive(dt, keys);

    // pitch (accelerating) + roll (turning) eased toward targets
    const PITCH = this.cfg.pitchAmount;
    const ROLL = this.cfg.rollAmount;
    const SMOOTH = 0.15;
    const targetPitch = -this.forwardInput * PITCH;
    const targetRoll = this.turnInput * ROLL;
    if (this.turnInput === 0) this.currentRoll *= Math.pow(0.05, dt);
    if (this.forwardInput === 0) this.currentPitch *= Math.pow(0.05, dt);
    this.currentPitch += (targetPitch - this.currentPitch) * SMOOTH;
    this.currentRoll += (targetRoll - this.currentRoll) * SMOOTH;

    this.mesh.rotation.x = -Math.PI / 2 - this.currentRoll;
    this.mesh.rotation.y = this.currentPitch;

    // gentle idle bob + a small dip when accelerating
    const bob = this.cfg.bobbingHeight * Math.sin(t * this.cfg.bobbingSpeed);
    const dip = Math.abs(this.forwardInput) * this.cfg.dynamicDepth;
    this.mesh.position.y = this.seaLevelY + 0.05 + bob - dip;

    this.bobbingZ = 0.02 * Math.sin(t * 1.5);
    this.mesh.rotation.z = this.steeringZ + this.bobbingZ;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    disposeMaterial(this.mesh.material);
    this.mesh.traverse((o) => {
      if (o === this.mesh) return;
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      disposeMaterial(m.material);
    });
  }

  // ------------------------------------------------------------- internals
  private drive(dt: number, keys: Set<string>): void {
    const { speed, rotationSpeed } = this.cfg;
    let forwardInput = 0;
    let turnInput = 0;

    if (keys.has("KeyA") || keys.has("ArrowLeft")) {
      this.steeringZ += rotationSpeed * dt;
      turnInput = 1;
    }
    if (keys.has("KeyD") || keys.has("ArrowRight")) {
      this.steeringZ -= rotationSpeed * dt;
      turnInput = -1;
    }

    this._move.set(0, 0, 0);
    const headingZ = this.steeringZ + this.bobbingZ;
    if (keys.has("KeyW") || keys.has("ArrowUp")) {
      this.heading(headingZ);
      this._move.add(this._forward);
      forwardInput = 1;
    }
    if (keys.has("KeyS") || keys.has("ArrowDown")) {
      this.heading(headingZ);
      this._move.sub(this._forward);
      forwardInput = -1;
    }

    if (this._move.lengthSq() > 0) {
      this._move.normalize().multiplyScalar(speed * dt);
      this.mesh.position.x += this._move.x;
      this.mesh.position.z += this._move.z;
    }

    this.forwardInput = forwardInput;
    this.turnInput = turnInput;
  }

  private heading(headingZ: number): void {
    this._forward.set(1, 0, 0);
    this._euler.set(this.mesh.rotation.x, this.mesh.rotation.y, headingZ);
    this._forward.applyEuler(this._euler);
    this._forward.y = 0;
    this._forward.normalize();
  }
}

// --------------------------------------------------------------- geometry
function createBoat(): THREE.Mesh {
  const hullGeo = createHullGeometry();
  const hullMat = new THREE.MeshStandardMaterial({
    color: "#8a5a2b",
    roughness: 0.7,
    metalness: 0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.2,
  });
  const boat = new THREE.Mesh(hullGeo, hullMat);
  boat.rotation.x = -Math.PI / 2;
  boat.position.y = 0.05;
  boat.receiveShadow = true;
  boat.castShadow = true;
  boat.name = "boat";

  const benchMat = new THREE.MeshStandardMaterial({
    color: "#7a4d24",
    roughness: 0.7,
    metalness: 0,
    envMapIntensity: 0.2,
  });
  const benchThickness = 0.03;
  const benchDepth = 0.22;

  const frontW = HULL_CONFIG.width * 0.79;
  const frontBench = new THREE.Mesh(
    createTrapezoidBench(frontW, frontW, benchDepth, benchThickness),
    benchMat,
  );
  frontBench.position.set(0.2, 0, 0.04);
  frontBench.castShadow = true;
  boat.add(frontBench);

  const backW = HULL_CONFIG.width * 0.7;
  const backBench = new THREE.Mesh(
    createTrapezoidBench(backW, backW * 1.1, benchDepth, benchThickness),
    benchMat,
  );
  backBench.position.set(-0.65, 0, 0.04);
  backBench.castShadow = true;
  boat.add(backBench);

  return boat;
}

function createHullGeometry(): THREE.BufferGeometry {
  const {
    length,
    width,
    depth,
    bowSharpness,
    bowTaper,
    bowStart,
    sternSharpness,
    sternTaper,
    hullCurve,
    segmentsX,
    segmentsY,
    hullThickness,
  } = HULL_CONFIG;

  const outer = new THREE.PlaneGeometry(length, width, segmentsX, segmentsY);
  const outerPos = outer.getAttribute("position");
  const outerVertices: THREE.Vector3[] = [];

  for (let i = 0; i < outerPos.count; i++) {
    const x = outerPos.getX(i);
    let y = outerPos.getY(i);
    const normX = x / (length / 2);
    const longTaper = Math.cos((normX * Math.PI) / 2);
    let z = -depth * Math.exp(-hullCurve * y * y) * longTaper;

    const dX = 15 * Math.min(Math.abs(x - length / 2), Math.abs(x + length / 2));
    const clampedDX = Math.min(dX, Math.PI);
    const dY = 15 * Math.min(Math.abs(y - width / 2), Math.abs(y + width / 2));
    const clampedDY = Math.min(dY, Math.PI);
    z += 0.06 * Math.max(Math.cos(clampedDX) + 1, Math.cos(clampedDY) + 1);

    if (normX > bowStart) {
      const adj = (normX - bowStart) / (1 - bowStart);
      y = y * (1 - Math.pow(adj, bowSharpness) * bowTaper);
    }
    if (normX < 0) {
      const sternFactor = Math.abs(normX);
      y = y * (1 - Math.pow(sternFactor, sternSharpness) * sternTaper);
    }

    outerPos.setXYZ(i, x, y, z);
    outerVertices.push(new THREE.Vector3(x, y, z));
  }

  outer.computeVertexNormals();
  const normalAttr = outer.getAttribute("normal");
  const innerVertices: THREE.Vector3[] = [];
  for (let i = 0; i < outerVertices.length; i++) {
    const n = new THREE.Vector3(normalAttr.getX(i), normalAttr.getY(i), normalAttr.getZ(i));
    innerVertices.push(outerVertices[i].clone().addScaledVector(n, hullThickness));
  }

  const vertices: number[] = [];
  for (const v of outerVertices) vertices.push(v.x, v.y, v.z);
  for (const v of innerVertices) vertices.push(v.x, v.y, v.z);

  const cols = segmentsX + 1;
  const indices: number[] = [];

  for (let row = 0; row < segmentsY; row++) {
    for (let col = 0; col < segmentsX; col++) {
      const a = row * cols + col;
      const b = row * cols + col + 1;
      const c = (row + 1) * cols + col + 1;
      const d = (row + 1) * cols + col;
      indices.push(a, b, c, a, c, d);
    }
  }

  const innerOffset = outerVertices.length;
  for (let row = 0; row < segmentsY; row++) {
    for (let col = 0; col < segmentsX; col++) {
      const a = innerOffset + row * cols + col;
      const b = innerOffset + row * cols + col + 1;
      const c = innerOffset + (row + 1) * cols + col + 1;
      const d = innerOffset + (row + 1) * cols + col;
      indices.push(a, c, b, a, d, c);
    }
  }

  for (let col = 0; col < segmentsX; col++) {
    const a = col;
    const b = col + 1;
    const c = innerOffset + col + 1;
    const d = innerOffset + col;
    indices.push(a, b, c, a, c, d);
  }
  for (let col = 0; col < segmentsX; col++) {
    const a = segmentsY * cols + col;
    const b = segmentsY * cols + col + 1;
    const c = innerOffset + segmentsY * cols + col + 1;
    const d = innerOffset + segmentsY * cols + col;
    indices.push(a, c, b, a, d, c);
  }
  for (let row = 0; row < segmentsY; row++) {
    const a = row * cols;
    const b = (row + 1) * cols;
    const c = innerOffset + (row + 1) * cols;
    const d = innerOffset + row * cols;
    indices.push(a, c, b, a, d, c);
  }
  for (let row = 0; row < segmentsY; row++) {
    const a = row * cols + segmentsX;
    const b = (row + 1) * cols + segmentsX;
    const c = innerOffset + (row + 1) * cols + segmentsX;
    const d = innerOffset + row * cols + segmentsX;
    indices.push(a, b, c, a, c, d);
  }

  outer.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createTrapezoidBench(
  frontWidth: number,
  backWidth: number,
  depth: number,
  thickness: number,
): THREE.BufferGeometry {
  const hf = frontWidth / 2;
  const hb = backWidth / 2;
  const hd = depth / 2;
  const ht = thickness / 2;
  const vertices = new Float32Array([
    -hd, -hf, ht,
    -hd, hf, ht,
    hd, -hb, ht,
    hd, hb, ht,
    -hd, -hf, -ht,
    -hd, hf, -ht,
    hd, -hb, -ht,
    hd, hb, -ht,
  ]);
  const indices = [
    0, 2, 1, 1, 2, 3,
    4, 5, 6, 5, 7, 6,
    0, 1, 5, 0, 5, 4,
    2, 6, 7, 2, 7, 3,
    0, 4, 6, 0, 6, 2,
    1, 3, 7, 1, 7, 5,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function disposeMaterial(mat: THREE.Material | THREE.Material[] | undefined): void {
  if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
  else mat?.dispose?.();
}
