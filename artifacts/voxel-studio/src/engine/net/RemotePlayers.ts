import * as THREE from "three";
import { EntityModels } from "../assets/EntityModels";
import { namedModelUrl } from "../assets/modelCatalog";

// ---------------------------------------------------------------------------
// RemotePlayers — renders other players in a multiplayer session as smoothly
// interpolated avatars (a tinted GLB character + a floating nameplate).
// ---------------------------------------------------------------------------
// Network transforms arrive at the server tick rate (~15Hz). Rendering happens
// at display rate, so each avatar lerps its current pose toward the latest
// received target every frame — that's what makes remote movement look smooth
// instead of teleporting between snapshots. Each avatar tries to render a tinted
// GLB character; if the model isn't loaded it falls back to a shared capsule.
// Capsule geometry is shared across all avatars; per-avatar materials/sprite
// textures are disposed on removal (the GLB model's resources are shared/owned by
// the AssetManager + EntityModels, so they are not disposed here).
// ---------------------------------------------------------------------------

export interface RemoteState {
  /** Avatar anchor position in world space (the player's eye/focus point). */
  p: [number, number, number];
  /** [yaw, pitch] in radians. */
  r: [number, number];
  /** Mode tag ("edit" | "play" | "strategy"). */
  m: string;
}

interface Avatar {
  group: THREE.Group;
  /** Container for the visible body (GLB model or capsule fallback). */
  body: THREE.Group;
  /** Capsule fallback material (null once a GLB model is used). */
  bodyMat: THREE.MeshStandardMaterial | null;
  /** True once the GLB model is attached, so we stop trying the fallback. */
  hasModel: boolean;
  color: string;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  spriteTex: THREE.CanvasTexture;
  targetPos: THREE.Vector3;
  targetYaw: number;
  hasTarget: boolean;
}

/** Visual height of an avatar (world units), anchored at the eye/focus point. */
const AVATAR_HEIGHT = 1.8;

const SHARED_GEO = {
  body: null as THREE.CapsuleGeometry | null,
  head: null as THREE.SphereGeometry | null,
};

function ensureGeo() {
  if (!SHARED_GEO.body) SHARED_GEO.body = new THREE.CapsuleGeometry(0.32, 0.9, 4, 10);
  if (!SHARED_GEO.head) SHARED_GEO.head = new THREE.SphereGeometry(0.26, 12, 10);
  return SHARED_GEO as { body: THREE.CapsuleGeometry; head: THREE.SphereGeometry };
}

function makeNameTexture(name: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "rgba(10,14,22,0.72)";
  roundRect(ctx, 6, 14, 244, 36, 10);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, 6, 14, 8, 36, 4);
  ctx.fill();
  ctx.font = "600 26px system-ui, sans-serif";
  ctx.fillStyle = "#eef2f9";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(truncate(name, 16), 132, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

export class RemotePlayers {
  private avatars = new Map<string, Avatar>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly models?: EntityModels,
  ) {}

  /** Create (or recolor/rename) an avatar. */
  upsert(id: string, name: string, color: string): void {
    const existing = this.avatars.get(id);
    if (existing) {
      existing.color = color;
      if (existing.bodyMat) existing.bodyMat.color.set(color);
      existing.spriteTex.dispose();
      const tex = makeNameTexture(name, color);
      existing.spriteMat.map = tex;
      existing.spriteMat.needsUpdate = true;
      existing.spriteTex = tex;
      return;
    }

    const group = new THREE.Group();
    group.name = `remote:${id}`;
    const body = new THREE.Group();
    group.add(body);

    // Prefer a tinted GLB character; capsule fallback while it loads / on failure.
    const bodyMat = this.attachModelTo(body, color)
      ? null
      : this.attachCapsule(body, color);

    const spriteTex = makeNameTexture(name, color);
    const spriteMat = new THREE.SpriteMaterial({
      map: spriteTex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(1.6, 0.4, 1);
    sprite.position.y = 0.55;
    sprite.renderOrder = 999;
    group.add(sprite);

    this.scene.add(group);
    this.avatars.set(id, {
      group,
      body,
      bodyMat,
      hasModel: bodyMat === null,
      color,
      sprite,
      spriteMat,
      spriteTex,
      targetPos: new THREE.Vector3(),
      targetYaw: 0,
      hasTarget: false,
    });
  }

  /** Attach a tinted GLB character to `body` (feet hang below the eye anchor). */
  private attachModelTo(body: THREE.Group, color: string): boolean {
    const url = namedModelUrl("characterMale");
    if (!this.models || !url) return false;
    const model = this.models.acquire(url, {
      targetHeight: AVATAR_HEIGHT,
      tintHex: new THREE.Color(color).getHex(),
    });
    if (!model) return false;
    model.position.y = -(AVATAR_HEIGHT - 0.1); // drop feet below the eye anchor
    body.add(model);
    return true;
  }

  /** Capsule + sphere fallback body. Returns its shared material for disposal. */
  private attachCapsule(body: THREE.Group, color: string): THREE.MeshStandardMaterial {
    const geo = ensureGeo();
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.6,
      metalness: 0.05,
      emissive: new THREE.Color(color).multiplyScalar(0.18),
    });
    const cap = new THREE.Mesh(geo.body, bodyMat);
    cap.position.y = -0.95;
    cap.castShadow = true;
    const head = new THREE.Mesh(geo.head, bodyMat);
    head.position.y = -0.2;
    head.castShadow = true;
    body.add(cap, head);
    return bodyMat;
  }

  /** Update an avatar's target pose (snapped to on first receipt). */
  setTransform(id: string, state: RemoteState): void {
    const a = this.avatars.get(id);
    if (!a) return;
    a.targetPos.set(state.p[0], state.p[1], state.p[2]);
    a.targetYaw = state.r[0];
    if (!a.hasTarget) {
      a.group.position.copy(a.targetPos);
      a.group.rotation.y = a.targetYaw;
      a.hasTarget = true;
    }
  }

  remove(id: string): void {
    const a = this.avatars.get(id);
    if (!a) return;
    this.scene.remove(a.group);
    a.bodyMat?.dispose(); // null when a (shared) GLB model is used
    a.spriteMat.dispose();
    a.spriteTex.dispose();
    this.avatars.delete(id);
  }

  clear(): void {
    for (const id of [...this.avatars.keys()]) this.remove(id);
  }

  /** Smoothly approach each avatar's target pose (call once per frame). */
  update(dt: number): void {
    if (this.avatars.size === 0) return;
    const t = 1 - Math.exp(-dt * 12);
    for (const a of this.avatars.values()) {
      // Upgrade a capsule-fallback avatar to its GLB model once it finishes
      // loading (a remote can join before preload completes).
      if (!a.hasModel) this.tryUpgrade(a);
      if (!a.hasTarget) continue;
      a.group.position.lerp(a.targetPos, t);
      let dy = a.targetYaw - a.group.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      a.group.rotation.y += dy * t;
    }
  }

  /** Swap a capsule-fallback body for the GLB model once it becomes available. */
  private tryUpgrade(a: Avatar): void {
    if (!this.attachModelTo(a.body, a.color)) return;
    a.bodyMat?.dispose();
    a.bodyMat = null;
    a.hasModel = true;
  }

  dispose(): void {
    this.clear();
  }
}
