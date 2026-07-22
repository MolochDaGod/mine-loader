/**
 * God-aspect / Namma arena bosses for Mine-Loader #/play tests.
 * Stand-in meshes until CDN adult GLBs land; full kit pace + hot zones + focus.
 */

import * as THREE from "three";
import {
  DRAGON_BOSS_KITS,
  type BossAspectId,
  type BossHotZone,
  type BossKit,
} from "./dragonBossKits";

export interface GodDragonBossState {
  id: string;
  aspectId: BossAspectId;
  label: string;
  hp: number;
  maxHp: number;
  stage: number;
  maxStage: number;
  aggro: boolean;
  dead: boolean;
  position: THREE.Vector3;
  /** Soft-lock / focus points (hot zones + body) */
  focusPoints: Array<{
    id: string;
    name: string;
    position: THREE.Vector3;
    damageMult: number;
    priority: number;
  }>;
}

export class GodDragonBoss {
  readonly group = new THREE.Group();
  readonly kit: BossKit;
  readonly id: string;
  hp: number;
  maxHp: number;
  aggro = false;
  dead = false;
  private yaw = 0;
  private attackCd = 0;
  private phaseT = 0;
  private base: THREE.Vector3;
  private markers = new Map<string, THREE.Mesh>();
  private bodyMesh: THREE.Mesh;
  private hpFill: THREE.Mesh | null = null;

  constructor(kit: BossKit, spawn: THREE.Vector3) {
    this.kit = kit;
    this.id = `god_dragon_${kit.id}`;
    this.maxHp = kit.baseHp;
    this.hp = kit.baseHp;
    this.base = spawn.clone();
    this.group.name = this.id;
    this.group.position.copy(spawn);
    this.group.position.y += kit.flightAlt;

    // Body stand-in (capsule) — replace with CDN GLB later
    const geo = new THREE.CapsuleGeometry(kit.bodyRadius * 0.55, kit.bodyHalfH, 6, 12);
    const mat = new THREE.MeshStandardMaterial({
      color: kit.color,
      emissive: new THREE.Color(kit.color).multiplyScalar(0.15),
      metalness: 0.35,
      roughness: 0.45,
    });
    this.bodyMesh = new THREE.Mesh(geo, mat);
    this.bodyMesh.rotation.z = Math.PI / 2;
    this.bodyMesh.castShadow = true;
    this.group.add(this.bodyMesh);

    // Hot zone markers (cyan spheres) — RMB/lock focus targets
    for (const z of kit.hotZones) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(z.radius * 0.45, 10, 8),
        new THREE.MeshBasicMaterial({
          color: z.color,
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
        }),
      );
      m.position.set(z.offset[0], z.offset[1], z.offset[2]);
      m.name = `hz_${z.id}`;
      m.visible = false;
      this.group.add(m);
      this.markers.set(z.id, m);
    }

    // Simple HP bar billboard
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.hpFill.position.z = 0.02;
    const bar = new THREE.Group();
    bar.position.set(0, kit.bodyHalfH + 2.2, 0);
    bar.add(barBg, this.hpFill);
    bar.visible = false;
    this.group.add(bar);
    (this as unknown as { _hpBar: THREE.Group })._hpBar = bar;
  }

  get hpRatio(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  get stage(): number {
    const r = this.hpRatio;
    if (r <= 0.33) return 3;
    if (r <= 0.66) return 2;
    return 1;
  }

  applyDamage(amount: number, zoneId?: string): void {
    if (this.dead) return;
    let mult = 1;
    if (zoneId) {
      const z = this.kit.hotZones.find((h) => h.id === zoneId);
      if (z) mult = z.damageMult;
    }
    this.hp = Math.max(0, this.hp - amount * mult);
    this.aggro = true;
    this.updateHpBar();
    if (this.hp <= 0) {
      this.dead = true;
      this.group.visible = false;
    }
  }

  private updateHpBar(): void {
    if (!this.hpFill) return;
    const r = this.hpRatio;
    this.hpFill.scale.x = Math.max(0.02, r);
    this.hpFill.position.x = -((1 - r) * 7.6) / 2;
    const bar = (this as unknown as { _hpBar?: THREE.Group })._hpBar;
    if (bar) bar.visible = this.aggro && !this.dead;
  }

  private worldOffset(z: BossHotZone): THREE.Vector3 {
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    const wx = z.offset[0] * cos + z.offset[2] * sin;
    const wz = -z.offset[0] * sin + z.offset[2] * cos;
    return new THREE.Vector3(
      this.group.position.x + wx,
      this.group.position.y + z.offset[1],
      this.group.position.z + wz,
    );
  }

  listFocusPoints(): GodDragonBossState["focusPoints"] {
    if (this.dead) return [];
    const out: GodDragonBossState["focusPoints"] = [
      {
        id: this.id,
        name: this.kit.label,
        position: this.group.position
          .clone()
          .add(new THREE.Vector3(0, this.kit.bodyHalfH, 0)),
        damageMult: 1,
        priority: 30,
      },
    ];
    for (const z of this.kit.hotZones) {
      out.push({
        id: `${this.id}__hz_${z.id}`,
        name: `${this.kit.label}: ${z.label}`,
        position: this.worldOffset(z),
        damageMult: z.damageMult,
        priority: z.focusPriority,
      });
    }
    out.sort((a, b) => b.priority - a.priority);
    return out;
  }

  /**
   * Frame update. Returns contact damage to player if in range during attack.
   */
  update(
    dt: number,
    playerPos: THREE.Vector3,
  ): { playerDmg: number; attackLabel?: string } {
    if (this.dead) return { playerDmg: 0 };

    this.phaseT += dt;
    this.attackCd = Math.max(0, this.attackCd - dt);

    const dx = playerPos.x - this.group.position.x;
    const dz = playerPos.z - this.group.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= this.kit.aggroM) {
      this.aggro = true;
      for (const m of this.markers.values()) m.visible = true;
      this.updateHpBar();
    }

    // Flying best practices: altitude band above roost (never feet-on-terrain)
    this.group.position.y =
      this.base.y + this.kit.flightAlt + Math.sin(this.phaseT * 0.8) * 0.35;

    if (!this.aggro) {
      this.yaw += dt * 0.25;
      this.group.rotation.y = this.yaw;
      this.group.position.x = this.base.x + Math.sin(this.phaseT * 0.2) * 4;
      this.group.position.z = this.base.z + Math.cos(this.phaseT * 0.2) * 4;
      return { playerDmg: 0 };
    }

    this.yaw = Math.atan2(dx, dz);
    this.group.rotation.y = this.yaw;

    // Maintain ideal range
    const ideal = this.kit.idealRange;
    if (dist > ideal + 3) {
      this.group.position.x += (dx / dist) * 5 * dt;
      this.group.position.z += (dz / dist) * 5 * dt;
    } else if (dist < ideal - 4) {
      this.group.position.x -= (dx / dist) * 4 * dt;
      this.group.position.z -= (dz / dist) * 4 * dt;
    }

    let playerDmg = 0;
    let attackLabel: string | undefined;
    if (this.attackCd <= 0 && dist < ideal + 6) {
      const [c0, c1] = this.kit.cadence;
      this.attackCd = c0 + Math.random() * (c1 - c0);
      // Lunge telegraph: scale pulse
      this.bodyMesh.scale.setScalar(1.12);
      setTimeout(() => {
        if (!this.dead) this.bodyMesh.scale.setScalar(1);
      }, 280);
      attackLabel = this.kit.style === "ranged" ? "breath" : "claw";
      if (dist < this.kit.bodyRadius + 4.5) {
        playerDmg = this.kit.contactDmg;
      }
    }

    return { playerDmg, attackLabel };
  }

  toState(): GodDragonBossState {
    return {
      id: this.id,
      aspectId: this.kit.id,
      label: this.kit.label,
      hp: this.hp,
      maxHp: this.maxHp,
      stage: this.stage,
      maxStage: 3,
      aggro: this.aggro,
      dead: this.dead,
      position: this.group.position.clone(),
      focusPoints: this.listFocusPoints(),
    };
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[];
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose?.());
        else mat?.dispose?.();
      }
    });
  }
}

export class GodDragonArena {
  private bosses: GodDragonBoss[] = [];
  private scene: THREE.Scene;
  /** Soft-lock focus: full target id (boss or hotzone) */
  focusId: string | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  get list(): readonly GodDragonBoss[] {
    return this.bosses;
  }

  get living(): GodDragonBoss[] {
    return this.bosses.filter((b) => !b.dead);
  }

  spawn(
    aspects: BossAspectId[],
    origin: THREE.Vector3,
  ): void {
    this.clear();
    aspects.forEach((id, i) => {
      const kit = DRAGON_BOSS_KITS[id];
      if (!kit) return;
      const ang = (i / Math.max(1, aspects.length)) * Math.PI * 2;
      const r = 18 + i * 6;
      const spawn = origin
        .clone()
        .add(new THREE.Vector3(Math.sin(ang) * r, 0, Math.cos(ang) * r));
      const boss = new GodDragonBoss(kit, spawn);
      this.scene.add(boss.group);
      this.bosses.push(boss);
    });
  }

  clear(): void {
    for (const b of this.bosses) b.dispose(this.scene);
    this.bosses = [];
    this.focusId = null;
  }

  update(dt: number, playerPos: THREE.Vector3): number {
    let totalDmg = 0;
    for (const b of this.bosses) {
      const r = b.update(dt, playerPos);
      totalDmg += r.playerDmg;
    }
    return totalDmg;
  }

  /** Melee cone damage → nearest focus point / body */
  applyPlayerMelee(
    origin: THREE.Vector3,
    fwdX: number,
    fwdZ: number,
    reach: number,
    arcDot: number,
    baseDmg: number,
  ): boolean {
    let landed = false;
    for (const b of this.bosses) {
      if (b.dead) continue;
      // Prefer focused hot zone if set
      if (this.focusId?.startsWith(b.id)) {
        const zoneId = this.focusId.includes("__hz_")
          ? this.focusId.split("__hz_")[1]
          : undefined;
        const pts = b.listFocusPoints();
        const pt =
          pts.find((p) => p.id === this.focusId) ??
          pts[0];
        if (pt) {
          const dx = pt.position.x - origin.x;
          const dz = pt.position.z - origin.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= reach + b.kit.bodyRadius) {
            if (dist > 0.001) {
              const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
              if (dot < arcDot) continue;
            }
            b.applyDamage(baseDmg, zoneId);
            landed = true;
            continue;
          }
        }
      }
      // Body hit
      const dx = b.group.position.x - origin.x;
      const dz = b.group.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + b.kit.bodyRadius) continue;
      if (dist > 0.001) {
        const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
        if (dot < arcDot) continue;
      }
      // Nearest hot zone for mult bonus
      let bestZone: string | undefined;
      let bestD = Infinity;
      for (const p of b.listFocusPoints()) {
        if (!p.id.includes("__hz_")) continue;
        const d = p.position.distanceTo(origin);
        if (d < bestD && d < 5) {
          bestD = d;
          bestZone = p.id.split("__hz_")[1];
        }
      }
      b.applyDamage(baseDmg, bestZone);
      landed = true;
    }
    return landed;
  }

  /** Cycle soft focus among living hot zones + bodies (R / lockon) */
  cycleFocus(playerPos: THREE.Vector3, reverse = false): string | null {
    const pts: GodDragonBossState["focusPoints"] = [];
    for (const b of this.living) {
      for (const p of b.listFocusPoints()) {
        if (p.position.distanceTo(playerPos) < 48) pts.push(p);
      }
    }
    pts.sort((a, b) => {
      const da = a.position.distanceTo(playerPos) - a.priority * 0.05;
      const db = b.position.distanceTo(playerPos) - b.priority * 0.05;
      return da - db;
    });
    if (!pts.length) {
      this.focusId = null;
      return null;
    }
    if (!this.focusId) {
      this.focusId = pts[0]!.id;
      return this.focusId;
    }
    const idx = pts.findIndex((p) => p.id === this.focusId);
    let next: number;
    if (idx < 0) next = 0;
    else if (reverse) next = (idx - 1 + pts.length) % pts.length;
    else next = (idx + 1) % pts.length;
    this.focusId = pts[next]!.id;
    return this.focusId;
  }

  primaryBossHud(): {
    name: string;
    hp: number;
    maxHp: number;
    stage: number;
    maxStage: number;
  } | null {
    const b =
      this.living.find((x) => x.aggro) ??
      this.living[0] ??
      null;
    if (!b) return null;
    return {
      name: b.kit.label,
      hp: b.hp,
      maxHp: b.maxHp,
      stage: b.stage,
      maxStage: 3,
    };
  }
}
