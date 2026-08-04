/**
 * Warlords → Voxel prefab migration SSOT (Mine-Loader / GRUDOX).
 *
 * Migrates **non-class** arsenal weapons into voxel games:
 *   - Attached 3D assets (`model` → @workspace/asset-catalog WEAPONS / tools)
 *   - Icons from asset imagery (pack PNG or rpg_weapons palette thumb path)
 *   - Combat stats (merge into ARSENAL_SPEC / equip damage)
 *   - Crafting (recipe templates for voxelcraft forge book)
 *   - Drops (loot table entries for dungeon / foe chests)
 *
 * HARD LOCK — never include Warlords class kits:
 *   WAND · GRIMOIRE · RANGER_LOG · BATTLE_DUAL
 * Those stay on client.grudge-studio.com /arsenal (Warlords era only).
 */

/** Explicit ban list — mirrored from GrudgeBuilder weaponPrefabCatalog. */
export const WARLORDS_CLASS_WEAPON_TYPES = [
  "WAND",
  "GRIMOIRE",
  "RANGER_LOG",
  "BATTLE_DUAL",
] as const;

export type WarlordsClassWeaponType = (typeof WARLORDS_CLASS_WEAPON_TYPES)[number];

export function isWarlordsClassWeaponType(t: string | null | undefined): boolean {
  if (!t) return false;
  return (WARLORDS_CLASS_WEAPON_TYPES as readonly string[]).includes(t.toUpperCase());
}

export interface VoxelMigratedPrefab {
  /** Inventory / recipe / content id */
  id: string;
  name: string;
  /** Warlords weapon type family (never a class-only type) */
  warlordsFamily:
    | "SWORD"
    | "AXE"
    | "DAGGER"
    | "MACE"
    | "HAMMER"
    | "BOW"
    | "STAFF"
    | "SPEAR"
    | "SHIELD"
    | "GREATSWORD";
  /** asset-catalog / modelLibrary key (held mesh) */
  model: string;
  /** Relative icon under public/assets (image of asset or pack art) */
  iconPath: string;
  emoji: string;
  damage: number;
  ranged?: boolean;
  ammo?: "arrow" | "bolt";
  magic?: boolean;
  /** Forge craft costs (material id → count) */
  craft: { mat: string; count: number }[];
  blurb: string;
  /** 0–1 dungeon chest weight when rolling rare loot */
  dropWeight: number;
}

/**
 * Production migration set — MagicaVoxel rpg_weapons + forged book.
 * All have real OBJ/GLB attach paths. No class kits.
 */
export const VOXEL_MIGRATED_PREFABS: VoxelMigratedPrefab[] = [
  {
    id: "knight_sword",
    name: "Knight's Longsword",
    warlordsFamily: "SWORD",
    model: "knight_sword",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "🗡️",
    damage: 26,
    craft: [
      { mat: "iron_ingot", count: 4 },
      { mat: "stick", count: 1 },
      { mat: "leather", count: 1 },
    ],
    blurb: "Knightly steel · clean cleave · attached rpg_weapons mesh",
    dropWeight: 0.35,
  },
  {
    id: "saber",
    name: "Gilded Saber",
    warlordsFamily: "SWORD",
    model: "saber",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "⚔️",
    damage: 24,
    craft: [
      { mat: "gold_ingot", count: 4 },
      { mat: "stick", count: 1 },
    ],
    blurb: "Swift curved blade",
    dropWeight: 0.28,
  },
  {
    id: "scimitar",
    name: "Desert Scimitar",
    warlordsFamily: "SWORD",
    model: "scimitar",
    iconPath: "item-icons/fantasy-rare/stoneblade-sword.png",
    emoji: "🗡️",
    damage: 25,
    craft: [
      { mat: "iron_ingot", count: 3 },
      { mat: "gold_ingot", count: 1 },
      { mat: "stick", count: 1 },
    ],
    blurb: "Wide arcing slashes",
    dropWeight: 0.28,
  },
  {
    id: "falchion",
    name: "Heavy Falchion",
    warlordsFamily: "SWORD",
    model: "falchion",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "🗡️",
    damage: 29,
    craft: [
      { mat: "iron_ingot", count: 5 },
      { mat: "stick", count: 1 },
    ],
    blurb: "Brutal chopping edge",
    dropWeight: 0.22,
  },
  {
    id: "battle_axe",
    name: "Twin-Bit Axe",
    warlordsFamily: "AXE",
    model: "battle_axe",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "🪓",
    damage: 28,
    craft: [
      { mat: "iron_ingot", count: 4 },
      { mat: "stick", count: 2 },
    ],
    blurb: "Double-headed cleaver",
    dropWeight: 0.3,
  },
  {
    id: "flail",
    name: "Spiked Flail",
    warlordsFamily: "MACE",
    model: "flail",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "🔨",
    damage: 30,
    craft: [
      { mat: "iron_ingot", count: 4 },
      { mat: "string", count: 2 },
      { mat: "stick", count: 1 },
    ],
    blurb: "Chained crushing head",
    dropWeight: 0.2,
  },
  {
    id: "war_maul",
    name: "War Maul",
    warlordsFamily: "HAMMER",
    model: "war_maul",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "🔨",
    damage: 34,
    craft: [
      { mat: "iron_ingot", count: 6 },
      { mat: "stick", count: 2 },
    ],
    blurb: "Bone-shattering blunt force",
    dropWeight: 0.18,
  },
  {
    id: "rondel_dagger",
    name: "Rondel Dagger",
    warlordsFamily: "DAGGER",
    model: "rondel_dagger",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "🔪",
    damage: 16,
    craft: [
      { mat: "iron_ingot", count: 2 },
      { mat: "stick", count: 1 },
    ],
    blurb: "Fast armor-piercing jabs",
    dropWeight: 0.32,
  },
  {
    id: "longbow",
    name: "Hunter's Longbow",
    warlordsFamily: "BOW",
    model: "longbow",
    iconPath: "item-icons/projectiles-fx/arrow.png",
    emoji: "🏹",
    damage: 18,
    ranged: true,
    ammo: "arrow",
    craft: [
      { mat: "stick", count: 3 },
      { mat: "string", count: 3 },
      { mat: "feather", count: 2 },
    ],
    blurb: "Ranged · fires arcing arrows",
    dropWeight: 0.25,
  },
  {
    id: "runed_staff",
    name: "Runed Staff",
    warlordsFamily: "STAFF",
    model: "runed_staff",
    iconPath: "item-icons/fantasy-common/sword.png",
    emoji: "🪄",
    damage: 22,
    magic: true,
    craft: [
      { mat: "stick", count: 2 },
      { mat: "gold_ingot", count: 2 },
      { mat: "diamond", count: 1 },
    ],
    blurb: "Arcane melee · spell bar (generic staff — NOT Warlords WAND class kit)",
    dropWeight: 0.15,
  },
];

/** Guard: migration list must never contain class kits. */
export function assertNoClassKitsInMigration(
  list: VoxelMigratedPrefab[] = VOXEL_MIGRATED_PREFABS,
): void {
  for (const p of list) {
    if (isWarlordsClassWeaponType(p.warlordsFamily)) {
      throw new Error(
        `[warlordsVoxelMigration] Class kit ${p.warlordsFamily} on ${p.id} is forbidden on voxel`,
      );
    }
    if (
      /grimoire|ranger.?log|battle.?dual|class.?wand/i.test(p.id) ||
      /grimoire|ranger.?log|battle.?dual/i.test(p.name)
    ) {
      throw new Error(
        `[warlordsVoxelMigration] Forbidden class-kit name/id: ${p.id}`,
      );
    }
  }
}

assertNoClassKitsInMigration();

/** Public asset URL helper (voxelcraft BASE_URL assets root). */
export function voxelPrefabIconUrl(p: VoxelMigratedPrefab, assetBase = "/assets/"): string {
  const base = assetBase.endsWith("/") ? assetBase : `${assetBase}/`;
  return `${base}${p.iconPath.replace(/^\//, "")}`;
}

/** Loot defs for dungeon chests (real equippable forged weapons). */
export function voxelMigratedDropDefs(): {
  id: string;
  name: string;
  emoji: string;
  min: number;
  max: number;
  model: string;
  dropWeight: number;
}[] {
  return VOXEL_MIGRATED_PREFABS.map((p) => ({
    id: p.id,
    name: p.name,
    emoji: p.emoji,
    min: 1,
    max: 1,
    model: p.model,
    dropWeight: p.dropWeight,
  }));
}
