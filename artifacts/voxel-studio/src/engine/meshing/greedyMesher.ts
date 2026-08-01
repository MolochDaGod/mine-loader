import * as THREE from "three";
import { colorOf } from "../core/constants";

// ---------------------------------------------------------------------------
// Greedy mesher — turns a chunk of voxels into a merged BufferGeometry.
// ---------------------------------------------------------------------------
// Rather than emitting six quads per voxel, the greedy algorithm sweeps each of
// the three axes and merges coplanar, same-colored, equally-lit faces into the
// largest possible rectangles. This collapses, say, a flat 16x16 grass top into
// a single quad instead of 256 — a massive vertex reduction that keeps large
// scenes smooth.
//
// Directional lighting is baked into vertex colors (each of the 6 face
// directions gets a fixed brightness) for a crisp, shadeless-but-readable voxel
// look that matches the original engine.
//
// Face culling works across chunk boundaries because `sample` reads world
// voxels (including neighbor chunks). Crucially, each chunk only emits faces for
// cells that live *inside* it, so adjacent chunks never double-draw a shared
// boundary face.
// ---------------------------------------------------------------------------

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  // Solid (opaque) face indices first, then liquid face indices. The two ranges
  // share one vertex buffer; the consumer adds a geometry group per range so each
  // gets its own material (opaque solid vs. translucent animated water).
  indices: Uint32Array;
  solidCount: number;
  liquidCount: number;
}

// Brightness per axis and direction: LIGHT[axis][0 = negative, 1 = positive].
// Matches the original per-face lighting (top brightest, bottom darkest).
const LIGHT = [
  [0.72, 0.82], // x: -x, +x
  [0.55, 1.0], // y: -y, +y
  [0.66, 0.9], // z: -z, +z
];

export function greedyMesh(
  sample: (x: number, y: number, z: number) => number,
  isTransparent: (value: number) => boolean,
  isLiquid: (colorInt: number) => boolean,
  ox: number,
  oy: number,
  oz: number,
  size: number,
): MeshData | null {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  // Faces are bucketed by material so the consumer can render liquid faces with
  // the translucent animated water material and everything else opaque.
  const solidIdx: number[] = [];
  const liquidIdx: number[] = [];
  let vcount = 0;
  const col = new THREE.Color();

  const present = (v: number) => v !== 0;
  const opaque = (v: number) => v !== 0 && !isTransparent(v);
  // Should the face of present cell A toward neighbor B be drawn?
  const drawFace = (a: number, b: number) =>
    present(a) &&
    !opaque(b) &&
    !(isTransparent(a) && present(b) && colorOf(a) === colorOf(b));

  const x = [0, 0, 0];
  const q = [0, 0, 0];
  const mask = new Int32Array(size * size);

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3;
    const v = (d + 2) % 3;
    q[0] = q[1] = q[2] = 0;
    q[d] = 1;
    x[0] = x[1] = x[2] = 0;

    // Sweep slices along axis d, from -1 (so the first boundary face is caught)
    // up to size-1.
    for (x[d] = -1; x[d] < size; ) {
      // ---- build the face mask for this slice -----------------------------
      let i = 0;
      for (x[v] = 0; x[v] < size; x[v]++) {
        for (x[u] = 0; x[u] < size; x[u]++, i++) {
          const ax = ox + x[0];
          const ay = oy + x[1];
          const az = oz + x[2];
          const a = sample(ax, ay, az);
          const b = sample(ax + q[0], ay + q[1], az + q[2]);
          let value = 0;
          const dA = drawFace(a, b);
          const dB = drawFace(b, a);
          if (dA && !dB) {
            // +d face owned by cell A (at x[d]); only emit if A is in-chunk.
            if (x[d] >= 0) value = colorOf(a) + 1;
          } else if (dB && !dA) {
            // -d face owned by cell B (at x[d]+1); only emit if B is in-chunk.
            if (x[d] + 1 < size) value = -(colorOf(b) + 1);
          }
          mask[i] = value;
        }
      }

      x[d]++; // faces now sit on the plane at x[d]

      // ---- greedily merge equal mask entries into quads -------------------
      let n = 0;
      for (let j = 0; j < size; j++) {
        for (let k = 0; k < size; ) {
          const c = mask[n];
          if (c !== 0) {
            // grow width along u
            let w = 1;
            while (k + w < size && mask[n + w] === c) w++;
            // grow height along v
            let h = 1;
            let done = false;
            while (j + h < size) {
              for (let kk = 0; kk < w; kk++) {
                if (mask[n + kk + h * size] !== c) {
                  done = true;
                  break;
                }
              }
              if (done) break;
              h++;
            }

            const positive = c > 0;
            const colorInt = (positive ? c : -c) - 1;
            const dir = positive ? 1 : -1;
            x[u] = k;
            x[v] = j;
            const du = [0, 0, 0];
            const dv = [0, 0, 0];
            du[u] = w;
            dv[v] = h;

            const px = x[0];
            const py = x[1];
            const pz = x[2];
            const corners = [
              [px, py, pz],
              [px + du[0], py + du[1], pz + du[2]],
              [px + du[0] + dv[0], py + du[1] + dv[1], pz + du[2] + dv[2]],
              [px + dv[0], py + dv[1], pz + dv[2]],
            ];

            const light = LIGHT[d][positive ? 1 : 0];
            col.setHex(colorInt);
            const r = col.r * light;
            const g = col.g * light;
            const bl = col.b * light;
            const nx = d === 0 ? dir : 0;
            const ny = d === 1 ? dir : 0;
            const nz = d === 2 ? dir : 0;

            for (const c4 of corners) {
              // Bake the chunk's world offset into the emitted vertices so the
              // geometry lives in WORLD space (the mesh stays at the origin, and
              // physics colliders / raycasts read the same world coords). Without
              // this every chunk renders at (0,0,0), collapsing the whole world
              // into a single 16³ cube.
              positions.push(c4[0] + ox, c4[1] + oy, c4[2] + oz);
              normals.push(nx, ny, nz);
              colors.push(r, g, bl);
            }
            const tgt = isLiquid(colorInt) ? liquidIdx : solidIdx;
            if (positive) {
              tgt.push(vcount, vcount + 1, vcount + 2, vcount, vcount + 2, vcount + 3);
            } else {
              tgt.push(vcount, vcount + 2, vcount + 1, vcount, vcount + 3, vcount + 2);
            }
            vcount += 4;

            // clear consumed mask cells
            for (let l = 0; l < h; l++)
              for (let kk = 0; kk < w; kk++) mask[n + kk + l * size] = 0;

            k += w;
            n += w;
          } else {
            k++;
            n++;
          }
        }
      }
    }
  }

  const total = solidIdx.length + liquidIdx.length;
  if (total === 0) return null;
  const indices = new Uint32Array(total);
  indices.set(solidIdx, 0);
  indices.set(liquidIdx, solidIdx.length);
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices,
    solidCount: solidIdx.length,
    liquidCount: liquidIdx.length,
  };
}
