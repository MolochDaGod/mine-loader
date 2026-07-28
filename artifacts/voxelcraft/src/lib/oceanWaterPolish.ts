/**
 * Ocean water polish for pirate / coastal maps.
 * Large translucent plane with animated Gerstner-ish vertex + caustic tint
 * (showcase feel from threejsresources "Pirates in the sea").
 *
 * Does not replace voxel water columns — sits as a visual overlay at waterLevel.
 */
import * as THREE from "three";

const VERT = /* glsl */ `
uniform float uTime;
uniform float uAmp;
varying vec2 vUv;
varying float vWave;

void main() {
  vUv = uv;
  vec3 p = position;
  float w1 = sin(p.x * 0.08 + uTime * 1.1) * cos(p.z * 0.07 + uTime * 0.9);
  float w2 = sin(p.x * 0.15 - uTime * 1.4 + p.z * 0.11) * 0.45;
  vWave = w1 + w2;
  p.y += vWave * uAmp;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform float uOpacity;
varying vec2 vUv;
varying float vWave;

void main() {
  float foam = smoothstep(0.35, 0.95, vWave);
  // cheap caustic scroll
  float c =
    sin(vUv.x * 40.0 + uTime * 2.0) *
    sin(vUv.y * 36.0 - uTime * 1.6) * 0.5 + 0.5;
  vec3 col = mix(uDeep, uShallow, foam * 0.55 + c * 0.2);
  col += vec3(0.15, 0.25, 0.3) * foam * 0.35;
  gl_FragColor = vec4(col, uOpacity);
}
`;

export interface OceanWaterPolishOpts {
  size?: number;
  segments?: number;
  amp?: number;
  opacity?: number;
  deep?: number;
  shallow?: number;
}

export class OceanWaterPolish {
  mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private time = 0;

  constructor(opts: OceanWaterPolishOpts = {}) {
    const size = opts.size ?? 220;
    const segs = opts.segments ?? 64;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAmp: { value: opts.amp ?? 0.22 },
        uDeep: { value: new THREE.Color(opts.deep ?? 0x0a3a5c) },
        uShallow: { value: new THREE.Color(opts.shallow ?? 0x3a9ec8) },
        uOpacity: { value: opts.opacity ?? 0.72 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = "ocean-water-polish";
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
  }

  setWaterLevel(y: number): void {
    this.mesh.position.y = y + 0.08;
  }

  setCenter(x: number, z: number): void {
    this.mesh.position.x = x;
    this.mesh.position.z = z;
  }

  update(dt: number): void {
    this.time += dt;
    this.mat.uniforms.uTime.value = this.time;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}

/** Maps that get the showcase ocean plane (not every desert arena). */
export const OCEAN_POLISH_MAP_IDS = new Set([
  "pirate-test-island",
  "water-taiga-village",
  "coastal-survival",
  "reef-underwater-garden",
  "turtle-islands",
]);

export function wantsOceanPolish(mapId: string | undefined | null): boolean {
  if (!mapId) return false;
  if (OCEAN_POLISH_MAP_IDS.has(mapId)) return true;
  return /pirate|coast|ocean|island|reef|turtle|taiga|water/i.test(mapId);
}
