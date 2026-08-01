import * as THREE from "three";

// ---------------------------------------------------------------------------
// Effects system — a registry of transient visual effects.
// ---------------------------------------------------------------------------
// Particles, tracers, muzzle flashes, impact sparks and block-break bursts are
// all decoupled from combat/editing. A factory creates an ActiveEffect (an
// object that knows how to advance itself each frame and clean up its own GPU
// resources). The engine just calls `effects.spawn(name, opts)` and
// `effects.update(dt)` once per frame.
//
// To add a new effect, register a factory:
//   effects.register("smoke", (scene, opts) => new MyActiveEffect(scene, opts));
// ---------------------------------------------------------------------------

export interface EffectOptions {
  position?: THREE.Vector3;
  from?: THREE.Vector3;
  to?: THREE.Vector3;
  color?: number;
  count?: number;
  /** Visual scale multiplier (used by spell VFX). */
  scale?: number;
  /** Text to render (used by the floating "popup" damage-number effect). */
  text?: string;
  /** Whether this effect represents a critical hit (bigger/gold popup). */
  crit?: boolean;
  /** Swing direction for directional effects ("right"/"left"/"overhead"/"thrust"
   *  — used by the melee slash trail to orient + spin the crescent). */
  dir?: string;
  /** World yaw (radians) the effect should face (melee slash trails). */
  yaw?: number;
}

/** Hard cap on concurrently live effects so a flood of casts can't pile up GPU
 *  resources without bound. When exceeded, the oldest effect is disposed. */
export const MAX_ACTIVE_EFFECTS = 32;

/** A live effect instance. update() returns false when it has finished. */
export interface ActiveEffect {
  update(dt: number): boolean;
  dispose(): void;
}

export type EffectFactory = (
  scene: THREE.Scene,
  opts: EffectOptions,
) => ActiveEffect | null;

export class EffectsSystem {
  private factories = new Map<string, EffectFactory>();
  private active: ActiveEffect[] = [];

  constructor(private scene: THREE.Scene) {}

  register(name: string, factory: EffectFactory): void {
    this.factories.set(name.toLowerCase(), factory);
  }

  has(name: string): boolean {
    return this.factories.has(name.toLowerCase());
  }

  /** All registered effect names (used by the prompt-vocabulary drift test). */
  names(): string[] {
    return [...this.factories.keys()];
  }

  spawn(name: string, opts: EffectOptions): boolean {
    const factory = this.factories.get(name.toLowerCase());
    if (!factory) return false;
    const effect = factory(this.scene, opts);
    if (!effect) return false;
    // Enforce the concurrent cap by retiring the oldest effects first.
    while (this.active.length >= MAX_ACTIVE_EFFECTS) {
      const oldest = this.active.shift();
      oldest?.dispose();
    }
    this.active.push(effect);
    return true;
  }

  /** Number of effects currently alive. */
  get activeCount(): number {
    return this.active.length;
  }

  update(dt: number): void {
    if (this.active.length === 0) return;
    const survivors: ActiveEffect[] = [];
    for (const e of this.active) {
      if (e.update(dt)) survivors.push(e);
      else e.dispose();
    }
    this.active = survivors;
  }

  dispose(): void {
    for (const e of this.active) e.dispose();
    this.active = [];
  }
}

// --------------------------------------------------------------- built-ins

/** A short-lived burst of gravity-affected point particles. */
class BurstEffect implements ActiveEffect {
  private points: THREE.Points;
  private vel: Float32Array;
  private life: number;
  private readonly maxLife: number;

  constructor(
    private scene: THREE.Scene,
    at: THREE.Vector3,
    color: number,
    count: number,
    spread: number,
    size: number,
    maxLife: number,
  ) {
    const pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = at.x;
      pos[i * 3 + 1] = at.y;
      pos[i * 3 + 2] = at.z;
      this.vel[i * 3] = (Math.random() - 0.5) * spread;
      this.vel[i * 3 + 1] = Math.random() * spread;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * spread;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size, transparent: true });
    this.points = new THREE.Points(geo, mat);
    this.scene.add(this.points);
    this.life = maxLife;
    this.maxLife = maxLife;
  }

  update(dt: number): boolean {
    this.life -= dt;
    const attr = this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      this.vel[i * 3 + 1] -= 12 * dt;
      attr.setX(i, attr.getX(i) + this.vel[i * 3] * dt);
      attr.setY(i, attr.getY(i) + this.vel[i * 3 + 1] * dt);
      attr.setZ(i, attr.getZ(i) + this.vel[i * 3 + 2] * dt);
    }
    attr.needsUpdate = true;
    (this.points.material as THREE.PointsMaterial).opacity = Math.max(0, this.life / this.maxLife);
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

/** A bright line drawn briefly between two points (bullet tracer). */
class TracerEffect implements ActiveEffect {
  private line: THREE.Line;
  private life = 0.07;

  constructor(
    private scene: THREE.Scene,
    a: THREE.Vector3,
    b: THREE.Vector3,
    color: number,
  ) {
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
    this.line = new THREE.Line(geo, mat);
    scene.add(this.line);
  }

  update(dt: number): boolean {
    this.life -= dt;
    return this.life > 0;
  }
  dispose(): void {
    this.scene.remove(this.line);
    this.line.geometry.dispose();
    (this.line.material as THREE.Material).dispose();
  }
}

/** A momentary expanding glow (muzzle / impact flash). */
class FlashEffect implements ActiveEffect {
  private sprite: THREE.Mesh;
  private life: number;
  private readonly maxLife = 0.12;

  constructor(
    private scene: THREE.Scene,
    at: THREE.Vector3,
    color: number,
    radius: number,
  ) {
    const geo = new THREE.SphereGeometry(radius, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
    this.sprite = new THREE.Mesh(geo, mat);
    this.sprite.position.copy(at);
    scene.add(this.sprite);
    this.life = this.maxLife;
  }
  update(dt: number): boolean {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    this.sprite.scale.setScalar(1 + (1 - t) * 1.5);
    (this.sprite.material as THREE.MeshBasicMaterial).opacity = t * 0.85;
    return this.life > 0;
  }
  dispose(): void {
    this.scene.remove(this.sprite);
    this.sprite.geometry.dispose();
    (this.sprite.material as THREE.Material).dispose();
  }
}

/** A floating damage number that rises and fades (rendered as a billboarded
 *  sprite via a CanvasTexture). Crits render larger and gold. Drawn with
 *  depthTest off so the number is always legible over geometry. */
class DamageNumberEffect implements ActiveEffect {
  private sprite: THREE.Sprite;
  private texture: THREE.CanvasTexture;
  private material: THREE.SpriteMaterial;
  private life: number;
  private readonly maxLife: number;
  private readonly rise: number;

  constructor(
    private scene: THREE.Scene,
    at: THREE.Vector3,
    text: string,
    color: number,
    crit: boolean,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const fontPx = crit ? 92 : 68;
    ctx.font = `bold ${fontPx}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = crit ? 12 : 9;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.fillStyle = `#${(color >>> 0).toString(16).padStart(6, "0")}`;
    const label = crit ? `${text}!` : text;
    ctx.strokeText(label, 128, 64);
    ctx.fillText(label, 128, 64);

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.position.copy(at);
    this.sprite.position.y += 0.6;
    this.sprite.renderOrder = 999;
    const s = crit ? 1.1 : 0.8;
    this.sprite.scale.set(s * 2, s, 1);
    scene.add(this.sprite);

    this.maxLife = crit ? 1.0 : 0.8;
    this.life = this.maxLife;
    this.rise = crit ? 1.6 : 1.2;
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    this.sprite.position.y += this.rise * dt;
    // Fade out over the back half of the lifetime; hold full alpha early.
    this.material.opacity = t > 0.5 ? 1 : t * 2;
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.sprite);
    this.texture.dispose();
    this.material.dispose();
  }
}

/** An expanding ground ring shockwave (impact-explode). Grows outward and fades;
 *  pairs with a burst for the particle debris. */
class ShockwaveEffect implements ActiveEffect {
  private ring: THREE.Mesh;
  private material: THREE.MeshBasicMaterial;
  private geometry: THREE.RingGeometry;
  private life = 0.42;
  private readonly maxLife = 0.42;
  private readonly maxRadius: number;

  constructor(
    private scene: THREE.Scene,
    at: THREE.Vector3,
    color: number,
    scale: number,
  ) {
    this.geometry = new THREE.RingGeometry(0.12, 0.22, 28);
    this.material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ring = new THREE.Mesh(this.geometry, this.material);
    this.ring.position.copy(at);
    this.ring.rotation.x = -Math.PI / 2; // lie flat on the ground
    this.maxRadius = Math.max(1, scale) * 2.4;
    scene.add(this.ring);
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = 1 - Math.max(0, this.life / this.maxLife);
    this.ring.scale.setScalar(0.2 + t * this.maxRadius);
    this.material.opacity = Math.max(0, (1 - t) * 0.85);
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.ring);
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** A melee swing trail: a bright crescent (partial ring) that flares outward,
 *  spins, and fades fast. Colored per-weapon by the caller. When a swing
 *  direction + yaw are provided the crescent is ORIENTED and SPUN to read as
 *  that attack: "right" sweeps right→left, "left" the mirror, "overhead" is a
 *  vertical top→down chop facing the attack yaw, "thrust" a forward-facing
 *  ring that punches outward. Without a dir it keeps the legacy random roll. */
class SlashEffect implements ActiveEffect {
  private mesh: THREE.Mesh;
  private geo: THREE.RingGeometry;
  private mat: THREE.MeshBasicMaterial;
  private life = 0.22;
  private readonly maxLife = 0.22;
  private readonly maxScale: number;
  /** Roll speed (rad/s) — sign encodes the sweep direction. */
  private readonly spin: number;

  constructor(
    private scene: THREE.Scene,
    at: THREE.Vector3,
    color: number,
    scale: number,
    dir?: string,
    yaw?: number,
  ) {
    // A crescent arc reads as a sword swing-trail (~126° of a thin ring).
    this.geo = new THREE.RingGeometry(0.55, 0.85, 28, 1, Math.PI * 0.15, Math.PI * 0.7);
    this.mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.copy(at);
    const faceYaw = yaw ?? 0;
    switch (dir) {
      case "right":
        // Tilted-horizontal plane, crescent rolls clockwise (right→left sweep).
        this.mesh.rotation.set(-Math.PI / 2 + 0.6, 0, faceYaw + 0.9);
        this.spin = -9;
        break;
      case "left":
        // Mirror of "right": rolls counter-clockwise (left→right sweep).
        this.mesh.rotation.set(-Math.PI / 2 + 0.6, 0, faceYaw - 0.9);
        this.spin = 9;
        break;
      case "overhead":
        // Vertical plane facing the attack yaw; crescent starts high and rolls
        // down — a top→down chop.
        this.mesh.rotation.set(0, faceYaw, Math.PI * 0.35);
        this.spin = -10;
        break;
      case "thrust":
        // Forward-facing ring (perpendicular to the attack) that punches out.
        this.mesh.rotation.set(0, faceYaw, 0);
        this.spin = 3;
        break;
      default:
        // Legacy: tilted off the ground plane with a random roll so repeated
        // (direction-less) swings don't all look identical.
        this.mesh.rotation.set(-Math.PI / 2 + 0.6, 0, Math.random() * Math.PI * 2);
        this.spin = 6;
        break;
    }
    this.maxScale = Math.max(0.6, scale);
    scene.add(this.mesh);
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = 1 - Math.max(0, this.life / this.maxLife);
    this.mesh.scale.setScalar(0.6 + t * this.maxScale);
    this.mat.opacity = Math.max(0, (1 - t) * 0.9);
    this.mesh.rotation.z += dt * this.spin;
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
  }
}

/** A brief overhead "!" alert marker that pops in above an entity that has just
 *  been woken by a kin's alarm. It snaps to a slight overshoot scale, holds, then
 *  shrinks and fades. Billboarded via a Sprite and drawn with depthTest off so it
 *  stays legible over geometry — the at-a-glance "this one just got alerted" cue. */
class AlertMarkerEffect implements ActiveEffect {
  private sprite: THREE.Sprite;
  private texture: THREE.CanvasTexture;
  private material: THREE.SpriteMaterial;
  private life: number;
  private readonly maxLife = 0.7;
  private readonly baseY: number;

  constructor(
    private scene: THREE.Scene,
    at: THREE.Vector3,
    color: number,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.font = "bold 104px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 12;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.fillStyle = `#${(color >>> 0).toString(16).padStart(6, "0")}`;
    ctx.strokeText("!", 64, 70);
    ctx.fillText("!", 64, 70);

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.position.copy(at);
    this.baseY = at.y;
    this.sprite.renderOrder = 999;
    this.scene.add(this.sprite);
    this.life = this.maxLife;
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife); // 1 -> 0 over lifetime
    const age = 1 - t; // 0 -> 1
    // Pop in with a slight overshoot in the first ~20% of life, then settle.
    const pop = age < 0.2 ? 0.6 + (age / 0.2) * 0.7 : 1.15 - Math.min(1, (age - 0.2) / 0.8) * 0.15;
    this.sprite.scale.set(pop * 0.7, pop * 0.7, 1);
    this.sprite.position.y = this.baseY + age * 0.3; // drift gently upward
    // Hold full alpha early, fade out over the back half.
    this.material.opacity = t > 0.5 ? 1 : t * 2;
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.sprite);
    this.texture.dispose();
    this.material.dispose();
  }
}

export function createDefaultEffects(scene: THREE.Scene): EffectsSystem {
  const fx = new EffectsSystem(scene);
  fx.register("burst", (s, o) =>
    new BurstEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xffffff, o.count ?? 18, 6, 0.18, 0.6),
  );
  fx.register("impact", (s, o) =>
    new BurstEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xffd27a, o.count ?? 14, 5, 0.16, 0.5),
  );
  fx.register("blockbreak", (s, o) =>
    new BurstEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xcccccc, o.count ?? 22, 4, 0.14, 0.7),
  );
  fx.register("tracer", (s, o) =>
    new TracerEffect(s, o.from ?? new THREE.Vector3(), o.to ?? new THREE.Vector3(), o.color ?? 0xfff1a8),
  );
  fx.register("muzzle", (s, o) =>
    new FlashEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xffe08a, 0.18),
  );
  fx.register("flash", (s, o) =>
    new FlashEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xff5b7a, 0.3),
  );
  // A quick hit spark (smaller flash) — confirmation an entity took a hit.
  fx.register("hit", (s, o) =>
    new FlashEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xffffff, 0.16),
  );
  // Floating damage number; no text => nothing to draw.
  fx.register("popup", (s, o) =>
    o.text
      ? new DamageNumberEffect(
          s,
          o.position ?? new THREE.Vector3(),
          o.text,
          o.color ?? 0xffffff,
          o.crit ?? false,
        )
      : null,
  );
  // Impact-explode: an expanding ground shockwave ring.
  fx.register("explode", (s, o) =>
    new ShockwaveEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xffa23a, o.scale ?? 1),
  );
  // Melee swing slash trail (per-weapon color, oriented by swing dir + yaw).
  fx.register("swing", (s, o) =>
    new SlashEffect(
      s,
      o.position ?? new THREE.Vector3(),
      o.color ?? 0xeaf2ff,
      o.scale ?? 1,
      o.dir,
      o.yaw,
    ),
  );
  // Overhead "!" alert marker shown when an entity is woken by a kin's alarm.
  fx.register("alert", (s, o) =>
    new AlertMarkerEffect(s, o.position ?? new THREE.Vector3(), o.color ?? 0xffd23a),
  );
  return fx;
}
