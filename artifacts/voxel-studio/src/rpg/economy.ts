import { useCallback, useMemo, useRef, useState } from "react";
import type { GameUiApi } from "@/game-ui/useGameUi";
import type { ItemDef } from "@/game-ui/types";

// ---------------------------------------------------------------------------
// Economy / vendoring — the React layer that gives items "their value".
// ---------------------------------------------------------------------------
// Currency, prices and reputation live here (React owns progression + the
// shared game-ui inventory); the engine never touches gold or shops. A trade is
// just a pair of bounded game-ui ops (consume + give) applied atomically after
// a React-side affordability check, so a purchase can never half-apply.
//
// Tuning follows the Grudge Nexus stat STRUCTURE (Sell Gold Bonus, Reputation)
// with our own fantasy numbers — sell price is a fraction of an item's base
// value, lifted by a reputation bonus that grows as the player trades.
// ---------------------------------------------------------------------------

/** The currency item id (defined by the RPG game-ui preset). */
export const GOLD_ID = "gold_coin";

/** Fraction of base value a vendor pays when buying goods from the player. */
const SELL_BASE = 0.5;
/** Reputation needed to reach the maximum sell bonus. */
const REP_FOR_MAX_BONUS = 100;
/** Maximum extra fraction reputation adds to the sell price (+50%). */
const MAX_REP_BONUS = 0.5;
/** Reputation gained per completed trade (buy or sell). */
const REP_PER_TRADE = 2;
const REP_CAP = 200;

export interface VendorDef {
  /** NPC id this vendor is attached to (matches NpcRegistry id). */
  id: string;
  name: string;
  /** Greeting shown atop the shop panel. */
  blurb: string;
  /** Initial stock: item ids (must exist in the RPG preset) + counts. */
  stock: { itemId: string; qty: number }[];
}

/** Built-in vendors keyed by the NPC they belong to. Data-only — add a vendor
 *  by registering a def here; no system changes needed. */
export const VENDORS: Record<string, VendorDef> = {
  merchant: {
    id: "merchant",
    name: "Bram",
    blurb: "Fine wares, fair prices — for a friend.",
    stock: [
      { itemId: "health_potion", qty: 12 },
      { itemId: "leather_cap", qty: 3 },
      { itemId: "oak_shield", qty: 2 },
      { itemId: "iron_sword", qty: 2 },
      { itemId: "iron_plate", qty: 1 },
      { itemId: "ruby_ring", qty: 1 },
    ],
  },
  smith: {
    id: "smith",
    name: "Garrick",
    blurb: "Forged today, tempered true. Take a look.",
    stock: [
      { itemId: "iron_sword", qty: 3 },
      { itemId: "oak_shield", qty: 3 },
      { itemId: "iron_plate", qty: 2 },
      { itemId: "voxel_helmet", qty: 1 },
      { itemId: "iron_shard", qty: 8 },
    ],
  },
  apothecary: {
    id: "apothecary",
    name: "Silas",
    blurb: "Remedies, reagents... mind the glassware.",
    stock: [
      { itemId: "health_potion", qty: 10 },
      { itemId: "herb", qty: 12 },
    ],
  },
  innkeeper: {
    id: "innkeeper",
    name: "Odette",
    blurb: "Warm stew, warmer hearth. Need supplies, love?",
    stock: [
      { itemId: "health_potion", qty: 6 },
      { itemId: "herb", qty: 4 },
    ],
  },
  // Frontier market stall vendors (the wooden stalls on the south lane).
  trapper: {
    id: "trapper",
    name: "Maeve",
    blurb: "Took it myself, dressed it myself. Fair coin only.",
    stock: [
      { itemId: "raw_meat", qty: 8 },
      { itemId: "leather", qty: 6 },
      { itemId: "top_hat", qty: 1 },
    ],
  },
  apiarist: {
    id: "apiarist",
    name: "Tobin",
    blurb: "The bees did the hard part. Fresh comb, kind prices.",
    stock: [
      { itemId: "honey", qty: 10 },
      { itemId: "medkit", qty: 3 },
      { itemId: "herb", qty: 6 },
    ],
  },
};

/** True when an NPC id has a vendor attached. */
export function isVendor(npcId: string | null | undefined): boolean {
  return !!npcId && npcId in VENDORS;
}

/** Buy price (what the player pays). */
export function buyPrice(def: ItemDef): number {
  return Math.max(1, Math.floor(def.value));
}

/** Reputation-scaled sell price (what the vendor pays the player). */
export function sellPrice(def: ItemDef, reputation: number): number {
  const bonus = Math.min(MAX_REP_BONUS, (reputation / REP_FOR_MAX_BONUS) * MAX_REP_BONUS);
  return Math.max(1, Math.floor(def.value * SELL_BASE * (1 + bonus)));
}

export interface ShopRow {
  def: ItemDef;
  qty: number;
  price: number;
}

export interface UseEconomy {
  reputation: number;
  /** Sell bonus as a 0..1 fraction (for display). */
  sellBonus: number;
  /** Current gold balance from the shared inventory. */
  gold: number;
  /** A vendor's current buy list (resolved item defs + live stock + price). */
  vendorRows: (vendorId: string) => ShopRow[];
  /** The player's sellable inventory (valued, non-currency items). */
  sellRows: () => ShopRow[];
  /** Buy one unit from a vendor. Returns true on success. */
  buy: (vendorId: string, itemId: string) => boolean;
  /** Sell one unit to a vendor. Returns true on success. */
  sell: (vendorId: string, itemId: string) => boolean;
}

export function useEconomy(gameUi: GameUiApi): UseEconomy {
  const [reputation, setReputation] = useState(0);
  // Live per-vendor stock, seeded lazily from the vendor def on first access.
  const [, bump] = useState(0);
  const stockRef = useRef<Record<string, Record<string, number>>>({});

  const uiRef = useRef(gameUi);
  uiRef.current = gameUi;

  const ensureStock = useCallback((vendorId: string) => {
    if (!stockRef.current[vendorId]) {
      const def = VENDORS[vendorId];
      const map: Record<string, number> = {};
      if (def) for (const s of def.stock) map[s.itemId] = s.qty;
      stockRef.current[vendorId] = map;
    }
    return stockRef.current[vendorId];
  }, []);

  const gold = useMemo(() => {
    let g = 0;
    for (const s of gameUi.state.inventory) if (s.itemId === GOLD_ID) g += s.qty;
    return g;
  }, [gameUi.state.inventory]);

  const sellBonus = Math.min(MAX_REP_BONUS, (reputation / REP_FOR_MAX_BONUS) * MAX_REP_BONUS);

  const vendorRows = useCallback(
    (vendorId: string): ShopRow[] => {
      const stock = ensureStock(vendorId);
      const ui = uiRef.current;
      const rows: ShopRow[] = [];
      for (const [itemId, qty] of Object.entries(stock)) {
        if (qty <= 0) continue;
        const def = ui.itemById(itemId);
        if (!def) continue;
        rows.push({ def, qty, price: buyPrice(def) });
      }
      return rows.sort((a, b) => a.price - b.price);
    },
    [ensureStock],
  );

  const sellRows = useCallback((): ShopRow[] => {
    const ui = uiRef.current;
    const counts: Record<string, number> = {};
    for (const s of ui.state.inventory) {
      if (!s.itemId || s.itemId === GOLD_ID) continue;
      counts[s.itemId] = (counts[s.itemId] ?? 0) + s.qty;
    }
    const rows: ShopRow[] = [];
    for (const [itemId, qty] of Object.entries(counts)) {
      const def = ui.itemById(itemId);
      if (!def || def.value <= 0) continue;
      rows.push({ def, qty, price: sellPrice(def, reputation) });
    }
    return rows.sort((a, b) => b.price - a.price);
  }, [reputation]);

  const gainRep = useCallback(() => {
    setReputation((r) => Math.min(REP_CAP, r + REP_PER_TRADE));
  }, []);

  const buy = useCallback(
    (vendorId: string, itemId: string): boolean => {
      const ui = uiRef.current;
      const def = ui.itemById(itemId);
      if (!def) return false;
      const stock = ensureStock(vendorId);
      if ((stock[itemId] ?? 0) <= 0) return false;
      const price = buyPrice(def);
      let have = 0;
      for (const s of ui.state.inventory) if (s.itemId === GOLD_ID) have += s.qty;
      if (have < price) return false;
      // consumeItem is atomic (fails if gold is short), so the gold check above
      // plus the item grant always stay consistent.
      const applied = ui.applyOps([
        { op: "consumeItem", id: GOLD_ID, qty: price },
        { op: "giveItem", id: itemId, qty: 1 },
      ]);
      if (applied < 2) return false;
      stock[itemId] = Math.max(0, (stock[itemId] ?? 0) - 1);
      gainRep();
      bump((n) => n + 1);
      return true;
    },
    [ensureStock, gainRep],
  );

  const sell = useCallback(
    (vendorId: string, itemId: string): boolean => {
      const ui = uiRef.current;
      const def = ui.itemById(itemId);
      if (!def || def.value <= 0 || itemId === GOLD_ID) return false;
      const price = sellPrice(def, reputation);
      const applied = ui.applyOps([
        { op: "consumeItem", id: itemId, qty: 1 },
        { op: "giveItem", id: GOLD_ID, qty: price },
      ]);
      if (applied < 2) return false;
      // Goods sold flow back into the vendor's stock so it stays a living shop.
      const stock = ensureStock(vendorId);
      stock[itemId] = (stock[itemId] ?? 0) + 1;
      gainRep();
      bump((n) => n + 1);
      return true;
    },
    [ensureStock, gainRep, reputation],
  );

  return { reputation, sellBonus, gold, vendorRows, sellRows, buy, sell };
}
