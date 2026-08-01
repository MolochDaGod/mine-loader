import type { Vector3 } from "three";

// ---------------------------------------------------------------------------
// Alert propagation — a bounded "call to arms" over nearby allies.
// ---------------------------------------------------------------------------
// When one agent already knows about a foe (a creature locked onto a target, a
// villager who spotted a raid), it can wake nearby kin so the group reacts as a
// unit — a pack converges, a herd stampedes, a village panics — instead of each
// agent waiting to personally see the threat. This module is the pure, reusable
// selection step: given a broadcaster and a candidate list, pick which allies
// are close enough (XZ plane) and eligible to be woken, nearest-first, capped to
// a maximum fan-out so a single broadcast can never wake an unbounded crowd.
//
// It imports only the THREE Vector3 *type* (positions flow in as live refs the
// caller owns); it touches nothing in the engine, so the one-way dependency
// direction holds and it is fully unit-testable in isolation. The per-frame caps
// (how OFTEN an agent may broadcast) live with the caller — this function just
// enforces the radius + fan-out it is handed, and it only runs on a broadcast
// (which callers rate-limit), not for every agent every frame.
// ---------------------------------------------------------------------------

/**
 * Return up to `maxFanout` eligible allies within `radius` (XZ plane) of
 * `origin`, ordered nearest-first.
 *
 * - `posOf` reads an ally's live world position.
 * - `eligible` rejects allies that should not be woken (self, dead, already
 *   reacting, wrong faction, …) — the caller owns that policy.
 * - A coincident (d²≈0) ally is skipped so an exact overlap never counts; the
 *   broadcaster excludes itself via `eligible` (typically `a !== broadcaster`).
 */
export function selectAlertTargets<T>(
  origin: Vector3,
  candidates: readonly T[],
  posOf: (a: T) => Vector3,
  eligible: (a: T) => boolean,
  radius: number,
  maxFanout: number,
): T[] {
  if (maxFanout <= 0 || radius <= 0) return [];
  const r2 = radius * radius;

  const scored: { item: T; d2: number }[] = [];
  for (const c of candidates) {
    if (!eligible(c)) continue;
    const p = posOf(c);
    const dx = p.x - origin.x;
    const dz = p.z - origin.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > r2 || d2 < 1e-9) continue; // out of range or coincident
    scored.push({ item: c, d2 });
  }
  if (scored.length === 0) return [];

  // Nearest-first, then clamp to the fan-out cap. The candidate list is already
  // bounded upstream (per-system entity caps), so this stays cheap.
  scored.sort((a, b) => a.d2 - b.d2);
  if (scored.length > maxFanout) scored.length = maxFanout;
  return scored.map((s) => s.item);
}
