import * as THREE from "three";
import { ChunkWorld } from "../core/ChunkWorld";
import { EffectsSystem } from "../effects/EffectsSystem";
import { STRATEGY_BOUND } from "../core/constants";
import { Pathfinder } from "./Pathfinder";
import { EntityModels } from "../assets/EntityModels";
import { namedModelUrl } from "../assets/modelCatalog";
import { createDefaultStructures, createDefaultUnits, StructureRegistry, UnitRegistry } from "./registry";
import {
  type CommandKind,
  type EntityView,
  type SelectRect,
  type StructureDef,
  type Team,
  type UnitDef,
  STRUCT_CAP,
  UNIT_CAP,
} from "./types";

// ---------------------------------------------------------------------------
// StrategySystem — the RTS/MOBA simulation (composed by the Engine, driven by
// registered ModeDefs through the bounded `strategy` ModeController accessor).
// ---------------------------------------------------------------------------
// Owns teamed units + structures, selection (single + drag-box via screen
// projection), right-click commands (move / attack-move / attack / harvest),
// A* path-following with Reynolds-style steering + spatial-hash separation,
// auto-combat (units + towers, tracer/impact/flash via the shared effects), a
// resource harvest loop, unit production, and hero respawn. Reuses the engine's
// proven patterns (steering, InstancedMesh rendering, columnTop ground-snap,
// spatial-hash neighbor queries) without importing Engine.ts or the mesher.
// Every count is capped (UNIT_CAP/STRUCT_CAP) and every command is clamped to
// world bounds, so a misbehaving mode can't run the simulation away.
// ---------------------------------------------------------------------------

const TEAM_TINT: Record<Team, number> = {
  player: 0x3b82f6,
  enemy: 0xef4444,
  neutral: 0x8a93a6,
};

const ARRIVE = 0.55; // waypoint arrival radius
const SEP_CELL = 3; // separation spatial-hash cell size
const REPATH = 0.55; // seconds between chase repaths
const CARRY_CAP = 12; // resource a worker carries before depositing
const MINE_RATE = 6; // resource mined per second
const HERO_RESPAWN = 8; // seconds
const CLICK_NDC = 0.02; // drag below this (NDC) counts as a single click

interface Unit {
  id: number;
  def: UnitDef;
  team: Team;
  pos: THREE.Vector3; // feet
  vel: THREE.Vector3;
  hp: number;
  cmd: CommandKind;
  goal: THREE.Vector3 | null; // move destination (cell center)
  path: THREE.Vector3[];
  pathIdx: number;
  targetId: number; // entity to attack, or -1
  targetStruct: boolean;
  homeId: number; // base to deposit at, or -1
  nodeId: number; // resource node being harvested, or -1
  carrying: number;
  atkCd: number;
  repathCd: number;
}

interface Structure {
  id: number;
  def: StructureDef;
  team: Team;
  pos: THREE.Vector3; // center, feet at ground
  hp: number;
  amount: number;
  atkCd: number;
  mesh: THREE.Mesh;
}

export class StrategySystem {
  readonly group = new THREE.Group();
  private units = new Map<number, Unit>();
  private structs = new Map<number, Structure>();
  private nextId = 1;
  private selected = new Set<number>();
  private resources: Record<Team, number> = { player: 0, enemy: 0, neutral: 0 };

  private readonly registry: UnitRegistry = createDefaultUnits();
  private readonly structRegistry: StructureRegistry = createDefaultStructures();
  private readonly pathfinder: Pathfinder;

  private active = false;

  // hero tracking (MOBA) ----------------------------------------------------
  private heroId = -1;
  private heroTeam: Team = "player";
  private heroDefId = "hero";
  private heroSpawn = new THREE.Vector3();
  private heroRespawn = -1;

  // rendering ---------------------------------------------------------------
  // Units render through ONE InstancedMesh PER distinct model URL (so soldier vs
  // archer vs hero etc. read as different invaderling skins), each team-tinted
  // via instanceColor. Meshes are created lazily and start on a shared
  // placeholder box, swapped to the model's merged geometry once it loads.
  private unitMeshes = new Map<string, THREE.InstancedMesh>();
  private unitGeoReady = new Set<string>();
  private placeholderGeo: THREE.BufferGeometry;
  private unitMat: THREE.MeshStandardMaterial;
  private readonly defaultUnitUrl: string;
  private ringMesh: THREE.InstancedMesh;
  private ringGeo: THREE.RingGeometry;
  private ringMat: THREE.MeshBasicMaterial;

  // selection drag ----------------------------------------------------------
  private dragging = false;
  private dragAdd = false;
  private dragStart = new THREE.Vector2();
  private dragCur = new THREE.Vector2();

  // scratch (no per-frame allocation in the hot loop) -----------------------
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpSteer = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly tintColor = new THREE.Color();
  // Reused per-frame in render() to avoid GC churn (per-mesh instance counts).
  private readonly renderCounts = new Map<THREE.InstancedMesh, number>();

  constructor(
    scene: THREE.Scene,
    private effects: EffectsSystem,
    world: ChunkWorld,
    private models: EntityModels,
  ) {
    this.group.name = "strategy";
    this.group.visible = false;
    scene.add(this.group);
    this.pathfinder = new Pathfinder(world);

    // Shared placeholder box (unit-height, feet at y=0) + material used by every
    // per-model unit mesh until that model's merged geometry loads. Each distinct
    // model gets its OWN InstancedMesh (see meshForModel), so the unit roster
    // reads as different skins; team identity stays in the per-instance color.
    this.defaultUnitUrl = namedModelUrl("invaderlingSoldier") ?? "";
    this.placeholderGeo = new THREE.BoxGeometry(0.7, 1, 0.7);
    this.placeholderGeo.translate(0, 0.5, 0);
    this.unitMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });

    this.ringGeo = new THREE.RingGeometry(0.55, 0.78, 18);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x6cf2c0,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.ringMesh = new THREE.InstancedMesh(this.ringGeo, this.ringMat, UNIT_CAP);
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ringMesh.count = 0;
    this.ringMesh.frustumCulled = false;
    this.ringMesh.renderOrder = 2;
    this.group.add(this.ringMesh);
  }

  // ------------------------------------------------------------ lifecycle
  /** Start a fresh match: sample terrain, clear all entities, show the group. */
  begin(): void {
    this.clear();
    this.pathfinder.build();
    this.active = true;
    this.group.visible = true;
  }

  clear(): void {
    for (const s of this.structs.values()) {
      this.group.remove(s.mesh);
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
    }
    this.units.clear();
    this.structs.clear();
    this.selected.clear();
    this.resources = { player: 0, enemy: 0, neutral: 0 };
    this.heroId = -1;
    this.heroRespawn = -1;
    this.dragging = false;
    for (const mesh of this.unitMeshes.values()) mesh.count = 0;
    this.ringMesh.count = 0;
  }

  end(): void {
    this.clear();
    this.active = false;
    this.group.visible = false;
  }

  dispose(): void {
    this.end();
    // Merged unit geometries are owned by EntityModels — never disposed here. We
    // only free the shared placeholder + material and the InstancedMesh wrappers.
    for (const mesh of this.unitMeshes.values()) mesh.dispose();
    this.unitMeshes.clear();
    this.unitGeoReady.clear();
    this.placeholderGeo.dispose();
    this.unitMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.ringMesh.dispose();
  }

  get isActive(): boolean {
    return this.active;
  }

  // ------------------------------------------------------------ spawning
  /** Spawn a unit of `kind` for `team` near (x,z). Returns its id, or -1. */
  spawnUnit(team: Team, kind: string, x: number, z: number): number {
    if (this.units.size >= UNIT_CAP) return -1;
    const def = this.registry.get(kind);
    if (!def) return -1;
    const cx = clamp(x, -STRATEGY_BOUND, STRATEGY_BOUND);
    const cz = clamp(z, -STRATEGY_BOUND, STRATEGY_BOUND);
    const id = this.nextId++;
    const u: Unit = {
      id,
      def,
      team,
      pos: new THREE.Vector3(cx, this.pathfinder.surfaceY(Math.round(cx), Math.round(cz)), cz),
      vel: new THREE.Vector3(),
      hp: def.maxHp,
      cmd: team === "player" ? "idle" : "attackMove",
      goal: null,
      path: [],
      pathIdx: 0,
      targetId: -1,
      targetStruct: false,
      homeId: -1,
      nodeId: -1,
      carrying: 0,
      atkCd: 0,
      repathCd: 0,
    };
    this.units.set(id, u);
    return id;
  }

  /** Spawn a structure of `kind` for `team` centered at (x,z). Returns id or -1. */
  spawnStructure(team: Team, kind: string, x: number, z: number): number {
    if (this.structs.size >= STRUCT_CAP) return -1;
    const def = this.structRegistry.get(kind);
    if (!def) return -1;
    const cx = Math.round(clamp(x, -STRATEGY_BOUND, STRATEGY_BOUND));
    const cz = Math.round(clamp(z, -STRATEGY_BOUND, STRATEGY_BOUND));
    const id = this.nextId++;
    const surf = this.pathfinder.surfaceY(cx, cz);
    const w = def.half * 2 + 1;
    const geo = new THREE.BoxGeometry(w, def.height, w);
    const mat = new THREE.MeshStandardMaterial({
      color: this.blend(def.color, team),
      roughness: 0.6,
      metalness: 0.15,
      emissive: this.blend(def.color, team),
      emissiveIntensity: def.role === "core" ? 0.35 : 0.08,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, surf + def.height / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    const s: Structure = {
      id,
      def,
      team,
      pos: new THREE.Vector3(cx, surf, cz),
      hp: def.maxHp,
      amount: def.amount ?? 0,
      atkCd: 0,
      mesh,
    };
    this.structs.set(id, s);
    this.pathfinder.stampFootprint(cx, cz, def.half, +1);
    return id;
  }

  // ------------------------------------------------------------ hero (MOBA)
  /** Designate `id` as the controllable hero; respawns at its current spot. */
  setHero(id: number, team: Team): void {
    const u = this.units.get(id);
    if (!u) return;
    this.heroId = id;
    this.heroTeam = team;
    this.heroDefId = u.def.id;
    this.heroSpawn.copy(u.pos);
    if (team === "player") {
      this.selected.clear();
      this.selected.add(id);
    }
  }
  heroId_(): number {
    return this.heroId;
  }
  heroView(): EntityView | null {
    return this.heroId >= 0 ? this.unitView(this.units.get(this.heroId)) : null;
  }
  heroRespawnIn(): number {
    return this.heroId < 0 && this.heroRespawn > 0 ? this.heroRespawn : 0;
  }

  // ------------------------------------------------------------ resources
  resourcesOf(team: Team): number {
    return Math.floor(this.resources[team]);
  }
  addResource(team: Team, n: number): void {
    this.resources[team] = Math.max(0, Math.min(1e6, this.resources[team] + n));
  }
  spendResource(team: Team, n: number): boolean {
    if (this.resources[team] < n) return false;
    this.resources[team] -= n;
    return true;
  }

  // ------------------------------------------------------------ queries
  unitCount(team: Team): number {
    let n = 0;
    for (const u of this.units.values()) if (u.team === team) n++;
    return n;
  }
  /** Count of live structures of a role for a team (e.g. enemy cores left). */
  structureCount(team: Team, role?: string): number {
    let n = 0;
    for (const s of this.structs.values()) {
      if (s.team === team && (!role || s.def.role === role)) n++;
    }
    return n;
  }
  /** First live structure of (team, role), as a view — for camera focus/targeting. */
  firstStructure(team: Team, role?: string): EntityView | null {
    for (const s of this.structs.values()) {
      if (s.team === team && (!role || s.def.role === role)) return this.structView(s);
    }
    return null;
  }
  selectedCount(): number {
    return this.selected.size;
  }

  // ------------------------------------------------------------ selection
  beginDrag(ndc: THREE.Vector2, additive: boolean): void {
    if (!this.active) return;
    this.dragging = true;
    this.dragAdd = additive;
    this.dragStart.copy(ndc);
    this.dragCur.copy(ndc);
  }
  updateDrag(ndc: THREE.Vector2): void {
    if (this.dragging) this.dragCur.copy(ndc);
  }
  endDrag(ndc: THREE.Vector2, camera: THREE.Camera): void {
    if (!this.dragging) return;
    this.dragCur.copy(ndc);
    this.dragging = false;
    if (!this.dragAdd) this.selected.clear();
    const dx = Math.abs(this.dragCur.x - this.dragStart.x);
    const dy = Math.abs(this.dragCur.y - this.dragStart.y);
    if (dx < CLICK_NDC && dy < CLICK_NDC) {
      this.clickSelect(this.dragCur, camera);
    } else {
      this.boxSelect(camera);
    }
  }
  /** Normalized (0..1, top-left) drag rect for the DOM overlay, or null. */
  selectRect(): SelectRect | null {
    if (!this.dragging) return null;
    const x0 = (Math.min(this.dragStart.x, this.dragCur.x) + 1) / 2;
    const x1 = (Math.max(this.dragStart.x, this.dragCur.x) + 1) / 2;
    const y0 = (1 - Math.max(this.dragStart.y, this.dragCur.y)) / 2;
    const y1 = (1 - Math.min(this.dragStart.y, this.dragCur.y)) / 2;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  private clickSelect(ndc: THREE.Vector2, camera: THREE.Camera): void {
    let bestId = -1;
    let bestD = CLICK_NDC * 4; // generous pick radius in NDC
    for (const u of this.units.values()) {
      if (u.team !== "player") continue;
      this.tmpProj.copy(u.pos);
      this.tmpProj.y += u.def.height * 0.5;
      this.tmpProj.project(camera);
      if (this.tmpProj.z > 1) continue; // behind camera
      const d = Math.hypot(this.tmpProj.x - ndc.x, this.tmpProj.y - ndc.y);
      if (d < bestD) {
        bestD = d;
        bestId = u.id;
      }
    }
    if (bestId >= 0) this.selected.add(bestId);
  }

  private boxSelect(camera: THREE.Camera): void {
    const minX = Math.min(this.dragStart.x, this.dragCur.x);
    const maxX = Math.max(this.dragStart.x, this.dragCur.x);
    const minY = Math.min(this.dragStart.y, this.dragCur.y);
    const maxY = Math.max(this.dragStart.y, this.dragCur.y);
    for (const u of this.units.values()) {
      if (u.team !== "player") continue;
      this.tmpProj.copy(u.pos);
      this.tmpProj.y += u.def.height * 0.5;
      this.tmpProj.project(camera);
      if (this.tmpProj.z > 1) continue;
      if (
        this.tmpProj.x >= minX &&
        this.tmpProj.x <= maxX &&
        this.tmpProj.y >= minY &&
        this.tmpProj.y <= maxY
      ) {
        this.selected.add(u.id);
      }
    }
  }

  // ------------------------------------------------------------ commands
  /** Right-click command: route selected player units to a point or target. */
  command(ground: THREE.Vector3): void {
    if (!this.active || this.selected.size === 0) return;
    const enemy = this.nearestEntityNear(ground, "player", 2.5, true);
    const node = this.nearestResourceNode(ground, 2.5);
    let i = 0;
    const ring = Math.max(1, Math.ceil(Math.sqrt(this.selected.size)));
    for (const id of this.selected) {
      const u = this.units.get(id);
      if (!u) continue;
      if (enemy) {
        u.cmd = "attack";
        u.targetId = enemy.id;
        u.targetStruct = enemy.struct;
        u.nodeId = -1;
        this.repath(u, enemy.pos);
      } else if (node && u.def.harvester) {
        u.cmd = "harvest";
        u.nodeId = node;
        u.targetId = -1;
        this.repath(u, ground);
      } else {
        // spread destinations so a group doesn't pile onto one cell
        const ox = ((i % ring) - ring / 2) * 1.4;
        const oz = (Math.floor(i / ring) - ring / 2) * 1.4;
        u.cmd = "move";
        u.targetId = -1;
        u.nodeId = -1;
        const dest = this.tmpA.set(
          clamp(ground.x + ox, -STRATEGY_BOUND, STRATEGY_BOUND),
          0,
          clamp(ground.z + oz, -STRATEGY_BOUND, STRATEGY_BOUND),
        );
        this.repath(u, dest);
      }
      i++;
    }
  }

  /** Issue an order to one unit programmatically (used by mode AI). */
  orderAttackMove(id: number, x: number, z: number): void {
    const u = this.units.get(id);
    if (!u) return;
    u.cmd = "attackMove";
    u.targetId = -1;
    u.nodeId = -1;
    this.repath(u, this.tmpA.set(clamp(x, -STRATEGY_BOUND, STRATEGY_BOUND), 0, clamp(z, -STRATEGY_BOUND, STRATEGY_BOUND)));
  }

  private repath(u: Unit, dest: THREE.Vector3): void {
    u.goal = new THREE.Vector3(dest.x, 0, dest.z);
    u.path = this.pathfinder.findPath(u.pos, u.goal);
    u.pathIdx = 0;
    u.repathCd = REPATH;
  }

  // ------------------------------------------------------------ simulation
  update(dt: number, camera: THREE.Camera): void {
    if (!this.active) return;

    // hero respawn timer
    if (this.heroId < 0 && this.heroRespawn > 0) {
      this.heroRespawn -= dt;
      if (this.heroRespawn <= 0) {
        const id = this.spawnUnit(this.heroTeam, this.heroDefId, this.heroSpawn.x, this.heroSpawn.z);
        if (id >= 0) this.setHero(id, this.heroTeam);
        this.heroRespawn = -1;
      }
    }

    const grid = this.buildSepGrid();
    for (const u of this.units.values()) this.simUnit(u, dt, grid);
    for (const s of this.structs.values()) this.simStructure(s, dt);

    this.render(camera);
  }

  private simUnit(u: Unit, dt: number, grid: Map<string, Unit[]>): void {
    const def = u.def;
    u.atkCd = Math.max(0, u.atkCd - dt);
    u.repathCd = Math.max(0, u.repathCd - dt);

    // Resolve / validate the current target.
    let targetPos: THREE.Vector3 | null = null;
    let targetTeam: Team | null = null;
    if (u.targetId >= 0) {
      const ent = u.targetStruct ? this.structs.get(u.targetId) : this.units.get(u.targetId);
      if (ent && ent.hp > 0) {
        targetPos = ent.pos;
        targetTeam = ent.team;
      } else {
        u.targetId = -1;
        if (u.cmd === "attack") u.cmd = "idle";
      }
    }

    // Auto-acquire nearby enemies while idle or attack-moving.
    if (!targetPos && def.aggroRange > 0 && (u.cmd === "idle" || u.cmd === "attackMove")) {
      const e = this.nearestEntityNear(u.pos, u.team, def.aggroRange, false);
      if (e) {
        u.targetId = e.id;
        u.targetStruct = e.struct;
        targetPos = e.pos;
        targetTeam = e.team;
        if (u.repathCd <= 0) this.repath(u, e.pos);
      }
    }

    let desired: THREE.Vector3 | null = null;

    if (u.cmd === "harvest") {
      desired = this.simHarvest(u, dt);
    } else if (targetPos && targetTeam && targetTeam !== u.team) {
      const dist = horizDist(u.pos, targetPos);
      const range = def.attackRange + 0.4;
      if (dist <= range) {
        // In range: stop and attack on cooldown.
        u.vel.multiplyScalar(0.6);
        if (u.atkCd <= 0) this.attack(u, u.targetId, u.targetStruct, targetPos);
      } else {
        if (u.repathCd <= 0) this.repath(u, targetPos);
        desired = this.followPath(u);
      }
    } else if ((u.cmd === "move" || u.cmd === "attackMove") && u.goal) {
      desired = this.followPath(u);
      if (!desired) u.cmd = "idle";
    }

    this.steerAndMove(u, dt, desired, grid);
  }

  /** Worker harvest loop: mine a node, carry, deposit at the nearest home base. */
  private simHarvest(u: Unit, dt: number): THREE.Vector3 | null {
    if (u.carrying >= CARRY_CAP) {
      const home = this.nearestStructure(u.pos, u.team, ["base", "core"]);
      if (!home) {
        u.cmd = "idle";
        return null;
      }
      if (horizDist(u.pos, home.pos) <= home.def.half + 1.4) {
        this.addResource(u.team, u.carrying);
        u.carrying = 0;
        return null;
      }
      if (u.repathCd <= 0) this.repath(u, home.pos);
      return this.followPath(u);
    }
    const node = this.structs.get(u.nodeId);
    if (!node || node.amount <= 0) {
      const near = this.nearestStructure(u.pos, "neutral", ["resource"]);
      if (near && near.amount > 0) u.nodeId = near.id;
      else u.cmd = u.carrying > 0 ? "harvest" : "idle";
      return null;
    }
    if (horizDist(u.pos, node.pos) <= node.def.half + 1.4) {
      const mined = Math.min(MINE_RATE * dt, node.amount, CARRY_CAP - u.carrying);
      node.amount -= mined;
      u.carrying += mined;
      u.vel.multiplyScalar(0.5);
      return null;
    }
    if (u.repathCd <= 0) this.repath(u, node.pos);
    return this.followPath(u);
  }

  /** Returns the steering target (next waypoint) or null when the path is done. */
  private followPath(u: Unit): THREE.Vector3 | null {
    while (u.pathIdx < u.path.length) {
      const wp = u.path[u.pathIdx];
      if (horizDist(u.pos, wp) <= ARRIVE) {
        u.pathIdx++;
        continue;
      }
      return wp;
    }
    return null;
  }

  private steerAndMove(
    u: Unit,
    dt: number,
    desired: THREE.Vector3 | null,
    grid: Map<string, Unit[]>,
  ): void {
    const def = u.def;
    const steer = this.tmpSteer.set(0, 0, 0);
    if (desired) {
      this.tmpA.set(desired.x - u.pos.x, 0, desired.z - u.pos.z);
      if (this.tmpA.lengthSq() > 1e-5) {
        this.tmpA.normalize().multiplyScalar(def.speed);
        steer.add(this.tmpA.sub(u.vel));
      }
    } else {
      steer.add(this.tmpA.copy(u.vel).multiplyScalar(-2));
    }
    this.separation(u, grid, steer);

    clampLen(steer, def.speed * 4);
    u.vel.addScaledVector(steer, dt);
    u.vel.y = 0;
    clampLen(u.vel, def.speed);

    u.pos.x += u.vel.x * dt;
    u.pos.z += u.vel.z * dt;
    u.pos.x = clamp(u.pos.x, -STRATEGY_BOUND, STRATEGY_BOUND);
    u.pos.z = clamp(u.pos.z, -STRATEGY_BOUND, STRATEGY_BOUND);
    u.pos.y = this.pathfinder.surfaceY(Math.round(u.pos.x), Math.round(u.pos.z));
  }

  private separation(u: Unit, grid: Map<string, Unit[]>, out: THREE.Vector3): void {
    const bx = Math.floor(u.pos.x / SEP_CELL);
    const bz = Math.floor(u.pos.z / SEP_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = grid.get(`${bx + dx},${bz + dz}`);
        if (!bucket) continue;
        for (const o of bucket) {
          if (o === u) continue;
          const sx = u.pos.x - o.pos.x;
          const sz = u.pos.z - o.pos.z;
          const d2 = sx * sx + sz * sz;
          const minD = u.def.radius + o.def.radius + 0.1;
          if (d2 > minD * minD || d2 < 1e-5) continue;
          const inv = 1 / Math.sqrt(d2);
          out.x += sx * inv * u.def.speed * 1.2;
          out.z += sz * inv * u.def.speed * 1.2;
        }
      }
    }
  }

  private buildSepGrid(): Map<string, Unit[]> {
    const grid = new Map<string, Unit[]>();
    for (const u of this.units.values()) {
      const key = `${Math.floor(u.pos.x / SEP_CELL)},${Math.floor(u.pos.z / SEP_CELL)}`;
      const b = grid.get(key);
      if (b) b.push(u);
      else grid.set(key, [u]);
    }
    return grid;
  }

  private simStructure(s: Structure, dt: number): void {
    if (s.def.attackRange === undefined) return;
    s.atkCd = Math.max(0, s.atkCd - dt);
    if (s.atkCd > 0) return;
    const e = this.nearestEntityNear(s.pos, s.team, s.def.attackRange, false);
    if (!e) return;
    s.atkCd = s.def.attackCooldown ?? 1;
    this.tmpA.copy(s.pos);
    this.tmpA.y += s.def.height * 0.7;
    this.effects.spawn("tracer", { from: this.tmpA.clone(), to: e.pos.clone(), color: this.blend(s.def.color, s.team) });
    this.damageEntity(e.id, e.struct, s.def.attackDamage ?? 0, e.pos);
  }

  private attack(u: Unit, targetId: number, struct: boolean, targetPos: THREE.Vector3): void {
    u.atkCd = u.def.attackCooldown;
    if (u.def.ranged) {
      this.tmpA.copy(u.pos);
      this.tmpA.y += u.def.height * 0.6;
      this.effects.spawn("tracer", { from: this.tmpA.clone(), to: targetPos.clone(), color: this.blend(u.def.color, u.team) });
    } else {
      this.effects.spawn("flash", { position: targetPos.clone(), color: this.blend(u.def.color, u.team) });
    }
    // face the target
    this.tmpA.set(targetPos.x - u.pos.x, 0, targetPos.z - u.pos.z);
    if (this.tmpA.lengthSq() > 1e-4) u.vel.lerp(this.tmpB.set(0, 0, 0), 0.5);
    this.damageEntity(targetId, struct, u.def.attackDamage, targetPos);
  }

  private damageEntity(id: number, struct: boolean, dmg: number, point: THREE.Vector3): void {
    if (struct) {
      const s = this.structs.get(id);
      if (!s) return;
      s.hp -= dmg;
      if (s.hp <= 0) this.killStructure(s, point);
    } else {
      const u = this.units.get(id);
      if (!u) return;
      u.hp -= dmg;
      this.effects.spawn("flash", { position: point.clone(), color: 0xffd27a });
      if (u.hp <= 0) this.killUnit(u, point);
    }
  }

  private killUnit(u: Unit, point: THREE.Vector3): void {
    this.effects.spawn("impact", { position: point.clone(), color: this.blend(u.def.color, u.team), count: 16 });
    this.effects.spawn("burst", { position: point.clone(), color: 0xffae5b, count: 12 });
    this.units.delete(u.id);
    this.selected.delete(u.id);
    if (u.id === this.heroId) {
      this.heroId = -1;
      this.heroRespawn = HERO_RESPAWN;
    }
  }

  private killStructure(s: Structure, point: THREE.Vector3): void {
    this.effects.spawn("impact", { position: point.clone(), color: this.blend(s.def.color, s.team), count: 26 });
    this.effects.spawn("burst", { position: s.pos.clone(), color: 0xffd27a, count: 22 });
    this.pathfinder.stampFootprint(Math.round(s.pos.x), Math.round(s.pos.z), s.def.half, -1);
    this.group.remove(s.mesh);
    s.mesh.geometry.dispose();
    (s.mesh.material as THREE.Material).dispose();
    this.structs.delete(s.id);
  }

  // ------------------------------------------------------------ lookups
  private nearestEntityNear(
    pos: THREE.Vector3,
    selfTeam: Team,
    maxDist: number,
    includeStructures: boolean,
  ): { id: number; team: Team; pos: THREE.Vector3; struct: boolean } | null {
    let best: { id: number; team: Team; pos: THREE.Vector3; struct: boolean } | null = null;
    let bestD = maxDist * maxDist;
    for (const u of this.units.values()) {
      if (u.team === selfTeam || u.team === "neutral") continue;
      const d = horizDist2(pos, u.pos);
      if (d < bestD) {
        bestD = d;
        best = { id: u.id, team: u.team, pos: u.pos, struct: false };
      }
    }
    if (includeStructures) {
      for (const s of this.structs.values()) {
        if (s.team === selfTeam || s.team === "neutral") continue;
        const d = horizDist2(pos, s.pos);
        if (d < bestD) {
          bestD = d;
          best = { id: s.id, team: s.team, pos: s.pos, struct: true };
        }
      }
    }
    return best;
  }

  private nearestResourceNode(pos: THREE.Vector3, maxDist: number): number | null {
    let id: number | null = null;
    let bestD = maxDist * maxDist;
    for (const s of this.structs.values()) {
      if (s.def.role !== "resource" || s.amount <= 0) continue;
      const d = horizDist2(pos, s.pos);
      if (d < bestD) {
        bestD = d;
        id = s.id;
      }
    }
    return id;
  }

  private nearestStructure(pos: THREE.Vector3, team: Team, roles: string[]): Structure | null {
    let best: Structure | null = null;
    let bestD = Infinity;
    for (const s of this.structs.values()) {
      if (s.team !== team || !roles.includes(s.def.role)) continue;
      const d = horizDist2(pos, s.pos);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  // ------------------------------------------------------------ rendering
  /** Resolve a unit def's model URL, falling back to the soldier model. */
  private urlForDef(def: UnitDef): string {
    const u = def.model ? namedModelUrl(def.model) : null;
    return u ?? this.defaultUnitUrl;
  }

  /** Lazily create (and cache) the InstancedMesh for a model URL. */
  private meshForModel(url: string): THREE.InstancedMesh {
    let mesh = this.unitMeshes.get(url);
    if (mesh) return mesh;
    mesh = new THREE.InstancedMesh(this.placeholderGeo, this.unitMat, UNIT_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.unitMeshes.set(url, mesh);
    return mesh;
  }

  /** Swap a mesh's shared placeholder box for its merged model geometry once loaded. */
  private ensureUnitGeo(url: string, mesh: THREE.InstancedMesh): void {
    if (this.unitGeoReady.has(url) || !url) return;
    const merged = this.models.buildMergedGeometry(url);
    if (!merged) return;
    // Old geometry is the shared placeholder (freed once in dispose) — don't
    // dispose it here; merged geos are owned by EntityModels.
    mesh.geometry = merged;
    this.unitGeoReady.add(url);
  }

  private render(camera: THREE.Camera): void {
    // Pack each unit into its model's InstancedMesh, tracking a per-mesh count.
    const counts = this.renderCounts;
    counts.clear();
    for (const u of this.units.values()) {
      const url = this.urlForDef(u.def);
      const mesh = this.meshForModel(url);
      this.ensureUnitGeo(url, mesh);
      let i = counts.get(mesh) ?? 0;
      if (i >= UNIT_CAP) continue;
      // Geometry (placeholder or merged model) is unit-height with feet at y=0,
      // so scale uniformly to the unit height and anchor at the unit's feet.
      const s = u.def.height;
      this.tmpScale.set(s, s, s);
      this.tmpQuat.identity();
      this.tmpA.set(u.pos.x, u.pos.y, u.pos.z);
      this.tmpMat.compose(this.tmpA, this.tmpQuat, this.tmpScale);
      mesh.setMatrixAt(i, this.tmpMat);
      const hurt = u.hp < u.def.maxHp * 0.5;
      this.tmpColor.set(this.blend(u.def.color, u.team));
      if (hurt) this.tmpColor.multiplyScalar(0.6);
      mesh.setColorAt(i, this.tmpColor);
      counts.set(mesh, i + 1);
    }
    for (const mesh of this.unitMeshes.values()) {
      mesh.count = counts.get(mesh) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    let r = 0;
    for (const id of this.selected) {
      const u = this.units.get(id);
      if (!u) continue;
      if (r >= UNIT_CAP) break;
      this.tmpScale.set(u.def.radius / 0.5, 1, u.def.radius / 0.5);
      this.tmpA.set(u.pos.x, u.pos.y + 0.06, u.pos.z);
      this.tmpMat.compose(this.tmpA, this.tmpQuat.identity(), this.tmpScale);
      this.ringMesh.setMatrixAt(r, this.tmpMat);
      r++;
    }
    this.ringMesh.count = r;
    this.ringMesh.instanceMatrix.needsUpdate = true;

    // update structure tint by health (no per-frame allocation)
    for (const s of this.structs.values()) {
      const f = Math.max(0.35, s.hp / s.def.maxHp);
      this.tmpColor.set(this.blend(s.def.color, s.team)).multiplyScalar(f);
      (s.mesh.material as THREE.MeshStandardMaterial).color.copy(this.tmpColor);
    }
    void camera;
  }

  private blend(color: number, team: Team): number {
    this.tintColor.set(color);
    this.tmpColor.set(TEAM_TINT[team]);
    this.tintColor.lerp(this.tmpColor, 0.45);
    return this.tintColor.getHex();
  }

  private unitView(u: Unit | undefined): EntityView | null {
    if (!u) return null;
    return { id: u.id, team: u.team, hp: u.hp, maxHp: u.def.maxHp, alive: u.hp > 0, pos: u.pos.clone() };
  }
  private structView(s: Structure): EntityView {
    return { id: s.id, team: s.team, hp: s.hp, maxHp: s.def.maxHp, alive: s.hp > 0, pos: s.pos.clone() };
  }
}

// --------------------------------------------------------------- helpers
function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function clampLen(v: THREE.Vector3, max: number): void {
  const l2 = v.x * v.x + v.z * v.z;
  if (l2 > max * max) {
    const s = max / Math.sqrt(l2);
    v.x *= s;
    v.z *= s;
  }
}
function horizDist(a: THREE.Vector3, b: THREE.Vector3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
function horizDist2(a: THREE.Vector3, b: THREE.Vector3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}
