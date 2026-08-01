import * as THREE from "three";
import {
  Vehicle,
  SteeringManager,
  SeekBehavior,
  FleeBehavior,
  WanderBehavior,
  SeparationBehavior,
  AlignmentBehavior,
  CohesionBehavior,
  Vector3 as YukaVec3,
} from "yuka";

// ---------------------------------------------------------------------------
// Yuka steering layer — force production only.
// ---------------------------------------------------------------------------
// Wraps a single Yuka Vehicle + SteeringManager per agent and exposes the six
// classic Reynolds behaviors (seek / flee / wander / separation / alignment /
// cohesion). The engine asks for a *force vector* each think tick and remains
// fully in charge of integration: it keeps applying the same per-frame caps
// (clampLength to maxForce), altitude/depth bands, voxel collision via
// ChunkWorld, and ground-snapping it always did. Yuka never moves the agent and
// never touches the world — we only borrow its well-tested force math and its
// stable Vector3/UUID identity.
//
// Neighbor-based behaviors (separation/alignment/cohesion) read `vehicle.neighbors`,
// which the caller populates from its existing bounded spatial-hash query, so
// the flock stays O(local neighbors) and within its caps — no Yuka EntityManager
// or spatial index is introduced.
//
// This module imports only `three` + `yuka`; nothing from the engine, so the
// one-way dependency direction holds.
// ---------------------------------------------------------------------------

/** Which steering primitive (or combination) to evaluate this tick. */
export interface SteerRequest {
  /** Seek toward this point (world space). */
  seek?: THREE.Vector3;
  /** Flee away from this point (world space). */
  flee?: THREE.Vector3;
  /** Smooth random walk drift. */
  wander?: boolean;
  /** Run flock separation/alignment/cohesion against the populated neighbors. */
  flock?: boolean;
  /** Per-behavior weights (default 1). Flock weights tune the three boids terms. */
  weights?: {
    seek?: number;
    flee?: number;
    wander?: number;
    separation?: number;
    alignment?: number;
    cohesion?: number;
  };
}

const toYuka = (v: THREE.Vector3, out: YukaVec3): YukaVec3 => out.set(v.x, v.y, v.z);

/**
 * One steering agent backing a single creature/NPC. Holds a Yuka Vehicle whose
 * position/velocity mirror the engine's authoritative THREE vectors each tick;
 * `force()` returns the combined steering force as a THREE.Vector3 the engine
 * then caps + integrates itself.
 */
export class SteeringAgent {
  readonly vehicle: Vehicle;
  private readonly steering: SteeringManager;
  private readonly seekB: SeekBehavior;
  private readonly fleeB: FleeBehavior;
  private readonly wanderB: WanderBehavior;
  private readonly sepB: SeparationBehavior;
  private readonly aliB: AlignmentBehavior;
  private readonly cohB: CohesionBehavior;
  private readonly forceOut = new YukaVec3();
  private readonly result = new THREE.Vector3();

  constructor(maxSpeed: number, maxForce: number, neighborhoodRadius: number) {
    const v = new Vehicle();
    v.maxSpeed = maxSpeed;
    v.maxForce = maxForce;
    v.updateNeighborhood = false; // neighbors are populated manually by the caller
    v.neighborhoodRadius = neighborhoodRadius;
    this.vehicle = v;

    this.seekB = new SeekBehavior();
    this.fleeB = new FleeBehavior();
    // Yuka's FleeBehavior ignores the target once it is farther than
    // `panicDistance` (default 10). The engine's original flee was unconditional
    // (flee whenever the state is "flee", which the perception/sight gate already
    // bounds), so disable the panic cutoff to preserve that behavior.
    this.fleeB.panicDistance = Infinity;
    // Smooth wander tuned to read like the old random-heading drift.
    this.wanderB = new WanderBehavior(2, 4, 6);
    this.sepB = new SeparationBehavior();
    this.aliB = new AlignmentBehavior();
    this.cohB = new CohesionBehavior();

    this.steering = v.steering;
    for (const b of [this.seekB, this.fleeB, this.wanderB, this.sepB, this.aliB, this.cohB]) {
      b.active = false;
      this.steering.add(b);
    }
  }

  /** Keep the Yuka vehicle in sync with the engine's authoritative state. */
  sync(pos: THREE.Vector3, vel: THREE.Vector3, maxSpeed: number, maxForce: number): void {
    this.vehicle.position.set(pos.x, pos.y, pos.z);
    this.vehicle.velocity.set(vel.x, vel.y, vel.z);
    this.vehicle.maxSpeed = maxSpeed;
    this.vehicle.maxForce = maxForce;
  }

  /** Compute the combined steering force for this tick. The caller is expected
   *  to have called `sync()` (and, for flock requests, populated neighbors via
   *  `setNeighbors`). `delta` is only consumed by the wander behavior's jitter. */
  force(req: SteerRequest, delta: number): THREE.Vector3 {
    const w = req.weights ?? {};
    this.seekB.active = !!req.seek;
    if (req.seek) {
      toYuka(req.seek, this.seekB.target);
      this.seekB.weight = w.seek ?? 1;
    }
    this.fleeB.active = !!req.flee;
    if (req.flee) {
      toYuka(req.flee, this.fleeB.target);
      this.fleeB.weight = w.flee ?? 1;
    }
    this.wanderB.active = !!req.wander;
    if (req.wander) this.wanderB.weight = w.wander ?? 1;

    const flock = !!req.flock;
    this.sepB.active = flock;
    this.aliB.active = flock;
    this.cohB.active = flock;
    if (flock) {
      this.sepB.weight = w.separation ?? 1;
      this.aliB.weight = w.alignment ?? 1;
      this.cohB.weight = w.cohesion ?? 1;
    }

    this.forceOut.set(0, 0, 0);
    this.steering.calculate(delta, this.forceOut);
    return this.result.set(this.forceOut.x, this.forceOut.y, this.forceOut.z);
  }

  /** Replace this vehicle's neighbor list (used by the boids behaviors) from the
   *  caller's spatial-hash query. We mutate the readonly array in place to avoid
   *  per-tick allocation. */
  setNeighbors(neighbors: Vehicle[]): void {
    const list = this.vehicle.neighbors as Vehicle[];
    list.length = 0;
    for (const n of neighbors) list.push(n);
  }

  /** Begin building this tick's neighbor list (clears it). Pair with repeated
   *  addNeighbor() calls — lets the caller stream neighbors straight from its
   *  spatial-hash walk with zero intermediate allocation. */
  beginNeighbors(): void {
    (this.vehicle.neighbors as Vehicle[]).length = 0;
  }

  /** Add one neighbor agent's vehicle to this tick's boids neighbor list. The
   *  caller is responsible for only adding agents within its perception radius. */
  addNeighbor(other: SteeringAgent): void {
    (this.vehicle.neighbors as Vehicle[]).push(other.vehicle);
  }

  /** How many neighbors are queued for this tick's boids evaluation. */
  neighborCount(): number {
    return this.vehicle.neighbors.length;
  }

  /** Drop neighbor references (call on despawn so dead agents aren't retained). */
  clearNeighbors(): void {
    (this.vehicle.neighbors as Vehicle[]).length = 0;
  }
}
