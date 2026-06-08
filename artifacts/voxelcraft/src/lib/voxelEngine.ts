import * as THREE from "three";

/* =====================================================
   CONSTANTS & DEFAULTS
===================================================== */
export const CHUNK_SIZES = [16, 32, 64, 96, 128, 256, 512, 1024];
const TILE = 64;

export interface EngineConfig {
  chunkIdx: number;
  waterLvl: number;
  maxHeight: number;
  noiseType: "simplex" | "perlin";
  scale: number;
  oct: number;
  lac: number;
  gain: number;
  dscale: number;
  dmix: number;
  rscale: number;
  rmix: number;
  basemix: number;
  exp: number;
  snowPct: number;
  treeline: number;
  pineline: number;
  sandPct: number;
  showWater: boolean;
  wireframe: boolean;
  autoRotate: boolean;
  tSpacing: number;
  sparseDens: number;
  treeOak: number;
  treePine: number;
  treeAutumn: number;
  treeMystic: number;
  treeGolden: number;
  treeTropical: number;
  cloudH: number;
  cloudSpeed: number;
  cloudAmt: number;
  cloudSize: number;
  cloudOpa: number;
  tod: number;
}

export const DEFAULTS: EngineConfig = {
  chunkIdx: 4,
  waterLvl: 36,
  maxHeight: 128,
  noiseType: "simplex",
  scale: 0.2,
  oct: 3,
  lac: 2.15,
  gain: 0.6,
  dscale: 3.0,
  dmix: 0,
  rscale: 0.35,
  rmix: 0.52,
  basemix: 0.54,
  exp: 1.96,
  snowPct: 59,
  treeline: 52,
  pineline: 41,
  sandPct: 108,
  showWater: true,
  wireframe: false,
  autoRotate: true,
  tSpacing: 4,
  sparseDens: 20,
  treeOak: 40,
  treePine: 35,
  treeAutumn: 12,
  treeMystic: 6,
  treeGolden: 6,
  treeTropical: 0,
  cloudH: 120,
  cloudSpeed: 0.3,
  cloudAmt: 5,
  cloudSize: 37,
  cloudOpa: 0.88,
  tod: 12,
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/* =====================================================
   PRNG
===================================================== */
function PRNG(seed: number): () => number {
  let s = ((seed ^ 0xdeadbeef) >>> 0) || 1;
  return function () {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/* =====================================================
   PERLIN NOISE
===================================================== */
function makePerlin(seed: number): (x: number, y: number) => number {
  const rng = PRNG(seed);
  const perm = new Uint8Array(512);
  let i: number, j: number, tmp: number;
  for (i = 0; i < 256; i++) perm[i] = i;
  for (i = 255; i > 0; i--) {
    j = Math.floor(rng() * (i + 1));
    tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (i = 0; i < 256; i++) perm[i + 256] = perm[i];
  function grad(h: number, x: number, y: number) {
    h &= 3;
    const u = h < 2 ? x : y,
      v = h < 2 ? y : x;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  }
  function fade(t: number) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a: number, b: number, t: number) {
    return a + t * (b - a);
  }
  return function (x: number, y: number) {
    const xi = Math.floor(x) & 255,
      yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x),
      yf = y - Math.floor(y);
    const u = fade(xf),
      v = fade(yf);
    const aa = perm[perm[xi] + yi],
      ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi],
      bb = perm[perm[xi + 1] + yi + 1];
    return (
      lerp(
        lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
        lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u),
        v,
      ) *
        0.5 +
      0.5
    );
  };
}

/* =====================================================
   SIMPLEX NOISE
===================================================== */
function makeSimplex(seed: number): (x: number, y: number) => number {
  const rng = PRNG(seed);
  const perm = new Uint8Array(512);
  let i: number, j: number, tmp: number;
  for (i = 0; i < 256; i++) perm[i] = i;
  for (i = 255; i > 0; i--) {
    j = Math.floor(rng() * (i + 1));
    tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const F2 = 0.5 * (Math.sqrt(3) - 1),
    G2 = (3 - Math.sqrt(3)) / 6;
  const GR = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  function dot(g: number[], x: number, y: number) {
    return g[0] * x + g[1] * y;
  }
  return function (xin: number, yin: number) {
    const s = (xin + yin) * F2,
      ii = Math.floor(xin + s),
      jj = Math.floor(yin + s);
    const t = (ii + jj) * G2,
      x0 = xin - (ii - t),
      y0 = yin - (jj - t);
    let i1: number, j1: number;
    if (x0 > y0) {
      i1 = 1;
      j1 = 0;
    } else {
      i1 = 0;
      j1 = 1;
    }
    const x1 = x0 - i1 + G2,
      y1 = y0 - j1 + G2,
      x2 = x0 - 1 + 2 * G2,
      y2 = y0 - 1 + 2 * G2;
    const ia = ii & 255,
      ja = jj & 255;
    const g0 = perm[ia + perm[ja]] % 8,
      g1 = perm[ia + i1 + perm[ja + j1]] % 8,
      g2 = perm[ia + 1 + perm[ja + 1]] % 8;
    let n0 = 0,
      n1 = 0,
      n2 = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      t0 *= t0;
      n0 = t0 * t0 * dot(GR[g0], x0, y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      t1 *= t1;
      n1 = t1 * t1 * dot(GR[g1], x1, y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      t2 *= t2;
      n2 = t2 * t2 * dot(GR[g2], x2, y2);
    }
    return 70 * (n0 + n1 + n2) * 0.5 + 0.5;
  };
}

type NoiseFn = (x: number, y: number) => number;

function fbm(
  p: NoiseFn,
  x: number,
  y: number,
  oct: number,
  lac: number,
  gain: number,
): number {
  let v = 0,
    a = 0.5,
    f = 1,
    mx = 0;
  for (let i = 0; i < oct; i++) {
    v += a * p(x * f, y * f);
    mx += a;
    a *= gain;
    f *= lac;
  }
  return v / mx;
}

/* =====================================================
   TREE BUILDERS
===================================================== */
interface TreeBlock {
  dx: number;
  dy: number;
  dz: number;
  type: string;
}

function treeOak(rng: () => number, leafKey: string): TreeBlock[] {
  const blocks: TreeBlock[] = [];
  const th = 4 + Math.floor(rng() * 3),
    lr = 2 + (rng() > 0.4 ? 1 : 0);
  for (let y = 1; y <= th; y++) blocks.push({ dx: 0, dy: y, dz: 0, type: "log" });
  const top = th;
  for (let ly = top - 1; ly <= top + 2; ly++) {
    const r = ly >= top ? Math.max(1, lr - 1) : lr;
    for (let lx = -r; lx <= r; lx++)
      for (let lz = -r; lz <= r; lz++) {
        if (lx === 0 && lz === 0 && ly < top) continue;
        if (Math.abs(lx) + Math.abs(lz) <= r && rng() > 0.1)
          blocks.push({ dx: lx, dy: ly, dz: lz, type: "leaves:" + leafKey });
      }
  }
  return blocks;
}

function treePine(rng: () => number): TreeBlock[] {
  const blocks: TreeBlock[] = [];
  const th = 8 + Math.floor(rng() * 7);
  for (let y = 1; y <= th; y++)
    blocks.push({ dx: 0, dy: y, dz: 0, type: "pinelog" });
  blocks.push({ dx: 0, dy: th + 1, dz: 0, type: "leaves:pine" });
  for (let tier = 0; tier < Math.floor(th * 0.7); tier += 2) {
    const y = th - tier,
      r = Math.max(0, Math.floor(tier * 0.5));
    for (let lx = -r; lx <= r; lx++)
      for (let lz = -r; lz <= r; lz++) {
        if (lx === 0 && lz === 0) continue;
        if (Math.abs(lx) + Math.abs(lz) <= r + 1)
          blocks.push({ dx: lx, dy: y, dz: lz, type: "leaves:pine" });
      }
  }
  return blocks;
}

function treeTropical(rng: () => number): TreeBlock[] {
  const blocks: TreeBlock[] = [];
  const th = 7 + Math.floor(rng() * 5);
  for (let y = 1; y <= th; y++) blocks.push({ dx: 0, dy: y, dz: 0, type: "log" });
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (let di = 0; di < dirs.length; di++) {
    const dx = dirs[di][0],
      dz = dirs[di][1];
    for (let r = 1; r <= 4; r++) {
      const drop = Math.floor(r * 0.6);
      if (rng() > 0.15)
        blocks.push({
          dx: dx * r,
          dy: th - drop,
          dz: dz * r,
          type: "leaves:leavesTropical",
        });
    }
  }
  blocks.push({ dx: 0, dy: th + 1, dz: 0, type: "leaves:leavesTropical" });
  return blocks;
}

const TREE_BUILDERS: Record<string, (rng: () => number) => TreeBlock[]> = {
  oak: (rng) => treeOak(rng, "leavesOak"),
  pine: treePine,
  autumn: (rng) => treeOak(rng, "leavesAutumn"),
  mystic: (rng) => treeOak(rng, "leavesMystic"),
  golden: (rng) => treeOak(rng, "leavesGolden"),
  tropical: treeTropical,
};

/* =====================================================
   FACE DEFS
===================================================== */
interface FaceDef {
  d: [number, number, number];
  fi: number;
  v: number[][];
  n: [number, number, number];
}
const FACE_DEF: FaceDef[] = [
  { d: [1, 0, 0], fi: 0, v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], n: [1, 0, 0] },
  { d: [-1, 0, 0], fi: 1, v: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], n: [-1, 0, 0] },
  { d: [0, 1, 0], fi: 2, v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], n: [0, 1, 0] },
  { d: [0, -1, 0], fi: 3, v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], n: [0, -1, 0] },
  { d: [0, 0, 1], fi: 4, v: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], n: [0, 0, 1] },
  { d: [0, 0, -1], fi: 5, v: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], n: [0, 0, -1] },
];
const QUAD_UV = [[0, 0], [0, 1], [1, 1], [1, 0]];
const STONE_SCALE = 1 / 4;
function stoneUV(bx: number, by: number, bz: number, fi: number, vi: number) {
  const ov = FACE_DEF[fi].v[vi],
    wx = bx + ov[0],
    wy = by + ov[1],
    wz = bz + ov[2];
  let u: number, v: number;
  if (fi === 2 || fi === 3) {
    u = wx;
    v = wz;
  } else if (fi === 0 || fi === 1) {
    u = wz;
    v = wy;
  } else {
    u = wx;
    v = wy;
  }
  return [u * STONE_SCALE, v * STONE_SCALE];
}

function isLeafBlock(t: string) {
  return t.indexOf("leaves") !== -1;
}

/* =====================================================
   ENGINE
===================================================== */
export interface GenerateOpts {
  skipLoading?: boolean;
}

export type ProgressCb = (pct: number, msg: string) => void;
export type StreamCb = (pct: number) => void;

export class VoxelEngine {
  cfg: EngineConfig;
  private canvas: HTMLCanvasElement;
  private skyCanvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private TEX_SIZE = 64;
  private TEXTURES: Record<string, THREE.CanvasTexture> = {};
  private matCache: Record<string, THREE.MeshLambertMaterial> = {};
  private ambLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private cloudGroup: THREE.Group;
  private worldGroup: THREE.Group | null = null;
  private cloudOffset = 0;
  private lastCloudTime = performance.now();
  private renderCancelToken = { id: 0 };
  private rafId = 0;
  private disposed = false;
  private orb = {
    theta: -0.35,
    phi: 0.8,
    radius: 130,
    target: new THREE.Vector3(32, 10, 32),
    mx: 0,
    my: 0,
    ldown: false,
    rdown: false,
    touchActive: false,
  };
  onProgress?: ProgressCb;
  onStream?: StreamCb;
  onReady?: () => void;

  constructor(canvas: HTMLCanvasElement, skyCanvas: HTMLCanvasElement) {
    this.cfg = { ...DEFAULTS };
    this.canvas = canvas;
    this.skyCanvas = skyCanvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x87ceeb, 180, 900);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 2000);

    this.ambLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(this.ambLight);

    this.sunLight = new THREE.DirectionalLight(0xfffde7, 1.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.left = -300;
    this.sunLight.shadow.camera.right = 300;
    this.sunLight.shadow.camera.top = 300;
    this.sunLight.shadow.camera.bottom = -300;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 1000;
    this.scene.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight(0xb8c8e8, 0.0);
    this.moonLight.castShadow = false;
    this.scene.add(this.moonLight);

    this.hemiLight = new THREE.HemisphereLight(0x8ec8f0, 0x3e6e30, 0.5);
    this.scene.add(this.hemiLight);

    this.cloudGroup = new THREE.Group();
    this.scene.add(this.cloudGroup);

    this.attachControls();
    this.resize();
    this.animate();
  }

  private makeNoise(seed: number): NoiseFn {
    return this.cfg.noiseType === "simplex" ? makeSimplex(seed) : makePerlin(seed);
  }

  /* ---------- TEXTURES ---------- */
  private makeCanv(s: number) {
    const c = document.createElement("canvas");
    c.width = c.height = s;
    return c;
  }
  private texRng(n: number) {
    let s = ((n ^ 0x5f3759df) >>> 0) || 1;
    return function () {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }
  private mkTex(cv: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(cv);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    return t;
  }

  private buildTextures() {
    const T = this.TEX_SIZE;
    const TEXTURES = this.TEXTURES;

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(1);
      ctx.fillStyle = "#5d9e3f";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 140; i++) {
        const x = rng() * T,
          y = rng() * T,
          r = 1 + rng() * 3;
        ctx.fillStyle =
          "rgba(" +
          Math.floor(60 + rng() * 60) +
          "," +
          Math.floor(110 + rng() * 50) +
          "," +
          Math.floor(20 + rng() * 40) +
          ",0.55)";
        ctx.fillRect(x, y, r, r);
      }
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = "rgba(130,210,60," + (0.25 + rng() * 0.3) + ")";
        ctx.fillRect(rng() * T, rng() * T, 1, 2 + rng() * 2);
      }
      TEXTURES.grassTop = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(2),
        sh = Math.ceil(T * 0.18);
      ctx.fillStyle = "#8B5E3C";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 200; i++) {
        const x = rng() * T,
          y = T * 0.18 + rng() * T * 0.82,
          v = Math.floor(100 + rng() * 60);
        ctx.fillStyle =
          "rgba(" + v + "," + Math.floor(v * 0.62) + "," + Math.floor(v * 0.35) + ",0.5)";
        ctx.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
      }
      ctx.fillStyle = "#5d9e3f";
      ctx.fillRect(0, 0, T, sh);
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = "rgba(80,170,30," + (0.3 + rng() * 0.4) + ")";
        ctx.fillRect(rng() * T, 0, 1, sh);
      }
      TEXTURES.grassSide = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(3);
      ctx.fillStyle = "#8B5E3C";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 280; i++) {
        const v = Math.floor(90 + rng() * 80);
        ctx.fillStyle =
          "rgba(" +
          Math.floor(v * (0.9 + rng() * 0.2)) +
          "," +
          Math.floor(v * (0.55 + rng() * 0.15)) +
          "," +
          Math.floor(v * (0.28 + rng() * 0.12)) +
          "," +
          (0.35 + rng() * 0.45) +
          ")";
        ctx.fillRect(rng() * T, rng() * T, 1 + Math.floor(rng() * 3), 1 + Math.floor(rng() * 3));
      }
      TEXTURES.dirt = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(4);
      ctx.fillStyle = "#888";
      ctx.fillRect(0, 0, T, T);
      for (let c = 0; c < 8; c++) {
        let x = rng() * T,
          y = rng() * T;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 6; s++) {
          x += (rng() - 0.5) * 14;
          y += (rng() - 0.5) * 14;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(48,48,48," + (0.3 + rng() * 0.35) + ")";
        ctx.lineWidth = 0.5 + rng();
        ctx.stroke();
      }
      for (let i = 0; i < 320; i++) {
        const v = Math.floor(100 + rng() * 80);
        ctx.fillStyle = "rgba(" + v + "," + v + "," + (v - 5) + "," + (0.25 + rng() * 0.4) + ")";
        ctx.fillRect(rng() * T, rng() * T, 1 + Math.floor(rng() * 2), 1 + Math.floor(rng() * 2));
      }
      const t = this.mkTex(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      TEXTURES.stone = t;
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(10);
      ctx.fillStyle = "#555";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 200; i++) {
        const v = Math.floor(55 + rng() * 50);
        ctx.fillStyle = "rgba(" + v + "," + v + "," + (v - 3) + "," + (0.3 + rng() * 0.4) + ")";
        ctx.fillRect(rng() * T, rng() * T, 1 + Math.floor(rng() * 2), 1 + Math.floor(rng() * 2));
      }
      const t = this.mkTex(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      TEXTURES.deepStone = t;
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(5);
      ctx.fillStyle = "#d4b483";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 300; i++) {
        const v = Math.floor(190 + rng() * 50);
        ctx.fillStyle =
          "rgba(" + v + "," + Math.floor(v * 0.82) + "," + Math.floor(v * 0.52) + "," + (0.2 + rng() * 0.4) + ")";
        ctx.fillRect(rng() * T, rng() * T, 1, 1);
      }
      TEXTURES.sand = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(6);
      const grd = ctx.createLinearGradient(0, 0, T, T);
      grd.addColorStop(0, "#2d7dd2");
      grd.addColorStop(1, "#1a5fa0");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = "rgba(150,220,255," + (0.08 + rng() * 0.12) + ")";
        ctx.fillRect(rng() * T, rng() * T, 4 + rng() * 10, 1);
      }
      TEXTURES.water = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(7);
      ctx.fillStyle = "#6b4c2a";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < T; i += 2 + Math.floor(rng() * 3)) {
        ctx.fillStyle =
          "rgba(" + Math.floor(60 + rng() * 50) + "," + Math.floor(30 + rng() * 30) + ",10," + (0.2 + rng() * 0.35) + ")";
        ctx.fillRect(i, 0, 1, T);
      }
      TEXTURES.log = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(17);
      ctx.fillStyle = "#5a3e22";
      ctx.fillRect(0, 0, T, T);
      const cx = T / 2,
        cy = T / 2;
      for (let r = 4; r < T / 2; r += 4 + Math.floor(rng() * 3)) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle =
          "rgba(" + (50 + Math.floor(rng() * 40)) + "," + (25 + Math.floor(rng() * 25)) + ",8," + (0.3 + rng() * 0.4) + ")";
        ctx.lineWidth = 1 + rng();
        ctx.stroke();
      }
      TEXTURES.logTop = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(9);
      ctx.fillStyle = "#eef4f7";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = "rgba(200,220,240," + (0.15 + rng() * 0.25) + ")";
        ctx.fillRect(rng() * T, rng() * T, 2 + rng() * 4, 1);
      }
      TEXTURES.snow = this.mkTex(cv);
    })();

    (() => {
      const cv = this.makeCanv(T),
        ctx = cv.getContext("2d")!,
        rng = this.texRng(20);
      ctx.fillStyle = "#1e5c18";
      ctx.fillRect(0, 0, T, T);
      for (let i = 0; i < 200; i++) {
        const v = Math.floor(30 + rng() * 60);
        ctx.fillStyle = "rgba(" + v + "," + (v + 40) + "," + v + "," + (0.4 + rng() * 0.4) + ")";
        ctx.fillRect(rng() * T, rng() * T, 1, 3 + rng() * 5);
      }
      TEXTURES.pine = this.mkTex(cv);
    })();

    this.mkLeafTex("leavesOak", 11, [45, 158, 30]);
    this.mkLeafTex("leavesPine", 12, [30, 100, 25]);
    this.mkLeafTex("leavesAutumn", 13, [190, 55, 30]);
    this.mkLeafTex("leavesMystic", 14, [140, 50, 210]);
    this.mkLeafTex("leavesGolden", 15, [210, 170, 20]);
    this.mkLeafTex("leavesTropical", 16, [30, 170, 120]);

    Object.keys(TEXTURES).forEach((k) => {
      TEXTURES[k].magFilter = TEXTURES[k].minFilter = THREE.NearestFilter;
    });
  }

  private mkLeafTex(key: string, sn: number, base: number[]) {
    const T = this.TEX_SIZE;
    const cv = this.makeCanv(T),
      ctx = cv.getContext("2d")!,
      rng = this.texRng(sn);
    ctx.fillStyle = "rgb(" + base[0] + "," + base[1] + "," + base[2] + ")";
    ctx.fillRect(0, 0, T, T);
    for (let i = 0; i < 140; i++) {
      const r = Math.floor(base[0] * (0.6 + rng() * 0.6)),
        g = Math.floor(base[1] * (0.6 + rng() * 0.6)),
        b = Math.floor(base[2] * (0.6 + rng() * 0.6));
      ctx.fillStyle = "rgba(" + r + "," + g + "," + b + "," + (0.35 + rng() * 0.45) + ")";
      ctx.fillRect(rng() * T, rng() * T, 2 + rng() * 5, 2 + rng() * 5);
    }
    this.TEXTURES[key] = this.mkTex(cv);
  }

  /* ---------- MATERIALS ---------- */
  private getMat(texKey: string, opts?: { t?: boolean; o?: number; d?: boolean }) {
    const k = texKey + (opts ? JSON.stringify(opts) : "");
    if (this.matCache[k]) return this.matCache[k];
    const m = new THREE.MeshLambertMaterial({
      map: this.TEXTURES[texKey],
      transparent: !!(opts && opts.t),
      opacity: opts && opts.o != null ? opts.o : 1,
      side: opts && opts.d ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: !(opts && opts.t),
      wireframe: this.cfg.wireframe,
    });
    this.matCache[k] = m;
    return m;
  }

  private getTexKey(type: string, fi: number): string {
    if (type.indexOf(":") !== -1) {
      return type.split(":")[1];
    }
    switch (type) {
      case "grass":
        return fi === 2 ? "grassTop" : fi === 3 ? "dirt" : "grassSide";
      case "dirt":
        return "dirt";
      case "stone":
        return "stone";
      case "deep":
        return "deepStone";
      case "sand":
        return "sand";
      case "water":
        return "water";
      case "log":
        return fi === 2 || fi === 3 ? "logTop" : "log";
      case "pinelog":
        return fi === 2 || fi === 3 ? "logTop" : "log";
      case "snow":
        return fi === 2 ? "snow" : fi === 3 ? "dirt" : "grassSide";
      default:
        return "stone";
    }
  }

  /* ---------- WORLD GEN ---------- */
  private genWorld(seed: number) {
    const cfg = this.cfg;
    const CHUNK = CHUNK_SIZES[cfg.chunkIdx];
    const WATER = cfg.waterLvl;
    const MAXH = cfg.maxHeight;

    const pBase = this.makeNoise(seed);
    const pDetail = this.makeNoise(seed + 7331);
    const pRidge = this.makeNoise(seed + 31337);

    const heights = new Int32Array(CHUNK * CHUNK);
    for (let z = 0; z < CHUNK; z++)
      for (let x = 0; x < CHUNK; x++) {
        const nx = x / CHUNK,
          nz = z / CHUNK;
        const base = fbm(pBase, nx * cfg.scale + 10, nz * cfg.scale + 7, cfg.oct, cfg.lac, cfg.gain);
        const detail =
          fbm(pDetail, nx * cfg.dscale + 30, nz * cfg.dscale + 20, Math.min(4, cfg.oct), 2.0, 0.5) * cfg.dmix;
        let ridge = 1 - Math.abs(fbm(pRidge, nx * cfg.rscale + 60, nz * cfg.rscale + 50, 3, 2.0, 0.5) * 2 - 1);
        ridge = Math.pow(ridge, 2) * cfg.rmix;
        let h = base * cfg.basemix + detail + ridge;
        h = Math.pow(Math.max(0, h), cfg.exp);
        heights[z * CHUNK + x] = Math.max(1, Math.min(MAXH, Math.round(h * (MAXH - 2) + 2)));
      }

    const snowLine = Math.round(MAXH * (cfg.snowPct / 100));
    const treeLine = Math.round(MAXH * (cfg.treeline / 100));
    const pineLine = Math.round(MAXH * (cfg.pineline / 100));
    const sandLine = Math.round(WATER * (cfg.sandPct / 100));

    const fullPool: string[] = [];
    const nonPineCounts: Record<string, number> = {
      oak: cfg.treeOak,
      autumn: cfg.treeAutumn,
      mystic: cfg.treeMystic,
      golden: cfg.treeGolden,
      tropical: cfg.treeTropical,
    };
    const npKeys = Object.keys(nonPineCounts);
    for (let ti = 0; ti < npKeys.length; ti++) {
      for (let tc = 0; tc < nonPineCounts[npKeys[ti]]; tc++) fullPool.push(npKeys[ti]);
    }
    for (let tc = 0; tc < cfg.treePine; tc++) fullPool.push("pine");

    const srng = PRNG(seed + 1234);
    for (let i = fullPool.length - 1; i > 0; i--) {
      const j = Math.floor(srng() * (i + 1));
      const tmp = fullPool[i];
      fullPool[i] = fullPool[j];
      fullPool[j] = tmp;
    }

    const totalTrees = fullPool.length;
    const placed: { tx: number; tz: number; th: number; ttype: string }[] = [];
    const trng = PRNG(seed + 8888);
    let attempts = 0,
      poolIdx = 0;
    const sp = cfg.tSpacing;

    while (poolIdx < totalTrees && attempts < totalTrees * 10) {
      attempts++;
      const tx = 2 + Math.floor(trng() * (CHUNK - 4)),
        tz = 2 + Math.floor(trng() * (CHUNK - 4));
      const th = heights[tz * CHUNK + tx];
      if (th >= snowLine || th <= sandLine || th <= WATER || th > MAXH - 6) continue;

      const zone = th >= treeLine ? "sparse" : th >= pineLine ? "pine" : "all";
      let ttype: string;
      if (zone === "sparse") {
        if (trng() * 100 > cfg.sparseDens) continue;
        ttype = "pine";
      } else if (zone === "pine") {
        ttype = "pine";
      } else {
        if (poolIdx >= fullPool.length) break;
        ttype = fullPool[poolIdx];
      }

      let ok = true;
      for (let k = 0; k < placed.length; k++) {
        if (Math.abs(placed[k].tx - tx) < sp && Math.abs(placed[k].tz - tz) < sp) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      placed.push({ tx, tz, th, ttype });
      if (zone === "all") poolIdx++;
    }

    const typeNames: string[] = [];
    const typeIds: Record<string, number> = Object.create(null);
    function getTypeId(s: string) {
      if (typeIds[s] != null) return typeIds[s];
      const id = typeNames.length;
      typeNames.push(s);
      typeIds[s] = id;
      return id;
    }

    const colMap: number[][] = new Array(CHUNK * CHUNK);

    for (let z = 0; z < CHUNK; z++)
      for (let x = 0; x < CHUNK; x++) {
        const h = heights[z * CHUNK + x];
        const col: number[] = [];
        for (let y = 0; y <= h; y++) {
          let type: string;
          if (y === h) {
            if (h <= sandLine) type = "sand";
            else if (h >= snowLine) type = "snow";
            else type = "grass";
          } else if (y >= h - 3) {
            type = h <= sandLine + 1 ? "sand" : "dirt";
          } else if (y >= h - 10) {
            type = "stone";
          } else {
            type = "deep";
          }
          col.push(y, getTypeId(type));
        }
        if (cfg.showWater && h < WATER) {
          for (let y = h + 1; y <= WATER; y++) col.push(y, getTypeId("water"));
        }
        colMap[x + z * CHUNK] = col;
      }

    const lrng = PRNG(seed + 555);
    for (let pi = 0; pi < placed.length; pi++) {
      const p = placed[pi];
      const builder = TREE_BUILDERS[p.ttype] || TREE_BUILDERS.oak;
      const tblocks = builder(lrng);
      for (let bi = 0; bi < tblocks.length; bi++) {
        const tb = tblocks[bi];
        const bx = p.tx + tb.dx,
          bz = p.tz + tb.dz,
          by = p.th + tb.dy;
        if (bx < 0 || bx >= CHUNK || bz < 0 || bz >= CHUNK || by < 0) continue;
        const col2 = colMap[bx + bz * CHUNK];
        let found = false;
        for (let ci = 0; ci < col2.length; ci += 2) {
          if (col2[ci] === by) {
            col2[ci + 1] = getTypeId(tb.type);
            found = true;
            break;
          }
        }
        if (!found) col2.push(by, getTypeId(tb.type));
      }
    }

    return { colMap, typeNames, CHUNK, heights, snowLine, treeLine, pineLine, sandLine };
  }

  private makeLookup(colMap: number[][], typeNames: string[], CHUNK: number) {
    return function getBlock(x: number, y: number, z: number): string | null {
      if (x < 0 || x >= CHUNK || z < 0 || z >= CHUNK || y < 0) return null;
      const col = colMap[x + z * CHUNK];
      for (let ci = 0; ci < col.length; ci += 2) {
        if (col[ci] === y) return typeNames[col[ci + 1]];
      }
      return null;
    };
  }

  private buildTileMesh(
    colMap: number[][],
    typeNames: string[],
    getBlock: (x: number, y: number, z: number) => string | null,
    CHUNK: number,
    tileX: number,
    tileZ: number,
    tileW: number,
    tileH: number,
  ) {
    interface Bucket {
      pos: number[];
      nor: number[];
      uv: number[];
      idx: number[];
      isStone: boolean;
    }
    const buckets: Record<string, Bucket> = Object.create(null);
    function bkt(k: string): Bucket {
      if (!buckets[k])
        buckets[k] = { pos: [], nor: [], uv: [], idx: [], isStone: k === "stone" || k === "deepStone" };
      return buckets[k];
    }

    for (let bz = tileZ; bz < tileZ + tileH; bz++) {
      for (let bx = tileX; bx < tileX + tileW; bx++) {
        const col = colMap[bx + bz * CHUNK];
        for (let ci = 0; ci < col.length; ci += 2) {
          const by = col[ci];
          const type = typeNames[col[ci + 1]];
          const isW = type === "water",
            isL = isLeafBlock(type);

          for (let fi = 0; fi < 6; fi++) {
            const fd = FACE_DEF[fi];
            const nb = getBlock(bx + fd.d[0], by + fd.d[1], bz + fd.d[2]);
            if (nb) {
              if (isW) {
                if (nb === "water") continue;
                if (fi !== 2) continue;
              } else if (isL) {
                if (isLeafBlock(nb)) continue;
              } else {
                if (!isLeafBlock(nb) && nb !== "water") continue;
              }
            }

            let tk = this.getTexKey(type, fi);
            if (!this.TEXTURES[tk]) tk = "stone";
            const b = bkt(tk),
              base = b.pos.length / 3;
            for (let vi = 0; vi < 4; vi++) {
              const ov = fd.v[vi];
              b.pos.push(bx + ov[0], by + ov[1], bz + ov[2]);
              b.nor.push(fd.n[0], fd.n[1], fd.n[2]);
              const uv = b.isStone ? stoneUV(bx, by, bz, fi, vi) : QUAD_UV[vi];
              b.uv.push(uv[0], uv[1]);
            }
            b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    const group = new THREE.Group();
    Object.keys(buckets).forEach((tk) => {
      const b = buckets[tk];
      if (!b.pos.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();
      const isLeafTk = tk.indexOf("leaves") !== -1 || tk === "pine";
      const transp = tk === "water" || isLeafTk;
      const mat = this.getMat(tk, transp ? { t: true, o: tk === "water" ? 0.8 : 0.87, d: true } : undefined);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = tk !== "water";
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }

  /* ---------- SKY / TIME OF DAY ---------- */
  private SKY_KEYS = [
    { h: 0, top: 0x04040e, bot: 0x08091c, amb: 0.12, sun: 0.0, moon: 0.55, hs: 0x0c0e22, fog: 0x08091c, sc: 0xe8eeff },
    { h: 4, top: 0x06071a, bot: 0x0d0e2a, amb: 0.12, sun: 0.0, moon: 0.5, hs: 0x10122a, fog: 0x0a0b22, sc: 0xe0e8ff },
    { h: 5, top: 0x1a0a20, bot: 0x3a1a18, amb: 0.16, sun: 0.05, moon: 0.2, hs: 0x201028, fog: 0x2a1518, sc: 0xff8c40 },
    { h: 6, top: 0x3a1a0a, bot: 0xd4602a, amb: 0.28, sun: 0.55, moon: 0.0, hs: 0x402010, fog: 0xb04818, sc: 0xffcc44 },
    { h: 7, top: 0x6a8ab0, bot: 0xffa040, amb: 0.38, sun: 0.85, moon: 0.0, hs: 0x6070a0, fog: 0xe88030, sc: 0xffe060 },
    { h: 8, top: 0x82aad0, bot: 0xc8d8f0, amb: 0.44, sun: 1.05, moon: 0.0, hs: 0x78a0c8, fog: 0xb0cce0, sc: 0xfffbe0 },
    { h: 12, top: 0x5fa8d8, bot: 0xc8e8f8, amb: 0.48, sun: 1.3, moon: 0.0, hs: 0x88c0e8, fog: 0x87ceeb, sc: 0xfffbe0 },
    { h: 16, top: 0x5fa8d8, bot: 0xc8e8f8, amb: 0.44, sun: 1.15, moon: 0.0, hs: 0x80b8e0, fog: 0x8ac8e8, sc: 0xfffbe0 },
    { h: 18, top: 0x5a3818, bot: 0xf08030, amb: 0.3, sun: 0.65, moon: 0.0, hs: 0x503020, fog: 0xd06820, sc: 0xffcc44 },
    { h: 19, top: 0x28180a, bot: 0x7a2808, amb: 0.18, sun: 0.1, moon: 0.1, hs: 0x201010, fog: 0x4a1808, sc: 0xff9020 },
    { h: 20, top: 0x06060f, bot: 0x10101e, amb: 0.13, sun: 0.0, moon: 0.45, hs: 0x0a0a1a, fog: 0x0d0d1c, sc: 0xe0e8ff },
    { h: 24, top: 0x04040e, bot: 0x08091c, amb: 0.12, sun: 0.0, moon: 0.55, hs: 0x0c0e22, fog: 0x08091c, sc: 0xe8eeff },
  ];

  private lerpColor(a: number, b: number, t: number) {
    const ar = (a >> 16) & 0xff,
      ag = (a >> 8) & 0xff,
      ab = a & 0xff;
    const br = (b >> 16) & 0xff,
      bg = (b >> 8) & 0xff,
      bb = b & 0xff;
    return (
      (Math.round(ar + (br - ar) * t) << 16) |
      (Math.round(ag + (bg - ag) * t) << 8) |
      Math.round(ab + (bb - ab) * t)
    );
  }
  private hexToRGB(h: number) {
    return [(h >> 16) & 0xff, (h >> 8) & 0xff, h & 0xff];
  }
  private RGBToCSS(r: number, g: number, b: number) {
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  private sampleSky(hour: number) {
    let lo = this.SKY_KEYS[0],
      hi = this.SKY_KEYS[this.SKY_KEYS.length - 1];
    for (let i = 0; i < this.SKY_KEYS.length - 1; i++) {
      if (hour >= this.SKY_KEYS[i].h && hour <= this.SKY_KEYS[i + 1].h) {
        lo = this.SKY_KEYS[i];
        hi = this.SKY_KEYS[i + 1];
        break;
      }
    }
    const t = lo.h === hi.h ? 0 : (hour - lo.h) / (hi.h - lo.h);
    let starA = 0;
    if (hour < 6) starA = 0.6 + 0.3 * (1 - hour / 6);
    else if (hour < 8) starA = 0.6 * (1 - (hour - 6) / 2);
    else if (hour < 18) starA = 0;
    else if (hour < 20) starA = 0.4 * (hour - 18) / 2;
    else starA = 0.4 + 0.5 * (hour - 20) / 4;
    return {
      top: this.lerpColor(lo.top, hi.top, t),
      bot: this.lerpColor(lo.bot, hi.bot, t),
      amb: lo.amb + (hi.amb - lo.amb) * t,
      sun: lo.sun + (hi.sun - lo.sun) * t,
      moon: lo.moon + (hi.moon - lo.moon) * t,
      hs: this.lerpColor(lo.hs, hi.hs, t),
      fog: this.lerpColor(lo.fog, hi.fog, t),
      sc: this.lerpColor(lo.sc, hi.sc, t),
      stars: Math.max(0, Math.min(1, starA)),
    };
  }

  private drawSky() {
    const sc = this.skyCanvas;
    if (!sc) return;
    const ctx = sc.getContext("2d")!;
    const W = sc.width || window.innerWidth,
      H = sc.height || window.innerHeight;
    const s = this.sampleSky(this.cfg.tod);
    const topRGB = this.hexToRGB(s.top),
      botRGB = this.hexToRGB(s.bot);
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, this.RGBToCSS(topRGB[0], topRGB[1], topRGB[2]));
    grd.addColorStop(1, this.RGBToCSS(botRGB[0], botRGB[1], botRGB[2]));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    if (s.stars > 0.01) {
      const starRng = PRNG(777);
      for (let i = 0; i < 500; i++) {
        const sx = starRng() * W,
          sy = starRng() * H * 0.72;
        const brightness = 0.5 + starRng() * 0.5;
        const sr = 0.4 + starRng() * 1.0;
        const alpha = s.stars * brightness;
        ctx.fillStyle = "rgba(220,230,255," + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sunAngle = Math.max(0, Math.min(Math.PI, ((this.cfg.tod - 6) / 12) * Math.PI));
    const moonAngle = Math.max(0, Math.min(Math.PI, (((this.cfg.tod - 18 + 24) % 24) / 12) * Math.PI));
    const horizY = H * 0.78;
    const arcRX2 = W * 0.42;
    const arcRY2 = H * 0.75;
    const arcPos = (angle: number) => ({
      x: W * 0.5 + arcRX2 * Math.cos(Math.PI - angle),
      y: horizY - arcRY2 * Math.sin(angle),
    });
    const sunPos = arcPos(sunAngle);
    const moonPos = arcPos(moonAngle);

    if (this.cfg.tod >= 5.5 && this.cfg.tod <= 18.5) {
      const sunCol = this.hexToRGB(s.sc);
      const grd2 = ctx.createRadialGradient(sunPos.x, sunPos.y, 0, sunPos.x, sunPos.y, 48);
      grd2.addColorStop(0, "rgba(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ",0.85)");
      grd2.addColorStop(0.25, "rgba(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ",0.25)");
      grd2.addColorStop(1, "rgba(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ",0)");
      ctx.fillStyle = grd2;
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgb(" + sunCol[0] + "," + sunCol[1] + "," + sunCol[2] + ")";
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.cfg.tod < 6 || this.cfg.tod > 18) {
      const moonAlpha = Math.min(1, s.stars * 1.5 + 0.3);
      ctx.fillStyle = "rgba(200,215,245," + Math.min(1, moonAlpha * 0.4) + ")";
      ctx.beginPath();
      ctx.arc(moonPos.x, moonPos.y, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(215,225,248," + moonAlpha + ")";
      ctx.beginPath();
      ctx.arc(moonPos.x, moonPos.y, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  applyTOD() {
    const s = this.sampleSky(this.cfg.tod);
    const CHUNK = CHUNK_SIZES[this.cfg.chunkIdx];
    const cx = CHUNK / 2,
      cz = CHUNK / 2;

    const sunAngle3d = Math.max(0, Math.min(Math.PI, ((this.cfg.tod - 6) / 12) * Math.PI));
    const sunDist = 800;
    this.sunLight.position.set(
      cx - sunDist * Math.cos(sunAngle3d),
      Math.max(20, sunDist * Math.sin(sunAngle3d)),
      cz + sunDist * 0.15,
    );
    this.sunLight.intensity = s.sun;
    const sc = this.hexToRGB(s.sc);
    this.sunLight.color.setRGB(sc[0] / 255, sc[1] / 255, sc[2] / 255);

    const moonAngle3d = sunAngle3d + Math.PI;
    this.moonLight.position.set(
      cx - sunDist * Math.cos(moonAngle3d),
      Math.max(20, sunDist * Math.sin(moonAngle3d)),
      cz + sunDist * 0.15,
    );
    this.moonLight.intensity = s.moon;

    this.ambLight.intensity = s.amb;

    const hs = this.hexToRGB(s.hs);
    this.hemiLight.color.setRGB(hs[0] / 255, hs[1] / 255, hs[2] / 255);
    this.hemiLight.groundColor.setHex(s.sun > 0.1 ? 0x3e6e30 : 0x1a1a30);
    this.hemiLight.intensity = Math.max(0.08, s.amb * 1.0);

    const fc = this.hexToRGB(s.fog);
    (this.scene.fog as THREE.Fog).color.setRGB(fc[0] / 255, fc[1] / 255, fc[2] / 255);

    this.drawSky();
  }

  /* ---------- CLOUDS ---------- */
  buildClouds() {
    while (this.cloudGroup.children.length) {
      const c = this.cloudGroup.children[0] as THREE.Mesh;
      c.geometry.dispose();
      if (c.material) (c.material as THREE.Material).dispose();
      this.cloudGroup.remove(c);
    }
    this.cloudOffset = 0;
    if (this.cfg.cloudAmt === 0) return;

    const prng = PRNG(999);
    const WORLD = CHUNK_SIZES[this.cfg.chunkIdx];
    const BSZ = 4;
    const BH = 4;

    for (let ci = 0; ci < this.cfg.cloudAmt; ci++) {
      const wx0 = prng() * WORLD;
      const wz0 = prng() * WORLD;
      const S = Math.max(4, this.cfg.cloudSize | 0);

      const GW = Math.ceil(S / BSZ) + 2;
      const GH = Math.ceil(S / BSZ) + 2;
      const grid = new Uint8Array(GW * GH);

      const sx = Math.floor(GW / 2),
        sz = Math.floor(GH / 2);
      grid[sx + sz * GW] = 1;
      let filled = 1;
      const target = Math.max(3, Math.floor(GW * GH * (0.28 + prng() * 0.3)));
      const frontier = [sx + sz * GW];
      let fi = 0;
      const dirs = [1, -1, GW, -GW];
      while (filled < target && fi < frontier.length) {
        const pick = fi + Math.floor(prng() * (frontier.length - fi));
        const tmp = frontier[fi];
        frontier[fi] = frontier[pick];
        frontier[pick] = tmp;
        const cur = frontier[fi++];
        const ds = dirs.slice();
        for (let di = 3; di > 0; di--) {
          const dj = Math.floor(prng() * (di + 1));
          const dt2 = ds[di];
          ds[di] = ds[dj];
          ds[dj] = dt2;
        }
        for (let di = 0; di < 4; di++) {
          const ni = cur + ds[di];
          const nx2 = ni % GW,
            nz2 = Math.floor(ni / GW);
          if (ni >= 0 && ni < GW * GH && nz2 >= 0 && nz2 < GH && nx2 >= 0 && nx2 < GW && !grid[ni]) {
            const dist = Math.abs(nx2 - sx) + Math.abs(nz2 - sz);
            if (prng() < 0.85 - (dist / (GW * 0.5)) * 0.2) {
              grid[ni] = 1;
              filled++;
              frontier.push(ni);
            }
          }
        }
      }

      const positions: number[] = [],
        normals: number[] = [],
        indices: number[] = [];
      let vi = 0;

      for (let gz = 0; gz < GH; gz++) {
        for (let gx = 0; gx < GW; gx++) {
          if (!grid[gx + gz * GW]) continue;
          const lx = (gx - GW / 2) * BSZ;
          const ly = 0;
          const lz = (gz - GH / 2) * BSZ;
          const B = BSZ,
            H2 = BH;

          const quad = (
            ax: number,
            ay: number,
            az: number,
            bx: number,
            by: number,
            bz: number,
            cx3: number,
            cy3: number,
            cz3: number,
            dx2: number,
            dy2: number,
            dz2: number,
            nx3: number,
            ny3: number,
            nz3: number,
          ) => {
            positions.push(ax, ay, az, bx, by, bz, cx3, cy3, cz3, dx2, dy2, dz2);
            normals.push(nx3, ny3, nz3, nx3, ny3, nz3, nx3, ny3, nz3, nx3, ny3, nz3);
            indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
            vi += 4;
          };

          quad(lx, ly + H2, lz, lx + B, ly + H2, lz, lx + B, ly + H2, lz + B, lx, ly + H2, lz + B, 0, 1, 0);
          quad(lx, ly, lz + B, lx + B, ly, lz + B, lx + B, ly, lz, lx, ly, lz, 0, -1, 0);
          if (!(gx + 1 < GW && grid[gx + 1 + gz * GW]))
            quad(lx + B, ly, lz + B, lx + B, ly, lz, lx + B, ly + H2, lz, lx + B, ly + H2, lz + B, 1, 0, 0);
          if (!(gx > 0 && grid[gx - 1 + gz * GW]))
            quad(lx, ly, lz, lx, ly, lz + B, lx, ly + H2, lz + B, lx, ly + H2, lz, -1, 0, 0);
          if (!(gz > 0 && grid[gx + (gz - 1) * GW]))
            quad(lx + B, ly, lz, lx, ly, lz, lx, ly + H2, lz, lx + B, ly + H2, lz, 0, 0, -1);
          if (!(gz + 1 < GH && grid[gx + (gz + 1) * GW]))
            quad(lx, ly, lz + B, lx + B, ly, lz + B, lx + B, ly + H2, lz + B, lx, ly + H2, lz + B, 0, 0, 1);
        }
      }

      if (positions.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geo.setIndex(indices);

      const mat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: this.cfg.cloudOpa,
        depthWrite: false,
        side: THREE.FrontSide,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wx0, this.cfg.cloudH, wz0);
      mesh.userData.startX = wx0;
      this.cloudGroup.add(mesh);
    }
  }

  updateCloudOpacity() {
    this.cloudGroup.children.forEach((m) => {
      const mesh = m as THREE.Mesh;
      if (mesh.material) (mesh.material as THREE.Material).opacity = this.cfg.cloudOpa;
    });
  }

  /* ---------- CONTROLS ---------- */
  private attachControls() {
    const cv = this.canvas;
    const orb = this.orb;
    cv.addEventListener("mousedown", (e) => {
      if (e.button === 0) orb.ldown = true;
      if (e.button === 2) orb.rdown = true;
      orb.mx = e.clientX;
      orb.my = e.clientY;
    });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("mousemove", this.onMouseMove);
    cv.addEventListener(
      "wheel",
      (e) => {
        orb.radius = Math.max(12, Math.min(700, orb.radius + e.deltaY * 0.18));
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchstart",
      (e) => {
        orb.touchActive = true;
        this.lt = Array.from(e.touches);
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchend",
      (e) => {
        if (e.touches.length === 0) orb.touchActive = false;
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchcancel",
      (e) => {
        if (e.touches.length === 0) orb.touchActive = false;
      },
      { passive: true },
    );
    cv.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 1 && this.lt.length >= 1) {
          this.cfg.autoRotate = false;
          orb.theta -= (e.touches[0].clientX - this.lt[0].clientX) * 0.006;
          orb.phi = Math.max(0.06, Math.min(Math.PI / 2 - 0.04, orb.phi - (e.touches[0].clientY - this.lt[0].clientY) * 0.006));
        } else if (e.touches.length === 2 && this.lt.length >= 2) {
          const d0 = Math.hypot(this.lt[0].clientX - this.lt[1].clientX, this.lt[0].clientY - this.lt[1].clientY);
          const d1 = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY,
          );
          orb.radius = Math.max(12, Math.min(700, orb.radius - (d1 - d0) * 0.3));
        }
        this.lt = Array.from(e.touches);
      },
      { passive: true },
    );
  }
  private lt: Touch[] = [];
  private onMouseUp = () => {
    this.orb.ldown = this.orb.rdown = false;
  };
  private onMouseMove = (e: MouseEvent) => {
    const orb = this.orb;
    const dx = e.clientX - orb.mx,
      dy = e.clientY - orb.my;
    orb.mx = e.clientX;
    orb.my = e.clientY;
    if (orb.ldown) {
      this.cfg.autoRotate = false;
      orb.theta -= dx * 0.005;
      orb.phi = Math.max(0.06, Math.min(Math.PI / 2 - 0.04, orb.phi - dy * 0.005));
    }
    if (orb.rdown) {
      const r = new THREE.Vector3(-Math.cos(orb.theta), 0, Math.sin(orb.theta));
      orb.target.addScaledVector(r, dx * 0.14);
      orb.target.y = Math.max(-2, Math.min(200, orb.target.y - dy * 0.14));
    }
  };

  /* ---------- GENERATE ---------- */
  async generate(seed: number, opts: GenerateOpts = {}) {
    this.renderCancelToken.id++;
    const myToken = this.renderCancelToken.id;
    const skipLoading = opts.skipLoading;

    if (this.onProgress) this.onProgress(0, "BUILDING TEXTURES...");
    await sleep(skipLoading ? 0 : 20);
    this.disposeAssets();
    this.matCache = {};
    this.buildTextures();

    if (this.onProgress) this.onProgress(15, "GENERATING WORLD...");
    await sleep(skipLoading ? 0 : 10);
    const result = this.genWorld(seed);
    const colMap = result.colMap,
      typeNames = result.typeNames,
      CHUNK = result.CHUNK;
    const getBlock = this.makeLookup(colMap, typeNames, CHUNK);

    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.disposeGroup(this.worldGroup);
    }
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.orb.target.set(CHUNK / 2, this.cfg.waterLvl + 4, CHUNK / 2);
    this.orb.radius = CHUNK * 1.6;

    const tiles: { tx: number; tz: number; tw: number; th: number }[] = [];
    for (let tz = 0; tz < CHUNK; tz += TILE)
      for (let tx = 0; tx < CHUNK; tx += TILE) {
        tiles.push({ tx, tz, tw: Math.min(TILE, CHUNK - tx), th: Math.min(TILE, CHUNK - tz) });
      }
    const cx = CHUNK / 2,
      cz = CHUNK / 2;
    tiles.sort((a, b) => {
      const da = Math.pow(a.tx + a.tw / 2 - cx, 2) + Math.pow(a.tz + a.th / 2 - cz, 2);
      const db = Math.pow(b.tx + b.tw / 2 - cx, 2) + Math.pow(b.tz + b.th / 2 - cz, 2);
      return da - db;
    });

    if (this.onProgress) this.onProgress(40, "MESHING CENTRE TILE...");
    await sleep(skipLoading ? 0 : 5);

    const t0 = tiles[0];
    const m0 = this.buildTileMesh(colMap, typeNames, getBlock, CHUNK, t0.tx, t0.tz, t0.tw, t0.th);
    this.worldGroup.add(m0);

    if (this.renderCancelToken.id !== myToken) return;
    if (this.onProgress) this.onProgress(100, "READY");
    await sleep(skipLoading ? 20 : 120);
    if (this.renderCancelToken.id !== myToken) return;
    if (this.onReady) this.onReady();

    this.buildClouds();
    this.applyTOD();

    if (tiles.length > 1) {
      for (let ti = 1; ti < tiles.length; ti++) {
        if (this.renderCancelToken.id !== myToken) return;
        const t = tiles[ti];
        const mesh = this.buildTileMesh(colMap, typeNames, getBlock, CHUNK, t.tx, t.tz, t.tw, t.th);
        this.worldGroup.add(mesh);
        const pct = Math.round(((ti + 1) / tiles.length) * 100);
        if (this.onStream) this.onStream(pct);
        await sleep(0);
      }
      if (this.onStream) this.onStream(100);
    }
  }

  /* ---------- PUBLIC SETTERS ---------- */
  setConfig(partial: Partial<EngineConfig>) {
    Object.assign(this.cfg, partial);
  }
  setTimeOfDay(tod: number) {
    this.cfg.tod = tod;
    this.applyTOD();
  }
  setAutoRotate(v: boolean) {
    this.cfg.autoRotate = v;
  }
  setWireframe(v: boolean) {
    this.cfg.wireframe = v;
    if (this.worldGroup)
      this.worldGroup.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.material) (mesh.material as THREE.MeshLambertMaterial).wireframe = v;
      });
  }

  resize() {
    const W = this.canvas.clientWidth || window.innerWidth;
    const H = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(W, H, false);
    this.camera.aspect = W / H;
    this.camera.updateProjectionMatrix();
    this.skyCanvas.width = W;
    this.skyCanvas.height = H;
    this.drawSky();
  }

  /* ---------- RENDER LOOP ---------- */
  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastCloudTime) / 1000);
    this.lastCloudTime = now;

    const orb = this.orb;
    if (this.cfg.autoRotate && !orb.ldown && !orb.rdown && !orb.touchActive) orb.theta += 0.04 * dt;
    this.camera.position.x = orb.target.x + orb.radius * Math.sin(orb.phi) * Math.sin(orb.theta);
    this.camera.position.y = orb.target.y + orb.radius * Math.cos(orb.phi);
    this.camera.position.z = orb.target.z + orb.radius * Math.sin(orb.phi) * Math.cos(orb.theta);
    this.camera.lookAt(orb.target);

    if (this.cfg.cloudSpeed > 0 && this.cloudGroup.children.length > 0) {
      const WORLD = CHUNK_SIZES[this.cfg.chunkIdx];
      this.cloudOffset += this.cfg.cloudSpeed * dt * 6;
      for (let ci = 0; ci < this.cloudGroup.children.length; ci++) {
        const cm = this.cloudGroup.children[ci];
        let wx = (cm.userData.startX + this.cloudOffset) % WORLD;
        if (wx < 0) wx += WORLD;
        cm.position.x = wx;
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  private disposeGroup(group: THREE.Group) {
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  }

  private disposeAssets() {
    for (const key of Object.keys(this.matCache)) this.matCache[key].dispose();
    for (const key of Object.keys(this.TEXTURES)) this.TEXTURES[key].dispose();
    this.matCache = {};
    this.TEXTURES = {};
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    if (this.worldGroup) this.disposeGroup(this.worldGroup);
    this.disposeGroup(this.cloudGroup);
    this.disposeAssets();
    this.renderer.dispose();
  }
}
