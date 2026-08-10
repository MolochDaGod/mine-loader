export {
  type ModelKind,
  type ModelDef,
  type StructureMeta,
  CHARACTERS,
  PROPS,
  ANIMALS,
  CREATURES,
  TOOLS,
  WEAPONS,
  findModelDef,
} from "./modelCatalog";

export {
  type ScaleBand,
  type PropInteractKind,
  type PropInteractMeta,
  type HandSocketMeta,
  type PropOrgEntry,
  PROP_ORG,
  getPropOrg,
  inferScaleBand,
  inferInteractKind,
  interactPrompt,
  lobbyDeployPropKeys,
  listByCategory,
  listByScaleBand,
} from "./propOrganization";

export {
  type ResourceStage,
  type LpResourceEntry,
  LP_RESOURCE_STAGES,
  lpResourcesByStage,
  lpResourcesByFamily,
  lpIngotKeyForQty,
} from "./lpResourceStages";

export {
  type AssetKind,
  type AssetCategory,
  type AssetSource,
  assetSizeBytes,
  listModelAssetSources,
} from "./distribution";

export {
  type AssetLicense,
  GRUDGE_ASSET_LICENSE,
  ASSET_CATALOG_VERSION,
} from "./license";

export {
  type CreatureRegistryRow,
  buildCreatureRegistry,
  creatureRegistryJson,
} from "./creatureRegistry";
