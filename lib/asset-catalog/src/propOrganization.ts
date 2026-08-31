/**
 * Prop / structure organization SSOT for Mine-Loader.
 * ---------------------------------------------------
 * Catalogs are pure data (no THREE). The voxelcraft engine consults this for:
 *  - SI scale bands (1 unit ≈ 1 m relative to ~1.8–2.4 m humans / 2.4 block heroes)
 *  - E-key interact kinds + prompt labels
 *  - Hand-socket defaults for held tools/weapons (paired with characterEquipment)
 *  - UI filters (lobby prop browser, editor palette groups)
 *
 * Scale rule of thumb (grudge-world-scale + Mine-Loader targetHeight):
 *  | Band       | targetHeight | Examples              |
 *  |------------|--------------|------------------------|
 *  | tool       | 0.3–1.2      | torch, dagger, tools   |
 *  | furniture  | 0.8–2.5      | chest, forge, anvil    |
 *  | vehicle    | 1–4          | raft, boat, cart       |
 *  | tree       | 6–14         | palm, redwood          |
 *  | building   | 6–16         | houses, shops          |
 *  | landmark   | 12–28        | villages, keeps, isles |
 *  | display    | 2–6          | atlas sheets (displayOnly) |
 */

export type ScaleBand =
  | "tool"
  | "furniture"
  | "vehicle"
  | "tree"
  | "building"
  | "landmark"
  | "display"
  | "character";

/** E / RMB interact kinds (extends voxelcraft interact types). */
export type PropInteractKind =
  | "chest"
  | "forge"
  | "workbench"
  | "boat"
  | "raft"
  | "building"
  | "vendor"
  | "cannon"
  | "prop"
  | "harvest";

export interface PropInteractMeta {
  kind: PropInteractKind;
  /** Short HUD prompt: "Press E to …" */
  prompt: string;
  /** Optional shop / personality id for vendor NPCs */
  vendorId?: string;
}

export interface HandSocketMeta {
  /** Attach point name — resolved via BONE_CANDIDATES in characterEquipment */
  attach: "handR" | "head" | "chest";
  /** Local offset metres (right-hand space) */
  offset: [number, number, number];
  /** Euler degrees (pitch, yaw, roll) */
  rotDeg: [number, number, number];
  /** Uniform scale multiplier on top of catalog height fit */
  scale: number;
}

export interface PropOrgEntry {
  /** modelCatalog key */
  key: string;
  scaleBand: ScaleBand;
  /** Category for UI filters */
  category:
    | "station"
    | "structure"
    | "nature"
    | "naval"
    | "decor"
    | "weapon_held"
    | "cosmetic"
    | "kit"
    | "landmark";
  interact?: PropInteractMeta;
  handSocket?: HandSocketMeta;
  /** Tags for search / deployment assist */
  tags?: string[];
}

const HAND_TOOL: HandSocketMeta = {
  attach: "handR",
  offset: [0, -0.14, 0.03],
  rotDeg: [0, 0, 0],
  scale: 0.55,
};

const HAND_WEAPON: HandSocketMeta = {
  attach: "handR",
  offset: [0, -0.16, 0.03],
  rotDeg: [0, 0, 0],
  scale: 0.5,
};

/** Organized subset — engine falls back to heuristics for unknown keys. */
export const PROP_ORG: Record<string, PropOrgEntry> = {
  // —— Craft stations (E open) ——
  forge: {
    key: "forge",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "forge", prompt: "use forge" },
    tags: ["craft", "e-interact", "station"],
  },
  anvil: {
    key: "anvil",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "workbench", prompt: "use anvil" },
    tags: ["craft", "e-interact"],
  },
  workbench: {
    key: "workbench",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "workbench", prompt: "use workbench" },
    tags: ["craft", "e-interact", "jobs"],
  },
  workbench_advanced: {
    key: "workbench_advanced",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "workbench", prompt: "use workbench" },
    tags: ["craft", "e-interact", "jobs"],
  },
  grindstone: {
    key: "grindstone",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "workbench", prompt: "use grindstone" },
    tags: ["craft", "e-interact"],
  },
  chest: {
    key: "chest",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "chest", prompt: "open chest" },
    tags: ["storage", "e-interact"],
  },
  campfire: {
    key: "campfire",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "prop", prompt: "rest at campfire" },
    tags: ["rest", "e-interact"],
  },
  torch: {
    key: "torch",
    scaleBand: "tool",
    category: "decor",
    handSocket: { ...HAND_TOOL, scale: 0.7 },
    tags: ["light", "held"],
  },
  weapon_rack: {
    key: "weapon_rack",
    scaleBand: "furniture",
    category: "station",
    interact: { kind: "prop", prompt: "browse weapons" },
    tags: ["gear", "e-interact", "lobby"],
  },

  // —— Naval ——
  rowboat: {
    key: "rowboat",
    scaleBand: "vehicle",
    category: "naval",
    interact: { kind: "boat", prompt: "board boat" },
    tags: ["boat", "e-interact"],
  },
  dock_boat: {
    key: "dock_boat",
    scaleBand: "vehicle",
    category: "naval",
    interact: { kind: "boat", prompt: "board boat" },
    tags: ["boat", "e-interact"],
  },
  home_raft: {
    key: "home_raft",
    scaleBand: "vehicle",
    category: "naval",
    interact: { kind: "raft", prompt: "board raft" },
    tags: ["raft", "e-interact"],
  },
  upgraded_raft: {
    key: "upgraded_raft",
    scaleBand: "vehicle",
    category: "naval",
    interact: { kind: "raft", prompt: "board raft" },
    tags: ["raft", "e-interact"],
  },
  cannon: {
    key: "cannon",
    scaleBand: "furniture",
    category: "naval",
    interact: { kind: "cannon", prompt: "fire cannon" },
    tags: ["combat", "e-interact"],
  },

  // —— Structures / landmarks ——
  survival_house: {
    key: "survival_house",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "building", prompt: "enter house" },
    tags: ["home", "e-interact"],
  },
  taiga_house: {
    key: "taiga_house",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "building", prompt: "enter taiga house" },
    tags: ["home", "taiga", "e-interact"],
  },
  wood_shop: {
    key: "wood_shop",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "vendor", prompt: "browse wood shop", vendorId: "trader" },
    tags: ["shop", "vendor", "e-interact"],
  },
  forest_villa: {
    key: "forest_villa",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "building", prompt: "enter villa" },
    tags: ["home", "e-interact"],
  },
  houses: {
    key: "houses",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "building", prompt: "enter house" },
    tags: ["home", "e-interact"],
  },
  /** Full village GLB — primary lobby landmark (SI-scaled via footprint + height). */
  water_taiga_village: {
    key: "water_taiga_village",
    scaleBand: "landmark",
    category: "landmark",
    interact: { kind: "building", prompt: "enter village plaza" },
    tags: ["lobby", "taiga", "default-map", "navmesh", "e-interact", "deploy-test"],
  },
  shallowstead_pirate_tavern: {
    key: "shallowstead_pirate_tavern",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "vendor", prompt: "talk to barkeep", vendorId: "barkeep" },
    tags: ["vendor", "tavern", "e-interact"],
  },
  taberna_inn: {
    key: "taberna_inn",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "vendor", prompt: "enter inn", vendorId: "barkeep" },
    tags: ["vendor", "tavern", "inn", "e-interact", "neutral"],
  },
  village_inn: {
    key: "village_inn",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "vendor", prompt: "talk to barkeep", vendorId: "barkeep" },
    tags: ["vendor", "tavern", "e-interact"],
  },
  viking_fisherman_house: {
    key: "viking_fisherman_house",
    scaleBand: "building",
    category: "structure",
    interact: { kind: "building", prompt: "enter fisherman house" },
    tags: ["pathfind", "dock", "e-interact"],
  },

  // —— Nature ——
  palm: {
    key: "palm",
    scaleBand: "tree",
    category: "nature",
    tags: ["tree", "harvest"],
  },
  redwood_tree: {
    key: "redwood_tree",
    scaleBand: "tree",
    category: "nature",
    tags: ["tree", "harvest"],
  },

  // —— Held weapons (hand sockets) ——
  knight_sword: {
    key: "knight_sword",
    scaleBand: "tool",
    category: "weapon_held",
    handSocket: HAND_WEAPON,
    tags: ["weapon", "handR"],
  },
  greatsword: {
    key: "greatsword",
    scaleBand: "tool",
    category: "weapon_held",
    handSocket: { ...HAND_WEAPON, offset: [0, -0.2, 0.02], scale: 0.42 },
    tags: ["weapon", "handR", "2h"],
  },
  mc_sword: {
    key: "mc_sword",
    scaleBand: "tool",
    category: "weapon_held",
    handSocket: { attach: "handR", offset: [0, -0.12, 0.04], rotDeg: [90, 0, 0], scale: 0.55 },
    tags: ["weapon", "handR"],
  },
};

/** Look up organization entry (undefined → engine heuristic). */
export function getPropOrg(key: string): PropOrgEntry | undefined {
  return PROP_ORG[key];
}

/** Infer scale band from catalog targetHeight when no entry exists. */
export function inferScaleBand(targetHeight: number, displayOnly?: boolean): ScaleBand {
  if (displayOnly) return "display";
  if (targetHeight <= 1.3) return "tool";
  if (targetHeight <= 3) return "furniture";
  if (targetHeight <= 5) return "vehicle";
  if (targetHeight <= 12) return "tree";
  if (targetHeight <= 18) return "building";
  return "landmark";
}

/** Infer E-interact kind from model key (used when PROP_ORG misses). */
export function inferInteractKind(model: string): PropInteractKind {
  const org = PROP_ORG[model];
  if (org?.interact) return org.interact.kind;
  if (model === "chest" || model.includes("chest")) return "chest";
  if (
    model === "forge" ||
    model === "anvil" ||
    model === "blast_furnace" ||
    model === "workbench" ||
    model === "workbench_advanced" ||
    model === "grindstone"
  )
    return "workbench";
  if (model.includes("raft")) return "raft";
  if (model === "boat" || model === "dock_boat" || model === "rowboat") return "boat";
  if (model === "cannon") return "cannon";
  if (model.includes("shop") || model.includes("market") || model.includes("tavern"))
    return "vendor";
  if (
    model.includes("house") ||
    model.includes("village") ||
    model.includes("tower") ||
    model.includes("building") ||
    model.includes("barn") ||
    model.includes("villa")
  )
    return "building";
  return "prop";
}

/** HUD prompt fragment after "Press E to ". */
export function interactPrompt(model: string): string {
  const org = PROP_ORG[model];
  if (org?.interact?.prompt) return org.interact.prompt;
  const kind = inferInteractKind(model);
  switch (kind) {
    case "chest":
      return "open chest";
    case "forge":
      return "use forge";
    case "workbench":
      return "use station";
    case "boat":
      return "board boat";
    case "raft":
      return "board raft";
    case "vendor":
      return "talk to vendor";
    case "cannon":
      return "fire cannon";
    case "building":
      return "enter building";
    default:
      return "inspect";
  }
}

/** Keys tagged for lobby / deploy-test maps. */
export function lobbyDeployPropKeys(): string[] {
  return Object.values(PROP_ORG)
    .filter((e) => e.tags?.includes("lobby") || e.tags?.includes("deploy-test"))
    .map((e) => e.key);
}

export function listByCategory(category: PropOrgEntry["category"]): PropOrgEntry[] {
  return Object.values(PROP_ORG).filter((e) => e.category === category);
}

export function listByScaleBand(band: ScaleBand): PropOrgEntry[] {
  return Object.values(PROP_ORG).filter((e) => e.scaleBand === band);
}
