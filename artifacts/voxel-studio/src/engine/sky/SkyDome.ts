import * as THREE from "three";

// ---------------------------------------------------------------------------
// SkyDome — a procedural gradient sky sphere with a sun glow and night stars.
//
// The engine's scene used to rely on a flat dark `scene.background` colour,
// which read as "staring into darkness" during the lobby flyover. This dome
// gives the world a real sky: a zenith→horizon gradient that follows the
// day/night cycle, a soft sun disc + halo, and a cheap hash-based star field
// that fades in at night. It renders behind everything (BackSide, depthWrite
// off, renderOrder -1000) and re-centres itself on the active camera every
// frame via onBeforeRender, so it never clips and never parallaxes.
//
// Never imports Engine (one-way dependency rule). Engine drives it with
// `setDay(dayFactor, sunDir)` from its time-of-day hook and calls `dispose()`
// on teardown.
// ---------------------------------------------------------------------------

// Colour endpoints for the gradient (lerped by the day factor in the shader).
const DAY_ZENITH = new THREE.Color("#3f74c2");
const DAY_HORIZON = new THREE.Color("#a9c6e8");
const NIGHT_ZENITH = new THREE.Color("#04060f");
const NIGHT_HORIZON = new THREE.Color("#0b1226");

const VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    // Object space == direction space: the dome is a unit-ish sphere centred
    // on the camera, so the normalized local position is the view direction.
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uDayZenith;
  uniform vec3 uDayHorizon;
  uniform vec3 uNightZenith;
  uniform vec3 uNightHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uDay; // 0 = midnight … 1 = noon
  uniform float uTime; // seconds, drives slow cloud drift

  // Cheap direction hash for the star field.
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  // 2D value noise + 4-octave fbm for the cloud layer.
  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
      mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec2(17.3, 9.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = clamp(dir.y, -1.0, 1.0);

    // Gradient: horizon band widens near up=0, zenith takes over above.
    float t = pow(clamp(up, 0.0, 1.0), 0.55);
    vec3 zen = mix(uNightZenith, uDayZenith, uDay);
    vec3 hor = mix(uNightHorizon, uDayHorizon, uDay);
    vec3 sky = mix(hor, zen, t);
    // Below the horizon: darken toward the zenith tone so the underside of
    // the dome (visible past the island rim) doesn't glow brighter than land.
    if (up < 0.0) sky = mix(hor, zen * 0.6, pow(-up, 0.7));

    // Warm glow band hugging the horizon around the sun's azimuth — reads as
    // golden-hour light at mid day factors, subtle at noon, gone at night.
    float sunUp = clamp(uSunDir.y, 0.0, 1.0);
    float lowSun = uDay * (1.0 - smoothstep(0.15, 0.65, sunUp));
    vec2 dirXZ = normalize(dir.xz + vec2(1e-5));
    vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-5));
    float azim = clamp(dot(dirXZ, sunXZ) * 0.5 + 0.5, 0.0, 1.0);
    float band = exp(-abs(up) * 5.0) * pow(azim, 3.0);
    sky = mix(sky, vec3(0.98, 0.62, 0.36), band * lowSun * 0.55);

    // Cloud layer: fbm sampled on a flattened sky-plane projection so clouds
    // stretch naturally toward the horizon; two drift speeds fake depth.
    if (up > 0.015) {
      vec2 cp = dir.xz / (up + 0.18);
      float drift = uTime * 0.006;
      float base = fbm(cp * 0.55 + vec2(drift, drift * 0.35));
      float detail = fbm(cp * 1.45 - vec2(drift * 1.7, drift * 0.6));
      float cov = smoothstep(0.52, 0.74, base * 0.72 + detail * 0.28);
      // Fade at the horizon (haze) and thin straight overhead.
      cov *= smoothstep(0.015, 0.12, up) * (1.0 - 0.35 * t);
      // Day clouds are warm white lit by the sun side; night clouds are
      // faint blue-grey so the stars still own the sky.
      float sunDotC = clamp(dot(dir, uSunDir), 0.0, 1.0);
      vec3 dayCloud = mix(vec3(0.86, 0.88, 0.92), vec3(1.0, 0.98, 0.94), pow(sunDotC, 3.0));
      vec3 nightCloud = vec3(0.10, 0.12, 0.18);
      vec3 cloudCol = mix(nightCloud, dayCloud, uDay);
      sky = mix(sky, cloudCol, cov * mix(0.25, 0.85, uDay));
    }

    // Sun disc + halo, faded out at night.
    float sunDot = clamp(dot(dir, uSunDir), 0.0, 1.0);
    float disc = smoothstep(0.9994, 0.9998, sunDot);
    float halo = pow(sunDot, 220.0) * 0.5 + pow(sunDot, 24.0) * 0.12;
    sky += uSunColor * (disc + halo) * uDay;

    // Stars: sparse threshold on a direction hash, only above the horizon,
    // fading in as day fades out.
    float night = 1.0 - uDay;
    if (night > 0.35 && up > 0.02) {
      float h = hash(floor(dir * 220.0));
      float star = step(0.9985, h) * smoothstep(0.35, 0.8, night);
      // Twinkle-free constant brightness; horizon stars dimmer.
      sky += vec3(0.9, 0.93, 1.0) * star * (0.35 + 0.65 * t);
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export class SkyDome {
  private readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.SphereGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    // Radius must sit inside the camera far plane (1000) at every rig; the
    // dome follows the camera so the world's extent doesn't matter.
    this.geometry = new THREE.SphereGeometry(700, 32, 20);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uDayZenith: { value: DAY_ZENITH },
        uDayHorizon: { value: DAY_HORIZON },
        uNightZenith: { value: NIGHT_ZENITH },
        uNightHorizon: { value: NIGHT_HORIZON },
        uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.3).normalize() },
        uSunColor: { value: new THREE.Color("#fff2d6") },
        uDay: { value: 1 },
        uTime: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = "skyDome";
    this.mesh.renderOrder = -1000; // draw first, behind everything
    this.mesh.frustumCulled = false;
    // Re-centre on whichever camera is rendering, every frame, with no Engine
    // loop wiring: the dome is always "infinitely far away".
    const t0 = performance.now();
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      this.mesh.position.setFromMatrixPosition(camera.matrixWorld);
      this.mesh.updateMatrixWorld();
      // Slow cloud drift; wraps to keep float precision over long sessions.
      this.material.uniforms.uTime.value = ((performance.now() - t0) / 1000) % 86400;
    };
    scene.add(this.mesh);
  }

  /**
   * Drive the sky from the day/night cycle. `day` is 0 (midnight) … 1 (noon);
   * `sunDir` is the world-space direction TOWARD the sun (normalized inside).
   */
  setDay(day: number, sunDir: THREE.Vector3): void {
    const d = Number.isFinite(day) ? Math.max(0, Math.min(1, day)) : 1;
    this.material.uniforms.uDay.value = d;
    (this.material.uniforms.uSunDir.value as THREE.Vector3).copy(sunDir).normalize();
  }

  /** Day horizon colour — the fog colour that blends terrain into this sky. */
  static dayHorizon(): THREE.Color {
    return DAY_HORIZON.clone();
  }
  /** Night horizon colour — fog endpoint for midnight. */
  static nightHorizon(): THREE.Color {
    return NIGHT_HORIZON.clone();
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
