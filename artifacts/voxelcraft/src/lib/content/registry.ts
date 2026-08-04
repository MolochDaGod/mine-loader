/**
 * Content registry — create / assign / render / script bridge for all
 * inventoriable kinds (blocks, tools, weapons, armor, traps, consumables…).
 *
 * Sources merged (priority high → low when building a def):
 *  1. Hand-authored playable defs (tools, traps, smart tables)
 *  2. Block catalog (cat:*)
 *  3. Item catalog promotion (550 icons → inventoriable when category allows)
 */

import { findModelDef, TOOLS, WEAPONS } from "@workspace/asset-catalog";
import {
  VOXEL_MIGRATED_PREFABS,
  isWarlordsClassWeaponType,
  type VoxelMigratedPrefab,
} from "@workspace/arsenal";
import { BLOCK_CATALOG } from "../blockCatalogData";
import { blockMeta } from "../blockCatalogMeta";
import { ITEM_CATALOG, type CatalogItem } from "../itemCatalogData";
import type { InventoryItem, ItemKind } from "../gameTypes";
import {
  TOOL_ITEMS,
  MATERIALS,
  COSMETIC_ITEMS,
  BOLT_ITEM,
  ARROW_ITEM,
} from "../items";
import { RECIPES } from "../recipes";
import {
  PLACEABLE_BLOCK_TYPES,
  SMART_CONSUME,
  SMART_HELD_MODEL,
  SMART_THROW,
  type HeldBehavior,
  type HeldItemState,
  EMPTY_HELD,
} from "../heldItemState";
import type { ContentDef, ContentFamily, HarvestFamily, ToolTier } from "./schema";
import { resolveModelKey } from "./modelMap";

const byId = new Map<string, ContentDef>();
let built = false;

function emojiForFamily(f: ContentFamily): string {
  switch (f) {
    case "weapon":
      return "🗡️";
    case "tool":
      return "🔧";
    case "armor":
      return "🛡️";
    case "block_catalog":
    case "block_terrain":
      return "🧱";
    case "consumable":
      return "🍎";
    case "throwable":
      return "💣";
    case "trap":
      return "⚠️";
    case "ammo":
      return "➳";
    case "cosmetic":
      return "🎩";
    case "material":
      return "📦";
    default:
      return "❔";
  }
}

function familyFromCatalogCategory(cat: string): ContentFamily {
  const c = cat.toLowerCase();
  if (c === "weapon" || c === "projectile-fx") return "weapon";
  if (c === "tool") return "tool";
  if (c === "gear" || c === "armor") return "armor";
  if (c === "block" || c === "mining-blocks") return "block_catalog";
  if (c === "throwable" || c === "ordnance") return "throwable";
  if (c === "material" || c === "logistics") return "material";
  if (c === "station" || c === "structure") return "prop";
  if (c === "ui-action") return "ui";
  if (c === "item" || c === "food") return "consumable";
  return "unknown";
}

function inventoriableFamily(f: ContentFamily): boolean {
  return (
    f === "weapon" ||
    f === "tool" ||
    f === "armor" ||
    f === "block_catalog" ||
    f === "block_terrain" ||
    f === "material" ||
    f === "consumable" ||
    f === "throwable" ||
    f === "trap" ||
    f === "ammo" ||
    f === "cosmetic" ||
    f === "prop"
  );
}

function kindFromFamily(f: ContentFamily): ItemKind | undefined {
  switch (f) {
    case "weapon":
      return "weapon";
    case "tool":
      return "tool";
    case "armor":
      return "armor";
    case "block_catalog":
    case "block_terrain":
      return "block";
    case "consumable":
      return "food";
    case "material":
      return "material";
    case "trap":
      return "trap";
    case "ammo":
      return "ammo";
    case "cosmetic":
      return "cosmetic";
    default:
      return undefined;
  }
}

function damageForTier(tier: string, base: number): number {
  const t = tier.toLowerCase();
  const mult =
    t === "legendary" || t === "diamond"
      ? 1.6
      : t === "epic" || t === "gold"
        ? 1.35
        : t === "rare" || t === "iron"
          ? 1.2
          : t === "t6" || t === "t5"
            ? 1.5
            : t === "t4" || t === "t3"
              ? 1.25
              : 1;
  return Math.round(base * mult);
}

function armorSlotFromCatalog(slot: string, name: string): ContentDef["equip"] | undefined {
  const s = `${slot} ${name}`.toLowerCase();
  if (/helm|head|hood|crown|hat|helmet/.test(s))
    return { armorSlot: "helmet", defense: 2, tier: "iron" };
  if (/chest|torso|plate|cuirass|vest|body/.test(s))
    return { armorSlot: "chest", defense: 4, tier: "iron" };
  if (/leg|pants|greave/.test(s)) return { armorSlot: "legs", defense: 3, tier: "iron" };
  if (/boot|foot|shoe/.test(s)) return { armorSlot: "boots", defense: 2, tier: "iron" };
  if (/head/.test(slot)) return { armorSlot: "helmet", defense: 2, tier: "leather" };
  if (/chest/.test(slot)) return { armorSlot: "chest", defense: 3, tier: "leather" };
  return undefined;
}

function harvestFromName(name: string): HarvestFamily | undefined {
  const n = name.toLowerCase();
  if (/pick/.test(n)) return "pick";
  if (/shovel|spade/.test(n)) return "shovel";
  if (/axe/.test(n)) return "axe";
  if (/sword|blade|dagger|mace|spear|scythe|hammer|lance/.test(n)) return "sword";
  return undefined;
}

function register(def: ContentDef) {
  // Prefer inventoriable / richer defs when duplicate ids collide
  const prev = byId.get(def.id);
  if (prev) {
    if (prev.inventoriable && !def.inventoriable) return;
    if (prev.model && !def.model) {
      def = { ...def, model: prev.model };
    }
    if (prev.combat && !def.combat) def = { ...def, combat: prev.combat };
  }
  byId.set(def.id, def);
}

function registerPlayableTools() {
  for (const t of TOOL_ITEMS) {
    const harvest = harvestFromName(t.id) ?? harvestFromName(t.name);
    register({
      id: t.id,
      family: t.ranged ? "weapon" : /sword|axe/.test(t.id) ? "weapon" : "tool",
      name: t.name,
      emoji: t.emoji,
      kind: t.ranged ? "weapon" : "tool",
      model: t.model ?? resolveModelKey(t.id),
      inventoriable: true,
      creatable: true,
      combat: {
        damage: t.damage,
        ranged: t.ranged,
        gun: t.gun,
        ammo: t.ammo,
        harvestFamily: harvest,
      },
      tags: ["playable", "tool-line", ...(t.gun ? ["gun", "seeker"] : [])],
    });
  }
}

function registerSmartTables() {
  for (const [id, model] of Object.entries(SMART_HELD_MODEL)) {
    const consume = SMART_CONSUME[id];
    const thr = SMART_THROW[id];
    register({
      id,
      family: thr ? "throwable" : consume ? "consumable" : "prop",
      name: id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      emoji: thr ? "💣" : "🍎",
      model,
      inventoriable: true,
      creatable: true,
      consume: consume ?? undefined,
      throw: thr ?? undefined,
      kind: thr ? "material" : "food",
      tags: ["smart-table"],
    });
  }
}

function registerTerrainPlaceables() {
  for (const [id, placeType] of Object.entries(PLACEABLE_BLOCK_TYPES)) {
    register({
      id,
      family: "block_terrain",
      name: id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      emoji: "🧱",
      kind: "block",
      inventoriable: true,
      creatable: true,
      block: { placeType },
      tags: ["terrain"],
    });
  }
}

function registerCodexBlocks() {
  for (const b of BLOCK_CATALOG) {
    const id = `cat:${b.id}`;
    const meta = blockMeta(b.id);
    const hardness =
      typeof meta?.stats?.hardness === "number" ? meta.stats.hardness : undefined;
    register({
      id,
      family: "block_catalog",
      name: b.name,
      emoji: "🧱",
      kind: "block",
      slug: b.id,
      inventoriable: true,
      creatable: true,
      block: { placeType: id, hardness },
      use: meta?.summary,
      tags: ["codex-block", b.category],
    });
  }
}

/** Promote inventoriable families from the 550-icon catalog. */
function registerItemCatalogPromotions() {
  for (const it of ITEM_CATALOG) {
    const family = familyFromCatalogCategory(it.category);
    if (family === "ui" || family === "unknown") {
      register({
        id: it.id,
        family: "ui",
        name: it.name,
        emoji: "📋",
        pack: it.pack,
        slug: it.slug,
        iconPath: `item-icons/${it.pack}/${it.slug}.png`,
        inventoriable: false,
        creatable: false,
        use: it.use,
        tags: ["browse-only", it.category],
      });
      continue;
    }

    const model = resolveModelKey(it.id, it.slug);
    // Only attach model if it exists in asset catalog
    const modelOk = model && findModelDef(model) ? model : null;
    const inventoriable = inventoriableFamily(family);
    const equip =
      family === "armor" ? armorSlotFromCatalog(it.slot, it.name) : undefined;
    const harvest = family === "tool" || family === "weapon" ? harvestFromName(it.name) : undefined;
    const isRanged = /bow|launcher|crossbow|rifle|gun/i.test(it.name + it.slug);
    const isMagic = /staff|wand|tome|spell/i.test(it.name + it.slug);
    const baseDmg =
      family === "weapon" ? 12 : family === "tool" ? 6 : undefined;

    // Throwables from catalog (dynamite etc.)
    const thr =
      family === "throwable" || /dynamite|grenade|bomb/i.test(it.slug)
        ? { damage: 40, radius: 3, explode: true }
        : undefined;

    register({
      id: it.id,
      family,
      name: it.name,
      emoji: emojiForFamily(family),
      pack: it.pack,
      slug: it.slug,
      iconPath: `item-icons/${it.pack}/${it.slug}.png`,
      kind: kindFromFamily(family),
      tier: it.tier || undefined,
      use: it.use,
      model: modelOk,
      inventoriable,
      creatable: inventoriable,
      equip,
      combat:
        baseDmg != null
          ? {
              damage: damageForTier(it.tier, baseDmg),
              ranged: isRanged,
              ammo: isRanged ? "arrow" : undefined,
              magic: isMagic,
              harvestFamily: harvest,
              toolTier: (it.tier as ToolTier) || undefined,
            }
          : harvest
            ? { harvestFamily: harvest }
            : undefined,
      throw: thr,
      tags: ["item-catalog", it.category, it.set].filter(Boolean),
    });
  }
}

/** Materials, ammo, and cosmetics as inventoriable content. */
function registerMaterialsAmmoCosmetics() {
  for (const [id, m] of Object.entries(MATERIALS)) {
    const placeType = PLACEABLE_BLOCK_TYPES[id];
    register({
      id,
      family: placeType ? "block_terrain" : "material",
      name: m.name,
      emoji: m.emoji,
      kind: placeType ? "block" : "material",
      inventoriable: true,
      creatable: true,
      block: placeType ? { placeType } : undefined,
      tags: ["material"],
    });
  }
  for (const ammo of [BOLT_ITEM, ARROW_ITEM]) {
    register({
      id: ammo.id,
      family: "ammo",
      name: ammo.name,
      emoji: ammo.emoji,
      kind: "ammo",
      inventoriable: true,
      creatable: true,
      stackSize: 64,
      tags: ["ammo"],
    });
  }
  for (const c of COSMETIC_ITEMS) {
    register({
      id: c.id,
      family: "cosmetic",
      name: c.name,
      emoji: c.emoji,
      kind: "cosmetic",
      model: c.model ?? null,
      inventoriable: true,
      creatable: true,
      equip: c.cosmeticSlot
        ? { cosmeticSlot: c.cosmeticSlot, tier: c.rarity }
        : undefined,
      tags: ["cosmetic", c.rarity ?? "common"],
    });
  }
}

/** Crafting bench outputs — armor, traps, forged weapons with full stats. */
function registerRecipes() {
  for (const r of RECIPES) {
    const o = r.output;
    const family: ContentFamily =
      o.kind === "armor"
        ? "armor"
        : o.kind === "trap"
          ? "trap"
          : o.kind === "tool"
            ? "tool"
            : o.kind === "ammo"
              ? "ammo"
              : o.kind === "material"
                ? "material"
                : o.ranged || o.magic || o.kind === "weapon"
                  ? "weapon"
                  : "tool";
    const model =
      o.model ?? resolveModelKey(o.id) ?? null;
    const iconPath =
      o.iconUrl && o.iconUrl.startsWith("/assets/")
        ? o.iconUrl.replace(/^\/assets\//, "")
        : o.iconUrl?.replace(/^\//, "");
    register({
      id: o.id,
      family,
      name: o.name,
      emoji: o.emoji,
      kind: o.kind,
      tier: o.tier,
      iconPath: iconPath || undefined,
      model: model && findModelDef(model) ? model : model,
      inventoriable: true,
      creatable: true,
      equip:
        o.armorSlot || o.defense
          ? {
              armorSlot: o.armorSlot,
              defense: o.defense,
              tier: o.tier,
            }
          : o.cosmeticSlot
            ? { cosmeticSlot: o.cosmeticSlot }
            : undefined,
      combat: {
        damage: o.damage,
        ranged: o.ranged,
        ammo: o.ammo,
        magic: o.magic,
        harvestFamily: harvestFromName(o.id),
        toolTier: (o.tier as ToolTier) || undefined,
      },
      trap: o.trap,
      tags: ["recipe", r.category, r.id],
    });
  }
}

/**
 * Warlords → voxel migrated prefabs (codex + equip + craft + drops).
 * Explicit register so Codex/Defs list them even if recipe merge order changes.
 * HARD LOCK: skips any entry that looks like a Warlords class kit.
 */
function registerWarlordsMigratedPrefabs() {
  for (const p of VOXEL_MIGRATED_PREFABS as VoxelMigratedPrefab[]) {
    if (isWarlordsClassWeaponType(p.warlordsFamily)) {
      console.error(
        `[content] refused class kit ${p.warlordsFamily} on voxel codex: ${p.id}`,
      );
      continue;
    }
    if (
      /grimoire|ranger.?log|battle.?dual/i.test(p.id) ||
      /grimoire|ranger.?log|battle.?dual/i.test(p.name)
    ) {
      console.error(`[content] refused class-kit name on voxel codex: ${p.id}`);
      continue;
    }
    const modelOk = findModelDef(p.model) ? p.model : null;
    register({
      id: p.id,
      family: "weapon",
      name: p.name,
      emoji: p.emoji,
      iconPath: p.iconPath,
      pack: "warlords-migrate",
      slug: p.id,
      kind: "weapon",
      tier: "iron",
      use: p.blurb,
      model: modelOk,
      inventoriable: true,
      creatable: true,
      combat: {
        damage: p.damage,
        ranged: p.ranged,
        ammo: p.ammo,
        magic: p.magic,
        harvestFamily: harvestFromName(p.id),
      },
      tags: [
        "warlords-migrate",
        "codex-weapon",
        "forged",
        p.warlordsFamily.toLowerCase(),
        "grudox-ready",
      ],
    });
  }
}

/** Direct grants for every modelCatalog tool/weapon key not already registered. */
function registerOrphanModels() {
  const defs = [...TOOLS, ...WEAPONS];
  for (const d of defs) {
    const key = d.key;
    if (byId.has(key)) continue;
    const ranged = /bow|crossbow|shotgun|launcher/i.test(key);
    const magic = /staff|wand|sceptre|broom/i.test(key);
    const isWeapon =
      magic ||
      ranged ||
      /sword|axe|mace|spear|dagger|scythe|hammer|lance|saber|scimitar|falchion|flail|maul|knife|shield|pitchfork/i.test(
        key,
      );
    register({
      id: key,
      family: isWeapon ? "weapon" : "tool",
      name: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      emoji: emojiForFamily(isWeapon ? "weapon" : "tool"),
      model: key,
      inventoriable: true,
      creatable: true,
      kind: isWeapon ? "weapon" : "tool",
      combat: {
        damage: damageForTier("iron", ranged ? 14 : magic ? 16 : 12),
        ranged,
        ammo: ranged ? "arrow" : undefined,
        magic,
        harvestFamily: harvestFromName(key),
      },
      tags: ["model-catalog", "orphan-wired"],
    });
  }
}

export function buildContentRegistry(force = false): void {
  if (built && !force) return;
  byId.clear();
  registerPlayableTools();
  registerSmartTables();
  registerTerrainPlaceables();
  registerMaterialsAmmoCosmetics();
  registerRecipes();
  // Explicit Warlords→voxel weapons (meshes + icons + tags) into Codex/Defs
  registerWarlordsMigratedPrefabs();
  registerCodexBlocks();
  registerItemCatalogPromotions();
  registerOrphanModels();
  built = true;
}

export function getContent(id: string): ContentDef | undefined {
  buildContentRegistry();
  return byId.get(id) ?? byId.get(id.replace(/^item:/, ""));
}

export function allContent(): ContentDef[] {
  buildContentRegistry();
  return [...byId.values()];
}

export function inventoriableContent(filter?: {
  family?: ContentFamily | ContentFamily[];
  query?: string;
}): ContentDef[] {
  const fams = filter?.family
    ? Array.isArray(filter.family)
      ? filter.family
      : [filter.family]
    : null;
  const q = filter?.query?.trim().toLowerCase() ?? "";
  return allContent().filter((d) => {
    if (!d.inventoriable) return false;
    if (fams && !fams.includes(d.family)) return false;
    if (!q) return true;
    return (
      d.id.toLowerCase().includes(q) ||
      d.name.toLowerCase().includes(q) ||
      (d.tags ?? []).some((t) => t.toLowerCase().includes(q))
    );
  });
}

/** Create an InventoryItem from a content id (for grants / loot / hotbar). */
export function createInventoryItem(
  id: string,
  count = 1,
): InventoryItem | null {
  const def = getContent(id);
  if (!def || !def.inventoriable) return null;
  const model = def.model ?? resolveModelKey(def.id, def.slug) ?? undefined;
  const iconUrl = def.iconPath
    ? def.iconPath.startsWith("http") || def.iconPath.startsWith("/")
      ? def.iconPath.startsWith("/")
        ? def.iconPath
        : `/assets/${def.iconPath}`
      : `/assets/${def.iconPath}`
    : undefined;
  const item: InventoryItem = {
    id: def.id,
    name: def.name,
    emoji: def.emoji,
    count: Math.max(1, Math.min(count, def.stackSize ?? 64)),
    kind: def.kind,
    tier: def.tier ?? def.equip?.tier,
    model: model ?? undefined,
    iconUrl,
    damage: def.combat?.damage,
    ranged: def.combat?.ranged,
    ammo: def.combat?.ammo,
    magic: def.combat?.magic,
    armorSlot: def.equip?.armorSlot,
    defense: def.equip?.defense,
    cosmeticSlot: def.equip?.cosmeticSlot,
    trap: def.trap,
  };
  return item;
}

/** Alias used by Codex “Create / Grant” UI. */
export const createItem = createInventoryItem;

/** Assign (grant) into an inventory array — pure, returns new array. */
export function assignItemToInventory(
  inv: InventoryItem[],
  id: string,
  count = 1,
): { inventory: InventoryItem[]; item: InventoryItem | null; ok: boolean } {
  const item = createInventoryItem(id, count);
  if (!item) return { inventory: inv, item: null, ok: false };
  // Fold into existing stack by id when stackable
  const stackable = !item.armorSlot && !item.model?.includes("sword") && item.kind !== "tool" && item.kind !== "weapon" && !item.ranged;
  if (stackable || item.kind === "block" || item.kind === "material" || item.kind === "food" || item.kind === "ammo") {
    const idx = inv.findIndex((x) => x.id === item.id && x.count > 0);
    if (idx >= 0) {
      const next = inv.map((x, i) =>
        i === idx ? { ...x, count: x.count + item.count } : x,
      );
      return { inventory: next, item: next[idx]!, ok: true };
    }
  }
  return { inventory: [...inv, item], item, ok: true };
}

/** Script: derive held behavior from ContentDef + inventory fields. */
export function resolveHeldFromContent(
  item: InventoryItem | null | undefined,
): HeldItemState {
  if (!item || item.count < 1 || item.id === "__empty__" || item.id === "")
    return EMPTY_HELD;

  const def = getContent(item.id);
  const modelKey =
    item.model ??
    def?.model ??
    SMART_HELD_MODEL[item.id] ??
    resolveModelKey(item.id, def?.slug) ??
    null;

  const consume = def?.consume ?? SMART_CONSUME[item.id] ?? null;
  const throwSpec = def?.throw ?? SMART_THROW[item.id] ?? null;
  const trap = item.trap ?? def?.trap ?? null;

  let placeType: string | null = null;
  if (def?.block?.placeType) placeType = def.block.placeType;
  else if (item.id.startsWith("cat:")) placeType = item.id;
  else if (PLACEABLE_BLOCK_TYPES[item.id]) placeType = PLACEABLE_BLOCK_TYPES[item.id]!;

  const ranged =
    item.ranged ||
    def?.combat?.ranged ||
    item.id === "crossbow" ||
    item.id === "seeker_gun" ||
    !!item.gun ||
    false;
  const gun =
    !!item.gun ||
    item.id === "seeker_gun" ||
    /seeker|bomb.?gun|missile.?gun/i.test(item.id + item.name);
  const magic = item.magic || def?.combat?.magic || false;
  const damage =
    typeof item.damage === "number"
      ? item.damage
      : typeof def?.combat?.damage === "number"
        ? def.combat.damage
        : null;

  const behavior: HeldBehavior = trap
    ? "trap"
    : throwSpec
      ? "throw"
      : consume
        ? "consume"
        : placeType
          ? "place"
          : magic
            ? "magic"
            : ranged
              ? "ranged"
              : damage != null || modelKey
                ? "melee"
                : "none";

  return {
    modelKey,
    behavior,
    itemId: item.id,
    count: item.count,
    damage,
    ranged: behavior === "ranged",
    gun: gun && behavior === "ranged",
    ammo: item.ammo === "arrow" || def?.combat?.ammo === "arrow" ? "arrow" : "bolt",
    magic,
    trap,
    consume,
    throwSpec,
    placeType,
  };
}

/** Catalog row → content def lookup by pack/slug or id. */
export function contentFromCatalogItem(it: CatalogItem): ContentDef | undefined {
  return getContent(it.id);
}

export function contentStats(): {
  total: number;
  inventoriable: number;
  creatable: number;
  byFamily: Record<string, number>;
  withModel: number;
} {
  const all = allContent();
  const byFamily: Record<string, number> = {};
  let inventoriable = 0;
  let creatable = 0;
  let withModel = 0;
  for (const d of all) {
    byFamily[d.family] = (byFamily[d.family] ?? 0) + 1;
    if (d.inventoriable) inventoriable++;
    if (d.creatable) creatable++;
    if (d.model) withModel++;
  }
  return {
    total: all.length,
    inventoriable,
    creatable,
    byFamily,
    withModel,
  };
}
