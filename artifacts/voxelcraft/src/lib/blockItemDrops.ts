/**
 * Broken blocks become world item drops; absorb into inventory within range.
 */
import { BLOCK_ITEM_ABSORB_RANGE } from "./gunCombat";

export interface BlockItemDrop {
  id: string;
  name: string;
  emoji: string;
  count: number;
  model?: string;
  x: number;
  y: number;
  z: number;
  /** seconds remaining before despawn */
  life: number;
  /** vertical bob phase */
  phase: number;
}

export const BLOCK_DROP_LIFE = 60;
export const BLOCK_DROP_MAX = 96;

export function makeBlockDrops(
  stacks: {
    id: string;
    name: string;
    emoji: string;
    count: number;
    model?: string;
  }[],
  origin: { x: number; y: number; z: number },
  rand: () => number = Math.random,
): BlockItemDrop[] {
  const out: BlockItemDrop[] = [];
  for (const s of stacks) {
    if (!s.count || s.count < 1) continue;
    // scatter slightly so multi-drops don't stack invisibly
    const ox = (rand() - 0.5) * 0.55;
    const oz = (rand() - 0.5) * 0.55;
    out.push({
      id: s.id,
      name: s.name,
      emoji: s.emoji,
      count: s.count,
      model: s.model,
      x: origin.x + ox,
      y: origin.y,
      z: origin.z + oz,
      life: BLOCK_DROP_LIFE,
      phase: rand() * Math.PI * 2,
    });
  }
  return out;
}

/** True if player can absorb this drop (sphere radius in blocks/world units). */
export function withinAbsorbRange(
  px: number,
  py: number,
  pz: number,
  dx: number,
  dy: number,
  dz: number,
  range = BLOCK_ITEM_ABSORB_RANGE,
): boolean {
  const dist = Math.hypot(dx - px, dy - py, dz - pz);
  return dist <= range;
}

/**
 * Step drops: lifetime, bob, magnet toward player when inside absorb range.
 * Returns stacks ready to grant to inventory (caller removes them).
 */
export function stepBlockDrops(
  drops: BlockItemDrop[],
  player: { x: number; y: number; z: number },
  dt: number,
  range = BLOCK_ITEM_ABSORB_RANGE,
): {
  remaining: BlockItemDrop[];
  absorbed: { id: string; name: string; emoji: string; count: number; model?: string }[];
} {
  const remaining: BlockItemDrop[] = [];
  const absorbed: {
    id: string;
    name: string;
    emoji: string;
    count: number;
    model?: string;
  }[] = [];

  for (const d of drops) {
    d.life -= dt;
    if (d.life <= 0) continue;
    d.phase += dt * 3.2;
    // soft magnet when close
    if (withinAbsorbRange(player.x, player.y + 0.9, player.z, d.x, d.y, d.z, range)) {
      const dist = Math.hypot(d.x - player.x, d.y - (player.y + 0.9), d.z - player.z);
      if (dist < 0.55) {
        absorbed.push({
          id: d.id,
          name: d.name,
          emoji: d.emoji,
          count: d.count,
          model: d.model,
        });
        continue;
      }
      const pull = Math.min(1, dt * 8);
      d.x += (player.x - d.x) * pull;
      d.y += (player.y + 0.9 - d.y) * pull;
      d.z += (player.z - d.z) * pull;
    }
    remaining.push(d);
  }
  return { remaining, absorbed };
}

/** Cap list length, dropping oldest first. */
export function capBlockDrops(
  drops: BlockItemDrop[],
  max = BLOCK_DROP_MAX,
): BlockItemDrop[] {
  if (drops.length <= max) return drops;
  return drops.slice(drops.length - max);
}
