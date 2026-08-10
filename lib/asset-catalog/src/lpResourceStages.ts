/**
 * Free Low Poly Resources Pack — craft stage map (static props).
 * SSOT models: modelCatalog PROPS keys lp_* under assets/resources/lp/
 * Docs: docs/LP_RESOURCES_STAGES.md
 *
 * Not tools, not avatar animations.
 */

export type ResourceStage = 0 | 1 | 2;

export type LpResourceEntry = {
  key: string;
  stage: ResourceStage;
  /** metal / fuel family */
  family: "coal" | "copper" | "iron" | "gold";
  /** visual stack for ingots 1–3 */
  stackArt?: 1 | 2 | 3;
};

/** Ordered craft pipeline: fuel/raw → ore → ingot. */
export const LP_RESOURCE_STAGES: LpResourceEntry[] = [
  // Stage 0 — fuel / raw coal lumps
  { key: "lp_coal_1", stage: 0, family: "coal" },
  { key: "lp_coal_2", stage: 0, family: "coal" },
  // Stage 1 — ores
  { key: "lp_ore_coal_1", stage: 1, family: "coal" },
  { key: "lp_ore_coal_2", stage: 1, family: "coal" },
  { key: "lp_ore_copper_1", stage: 1, family: "copper" },
  { key: "lp_ore_copper_2", stage: 1, family: "copper" },
  { key: "lp_ore_iron_1", stage: 1, family: "iron" },
  { key: "lp_ore_iron_2", stage: 1, family: "iron" },
  { key: "lp_ore_gold_1", stage: 1, family: "gold" },
  { key: "lp_ore_gold_2", stage: 1, family: "gold" },
  // Stage 2 — ingots (smelted)
  { key: "lp_ingot_copper_1", stage: 2, family: "copper", stackArt: 1 },
  { key: "lp_ingot_copper_2", stage: 2, family: "copper", stackArt: 2 },
  { key: "lp_ingot_copper_3", stage: 2, family: "copper", stackArt: 3 },
  { key: "lp_ingot_iron_1", stage: 2, family: "iron", stackArt: 1 },
  { key: "lp_ingot_iron_2", stage: 2, family: "iron", stackArt: 2 },
  { key: "lp_ingot_iron_3", stage: 2, family: "iron", stackArt: 3 },
  { key: "lp_ingot_gold_1", stage: 2, family: "gold", stackArt: 1 },
  { key: "lp_ingot_gold_2", stage: 2, family: "gold", stackArt: 2 },
  { key: "lp_ingot_gold_3", stage: 2, family: "gold", stackArt: 3 },
];

export function lpResourcesByStage(stage: ResourceStage): LpResourceEntry[] {
  return LP_RESOURCE_STAGES.filter((e) => e.stage === stage);
}

export function lpResourcesByFamily(
  family: LpResourceEntry["family"],
): LpResourceEntry[] {
  return LP_RESOURCE_STAGES.filter((e) => e.family === family);
}

/** Prefer stack art for qty when placing ingot world props. */
export function lpIngotKeyForQty(
  family: "copper" | "iron" | "gold",
  qty: number,
): string {
  const art = qty <= 1 ? 1 : qty === 2 ? 2 : 3;
  return `lp_ingot_${family}_${art}`;
}
