// Item use: turning a consumable click into a concrete effect. The gameplay
// payoff of a consumable is encoded in its `stats` map using reserved keys:
//   - `heal`           → restores player HEALTH (engine-owned; applied via a
//                         heal bridge, not a game-ui op)
//   - any key equal to an existing resource key (mana/hunger/thirst/combo/…)
//                       → restores that React-owned resource by that amount
// Equippable items (slot != null) never reach here — they go through the equip
// path — so reading from `stats` is safe (deriveStats only sums EQUIPPED items,
// and consumables are never equipped). Everything here is pure over the
// serializable state so item-use is headless-testable; the React hook wires the
// returned ops + heal amount to the bounded pipeline and the engine.

import type { GameUiOp } from "./operations";
import type { GameUiState, ItemDef } from "./types";

/** Reserved stat key that maps to player health rather than a resource. */
export const HEAL_STAT = "heal";

export interface ConsumableEffect {
  /** Player health to restore (0 if none). Applied through the engine. */
  heal: number;
  /** Resource restorations to apply through `setResource` ops. */
  resources: { key: string; amount: number }[];
}

/** The use-effect a consumable would apply, or null if the item has no gameplay
 *  use (e.g. a raw crafting material). VFX-only items (declaring onUse triggers
 *  but no stat effect) still count as usable so their effect can fire. */
export function consumableEffect(state: GameUiState, def: ItemDef): ConsumableEffect | null {
  if (def.slot) return null; // equippable, not a consumable
  let heal = 0;
  const resources: { key: string; amount: number }[] = [];
  for (const [k, v] of Object.entries(def.stats)) {
    if (!Number.isFinite(v) || v <= 0) continue;
    if (k === HEAL_STAT) {
      heal += v;
    } else if (state.resources.some((r) => r.key === k)) {
      resources.push({ key: k, amount: v });
    }
  }
  return { heal, resources };
}

/** Whether clicking this item should "use" it (vs. doing nothing). True when it
 *  restores health/a resource or declares an onUse VFX trigger. */
export function isUsable(state: GameUiState, def: ItemDef): boolean {
  if (def.slot) return false;
  const eff = consumableEffect(state, def);
  if (eff && (eff.heal > 0 || eff.resources.length > 0)) return true;
  return !!def.triggers?.some((t) => t.event === "onUse");
}

export interface UsePlan {
  def: ItemDef;
  /** Ops to apply atomically: consume 1 of the item, then set restored
   *  resources to their new (clamped) values. */
  ops: GameUiOp[];
  /** Player health to restore via the engine heal bridge. */
  heal: number;
}

/** Build the plan for using the item in inventory slot `index`, or null when the
 *  slot is empty, the item is unknown, or the item is not usable. The resource
 *  `setResource` ops carry the already-clamped target value, computed from the
 *  current resource state, so applying them is order-independent. */
export function useItemPlan(state: GameUiState, index: number): UsePlan | null {
  const cell = state.inventory[index];
  if (!cell || !cell.itemId || cell.qty <= 0) return null;
  const def = state.items.find((i) => i.id === cell.itemId);
  if (!def) return null;
  if (!isUsable(state, def)) return null;

  const eff = consumableEffect(state, def) ?? { heal: 0, resources: [] };
  const ops: GameUiOp[] = [{ op: "consumeItem", id: def.id, qty: 1 }];
  for (const r of eff.resources) {
    const res = state.resources.find((x) => x.key === r.key);
    if (!res) continue;
    const next = Math.max(0, Math.min(res.max, res.value + r.amount));
    ops.push({ op: "setResource", key: r.key, value: next });
  }
  return { def, ops, heal: eff.heal };
}
