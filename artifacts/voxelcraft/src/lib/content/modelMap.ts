/**
 * Maps content / recipe / catalog ids → modelCatalog keys for held rendering.
 * Only keys that exist in @workspace/asset-catalog are used (unit-tested).
 */

/** Recipe / inventory id → 3D model key (when different or iron uses stand-in). */
export const MODEL_BY_ITEM_ID: Record<string, string> = {
  // Pixel tool line (identity map also works; listed for completeness)
  axe_wood: "axe_wood",
  axe_stone: "axe_stone",
  axe_gold: "axe_gold",
  axe_diamond: "axe_diamond",
  // Iron tools/weapons: no dedicated iron GLB yet — use mc_ / stone stand-ins
  axe_iron: "axe_stone",
  pickaxe_wood: "pickaxe_wood",
  pickaxe_stone: "pickaxe_stone",
  pickaxe_gold: "pickaxe_gold",
  pickaxe_diamond: "pickaxe_diamond",
  pickaxe_iron: "pickaxe_stone",
  shovel_wood: "shovel_wood",
  shovel_stone: "shovel_stone",
  shovel_gold: "shovel_gold",
  shovel_diamond: "shovel_diamond",
  shovel_iron: "shovel_stone",
  sword_wood: "sword_wood",
  sword_stone: "sword_stone",
  sword_gold: "sword_gold",
  sword_diamond: "sword_diamond",
  sword_iron: "mc_sword",
  // Crafted weapon families without pixel GLBs
  mace_wood: "mc_mace",
  mace_stone: "mc_mace",
  mace_iron: "mc_mace",
  mace_gold: "mc_mace",
  mace_diamond: "mc_mace",
  spear_wood: "mc_spear",
  spear_stone: "mc_spear",
  spear_iron: "mc_iron_spear",
  spear_gold: "mc_spear",
  spear_diamond: "mc_spear",
  dagger_wood: "ranger_dagger",
  dagger_stone: "ranger_dagger",
  dagger_iron: "ranger_dagger",
  dagger_gold: "ranger_dagger",
  dagger_diamond: "ranger_dagger",
  // Forged / named (identity keys + aliases)
  longbow: "longbow",
  knight_sword: "knight_sword",
  saber: "saber",
  scimitar: "scimitar",
  falchion: "falchion",
  flail: "flail",
  war_maul: "war_maul",
  battle_axe: "battle_axe",
  rondel_dagger: "rondel_dagger",
  runed_staff: "runed_staff",
  wizard_staff: "wizard_staff",
  wizard_wand: "wizard_wand",
  wizard_sword: "wizard_sword",
  // crossbow is procedural in the engine (not in modelCatalog) — leave unset
  // TVS / mc direct grants
  mc_sword: "mc_sword",
  mc_scythe: "mc_scythe",
  mc_spear: "mc_spear",
  mc_iron_spear: "mc_iron_spear",
  mc_mace: "mc_mace",
  knights_axe: "knights_axe",
  knights_bow: "knights_bow",
  knights_hammer: "knights_hammer",
  knights_mace: "knights_mace",
  knights_scimitar: "knights_scimitar",
  knights_spear: "knights_spear",
  knights_lance: "knights_lance",
  knights_shield: "knights_shield",
  ranger_axe: "ranger_axe",
  ranger_bow: "ranger_bow",
  ranger_dagger: "ranger_dagger",
  ranger_sword: "ranger_sword",
  ranger_spear: "ranger_spear",
  ranger_mace: "ranger_mace",
  ranger_hammer: "ranger_hammer",
  ranger_scimitar: "ranger_scimitar",
  ranger_shield: "ranger_shield",
  captain_sword: "captain_sword",
  champion_sword: "champion_sword",
  commander_sword: "commander_sword",
  crusader_sword: "crusader_sword",
  crusader_shield: "crusader_shield",
  cathedral_spear: "cathedral_spear",
  cleric_staff: "cleric_staff",
  palace_sword: "palace_sword",
  royal_sceptre: "royal_sceptre",
  butcher_knife: "butcher_knife",
  farm_scythe: "farm_scythe",
  farm_spade: "farm_spade",
  pitchfork: "pitchfork",
  witch_broom: "witch_broom",
  // Cosmetics / props used as held or wearables
  bomb: "tnt",
  tnt: "tnt",
  apple: "food_apple",
  bread: "food_bread_loaf",
  health_potion: "potion_red",
  mana_potion: "potion_blue",
  pirate_hat: "pirate_hat",
  crown: "crown",
  cape: "cape",
  miner_helmet: "miner_helmet",
  straw_hat: "straw_hat",
  chef_hat: "chef_hat",
  traffic_cone: "traffic_cone",
  santa_hat: "santa_hat",
  cannon: "cannon",
};

/** Catalog slug / free-text keywords → model key for automatic promotion. */
export const MODEL_BY_SLUG_HINT: { match: RegExp; model: string }[] = [
  { match: /sword|scimitar|blade/i, model: "mc_sword" },
  { match: /axe/i, model: "axe_stone" },
  { match: /pick/i, model: "pickaxe_stone" },
  { match: /shovel/i, model: "shovel_stone" },
  { match: /spear|lance/i, model: "mc_spear" },
  { match: /mace|hammer/i, model: "mc_mace" },
  { match: /dagger|knife/i, model: "ranger_dagger" },
  { match: /scythe/i, model: "mc_scythe" },
  { match: /bow/i, model: "ranger_bow" },
  { match: /staff|wand/i, model: "wizard_staff" },
  { match: /shield/i, model: "knights_shield" },
  { match: /dynamite|tnt|bomb|grenade/i, model: "tnt" },
  { match: /potion|flask/i, model: "potion_blue" },
  { match: /apple/i, model: "food_apple" },
  { match: /bread|loaf/i, model: "food_bread_loaf" },
  { match: /crown/i, model: "crown" },
  { match: /hat|helmet/i, model: "miner_helmet" },
  { match: /cape|cloak/i, model: "cape" },
  { match: /cannon/i, model: "cannon" },
  { match: /torch/i, model: "torch" },
  { match: /chest/i, model: "chest" },
];

export function resolveModelKey(itemId: string, slug?: string, explicit?: string | null): string | null {
  if (explicit) return explicit;
  if (MODEL_BY_ITEM_ID[itemId]) return MODEL_BY_ITEM_ID[itemId];
  const bare = itemId.includes("/") ? itemId.split("/").pop()! : itemId.replace(/^cat:/, "");
  if (MODEL_BY_ITEM_ID[bare]) return MODEL_BY_ITEM_ID[bare];
  const hay = `${itemId} ${slug ?? ""} ${bare}`;
  for (const h of MODEL_BY_SLUG_HINT) {
    if (h.match.test(hay)) return h.model;
  }
  return null;
}
