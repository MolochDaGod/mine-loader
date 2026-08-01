import * as THREE from "three";

// ---------------------------------------------------------------------------
// LiquidSurfaceMaterial — the unified "one water" look for liquid voxels.
// ---------------------------------------------------------------------------
// The greedy mesher already culls every internal face between contiguous,
// same-colored liquid voxels, so a connected body of water is already ONE merged
// surface (not separate cubes). What was missing was the *look*: liquid faces
// used the opaque solid chunk material, so water read as flat blue blocks.
//
// This material is assigned to the liquid face group of every chunk mesh. It is
// translucent (you can see terrain through it), keeps the baked per-vertex face
// lighting + block color (vertexColors), and gently bobs its top surface in the
// vertex shader so the whole connected body breathes like real water — all
// driven by ONE shared `uTime` uniform advanced once per frame (best practice:
// share the material + uniform across every chunk instead of per-mesh clones).
//
// No normal map / uv attributes are required (the greedy mesher emits none): the
// wave is pure vertex displacement keyed off world XZ, and the watery glint comes
// from Phong specular. Must NEVER import Engine.ts.
// ---------------------------------------------------------------------------
export class LiquidSurfaceMaterial {
  /** The shared material applied to the liquid group of every chunk mesh. */
  readonly material: THREE.MeshPhongMaterial;
  private readonly time = { value: 0 };

  constructor() {
    const mat = new THREE.MeshPhongMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      // See through to submerged terrain and view the surface from underwater.
      depthWrite: false,
      side: THREE.DoubleSide,
      shininess: 60,
      specular: new THREE.Color(0x22384d),
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.time;
      // Bob ONLY the top faces (normal.y > 0.5) so the visible surface ripples
      // while the submerged body/sides stay put. Amplitude is small to avoid
      // visible cracks where the moving top edge meets the static side faces.
      // vWorldXZ feeds the fragment flow/ripple effects below.
      shader.vertexShader =
        `uniform float uTime;\nvarying vec2 vWorldXZ;\n` +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\n` +
            `{\n` +
            `  if (normal.y > 0.5) {\n` +
            `    float wv = sin(position.x * 0.55 + uTime * 1.7)\n` +
            `             + sin(position.z * 0.50 + uTime * 1.3);\n` +
            `    transformed.y += wv * 0.045;\n` +
            `  }\n` +
            `  vWorldXZ = (modelMatrix * vec4(position, 1.0)).xz;\n` +
            `}\n`,
        );
      // Fragment: one shared shader serves BOTH liquids, keyed off the baked
      // vertex color (lava is warm: r >> b; water is cool). Techniques after
      // the threejs-games "golden-flow" and "ripple" shader examples:
      //  - LAVA: two counter-scrolling value-noise fields multiplied together
      //    make bright molten seams that drift and shear ("golden flow"); the
      //    result is ADDED as emissive so lava glows day and night.
      //  - WATER: cheap radial ripple interference — three phase-offset ring
      //    fields around jittered cell centers modulate the diffuse color for
      //    a glinting caustic shimmer (specular already comes from Phong).
      shader.fragmentShader =
        `uniform float uTime;\nvarying vec2 vWorldXZ;\n` +
        `float lqHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n` +
        `float lqNoise(vec2 p){\n` +
        `  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);\n` +
        `  return mix(mix(lqHash(i), lqHash(i + vec2(1.0, 0.0)), u.x),\n` +
        `             mix(lqHash(i + vec2(0.0, 1.0)), lqHash(i + vec2(1.0, 1.0)), u.x), u.y);\n` +
        `}\n` +
        shader.fragmentShader
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>\n` +
              `float lqWarm = step(0.12, diffuseColor.r - diffuseColor.b);\n` +
              `{\n` +
              `  // WATER ripple shimmer (skipped on warm/lava faces).\n` +
              `  if (lqWarm < 0.5) {\n` +
              `    vec2 p = vWorldXZ * 0.9;\n` +
              `    float rip = sin(length(fract(p * 0.23) - 0.5) * 22.0 - uTime * 2.2)\n` +
              `              + sin(length(fract(p * 0.31 + 0.37) - 0.5) * 17.0 - uTime * 1.6);\n` +
              `    diffuseColor.rgb *= 1.0 + rip * 0.045;\n` +
              `  }\n` +
              `}\n`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>\n` +
              `{\n` +
              `  // LAVA golden flow: counter-scrolling noise seams, emissive.\n` +
              `  if (lqWarm > 0.5) {\n` +
              `    vec2 p = vWorldXZ * 0.45;\n` +
              `    float a = lqNoise(p + vec2(uTime * 0.10, uTime * 0.04));\n` +
              `    float b = lqNoise(p * 1.7 - vec2(uTime * 0.07, uTime * 0.11));\n` +
              `    float seam = pow(a * b, 2.0);\n` +
              `    totalEmissiveRadiance += diffuseColor.rgb * (0.35 + seam * 2.6);\n` +
              `  }\n` +
              `}\n`,
          );
    };
    this.material = mat;
  }

  /** Advance the shared wave clock. Call once per frame from the engine loop. */
  update(dt: number): void {
    this.time.value += dt;
  }

  dispose(): void {
    this.material.dispose();
  }
}
