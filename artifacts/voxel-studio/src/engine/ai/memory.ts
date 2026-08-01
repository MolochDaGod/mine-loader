import * as THREE from "three";

// ---------------------------------------------------------------------------
// Sight memory — a pursuer's recollection of where it last saw its foe.
// ---------------------------------------------------------------------------
// Perception (perception.ts) only tells an agent what it can see *right now*.
// Without memory, the instant a foe slips behind cover or out of sight range
// the agent forgets it and reverts to idle — pursuers give up the moment they
// lose eyes-on, which reads as dumb. This module adds the missing recollection
// (inspired by Yuka's memory-system demo): when an agent has a recognized foe
// it records that foe's position; once sight is lost it keeps that "last-known
// point" alive for a bounded TTL so the agent can navigate there and search
// before giving up. Reacquiring the foe simply re-arms the memory.
//
// It is pure and headless — it owns only a position + a countdown and imports
// nothing from the engine, so the one-way dependency direction holds and it is
// fully unit-testable in isolation (mirroring alert.ts / perception.ts). The
// caller owns *when* to note a sighting and *how* the remembered point is used
// for steering; this module just stores it and lets it decay.
// ---------------------------------------------------------------------------

/** A pursuer's last-known sighting of its foe. `pos` is meaningful only while
 *  `ttl > 0`; once the timer lapses the memory is forgotten. */
export interface SightMemory {
  /** Last-known foe position (reused in place — never reassigned). */
  readonly pos: THREE.Vector3;
  /** Seconds left investigating the last-known point (0 = forgotten). */
  ttl: number;
}

/** A fresh, empty memory (nothing remembered yet). One per agent, allocated at
 *  spawn so steering reuses the same Vector3 with no per-frame allocation. */
export function makeSightMemory(): SightMemory {
  return { pos: new THREE.Vector3(), ttl: 0 };
}

/** Record a fresh sighting: copy the foe's position and (re)arm the memory for
 *  `ttl` seconds. Called whenever the agent currently recognizes its foe, so a
 *  continuously-visible foe keeps the memory pinned to its live position. */
export function noteSighting(mem: SightMemory, pos: THREE.Vector3, ttl: number): void {
  mem.pos.copy(pos);
  mem.ttl = ttl;
}

/** Decay the memory by `dt` seconds. Returns `true` while it is still live so
 *  callers can keep searching, `false` once it has lapsed (give up). */
export function decaySightMemory(mem: SightMemory, dt: number): boolean {
  if (mem.ttl > 0) mem.ttl = Math.max(0, mem.ttl - dt);
  return mem.ttl > 0;
}

/** The last-known point to investigate while the memory is live, or `null` once
 *  it has been forgotten. The returned vector is the live, reused instance —
 *  read it, do not retain it. */
export function searchPoint(mem: SightMemory): THREE.Vector3 | null {
  return mem.ttl > 0 ? mem.pos : null;
}
