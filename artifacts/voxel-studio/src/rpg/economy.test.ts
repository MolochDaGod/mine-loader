import { describe, it, expect } from "vitest";
import { VENDORS } from "./economy";
import { createDefaultNpcs } from "../engine/npc/NpcRegistry";
import { genrePreset } from "../game-ui/presets";

// ---------------------------------------------------------------------------
// Vendor wiring — every vendor must map to a real NPC persona, and every stock
// row must reference an item the RPG preset actually defines. Catches drift
// when someone adds/renames a vendor, NPC or item on one side only.
// ---------------------------------------------------------------------------

describe("vendor wiring", () => {
  const npcs = createDefaultNpcs();
  const rpgItems = new Set(genrePreset("rpg").items.map((i) => i.id));

  it("attaches every vendor to a registered NPC persona", () => {
    for (const [key, vendor] of Object.entries(VENDORS)) {
      expect(vendor.id, `vendor key ${key} matches its def id`).toBe(key);
      expect(npcs.has(vendor.id), `NPC def exists for vendor "${vendor.id}"`).toBe(true);
    }
  });

  it("stocks only items defined by the RPG preset", () => {
    for (const vendor of Object.values(VENDORS)) {
      expect(vendor.stock.length, `vendor ${vendor.id} has stock`).toBeGreaterThan(0);
      for (const row of vendor.stock) {
        expect(rpgItems.has(row.itemId), `${vendor.id} stocks unknown item "${row.itemId}"`).toBe(
          true,
        );
        expect(row.qty, `${vendor.id} stock qty for ${row.itemId}`).toBeGreaterThan(0);
      }
    }
  });
});
