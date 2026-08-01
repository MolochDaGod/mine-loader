import { ASSET_MANIFEST } from "../../assets/manifest";
import {
  TVS_MODELS,
  TVS_SCENERY,
  type TvsModelName,
  type TvsSceneryName,
} from "../../assets/manifest-tvs";
import { assetUrl, type AssetEntry } from "../../assets/types";

// ---------------------------------------------------------------------------
// Model catalog — semantic names for the GLB models the engine renders.
// ---------------------------------------------------------------------------
// The asset manifest is large and keyed by long auto-generated ids. This module
// gives the engine a small, stable vocabulary (the invaderling family + a few
// cube-world wildlife models) and resolves those ids to runtime URLs. Entities
// reference these by name, so swapping a model is a one-line change here.
// ---------------------------------------------------------------------------

const BY_ID = new Map<string, AssetEntry>(ASSET_MANIFEST.map((e) => [e.id, e]));

/** Resolve a manifest id to its runtime URL (or null if missing). */
export function modelUrl(id: string): string | null {
  const entry = BY_ID.get(id);
  return entry ? assetUrl(entry) : null;
}

/** Strict variant of {@link modelUrl}: throws (naming the id) if the manifest
 *  has no such entry, so a typo/renamed/unbaked asset fails LOUDLY at the call
 *  site instead of silently degrading to a fallback box. */
export function requireModelUrl(id: string): string {
  const url = modelUrl(id);
  if (!url) {
    throw new Error(`modelCatalog: no manifest entry for asset id "${id}".`);
  }
  return url;
}

/** Stable semantic model ids (manifest ids). Invaderlings are the default foe. */
export const MODELS = {
  // The invaderling family — default mobs/enemies, RTS units, bosses.
  invaderlingSoldier: "creature-misc-invaderling-soldier-1780812780500",
  invaderlingBrute: "creature-misc-invaderling-brute",
  invaderlingArchers: "creature-misc-invaderling-archers",
  invaderlingRider: "creature-misc-invaderling-rider-1780812780499",
  invaderlingCommander: "creature-misc-invaderling-commander-1780812780498",
  invaderlingReactor: "creature-misc-invaderling-reactor-1780812780499",
  lavaCube: "creature-misc-lava-cube-1780812780502",
  orc: "creature-misc-minecraft-orc",
  pirateMob: "creature-mobs-pirate-captain",
  // Cube-world wildlife / characters.
  pig: "creature-cube-world-pig",
  chick: "creature-cube-world-chick",
  chicken: "creature-cube-world-chicken",
  // Sea animals — swimming creatures (MagicaVoxel pack).
  bluefish: "creature-sea-bluefish-0",
  clownfish: "creature-sea-clownfish",
  hammershark: "creature-sea-hammershark",
  jellyfish: "creature-sea-jellyfish",
  orca: "creature-sea-orca",
  ray: "creature-sea-ray-0",
  shark: "creature-sea-shark",
  squid: "creature-sea-squid",
  whale: "creature-sea-whale",
  // Node-animated dino enemy (Bouldersaurus) + its stat/color variants.
  dinoBouldersaurus: "creature-dino-bouldersaurus",
  characterMale: "character-cube-world-character-male-1",
  // The baked Mixamo "box" rig used for the animated player (gun/pistol clips).
  playerBox: "character-voxelforge-player-box",
  // The baked Meshy "King of Pirates" rig — selectable player character.
  playerPirate: "character-voxelforge-player-pirate",
  // Winged flock creature (paired wings spanning ±x → flapWings shader animates).
  skywing: "creature-wings-robo-wings",
  // The 4 "Warcraft heads" voxel characters (split + re-rigged via
  // artifacts/voxel-studio/scripts/bake-war.ts; idle/walk/attack clips).
  war1: "creature-war-war1",
  war2: "creature-war-war2",
  war3: "creature-war-war3",
  war4: "creature-war-war4",
} as const;

export type ModelName = keyof typeof MODELS;

/**
 * Static scenery props (low-poly GLB trees scattered into the world). Kept
 * SEPARATE from `MODELS` on purpose: scenery is loaded as plain cloned meshes
 * via `AssetManager.loadModel`, so it must NOT enter the entity preload /
 * merged-geometry layer (`requiredModelUrls`) that drives instanced creatures.
 */
const SCENERY: Record<string, string> = {
  oakA: "prop-lowpoly-trees-tree-oak-a",
  oakB: "prop-lowpoly-trees-tree-oak-b",
  pineA: "prop-lowpoly-trees-tree-pine-a",
  pineB: "prop-lowpoly-trees-tree-pine-b",
  bush: "prop-lowpoly-trees-tree-bush",
  dead: "prop-lowpoly-trees-tree-dead",
  // Blacksmith forge/workbench props.
  anvil: "prop-blacksmith-anvil",
  barrelWater: "prop-blacksmith-barrel-water",
  bellow: "prop-blacksmith-bellow",
  blacksmithStand: "prop-blacksmith-blacksmith-stand",
  crate: "prop-blacksmith-crate",
  forge01: "prop-blacksmith-forge-01",
  forge02: "prop-blacksmith-forge-02",
  furRack: "prop-blacksmith-fur-rack",
  grindstone: "prop-blacksmith-grindstone",
  meatRack: "prop-blacksmith-meat-rack",
  shelvingUnit: "prop-blacksmith-shelving-unit",
  stump: "prop-blacksmith-stump",
  weaponRack: "prop-blacksmith-weapon-rack",
  weaponRack02: "prop-blacksmith-weapon-rack-02",
  workbench: "prop-blacksmith-workbench",
  // Voxel RPG weapons (displayed on the smithy racks).
  weapon00: "weapon-voxel-rpg-weapon-00",
  weapon01: "weapon-voxel-rpg-weapon-01",
  weapon02: "weapon-voxel-rpg-weapon-02",
  weapon03: "weapon-voxel-rpg-weapon-03",
  weapon04: "weapon-voxel-rpg-weapon-04",
  weapon05: "weapon-voxel-rpg-weapon-05",
  weapon06: "weapon-voxel-rpg-weapon-06",
  weapon07: "weapon-voxel-rpg-weapon-07",
  weapon08: "weapon-voxel-rpg-weapon-08",
  weapon09: "weapon-voxel-rpg-weapon-09",
  weapon10: "weapon-voxel-rpg-weapon-10",
  weapon11: "weapon-voxel-rpg-weapon-11",
  weapon12: "weapon-voxel-rpg-weapon-12",
  weapon13: "weapon-voxel-rpg-weapon-13",
  weapon14: "weapon-voxel-rpg-weapon-14",
  weapon15: "weapon-voxel-rpg-weapon-15",
  weapon16: "weapon-voxel-rpg-weapon-16",
  weapon17: "weapon-voxel-rpg-weapon-17",
  weapon18: "weapon-voxel-rpg-weapon-18",
  weapon19: "weapon-voxel-rpg-weapon-19",
  weapon20: "weapon-voxel-rpg-weapon-20",
  weapon21: "weapon-voxel-rpg-weapon-21",
  weapon22: "weapon-voxel-rpg-weapon-22",
  weapon23: "weapon-voxel-rpg-weapon-23",
  weapon24: "weapon-voxel-rpg-weapon-24",
  weapon25: "weapon-voxel-rpg-weapon-25",
  weapon26: "weapon-voxel-rpg-weapon-26",
  weapon27: "weapon-voxel-rpg-weapon-27",
  // New-pack hazard / landmark props (loaded as plain scenery meshes). The old
  // meteor/bear-trap scenery props were retired — meteorite crash sites are now
  // stamped as real editable voxels by StarterRealm, and saved worlds carrying
  // stale "meteor"/"bearTrap" anchors simply skip them (sceneryUrl → null).
  steamTrain: "prop-mobs-steampunk-train",
  // Wooden dock pieces (harbor scenery on the beach; split from the docks pack).
  dockLarge: "prop-docks-dock-large",
  dockPier: "prop-docks-dock-pier",
  dockPlatform: "prop-docks-dock-platform",
  // The faction-flag landmark and apothecary beaker clusters were retired like
  // meteor/bearTrap above: their GLBs carry black-painted materials that render
  // as solid-black blobs in the envmap-less scene. Stale saved anchors skip.
  // --- TVS town dressing (StarterRealm `TvsTownKind`) -----------------------
  // The rebuilt starter town is dressed with "The Voxel Series" props: the
  // fountain plaza, market row, farmstead, watchtowers and the north gate.
  tvsFountain: TVS_SCENERY.palaceFountain,
  tvsLamppost: TVS_SCENERY.villageLamppost,
  tvsTripleLamppost: TVS_SCENERY.villageTripleLamppost,
  tvsStall: TVS_SCENERY.villageStall,
  tvsMarketBox: TVS_SCENERY.villageMarketBox,
  tvsCrate: TVS_SCENERY.villageCrate,
  tvsBarrel: TVS_SCENERY.villageBarrel,
  tvsKeg: TVS_SCENERY.villageKeg,
  tvsStatue: TVS_SCENERY.knightsStatue,
  tvsVillageTree: TVS_SCENERY.villageTree,
  tvsVillageBush: TVS_SCENERY.villageBush,
  tvsBarn: TVS_SCENERY.farmBarn,
  tvsWindmill: TVS_SCENERY.farmWindmill,
  tvsHayBale: TVS_SCENERY.farmHayBale,
  tvsFence: TVS_SCENERY.farmFence,
  tvsWaterTrough: TVS_SCENERY.farmWaterTrough,
  tvsWheat: TVS_SCENERY.farmWheat,
  tvsPumpkin: TVS_SCENERY.farmPumpkin,
  tvsPotato: TVS_SCENERY.farmPotato,
  tvsRangersTower: TVS_SCENERY.rangersTower,
  tvsRangersTent: TVS_SCENERY.rangersTent,
  tvsCampfire: TVS_SCENERY.rangersCampfireFrame1,
  tvsKnightsGate: TVS_SCENERY.knightsGate,
  tvsKnightsWall: TVS_SCENERY.knightsWall,
  tvsWizardsTower: TVS_SCENERY.wizardsTower,
  tvsSwordInStone: TVS_SCENERY.wizardsSwordInStone,
  tvsCarriage: TVS_SCENERY.palaceCarriage,
  // --- Castle Ward (StarterRealm `buildCastleWard`) -------------------------
  // The fortified ward north of the rail loop: keep, gatehouse walls/towers,
  // banners + courtyard furniture, the cathedral graveyard wing and the
  // wizards' stone circle.
  tvsKnightsKeep: TVS_SCENERY.knightsKeep,
  tvsKnightsTower: TVS_SCENERY.knightsTowerWithDoor,
  tvsKnightsBanner: TVS_SCENERY.knightsBanner,
  tvsKnightsTable: TVS_SCENERY.knightsTable,
  tvsKnightsChair: TVS_SCENERY.knightsChair,
  tvsKnightsChest: TVS_SCENERY.knightsChest,
  tvsKnightsTree: TVS_SCENERY.knightsTree,
  tvsCathedral: TVS_SCENERY.cathedralCathedral,
  tvsCathedralStatue: TVS_SCENERY.cathedralStatue,
  tvsCathedralTree: TVS_SCENERY.cathedralTree,
  tvsCathedralBush: TVS_SCENERY.cathedralBush,
  tvsGrave: TVS_SCENERY.cathedralGrave,
  tvsCrossGrave: TVS_SCENERY.cathedralCrossGrave,
  tvsWizardsStone: TVS_SCENERY.wizardsStone,
  // --- Frontier wave props (baked by scripts/src/bake-frontier.mjs) ---------
  // Lazy plain-mesh scenery: the Yucatan totem landmark, market stall, wagon
  // shell, furniture buildables and the animated Jeff mascot (scenery path
  // renders his rest pose; the wagon's live/towable version is engine-driven).
  frontierTohilTotem: "prop-frontier-tohil-totem",
  frontierStall: "prop-frontier-stall",
  frontierWagon: "prop-frontier-wagon",
  frontierChair: "prop-frontier-chair",
  frontierStoneLantern: "prop-frontier-stone-lantern",
  frontierBedFrame: "prop-frontier-bed-frame",
  frontierJeff: "prop-frontier-jeff",
  frontierMedicalKit: "prop-frontier-medical-kit",
};

/** Resolve a scenery kind (see StarterRealm `SceneryKind`) to its prop URL. */
export function sceneryUrl(kind: string): string | null {
  const id = SCENERY[kind];
  return id ? modelUrl(id) : null;
}

// ---------------------------------------------------------------------------
// "The Voxel Series" (TVS) packs — 201 baked GLBs (rigged characters/animals +
// static env/props), generated into src/assets/manifest-tvs.ts. All of it is
// resolved LAZILY (loaded on first use, like EQUIP_MODELS) — it must NOT join
// the eager `requiredModelUrls()` preload set. See src/assets/TVS_CATALOG.md.
// ---------------------------------------------------------------------------

/** Resolve a TVS rigged character/animal name to its runtime URL (or null). */
export function tvsModelUrl(name: TvsModelName): string | null {
  return modelUrl(TVS_MODELS[name]);
}

/** Strict variant of {@link tvsModelUrl}: throws if the id is unbaked/missing. */
export function requireTvsModelUrl(name: TvsModelName): string {
  return requireModelUrl(TVS_MODELS[name]);
}

/** Resolve a TVS static environment/prop name to its runtime URL (or null). */
export function tvsSceneryUrl(name: TvsSceneryName): string | null {
  return modelUrl(TVS_SCENERY[name]);
}

/** Resolve a semantic model name to its runtime URL (or null if missing). */
export function namedModelUrl(name: ModelName): string | null {
  return modelUrl(MODELS[name]);
}

/** Strict variant of {@link namedModelUrl}: throws if the named model can't be
 *  resolved (the name is compile-time safe, so this only fires when the manifest
 *  id behind it is missing/unbaked). */
export function requireNamedModelUrl(name: ModelName): string {
  return requireModelUrl(MODELS[name]);
}

/** Strict variant of {@link equipModelUrl}: throws if the equip model's manifest
 *  id is missing. */
export function requireEquipModelUrl(name: EquipModelName): string {
  return requireModelUrl(EQUIP_MODELS[name]);
}

/**
 * Equippable weapon + armour models. Kept SEPARATE from `MODELS` on purpose:
 * these are loaded LAZILY the first time the player equips one (the 26MB Paladin
 * armour + the arsenal must NOT join the eager up-front preload in
 * `requiredModelUrls`). Resolved to URLs the same way.
 */
export const EQUIP_MODELS = {
  wings: "character-misc-wings",
  assaultRifle: "weapon-voxel-arsenal-assault-rifle",
  ax: "weapon-voxel-arsenal-ax",
  club: "weapon-voxel-arsenal-club",
  dagger: "weapon-voxel-arsenal-dagger",
  greatsword: "weapon-voxel-arsenal-greatsword",
  mace: "weapon-voxel-arsenal-mace",
  pistol: "weapon-voxel-arsenal-pistol",
  revolver: "weapon-voxel-arsenal-revolver",
  shield: "weapon-voxel-arsenal-shield",
  shotgun: "weapon-voxel-arsenal-shotgun",
  sawedOff: "weapon-voxel-arsenal-sawed-off",
  sniperRifle: "weapon-voxel-arsenal-sniper-rifle",
  spear: "weapon-voxel-arsenal-spear",
  paladinArmor: "character-voxelforge-paladin-armor",
  // Voxel RPG pack — the smithy display weapons, equippable. Same GLBs as the
  // SCENERY weaponNN rows; these keys resolve lazily on first equip.
  rpgTorch: "weapon-voxel-rpg-weapon-01",
  rpgGemStaff: "weapon-voxel-rpg-weapon-09",
  rpgStaff: "weapon-voxel-rpg-weapon-10",
  rpgCrook: "weapon-voxel-rpg-weapon-11",
  rpgBaton: "weapon-voxel-rpg-weapon-12",
  rpgBow: "weapon-voxel-rpg-weapon-13",
  rpgMallet: "weapon-voxel-rpg-weapon-14",
  rpgMorningstar: "weapon-voxel-rpg-weapon-15",
  rpgWarhammer: "weapon-voxel-rpg-weapon-16",
  rpgCleaver: "weapon-voxel-rpg-weapon-17",
  rpgShortsword: "weapon-voxel-rpg-weapon-18",
  rpgBroadaxe: "weapon-voxel-rpg-weapon-19",
  rpgHatchet: "weapon-voxel-rpg-weapon-20",
  rpgLongsword: "weapon-voxel-rpg-weapon-21",
  rpgKatana: "weapon-voxel-rpg-weapon-22",
  rpgMachete: "weapon-voxel-rpg-weapon-23",
  rpgClaymore: "weapon-voxel-rpg-weapon-24",
  rpgRoundShield: "weapon-voxel-rpg-weapon-25",
  rpgBroom: "weapon-voxel-rpg-weapon-27",
  // GLB hats (Minecraft Hats mini-pack 3, split by scripts/src/bake-frontier.mjs).
  // Loaded lazily when equipped to the head slot (see engine/assets/Headgear.ts).
  hatCrown: "character-hats-hat-crown",
  hatTophat: "character-hats-hat-tophat",
  hatWizard: "character-hats-hat-wizard",
} as const;

export type EquipModelName = keyof typeof EQUIP_MODELS;

/** Resolve an equippable weapon/armour name to its runtime URL (or null). */
export function equipModelUrl(name: EquipModelName): string | null {
  return modelUrl(EQUIP_MODELS[name]);
}

/** Every model URL the engine preloads up front (deduped). Strict: throws if any
 *  semantic model id is missing from the manifest, so a broken preload set fails
 *  LOUDLY at boot instead of quietly dropping an entity model. */
export function requiredModelUrls(): string[] {
  const urls = new Set<string>();
  for (const id of Object.values(MODELS)) {
    urls.add(requireModelUrl(id));
  }
  return [...urls];
}

/** Assert that EVERY id referenced by the catalog (semantic models, scenery
 *  kinds, and equippable models) resolves to a real manifest entry. Called once
 *  at engine boot so a typo/renamed/unbaked asset surfaces immediately as one
 *  clear error naming all the offenders — rather than each becoming a silent
 *  magenta fallback box at some later, harder-to-trace moment. */
export function assertCatalogResolves(): void {
  const missing: string[] = [];
  const check = (group: string, map: Record<string, string>) => {
    for (const [key, id] of Object.entries(map)) {
      if (!BY_ID.has(id)) missing.push(`${group}.${key} -> "${id}"`);
    }
  };
  check("MODELS", MODELS);
  check("SCENERY", SCENERY);
  check("EQUIP_MODELS", EQUIP_MODELS);
  check("TVS_MODELS", TVS_MODELS);
  check("TVS_SCENERY", TVS_SCENERY);
  if (missing.length > 0) {
    throw new Error(
      `modelCatalog: ${missing.length} catalog id(s) have no manifest entry:\n  ${missing.join("\n  ")}`,
    );
  }
}
