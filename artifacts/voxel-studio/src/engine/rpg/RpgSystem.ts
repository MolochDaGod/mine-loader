import * as THREE from "three";
import type { ChunkWorld } from "../core/ChunkWorld";
import type { EffectsSystem } from "../effects/EffectsSystem";
import type { CreatureDeath } from "../creatures/CreatureSystem";
import { BOUND_XZ } from "../core/constants";
import { mulberry32 } from "../generators/GeneratorRegistry";
import { rollLoot, type LootDrop } from "./loot";
import type { RpgEvent } from "./events";

// ---------------------------------------------------------------------------
// RpgSystem — the engine's bounded SPATIAL layer for RPG mode.
// ---------------------------------------------------------------------------
// Owns floating loot gems and chest containers in the world, detects walk-over
// pickups, and rolls loot from a data-driven table when an enemy dies. It emits
// a small RpgEvent stream (start/end/kill/pickup) that the engine forwards to
// the React progression layer (useRpg) — this system knows nothing about
// quests, XP or the game-ui state, and (like modes/* and strategy/*) it NEVER
// imports Engine.ts. Every input is clamped and every collection is capped.
// ---------------------------------------------------------------------------

const MAX_DROPS = 64;
const MAX_CONTAINERS = 16;
const PICKUP_RADIUS = 1.6;
const OPEN_RADIUS = 2.2;
const GEM_GEO = new THREE.OctahedronGeometry(0.26);

interface LootEntity {
  mesh: THREE.Mesh;
  itemId: string;
  qty: number;
  baseY: number;
  phase: number;
}

interface Container {
  group: THREE.Group;
  contents: LootDrop[];
  x: number;
  z: number;
  opened: boolean;
}

export class RpgSystem {
  private active = false;
  private drops: LootEntity[] = [];
  private containers: Container[] = [];
  private events: RpgEvent[] = [];

  private rng = mulberry32(0x10770007);
  private elapsed = 0;

  /** Per-color cached gem materials (freed on dispose). */
  private readonly gemMats = new Map<string, THREE.MeshStandardMaterial>();
  private readonly chestMat = new THREE.MeshStandardMaterial({
    color: 0x6b4a2b,
    roughness: 0.85,
  });
  private readonly chestLidMat = new THREE.MeshStandardMaterial({
    color: 0x8a6336,
    roughness: 0.8,
  });

  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly world: ChunkWorld,
    private readonly effects: EffectsSystem,
  ) {}

  get isActive(): boolean {
    return this.active;
  }

  /** Activate the system for an RPG run (clears any leftover state). */
  begin(): void {
    this.clear();
    this.active = true;
    this.elapsed = 0;
    this.rng = mulberry32(0x10770007);
    this.events.push({ type: "start" });
  }

  /** Deactivate and tear down all spatial state. */
  end(): void {
    if (this.active) this.events.push({ type: "end" });
    this.active = false;
    this.clear();
  }

  /** Drain the RPG events accumulated since the last read. */
  takeEvents(): RpgEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  // ----------------------------------------------------------------- spawning
  /** Resting Y for an entity standing on the surface at (x, z). */
  private groundY(x: number, z: number): number {
    const top = this.world.columnTop(Math.round(x), Math.round(z));
    return (top >= 0 ? top + 1 : 1) + 0.4;
  }

  private gemMat(color: string): THREE.MeshStandardMaterial {
    let m = this.gemMats.get(color);
    if (!m) {
      const c = new THREE.Color(color);
      m = new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.6,
        roughness: 0.3,
        metalness: 0.1,
      });
      this.gemMats.set(color, m);
    }
    return m;
  }

  /** Drop a floating loot gem on the surface at (x, z). Capped + clamped. */
  dropLoot(x: number, z: number, itemId: string, qty: number, color: string): void {
    if (this.drops.length >= MAX_DROPS) return;
    if (typeof itemId !== "string" || itemId.length === 0) return;
    const cx = clampXZ(x);
    const cz = clampXZ(z);
    const q = Math.max(1, Math.min(999, Math.floor(qty)));
    const baseY = this.groundY(cx, cz);
    const mesh = new THREE.Mesh(GEM_GEO, this.gemMat(color));
    mesh.position.set(cx, baseY, cz);
    this.scene.add(mesh);
    this.drops.push({ mesh, itemId, qty: q, baseY, phase: this.rng() * Math.PI * 2 });
  }

  /** Place a chest at (x, z) that bursts its contents into loot when approached. */
  placeContainer(x: number, z: number, contents: LootDrop[]): void {
    if (this.containers.length >= MAX_CONTAINERS) return;
    const cx = clampXZ(x);
    const cz = clampXZ(z);
    const y = this.groundY(cx, cz) - 0.2;
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.6), this.chestMat);
    base.position.y = 0.25;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.64), this.chestLidMat);
    lid.position.y = 0.6;
    group.add(base, lid);
    group.position.set(cx, y, cz);
    this.scene.add(group);
    this.containers.push({
      group,
      contents: contents.slice(0, 8).map((d) => ({ ...d })),
      x: cx,
      z: cz,
      opened: false,
    });
  }

  // ----------------------------------------------------------------- per-kill
  /**
   * Forward a batch of creature deaths: emit a kill event for each and roll the
   * loot table, dropping any gems that landed. No-op while inactive.
   */
  onEnemyDeaths(deaths: CreatureDeath[]): void {
    if (!this.active || deaths.length === 0) return;
    for (const d of deaths) {
      this.events.push({ type: "kill", kind: d.kind });
      for (const drop of rollLoot(d.kind, this.rng)) {
        const jx = d.x + (this.rng() - 0.5) * 1.2;
        const jz = d.z + (this.rng() - 0.5) * 1.2;
        this.dropLoot(jx, jz, drop.itemId, drop.qty, drop.color);
      }
    }
  }

  // ------------------------------------------------------------------- update
  /** Animate loot, detect walk-over pickups and open nearby chests. */
  update(dt: number, playerPos: THREE.Vector3 | null): void {
    if (!this.active) return;
    this.elapsed += dt;

    // Bob + spin loot gems for visibility.
    for (const d of this.drops) {
      d.mesh.rotation.y += dt * 1.8;
      d.mesh.position.y = d.baseY + Math.sin(this.elapsed * 2 + d.phase) * 0.12;
    }

    if (!playerPos) return;

    // Open chests the player walks up to, spilling their contents as loot.
    for (const c of this.containers) {
      if (c.opened) continue;
      this.tmp.set(c.x - playerPos.x, 0, c.z - playerPos.z);
      if (this.tmp.lengthSq() <= OPEN_RADIUS * OPEN_RADIUS) {
        c.opened = true;
        this.events.push({ type: "chest" });
        this.effects.spawn("burst", {
          position: new THREE.Vector3(c.x, c.group.position.y + 0.6, c.z),
          color: 0xf2c14e,
          count: 16,
        });
        for (const drop of c.contents) {
          const jx = c.x + (this.rng() - 0.5) * 1.6;
          const jz = c.z + (this.rng() - 0.5) * 1.6;
          this.dropLoot(jx, jz, drop.itemId, drop.qty, drop.color);
        }
        this.removeContainer(c);
      }
    }

    // Walk-over pickups: collect gems within range, emit a pickup event.
    const keep: LootEntity[] = [];
    for (const d of this.drops) {
      this.tmp.set(d.mesh.position.x - playerPos.x, 0, d.mesh.position.z - playerPos.z);
      if (this.tmp.lengthSq() <= PICKUP_RADIUS * PICKUP_RADIUS) {
        this.events.push({ type: "pickup", itemId: d.itemId, qty: d.qty });
        this.effects.spawn("flash", {
          position: d.mesh.position.clone(),
          color: 0xfff3c4,
        });
        this.scene.remove(d.mesh);
      } else {
        keep.push(d);
      }
    }
    this.drops = keep;
  }

  private removeContainer(c: Container): void {
    this.scene.remove(c.group);
    c.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.containers = this.containers.filter((x) => x !== c);
  }

  // ------------------------------------------------------------------ cleanup
  /** Remove all loot + containers from the scene (materials kept for reuse). */
  clear(): void {
    for (const d of this.drops) this.scene.remove(d.mesh);
    this.drops = [];
    for (const c of [...this.containers]) this.removeContainer(c);
    this.containers = [];
  }

  dispose(): void {
    this.clear();
    GEM_GEO.dispose();
    for (const m of this.gemMats.values()) m.dispose();
    this.gemMats.clear();
    this.chestMat.dispose();
    this.chestLidMat.dispose();
  }
}

function clampXZ(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-BOUND_XZ, Math.min(BOUND_XZ, v));
}
