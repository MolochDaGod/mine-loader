import { describe, expect, it } from "vitest";
import { findModelDef } from "@workspace/asset-catalog";
import {
  buildContentRegistry,
  contentStats,
  createInventoryItem,
  assignItemToInventory,
  resolveHeldFromContent,
  getContent,
  inventoriableContent,
  MODEL_BY_ITEM_ID,
  resolveModelKey,
} from "./index";
import { EMPTY_HELD } from "../heldItemState";

describe("content registry SSOT", () => {
  it("builds a non-trivial inventoriable catalog", () => {
    buildContentRegistry(true);
    const stats = contentStats();
    expect(stats.total).toBeGreaterThan(500);
    expect(stats.inventoriable).toBeGreaterThan(300);
    expect(stats.creatable).toBeGreaterThan(300);
    expect(stats.byFamily.block_catalog).toBeGreaterThanOrEqual(200);
    expect(stats.withModel).toBeGreaterThan(40);
  });

  it("creates tools/weapons with held models and combat", () => {
    const sword = createInventoryItem("sword_diamond");
    expect(sword).toBeTruthy();
    expect(sword!.model).toBe("sword_diamond");
    expect(sword!.kind === "weapon" || sword!.kind === "tool").toBe(true);

    const iron = createInventoryItem("sword_iron");
    expect(iron).toBeTruthy();
    expect(iron!.model).toBe("mc_sword");
    expect(typeof iron!.damage === "number" || iron!.damage == null).toBe(true);

    const mace = createInventoryItem("mace_iron");
    expect(mace).toBeTruthy();
    expect(mace!.model).toBe("mc_mace");
  });

  it("creates catalog blocks as cat: placeables", () => {
    const anyBlock = inventoriableContent({ family: "block_catalog" })[0];
    expect(anyBlock).toBeTruthy();
    const item = createInventoryItem(anyBlock!.id, 8);
    expect(item).toBeTruthy();
    expect(item!.id.startsWith("cat:")).toBe(true);
    expect(item!.count).toBe(8);
    const held = resolveHeldFromContent(item);
    expect(held.behavior).toBe("place");
    expect(held.placeType).toBe(item!.id);
  });

  it("assigns into inventory by stacking materials", () => {
    const a = assignItemToInventory([], "iron_ingot", 3);
    expect(a.ok).toBe(true);
    const b = assignItemToInventory(a.inventory, "iron_ingot", 2);
    expect(b.inventory.filter((x) => x.id === "iron_ingot")).toHaveLength(1);
    expect(b.inventory[0]!.count).toBe(5);
  });

  it("rejects browse-only ui-actions", () => {
    const ui = getContent("command-actions/attack");
    expect(ui).toBeTruthy();
    expect(ui!.inventoriable).toBe(false);
    expect(createInventoryItem("command-actions/attack")).toBeNull();
  });

  it("resolves held render/script for smart consumables and forged gear", () => {
    expect(resolveHeldFromContent(null)).toEqual(EMPTY_HELD);
    const apple = createInventoryItem("apple", 2)!;
    const heldApple = resolveHeldFromContent(apple);
    expect(heldApple.behavior).toBe("consume");
    expect(heldApple.modelKey).toBe("food_apple");

    const staff = createInventoryItem("wizard_staff")!;
    const heldStaff = resolveHeldFromContent(staff);
    expect(heldStaff.behavior).toBe("magic");
    expect(heldStaff.modelKey).toBe("wizard_staff");

    const bow = createInventoryItem("longbow")!;
    const heldBow = resolveHeldFromContent(bow);
    expect(heldBow.behavior).toBe("ranged");
    expect(heldBow.ammo).toBe("arrow");
  });

  it("every MODEL_BY_ITEM_ID target exists in the asset catalog", () => {
    for (const [id, key] of Object.entries(MODEL_BY_ITEM_ID)) {
      expect(findModelDef(key), `${id} → missing model ${key}`).toBeTruthy();
    }
  });

  it("resolveModelKey covers iron tools and slug hints", () => {
    expect(resolveModelKey("pickaxe_iron")).toBe("pickaxe_stone");
    expect(resolveModelKey("mace_diamond")).toBe("mc_mace");
    expect(resolveModelKey("fantasy-epic/runic-blade", "runic-blade")).toBe(
      "mc_sword",
    );
  });

  it("armor pieces carry equip slots", () => {
    const helm = createInventoryItem("helmet_iron");
    expect(helm?.armorSlot).toBe("helmet");
    expect(helm?.defense).toBeGreaterThan(0);
  });

  it("orphan model weapons are grantable", () => {
    const spear = createInventoryItem("mc_iron_spear");
    expect(spear).toBeTruthy();
    expect(spear!.model).toBe("mc_iron_spear");
    const held = resolveHeldFromContent(spear);
    expect(held.modelKey).toBe("mc_iron_spear");
    expect(held.behavior).toBe("melee");
  });
});
