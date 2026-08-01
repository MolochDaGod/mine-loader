import { hexToInt, intToHex, type BlockType } from "../palette";
import { PALETTE } from "../palette";

// ---------------------------------------------------------------------------
// Block catalog — the large, data-driven library of buildable blocks.
// ---------------------------------------------------------------------------
// VoxelForge stores each voxel as a single RGB color, so a block "type" is
// keyed by its color. That means EVERY block here must own a UNIQUE rgb or two
// entries would collapse into one registry def (and be indistinguishable in the
// world). Rather than hand-guarantee ~180 unique hexes, the raw list below is
// allowed to repeat colors and `buildCatalog()` deterministically nudges any
// collision (incl. against the base palette) by the smallest possible amount —
// visually imperceptible, perfectly stable across sessions because the input
// order never changes.
//
// Adding a block is pure data: append a row. Its flags (emissive/transparent/
// liquid/hazard) and harvest drop flow straight into the BlockRegistry, the
// editor palette is grouped by `category`, and the AI generator can place it.
// No mesher / engine / collision code changes are ever required.
// ---------------------------------------------------------------------------

export type BlockCategory =
  | "Ore & Mineral"
  | "Stone & Terrain"
  | "Structural"
  | "Machinery"
  | "Energy & Tech"
  | "Hazard"
  | "Light"
  | "Rail & Transport"
  | "Objective";

export interface CatalogBlock {
  name: string;
  hex: string;
  category: BlockCategory;
  /** Blocks player/physics movement. Default true. */
  solid?: boolean;
  /** Neighbors still draw faces against it (glass). Default false. */
  transparent?: boolean;
  /** Glowing block (energy / light / crystal). Default false. */
  emissive?: boolean;
  /** Rendered but not a standing surface (lava/flooded). Default false. */
  liquid?: boolean;
  liquidKind?: "water" | "lava";
  /** Contact damage/sec when stood in/on (lava, magma). */
  hazardDps?: number;
  /** Inventory item id yielded when mined (must exist in game-ui materials). */
  dropId?: string;
  /** Cannot be mined/removed (bedrock world floor). Default false. */
  unbreakable?: boolean;
}

// Raw rows — colors may repeat; buildCatalog() guarantees uniqueness. Names are
// deduplicated (first occurrence wins) across the source sheets.
const RAW: CatalogBlock[] = [
  // ---- Ore & Mineral -------------------------------------------------------
  { name: "Granite Ore", hex: "#8a8079", category: "Ore & Mineral", dropId: "stone" },
  { name: "Iron Vein", hex: "#b5b8bd", category: "Ore & Mineral", dropId: "iron" },
  { name: "Copper Chunk", hex: "#c47a3d", category: "Ore & Mineral", dropId: "copper" },
  { name: "Coal Seam", hex: "#20242b", category: "Ore & Mineral", dropId: "coal" },
  { name: "Gold Nugget Ore", hex: "#e8b53e", category: "Ore & Mineral", dropId: "gold" },
  { name: "Uranium Core", hex: "#7be23a", category: "Ore & Mineral", emissive: true, dropId: "uranium" },
  { name: "Diamond Vein", hex: "#7fd6e8", category: "Ore & Mineral", emissive: true, dropId: "diamond" },
  { name: "Silver Ore Vein", hex: "#cfd3d8", category: "Ore & Mineral", dropId: "silver" },
  { name: "Platinum Chunk", hex: "#c2c2c8", category: "Ore & Mineral", dropId: "platinum" },
  { name: "Mithril Block", hex: "#4a6fa0", category: "Ore & Mineral", dropId: "mithril" },
  { name: "Crystal Cluster", hex: "#6a4fd0", category: "Ore & Mineral", emissive: true, dropId: "crystal" },
  { name: "Quartz Deposit", hex: "#dfe4ea", category: "Ore & Mineral", dropId: "quartz" },
  { name: "Blue Crystal Block", hex: "#2f7fff", category: "Ore & Mineral", emissive: true, dropId: "crystal" },
  { name: "Obsidian Shard", hex: "#2a2438", category: "Ore & Mineral" },
  // Underground strata ores (worldgen/Terrain.ts seeds these as veins beneath
  // all natural terrain — see undergroundColor()).
  { name: "Lapis Ore", hex: "#2b5bc9", category: "Ore & Mineral", dropId: "lapis" },
  { name: "Redstone Ore", hex: "#b3271e", category: "Ore & Mineral", dropId: "redstone" },
  // The unmineable world floor at y=0 (see BlockRegistry.isUnbreakable).
  { name: "Bedrock", hex: "#33353b", category: "Stone & Terrain", unbreakable: true },

  // ---- Stone & Terrain -----------------------------------------------------
  { name: "Cave Dirt", hex: "#6b4a32", category: "Stone & Terrain", dropId: "dirt" },
  { name: "Sandstone Wall", hex: "#cbb079", category: "Stone & Terrain", dropId: "sand" },
  { name: "Limestone Slab", hex: "#d7d3c3", category: "Stone & Terrain", dropId: "stone" },
  { name: "Marble Pillar", hex: "#e4e0d6", category: "Stone & Terrain", dropId: "stone" },
  { name: "Slate Tile", hex: "#46505c", category: "Stone & Terrain", dropId: "stone" },
  { name: "Basalt Rock", hex: "#2e3138", category: "Stone & Terrain", dropId: "stone" },
  { name: "Frozen Soil", hex: "#8fb6cf", category: "Stone & Terrain", dropId: "dirt" },
  { name: "Muddy Terrain", hex: "#5a4326", category: "Stone & Terrain", dropId: "dirt" },
  { name: "Mossy Stone", hex: "#4a6b3a", category: "Stone & Terrain", dropId: "moss" },
  { name: "Cracked Bedrock", hex: "#3a3d44", category: "Stone & Terrain", dropId: "stone" },
  { name: "Deepslate Brick", hex: "#34373e", category: "Stone & Terrain", dropId: "stone" },
  { name: "Collapsed Rock", hex: "#6a6a6a", category: "Stone & Terrain", dropId: "stone" },
  { name: "Polished Obsidian", hex: "#221c2e", category: "Stone & Terrain" },
  { name: "Magma Rock", hex: "#c4421a", category: "Stone & Terrain", emissive: true, hazardDps: 6 },
  { name: "Ice Deposit", hex: "#a9d8ef", category: "Stone & Terrain", dropId: "snow" },

  // ---- Structural ----------------------------------------------------------
  { name: "Titanium Block", hex: "#9fb0bd", category: "Structural", dropId: "titanium" },
  { name: "Reinforced Concrete", hex: "#b3b0a6", category: "Structural" },
  { name: "Steel Beam", hex: "#6d7886", category: "Structural" },
  { name: "Support Pillar", hex: "#9a7b4f", category: "Structural", dropId: "wood" },
  { name: "Hardened Plating", hex: "#5c656f", category: "Structural" },
  { name: "Wooden Support", hex: "#7a5a34", category: "Structural", dropId: "wood" },
  { name: "Metal Grating", hex: "#565d66", category: "Structural" },
  { name: "Rusty Metal Plate", hex: "#9a5a3c", category: "Structural" },
  { name: "Reinforced Glass", hex: "#9fd8ff", category: "Structural", transparent: true },
  { name: "Corroded Steel", hex: "#5a6b5a", category: "Structural" },
  { name: "Cargo Crate", hex: "#8a6a3c", category: "Structural" },
  { name: "Alloy Frame", hex: "#6a727c", category: "Structural" },
  { name: "Nano-Steel Plate", hex: "#8a929c", category: "Structural" },
  { name: "Structural Beam", hex: "#7c848c", category: "Structural" },
  { name: "Reinforced Titanium Block", hex: "#8fa0ad", category: "Structural", dropId: "titanium" },
  { name: "Nano-Fiber Wall", hex: "#7c8690", category: "Structural" },
  { name: "Armor Plating Block", hex: "#6e7680", category: "Structural" },

  // ---- Machinery -----------------------------------------------------------
  { name: "Ventilation Duct", hex: "#7e8893", category: "Machinery" },
  { name: "Rusty Pipe", hex: "#8a4a2c", category: "Machinery" },
  { name: "Broken Pipe", hex: "#7a6a58", category: "Machinery" },
  { name: "Hydraulic Cylinder", hex: "#4f5862", category: "Machinery" },
  { name: "Data Terminal Block", hex: "#3ad07a", category: "Machinery", emissive: true },
  { name: "Reinforced Door", hex: "#5a6470", category: "Machinery" },
  { name: "Mining Drill Head Block", hex: "#c9a23a", category: "Machinery" },
  { name: "Sensor Array", hex: "#c83a2e", category: "Machinery", emissive: true },
  { name: "Magnetic Core", hex: "#c4622f", category: "Machinery", emissive: true },
  { name: "Seismic Sensor Block", hex: "#38c060", category: "Machinery", emissive: true },
  { name: "Drill Bit Fragment", hex: "#8a8d92", category: "Machinery" },
  { name: "Pressurized Tank", hex: "#4a8fa0", category: "Machinery" },
  { name: "Oxygen Tank Block", hex: "#3a9a8a", category: "Machinery" },
  { name: "Vent Shaft", hex: "#767e88", category: "Machinery" },
  { name: "Storage Silo", hex: "#b09a6a", category: "Machinery" },
  { name: "Control Panel Block", hex: "#3a9ad0", category: "Machinery", emissive: true },
  { name: "Heavy Duty Door", hex: "#c9a83a", category: "Machinery" },
  { name: "Mining Laser Emitter", hex: "#e02f2f", category: "Machinery", emissive: true },
  { name: "Waste Disposal Unit", hex: "#3ac060", category: "Machinery", emissive: true },
  { name: "Coolant Tank", hex: "#2fb0d0", category: "Machinery", emissive: true },
  { name: "Radar Dish Block", hex: "#b0b4b8", category: "Machinery" },
  { name: "Ore Refinery Module", hex: "#d0742f", category: "Machinery", emissive: true },
  { name: "Drill Stabilizer", hex: "#8a7d3a", category: "Machinery" },
  { name: "Cargo Lift Block", hex: "#c0a43a", category: "Machinery" },
  { name: "Resource Silo", hex: "#9a7fb0", category: "Machinery" },
  { name: "Hydraulic Press Block", hex: "#c9b03a", category: "Machinery" },
  { name: "Ore Crusher Module", hex: "#6a7280", category: "Machinery" },
  { name: "Smelter Furnace", hex: "#d0621a", category: "Machinery", emissive: true, hazardDps: 4 },
  { name: "Cooling Radiator", hex: "#4aa0d0", category: "Machinery", emissive: true },
  { name: "Seismic Amplifier", hex: "#d07a2f", category: "Machinery", emissive: true },
  { name: "Resource Scanner", hex: "#3ac064", category: "Machinery", emissive: true },
  { name: "Emergency Escape Hatch", hex: "#d03a2f", category: "Machinery" },
  { name: "Oxygen Recycler", hex: "#3ac08a", category: "Machinery", emissive: true },
  { name: "Drill Motor Block", hex: "#8a8478", category: "Machinery" },
  { name: "Reinforced Cargo Door", hex: "#c9a040", category: "Machinery" },
  { name: "Data Processing Unit", hex: "#2fa0d0", category: "Machinery", emissive: true },
  { name: "Nano-Repair Station", hex: "#3ad060", category: "Machinery", emissive: true },
  { name: "Ore Processing Unit", hex: "#b0742f", category: "Machinery" },
  { name: "Smelting Crucible", hex: "#e0621a", category: "Machinery", emissive: true, hazardDps: 4 },
  { name: "Coolant Reservoir", hex: "#2fa0c0", category: "Machinery", emissive: true },
  { name: "Data Hub Block", hex: "#2fb4e4", category: "Machinery", emissive: true },
  { name: "Reinforced Blast Door", hex: "#6a7078", category: "Machinery" },
  { name: "Mining Laser Array", hex: "#e0342a", category: "Machinery", emissive: true },
  { name: "Waste Compactor", hex: "#3ab060", category: "Machinery", emissive: true },
  { name: "Seismic Monitor", hex: "#38c068", category: "Machinery", emissive: true },
  { name: "Resource Refinery Block", hex: "#c9742f", category: "Machinery", emissive: true },
  { name: "Escape Pod Block", hex: "#c0c4c8", category: "Machinery" },
  { name: "Oxygen Generator", hex: "#3ac094", category: "Machinery", emissive: true },
  { name: "Drill Head Motor", hex: "#7a7468", category: "Machinery" },
  { name: "Reinforced Cargo Lift", hex: "#c0982f", category: "Machinery" },
  { name: "Processing Terminal", hex: "#2f9ac0", category: "Machinery", emissive: true },
  { name: "Shock Absorber Block", hex: "#d4b03a", category: "Machinery" },
  { name: "Laser Cutter Module", hex: "#e83020", category: "Machinery", emissive: true },
  { name: "Drill Extension Arm", hex: "#b0863a", category: "Machinery" },
  { name: "Survey Drone Dock", hex: "#3a9ac0", category: "Machinery" },
  { name: "Excavation Claw Block", hex: "#c9963a", category: "Machinery" },
  { name: "Repair Station Block", hex: "#2f9fd0", category: "Machinery" },
  { name: "Ore Sorter Block", hex: "#c9883a", category: "Machinery" },
  { name: "Coolant Pump Block", hex: "#2fb0c0", category: "Machinery", emissive: true },
  { name: "Telemetry Tower Block", hex: "#909aa4", category: "Machinery" },
  { name: "Resource Compressor", hex: "#707682", category: "Machinery" },
  { name: "Nano-Forge Block", hex: "#e0721a", category: "Machinery", emissive: true },
  { name: "Data Archive Block", hex: "#2f8fd0", category: "Machinery", emissive: true },
  { name: "Mining Rig Base", hex: "#b0a43a", category: "Machinery" },
  { name: "Sonar Array Block", hex: "#2fb0d8", category: "Machinery", emissive: true },
  { name: "Thermal Vent Block", hex: "#ec6a1a", category: "Machinery", emissive: true },
  { name: "Decontamination Unit", hex: "#3ad084", category: "Machinery", emissive: true },
  { name: "Excavator Base Block", hex: "#b68c40", category: "Machinery" },
  { name: "Fuel Depot Block", hex: "#c0421a", category: "Machinery" },
  { name: "Nano-Assembler Block", hex: "#4aae9a", category: "Machinery" },
  { name: "Ore Smelter Block", hex: "#d8621a", category: "Machinery", emissive: true },
  { name: "Data Core Block", hex: "#2f9ae0", category: "Machinery", emissive: true },
  { name: "Excavation Drill Block", hex: "#b6babe", category: "Machinery" },
  { name: "Fuel Injector Block", hex: "#d0421a", category: "Machinery" },
  { name: "Magnetic Lift Block", hex: "#2faec0", category: "Machinery", emissive: true },
  { name: "Nano-Furnace Block", hex: "#e0701f", category: "Machinery", emissive: true, hazardDps: 4 },
  { name: "Ore Compressor Block", hex: "#9a3fc0", category: "Machinery", emissive: true },
  { name: "Resource Refiner Block", hex: "#cf8033", category: "Machinery", emissive: true },
  { name: "Acoustic Dampener Block", hex: "#5a626c", category: "Machinery" },
  { name: "Data Replicator Block", hex: "#3a9ad8", category: "Machinery", emissive: true },
  { name: "Excavator Claw Block", hex: "#cf8e40", category: "Machinery" },
  { name: "Laser Drill Block", hex: "#ec3424", category: "Machinery", emissive: true },
  { name: "Magnetic Clamp Block", hex: "#4074d6", category: "Machinery" },
  { name: "Nano-Recycler Block", hex: "#3ac06a", category: "Machinery", emissive: true },
  { name: "Ore Scanner Block", hex: "#3ab86a", category: "Machinery", emissive: true },
  { name: "Seismic Anchor Block", hex: "#b0883a", category: "Machinery" },
  { name: "Excavator Claw", hex: "#b8833a", category: "Machinery" },

  // ---- Energy & Tech -------------------------------------------------------
  { name: "Power Core", hex: "#2f8fe0", category: "Energy & Tech", emissive: true },
  { name: "Bedrock Core", hex: "#6a3fd0", category: "Energy & Tech", emissive: true },
  { name: "Plasma Conduit", hex: "#9a3fe0", category: "Energy & Tech", emissive: true },
  { name: "Bio-Reactor Block", hex: "#3ad04a", category: "Energy & Tech", emissive: true },
  { name: "Energy Relay", hex: "#2fb0e0", category: "Energy & Tech", emissive: true },
  { name: "Power Conduit", hex: "#2f7fd0", category: "Energy & Tech", emissive: true },
  { name: "Power Junction", hex: "#f0c020", category: "Energy & Tech", emissive: true },
  { name: "Quantum Core", hex: "#a03fe0", category: "Energy & Tech", emissive: true },
  { name: "Fusion Reactor Block", hex: "#f08020", category: "Energy & Tech", emissive: true },
  { name: "Plasma Shield Generator", hex: "#2fc0e0", category: "Energy & Tech", emissive: true },
  { name: "Power Transformer", hex: "#c9a83a", category: "Energy & Tech", emissive: true },
  { name: "Anti-Gravity Platform", hex: "#2fd0e0", category: "Energy & Tech", emissive: true },
  { name: "Teleporter Pad", hex: "#a03fd0", category: "Energy & Tech", emissive: true },
  { name: "Energy Storage Cell", hex: "#3a7fe0", category: "Energy & Tech", emissive: true },
  { name: "Quantum Stabilizer Block", hex: "#8f3fd0", category: "Energy & Tech", emissive: true },
  { name: "Fusion Core Housing", hex: "#e08820", category: "Energy & Tech", emissive: true },
  { name: "Plasma Vent Block", hex: "#f0521a", category: "Energy & Tech", emissive: true },
  { name: "Gravity Field Generator", hex: "#2fc0d0", category: "Energy & Tech", emissive: true },
  { name: "Power Distributor", hex: "#e0a81a", category: "Energy & Tech", emissive: true },
  { name: "Energy Capacitor Cell", hex: "#3a86e8", category: "Energy & Tech", emissive: true },
  { name: "Anti-Matter Containment Block", hex: "#b03fd0", category: "Energy & Tech", emissive: true },
  { name: "Graviton Core Block", hex: "#3a7ff0", category: "Energy & Tech", emissive: true },
  { name: "Ion Thruster Block", hex: "#2fc0f0", category: "Energy & Tech", emissive: true },
  { name: "Magnetic Shield Block", hex: "#3ab0e0", category: "Energy & Tech", emissive: true },
  { name: "Neutron Accelerator Block", hex: "#3ad0a0", category: "Energy & Tech", emissive: true },
  { name: "Plasma Forge Block", hex: "#f85a1a", category: "Energy & Tech", emissive: true },
  { name: "Quantum Entangler Block", hex: "#9a3fd0", category: "Energy & Tech", emissive: true },
  { name: "Bio-Lab Block", hex: "#3ad070", category: "Energy & Tech", emissive: true },
  { name: "Cryo Storage Block", hex: "#4ab8e8", category: "Energy & Tech", emissive: true },
  { name: "Gravity Well Block", hex: "#8a3fd0", category: "Energy & Tech", emissive: true },
  { name: "Anti-Gravity Generator Block", hex: "#2fcfe8", category: "Energy & Tech", emissive: true },
  { name: "Bio-Reactor Core Block", hex: "#34c850", category: "Energy & Tech", emissive: true },
  { name: "Cryogenic Vault Block", hex: "#5ac0ee", category: "Energy & Tech", emissive: true },
  { name: "Energy Converter Block", hex: "#f0a01a", category: "Energy & Tech", emissive: true },
  { name: "Gravity Anchor Block", hex: "#7a3fd0", category: "Energy & Tech", emissive: true },
  { name: "Ion Cannon Block", hex: "#2fb8f0", category: "Energy & Tech", emissive: true },
  { name: "Laser Turret Block", hex: "#e02f24", category: "Energy & Tech", emissive: true },
  { name: "Plasma Cannon Block", hex: "#a83fe0", category: "Energy & Tech", emissive: true },
  { name: "Shield Generator Block", hex: "#3ac0e8", category: "Energy & Tech", emissive: true },
  { name: "Teleporter Beacon Block", hex: "#b03fe8", category: "Energy & Tech", emissive: true },
  { name: "Thermal Reactor Block", hex: "#f06a1a", category: "Energy & Tech", emissive: true },
  { name: "Zero-Point Core Block", hex: "#6a3fe8", category: "Energy & Tech", emissive: true },
  { name: "Bio-Shield Block", hex: "#3ad064", category: "Energy & Tech", emissive: true },
  { name: "Cryo-Core Block", hex: "#4ac0f0", category: "Energy & Tech", emissive: true },
  { name: "Energy Barrier Block", hex: "#9a4fe0", category: "Energy & Tech", emissive: true },
  { name: "Fuel Cell Array Block", hex: "#e0921a", category: "Energy & Tech", emissive: true },
  { name: "Graviton Stabilizer Block", hex: "#8a3fda", category: "Energy & Tech", emissive: true },
  { name: "Ion Shield Block", hex: "#3ab8ea", category: "Energy & Tech", emissive: true },
  { name: "Plasma Core Block", hex: "#b83fe0", category: "Energy & Tech", emissive: true },
  { name: "Shield Projector Block", hex: "#3ab4e4", category: "Energy & Tech", emissive: true },
  { name: "Zero-G Field Block", hex: "#44d4ee", category: "Energy & Tech", emissive: true },
  { name: "Seismic Stabilizer", hex: "#c98a2f", category: "Energy & Tech", emissive: true },
  { name: "Fusion Injector Block", hex: "#f0721a", category: "Energy & Tech", emissive: true },
  { name: "Hazard Shield Block", hex: "#3ad0c0", category: "Energy & Tech", emissive: true },
  { name: "Gravity Stabilizer Block", hex: "#6e44da", category: "Energy & Tech", emissive: true },
  { name: "Power Relay Node", hex: "#2fb8e8", category: "Energy & Tech", emissive: true },
  { name: "Magnetic Rail Block", hex: "#c9963b", category: "Energy & Tech", emissive: true },

  // ---- Hazard --------------------------------------------------------------
  { name: "Explosive Crate", hex: "#b5371f", category: "Hazard" },
  { name: "Warning Sign Block", hex: "#e0c020", category: "Hazard" },
  { name: "Hazard Zone Marker", hex: "#d0a020", category: "Hazard" },
  { name: "Hazard Barrier", hex: "#e0a020", category: "Hazard" },
  { name: "Hazard Warning Panel", hex: "#e0b81a", category: "Hazard" },
  { name: "Hazard Barrier Block", hex: "#e0a824", category: "Hazard" },
  { name: "Safety Barrier Block", hex: "#e0c81a", category: "Hazard" },
  { name: "Seismic Charge Block", hex: "#e0521a", category: "Hazard" },
  { name: "Explosive Charge Block", hex: "#d0341a", category: "Hazard", emissive: true },
  { name: "Mining Charge Block", hex: "#d05a14", category: "Hazard" },
  { name: "Radiation Shield Block", hex: "#e0c81b", category: "Hazard" },
  { name: "Hazard Containment Block", hex: "#e87a1a", category: "Hazard" },
  { name: "Warning Pylon Block", hex: "#e85a24", category: "Hazard", emissive: true },
  { name: "Hazard Beacon Block", hex: "#e03a1a", category: "Hazard", emissive: true },
  { name: "Hazard Sensor Block", hex: "#e8341f", category: "Hazard", emissive: true },
  { name: "Radiation Filter Block", hex: "#d0c81a", category: "Hazard" },
  { name: "Warning Beacon Block", hex: "#e8b020", category: "Hazard", emissive: true },

  // ---- Light ---------------------------------------------------------------
  { name: "Glowstone Crystal", hex: "#f6d24a", category: "Light", emissive: true },
  { name: "Floodlight", hex: "#ffe8a3", category: "Light", emissive: true },
  { name: "Survey Beacon", hex: "#38d6e8", category: "Light", emissive: true },
  { name: "Lantern Post", hex: "#f0a83a", category: "Light", emissive: true },
  { name: "Glowing Fungus Block", hex: "#4ad0e0", category: "Light", emissive: true },
  { name: "Emergency Light Block", hex: "#e03a2f", category: "Light", emissive: true },
  { name: "Navigation Beacon", hex: "#2f9fff", category: "Light", emissive: true },
  { name: "Emergency Beacon Block", hex: "#e84034", category: "Light", emissive: true },
  { name: "Mining Beacon Block", hex: "#3a9fe8", category: "Light", emissive: true },
  { name: "Telemetry Beacon Block", hex: "#3494e4", category: "Light", emissive: true },

  // ---- Rail & Transport ----------------------------------------------------
  { name: "Rail Track", hex: "#8a7866", category: "Rail & Transport" },
  { name: "Mossy Rail", hex: "#5d6b4a", category: "Rail & Transport" },
  { name: "Mining Cart Rail", hex: "#7a6048", category: "Rail & Transport" },

  // ---- Objective -----------------------------------------------------------
  { name: "Victory Trophy Block", hex: "#e0b43a", category: "Objective", emissive: true },
  { name: "Ancient Relic", hex: "#4fc9c2", category: "Objective", emissive: true },
  { name: "Boss Arena Core", hex: "#d02f2f", category: "Objective", emissive: true },
  { name: "Treasure Chest Block", hex: "#b5832f", category: "Objective" },
  { name: "Victory Flag Block", hex: "#2f5fc0", category: "Objective" },
  { name: "Treasure Vault Core", hex: "#b03ac0", category: "Objective", emissive: true },
  { name: "Ancient Runestone", hex: "#3a6fd0", category: "Objective", emissive: true },
  { name: "Boss Gate Core", hex: "#e02f3f", category: "Objective", emissive: true },
  { name: "Victory Podium", hex: "#b59a4a", category: "Objective" },
  { name: "Victory Trophy Core", hex: "#f0c83a", category: "Objective", emissive: true },
  { name: "Boss Arena Floor", hex: "#b02f2f", category: "Objective" },
  { name: "Victory Platform Block", hex: "#c9ad44", category: "Objective" },
  { name: "Boss Arena Pillar", hex: "#a02f2f", category: "Objective" },
  { name: "Victory Gate Block", hex: "#3ad05a", category: "Objective", emissive: true },
  { name: "Trophy Stand Block", hex: "#e0c040", category: "Objective", emissive: true },
  { name: "Resource Vault Block", hex: "#cdb04a", category: "Objective" },
  { name: "Safety Lock Block", hex: "#d0b43a", category: "Objective" },
  { name: "Victory Monument Block", hex: "#cfa646", category: "Objective" },
  { name: "Quantum Vault Block", hex: "#c2ac3e", category: "Objective", emissive: true },
  { name: "Victory Pylon Block", hex: "#c9b43a", category: "Objective", emissive: true },

  // ---- Liquids -------------------------------------------------------------
  { name: "Lava Flow Block", hex: "#e0552b", category: "Stone & Terrain", solid: false, liquid: true, liquidKind: "lava", emissive: true, hazardDps: 12 },
  { name: "Flooded Floor Tile", hex: "#3a86a8", category: "Stone & Terrain", solid: false, liquid: true, liquidKind: "water" },
];

/**
 * Deterministically make every block rgb unique (incl. vs. `reservedHexes`),
 * nudging collisions by the smallest step. Stable across sessions because the
 * input order is fixed.
 */
function buildCatalog(raw: CatalogBlock[], reservedHexes: string[]): CatalogBlock[] {
  const used = new Set<number>(reservedHexes.map((h) => hexToInt(h) & 0xffffff));
  const out: CatalogBlock[] = [];
  for (const b of raw) {
    let v = hexToInt(b.hex) & 0xffffff;
    while (used.has(v)) v = (v + 1) & 0xffffff;
    used.add(v);
    out.push({ ...b, hex: intToHex(v) });
  }
  return out;
}

/** The canonical, collision-free block catalog used everywhere. */
export const BLOCK_CATALOG: CatalogBlock[] = buildCatalog(
  RAW,
  // Reserve the base palette colors + the starter realm's sea blue so the
  // catalog never steals a hex the curated palette already owns.
  [...PALETTE.map((b) => b.hex), "#3f7fb5"],
);

const CATEGORY_ORDER: BlockCategory[] = [
  "Ore & Mineral",
  "Stone & Terrain",
  "Structural",
  "Machinery",
  "Energy & Tech",
  "Hazard",
  "Light",
  "Rail & Transport",
  "Objective",
];

export interface BlockGroup {
  category: string;
  blocks: BlockType[];
}

/** Editor palette grouping: the curated "Basics" first, then every catalog category. */
export const BLOCK_GROUPS: BlockGroup[] = [
  { category: "Basics", blocks: PALETTE.map((b) => ({ name: b.name, hex: b.hex })) },
  ...CATEGORY_ORDER.map((cat) => ({
    category: cat,
    blocks: BLOCK_CATALOG.filter((b) => b.category === cat).map((b) => ({
      name: b.name,
      hex: b.hex,
      category: cat,
    })),
  })),
];

const HEX_BY_NAME = new Map<string, string>(
  BLOCK_CATALOG.map((b) => [b.name.toLowerCase(), b.hex]),
);

/** Resolve a catalog block's canonical hex by (case-insensitive) name. */
export function blockHexByName(name: string): string | undefined {
  return HEX_BY_NAME.get(name.trim().toLowerCase());
}
