/**
 * Dense Three.js grass field for island green pads.
 * Instanced blades + wind-sway ShaderMaterial (no external textures).
 */
import * as THREE from "three";

export interface GrassFieldOptions {
  /** World-space center of the field */
  center: { x: number; y: number; z: number };
  /** Half-width / half-depth of scatter box */
  halfExtents: { x: number; z: number };
  /** Blade instance count (dense default) */
  count?: number;
  /** Blade height scale */
  height?: number;
  /** Base green tint */
  color?: number;
  /** Tip green (brighter) */
  tipColor?: number;
  /** RNG 0..1 */
  rng?: () => number;
}

export interface GrassFieldHandle {
  group: THREE.Group;
  update: (timeSec: number) => void;
  dispose: () => void;
}

const bladeVert = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vY;
  uniform float uTime;
  uniform float uWind;
  void main() {
    vColor = aColor;
    vY = position.y;
    vec3 pos = position;
    float sway = sin(uTime * 1.7 + aPhase) * uWind * pos.y * pos.y;
    pos.x += sway;
    pos.z += cos(uTime * 1.3 + aPhase * 0.7) * uWind * 0.55 * pos.y * pos.y;
    pos *= aScale;
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const bladeFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vY;
  void main() {
    // denser base, brighter tip — soft alpha at edges of blade width via y fade
    float tip = smoothstep(0.0, 1.0, vY);
    vec3 col = mix(vColor * 0.72, vColor * 1.15, tip);
    float alpha = 0.92 - tip * 0.08;
    gl_FragColor = vec4(col, alpha);
  }
`;

function makeBladeGeometry(): THREE.BufferGeometry {
  // Thin double-sided quad blade (two triangles), height 1, width 0.12
  const geo = new THREE.BufferGeometry();
  const hw = 0.06;
  const h = 1.0;
  const positions = new Float32Array([
    -hw, 0, 0,
    hw, 0, 0,
    0, h, 0,
    -hw * 0.7, 0, 0.01,
    hw * 0.7, 0, 0.01,
    0, h * 0.95, 0.01,
  ]);
  const indices = new Uint16Array([0, 1, 2, 3, 4, 5]);
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Scatter a dense grass field around a meadow center.
 */
export function createDenseGrassField(opts: GrassFieldOptions): GrassFieldHandle {
  const count = opts.count ?? 4200;
  const height = opts.height ?? 0.55;
  const rng = opts.rng ?? Math.random;
  const base = new THREE.Color(opts.color ?? 0x3d8c2e);
  const tip = new THREE.Color(opts.tipColor ?? 0x7dcc45);

  const geo = makeBladeGeometry();
  const mat = new THREE.ShaderMaterial({
    vertexShader: bladeVert,
    fragmentShader: bladeFrag,
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 0.35 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = true;
  mesh.name = "island_dense_grass";

  const dummy = new THREE.Object3D();
  const scales = new Float32Array(count);
  const phases = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const cx = opts.center.x;
  const cy = opts.center.y;
  const cz = opts.center.z;
  const hx = opts.halfExtents.x;
  const hz = opts.halfExtents.z;

  for (let i = 0; i < count; i++) {
    // denser toward center (smooth meadow), thinner near edges
    const u = rng() * 2 - 1;
    const v = rng() * 2 - 1;
    const fall = 1 - Math.min(1, Math.hypot(u, v) * 0.92);
    if (fall < 0.08 && rng() > 0.35) {
      // leave sparse edges
      scales[i] = 0.01;
      dummy.position.set(cx, cy - 10, cz);
      dummy.scale.setScalar(0.01);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      phases[i] = rng() * Math.PI * 2;
      colors[i * 3] = base.r;
      colors[i * 3 + 1] = base.g;
      colors[i * 3 + 2] = base.b;
      continue;
    }
    const x = cx + u * hx;
    const z = cz + v * hz;
    const s = height * (0.55 + rng() * 0.7) * (0.55 + fall * 0.55);
    scales[i] = s;
    phases[i] = rng() * Math.PI * 2;
    const t = rng();
    const c = base.clone().lerp(tip, t * 0.85);
    // slight hue variation
    c.offsetHSL((rng() - 0.5) * 0.06, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.08);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    dummy.position.set(x, cy, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, (rng() - 0.5) * 0.15);
    dummy.scale.set(0.7 + rng() * 0.5, 1, 0.7 + rng() * 0.5);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.geometry.setAttribute(
    "aScale",
    new THREE.InstancedBufferAttribute(scales, 1),
  );
  mesh.geometry.setAttribute(
    "aPhase",
    new THREE.InstancedBufferAttribute(phases, 1),
  );
  mesh.geometry.setAttribute(
    "aColor",
    new THREE.InstancedBufferAttribute(colors, 3),
  );

  const group = new THREE.Group();
  group.name = "island_grass_field";
  group.add(mesh);

  return {
    group,
    update(timeSec: number) {
      mat.uniforms.uTime.value = timeSec;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      group.clear();
    },
  };
}
