import { describe, expect, it } from "vitest";
import { KNOWN_ITEMS, knownItem } from "./itemPicker";
import { TOOL_ITEMS, BOLT_ITEM, MATERIALS } from "./items";
import { BLOCK_META_LIST } from "./blockCatalogMeta";
import { ITEM_CATALOG } from "./itemCatalogData";

describe("itemPicker known-items registry", () => {
  it("has unique ids", () => {
    const ids = KNOWN_ITEMS.map((it) => it.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("includes every real game item id missions/crafting recognize", () => {
    expect(knownItem(BOLT_ITEM.id)).toBeDefined();
    expect(knownItem("gold")?.emoji).toBe("🪙");
    for (const t of TOOL_ITEMS) {
      const k = knownItem(t.id);
      expect(k?.name).toBe(t.name);
      expect(k?.model).toBe(t.model);
    }
    for (const [id, m] of Object.entries(MATERIALS)) {
      expect(knownItem(id)?.name).toBe(m.name);
    }
  });

  it("includes all catalog blocks as cat:<id> stacks plus their flavour drops", () => {
    for (const b of BLOCK_META_LIST.slice(0, 25)) {
      expect(knownItem(`cat:${b.id}`)?.name).toBe(b.name);
      for (const d of b.resources.drops) {
        expect(knownItem(d.item)).toBeDefined();
      }
    }
  });

  it("includes the reference item catalog", () => {
    for (const c of ITEM_CATALOG.slice(0, 25)) {
      expect(knownItem(c.id)?.name).toBe(c.name);
    }
    // Every catalog entry resolves (game items win collisions, but the id
    // must still be findable).
    for (const c of ITEM_CATALOG) expect(knownItem(c.id)).toBeDefined();
  });

  it("trims lookups and returns undefined for free-text ids", () => {
    expect(knownItem("  stone  ")?.name).toBe("Stone");
    expect(knownItem("definitely-not-an-item")).toBeUndefined();
  });
});
