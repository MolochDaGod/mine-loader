import * as THREE from "three";
import type { ActiveEffect } from "./EffectsSystem";
import type { ParticleDistribution } from "./spellPresets";

// ---------------------------------------------------------------------------
// Spell VFX primitives — composable ActiveEffect building blocks.
// ---------------------------------------------------------------------------
// Each primitive is self-contained: it builds its own GPU resources on
// construction, advances on update(dt) (returning false when finished), and
// fully releases geometry/material/textures on dispose(). The spell library
// layers several of these together (see SpellLibrary.ts). None of them keep a
// persistent allocation between casts beyond their own lifetime.
// ---------------------------------------------------------------------------

const UP = new THREE.Vector3(0, 1, 0);

/** Lerp two packed RGB ints into a THREE.Color (t in 0..1). */
function mixColor(a: number, b: number, t: number, out: THREE.Color): THREE.Color {
  const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
  const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
  out.setRGB(
    (ar + (br - ar) * t) / 255,
    (ag + (bg - ag) * t) / 255,
    (ab + (bb - ab) * t) / 255,
  );
  return out;
}

export interface ParticleBurstOptions {
  at: THREE.Vector3;
  color: number;
  secondary: number;
  count: number;
  size: number;
  opacity: number;
  additive: boolean;
  distribution: ParticleDistribution;
  radius: number;
  /** [min, max] launch speed (applied along the chosen distribution). */
  speed: [number, number];
  velocityY: [number, number];
  gravity: number;
  life: number;
  scale: number;
}

/**
 * A burst of point particles with selectable spatial distribution and additive
 * (glow) or normal blending. The vertex colors fade primary -> secondary over
 * life and the whole cloud fades out.
 */
export class ParticleBurst implements ActiveEffect {
  private points: THREE.Points;
  private vel: Float32Array;
  private life: number;
  private readonly maxLife: number;
  private readonly primary: number;
  private readonly secondary: number;
  private readonly gravity: number;

  constructor(private scene: THREE.Scene, o: ParticleBurstOptions) {
    this.gravity = o.gravity;
    const n = Math.max(0, Math.floor(o.count));
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.primary = o.color;
    this.secondary = o.secondary;
    const r = o.radius * o.scale;
    const c = new THREE.Color();
    c.setRGB(((o.color >> 16) & 0xff) / 255, ((o.color >> 8) & 0xff) / 255, (o.color & 0xff) / 255);

    for (let i = 0; i < n; i++) {
      const dir = sampleDir(o.distribution);
      // Spawn position: a little jitter inside the radius for volume.
      const spawnR = r * Math.cbrt(Math.random());
      pos[i * 3] = o.at.x + dir.x * spawnR * 0.4;
      pos[i * 3 + 1] = o.at.y + Math.abs(dir.y) * spawnR * 0.4;
      pos[i * 3 + 2] = o.at.z + dir.z * spawnR * 0.4;
      const sp = o.speed[0] + Math.random() * (o.speed[1] - o.speed[0]);
      this.vel[i * 3] = dir.x * sp;
      this.vel[i * 3 + 1] = dir.y * sp + (o.velocityY[0] + Math.random() * (o.velocityY[1] - o.velocityY[0]));
      this.vel[i * 3 + 2] = dir.z * sp;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: o.size * o.scale,
      vertexColors: true,
      transparent: true,
      opacity: o.opacity,
      depthWrite: false,
      blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.life = o.life;
    this.maxLife = o.life;
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    const aged = 1 - t;
    const posAttr = this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    const colAttr = this.points.geometry.getAttribute("color") as THREE.BufferAttribute;
    const tmp = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
      this.vel[i * 3 + 1] -= this.gravity * dt;
      posAttr.setX(i, posAttr.getX(i) + this.vel[i * 3] * dt);
      posAttr.setY(i, posAttr.getY(i) + this.vel[i * 3 + 1] * dt);
      posAttr.setZ(i, posAttr.getZ(i) + this.vel[i * 3 + 2] * dt);
      mixColor(this.primary, this.secondary, aged, tmp);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    (this.points.material as THREE.PointsMaterial).opacity = t;
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

function sampleDir(dist: ParticleDistribution): THREE.Vector3 {
  switch (dist) {
    case "up": {
      // Mostly upward, slight outward spread.
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * 0.4;
      return new THREE.Vector3(Math.cos(a) * s, 1, Math.sin(a) * s).normalize();
    }
    case "circular": {
      const a = Math.random() * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), Math.random() * 0.2, Math.sin(a)).normalize();
    }
    case "cone": {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * 0.6;
      return new THREE.Vector3(Math.cos(a) * s, 1, Math.sin(a) * s).normalize();
    }
    case "point":
      return new THREE.Vector3(0, 1, 0);
    case "sphere":
    default: {
      // Uniform on the unit sphere.
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      return new THREE.Vector3(r * Math.cos(a), u, r * Math.sin(a));
    }
  }
}

export interface LightningBoltOptions {
  /** Base point of the strike (impact point). */
  at: THREE.Vector3;
  color: number;
  height: number;
  width: number;
  branches: number;
  life: number;
  scale: number;
}

/**
 * One-or-more jagged additive bolts striking down to `at`, each with side
 * branches. The whole figure flickers and the path is regenerated a few times
 * during its (short) life for an electric feel.
 */
export class LightningBolt implements ActiveEffect {
  private line: THREE.LineSegments;
  private mat: THREE.LineBasicMaterial;
  private life: number;
  private readonly maxLife: number;
  private rebuildIn = 0;
  private readonly at: THREE.Vector3;
  private readonly height: number;
  private readonly jitter: number;
  private readonly branches: number;

  constructor(private scene: THREE.Scene, o: LightningBoltOptions) {
    this.at = o.at.clone();
    this.height = o.height * o.scale;
    this.jitter = Math.max(0.15, o.width) * o.scale * 0.9;
    this.branches = o.branches;
    this.mat = new THREE.LineBasicMaterial({
      color: o.color,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.buildPositions(), 3));
    this.line = new THREE.LineSegments(geo, this.mat);
    this.line.frustumCulled = false;
    scene.add(this.line);
    this.life = o.life;
    this.maxLife = o.life;
  }

  private buildPositions(): Float32Array {
    const segPer = 9;
    const pts: number[] = [];
    const addBolt = (base: THREE.Vector3, top: THREE.Vector3, jitter: number) => {
      let prev = base.clone();
      for (let s = 1; s <= segPer; s++) {
        const f = s / segPer;
        const p = base.clone().lerp(top, f);
        if (s < segPer) {
          p.x += (Math.random() - 0.5) * jitter;
          p.z += (Math.random() - 0.5) * jitter;
          p.y += (Math.random() - 0.5) * jitter * 0.5;
        }
        pts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        prev = p;
      }
    };
    // Main bolts go straight up from the strike point.
    const n = Math.max(1, this.branches);
    for (let b = 0; b < n; b++) {
      const off = b === 0 ? new THREE.Vector3() : new THREE.Vector3(
        (Math.random() - 0.5) * this.jitter * 3,
        0,
        (Math.random() - 0.5) * this.jitter * 3,
      );
      const base = this.at.clone().add(off);
      const top = base.clone().add(new THREE.Vector3(
        (Math.random() - 0.5) * this.height * 0.3,
        this.height,
        (Math.random() - 0.5) * this.height * 0.3,
      ));
      addBolt(base, top, this.jitter);
      // a side branch off the mid-point
      if (Math.random() < 0.8) {
        const mid = base.clone().lerp(top, 0.4 + Math.random() * 0.3);
        const tip = mid.clone().add(new THREE.Vector3(
          (Math.random() - 0.5) * this.height * 0.5,
          this.height * 0.3,
          (Math.random() - 0.5) * this.height * 0.5,
        ));
        addBolt(mid, tip, this.jitter * 0.7);
      }
    }
    return new Float32Array(pts);
  }

  update(dt: number): boolean {
    this.life -= dt;
    this.rebuildIn -= dt;
    if (this.rebuildIn <= 0) {
      this.rebuildIn = 0.05;
      const next = this.buildPositions();
      const attr = this.line.geometry.getAttribute("position") as THREE.BufferAttribute;
      // Path length can change between rebuilds; swap the attribute when it does.
      if (attr.array.length === next.length) {
        (attr.array as Float32Array).set(next);
        attr.needsUpdate = true;
      } else {
        this.line.geometry.deleteAttribute("position");
        this.line.geometry.setAttribute("position", new THREE.BufferAttribute(next, 3));
      }
    }
    const t = Math.max(0, this.life / this.maxLife);
    // Flicker: random opacity scaled by remaining life.
    this.mat.opacity = t * (0.55 + Math.random() * 0.45);
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.line);
    this.line.geometry.dispose();
    this.mat.dispose();
  }
}

export interface ShockwaveOptions {
  at: THREE.Vector3;
  color: number;
  /** Final radius of the ring. */
  radius: number;
  life: number;
  scale: number;
  /** Orientation: flat on the ground (true) or facing camera-ish upright. */
  flat: boolean;
}

/** An expanding, fading additive ring (nova / shockwave). */
export class Shockwave implements ActiveEffect {
  private mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  private geo: THREE.RingGeometry;
  private life: number;
  private readonly maxLife: number;
  private readonly maxRadius: number;

  constructor(private scene: THREE.Scene, o: ShockwaveOptions) {
    this.maxRadius = o.radius * o.scale;
    this.geo = new THREE.RingGeometry(0.55, 1, 48);
    this.mat = new THREE.MeshBasicMaterial({
      color: o.color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.copy(o.at);
    if (o.flat) {
      this.mesh.rotation.x = -Math.PI / 2;
      this.mesh.position.y += 0.05;
    }
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.life = o.life;
    this.maxLife = o.life;
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    const grow = (1 - t) * this.maxRadius;
    this.mesh.scale.setScalar(0.1 + grow);
    this.mat.opacity = t * 0.9;
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
  }
}

export interface FlashLightOptions {
  at: THREE.Vector3;
  color: string;
  intensity: number;
  distance: number;
  life: number;
}

/** A point light that flares then fades — gives spells real scene illumination. */
export class FlashLight implements ActiveEffect {
  private light: THREE.PointLight;
  private life: number;
  private readonly maxLife: number;
  private readonly peak: number;

  constructor(private scene: THREE.Scene, o: FlashLightOptions) {
    this.peak = o.intensity;
    this.light = new THREE.PointLight(new THREE.Color(o.color), o.intensity, o.distance, 2);
    this.light.position.copy(o.at);
    scene.add(this.light);
    this.life = o.life;
    this.maxLife = o.life;
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    // Quick flare in, slow fade out.
    this.light.intensity = this.peak * Math.pow(t, 0.6);
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.light);
    this.light.dispose();
  }
}

export interface CoreGlowOptions {
  at: THREE.Vector3;
  color: number;
  radius: number;
  life: number;
  scale: number;
}

/** A bright additive sphere at the impact core that expands and lingers/fades. */
export class CoreGlow implements ActiveEffect {
  private mesh: THREE.Mesh;
  private geo: THREE.SphereGeometry;
  private mat: THREE.MeshBasicMaterial;
  private life: number;
  private readonly maxLife: number;

  constructor(private scene: THREE.Scene, o: CoreGlowOptions) {
    this.geo = new THREE.SphereGeometry(o.radius * o.scale, 16, 12);
    this.mat = new THREE.MeshBasicMaterial({
      color: o.color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.copy(o.at);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.life = o.life;
    this.maxLife = o.life;
  }

  update(dt: number): boolean {
    this.life -= dt;
    const t = Math.max(0, this.life / this.maxLife);
    this.mesh.scale.setScalar(0.4 + (1 - t) * 1.6);
    this.mat.opacity = t * 0.9;
    return this.life > 0;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
  }
}

export { UP };
