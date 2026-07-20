/**
 * World fleet registry — home, 9 sectors, lobby, events, instances.
 * Paths match public/assets/islands/** after `pnpm process-world-fleet`.
 * Manifest: public/assets/islands/world_fleet_manifest.json
 *
 * Content seeds (harvest/NPCs/animals by archetype) live in `islandSeeds.ts`.
 * Shells here are the visual GLBs; pair with IslandArchetype for generative fill.
 */

import type { IslandArchetype } from "./islandSeeds";
import { fleetCdnKey } from "./islandSeeds";

export type FleetSlotKind =
  | "home"
  | "sector"
  | "lobby"
  | "event"
  | "instance"
  | "reward"
  | "watercraft";

export interface FleetShell {
  id: string;
  kind: FleetSlotKind;
  /** modelCatalog key (when registered) */
  modelKey: string;
  /** relative to assets/ */
  assetPath: string;
  name: string;
  blurb: string;
  /** sector index 1–9 when kind=sector */
  sectorIndex?: number;
  /** harvest richness 1–5 for event/reward scaling */
  harvestTier?: number;
  /** Island seed archetype this shell is best for */
  archetype?: IslandArchetype;
  /** R2 key (models/islands/world-fleet/…) */
  cdnKey?: string;
}

function shell(
  partial: FleetShell & { assetPath: string },
): FleetShell {
  const rel = partial.assetPath.replace(/^islands\//, "");
  return {
    ...partial,
    cdnKey: partial.cdnKey ?? fleetCdnKey(rel),
  };
}

/** Nine ocean sectors for sail graph / world map. */
export const FLEET_SECTORS: FleetShell[] = [
  shell({
    id: "sector_01_home_reef",
    kind: "sector",
    modelKey: "sector_01_home_reef",
    assetPath: "islands/sectors/sector_01_home_reef.glb",
    name: "Sector 1 · Home Reef",
    blurb: "Shallow reef next to the home island.",
    sectorIndex: 1,
    harvestTier: 2,
    archetype: "home",
  }),
  shell({
    id: "sector_02_tropical",
    kind: "sector",
    modelKey: "sector_02_tropical",
    assetPath: "islands/sectors/sector_02_tropical.glb",
    name: "Sector 2 · Tropical Ring",
    blurb: "Palm isles — practice sails and beach harvest.",
    sectorIndex: 2,
    harvestTier: 3,
    archetype: "tropical",
  }),
  shell({
    id: "sector_03_lowpoly",
    kind: "sector",
    modelKey: "sector_03_lowpoly",
    assetPath: "islands/sectors/sector_03_lowpoly.glb",
    name: "Sector 3 · Lowpoly Isles",
    blurb: "Exploration islands with open pads.",
    sectorIndex: 3,
    harvestTier: 2,
    archetype: "plains",
  }),
  shell({
    id: "sector_04_docks",
    kind: "sector",
    modelKey: "sector_04_docks",
    assetPath: "islands/sectors/sector_04_docks.glb",
    name: "Sector 4 · Trade Docks",
    blurb: "Wooden docks — trade and raft upgrade stations.",
    sectorIndex: 4,
    harvestTier: 1,
    archetype: "home",
  }),
  shell({
    id: "sector_05_terrain",
    kind: "sector",
    modelKey: "sector_05_terrain",
    assetPath: "islands/sectors/sector_05_terrain.glb",
    name: "Sector 5 · Modular Terrain",
    blurb: "Height-adjustable modular ground for land tests.",
    sectorIndex: 5,
    harvestTier: 2,
    archetype: "mountain",
  }),
  shell({
    id: "sector_06_beach",
    kind: "sector",
    modelKey: "sector_06_beach",
    assetPath: "islands/sectors/sector_06_beach.glb",
    name: "Sector 6 · Beach Arena",
    blurb: "Open beach — skirmish and landing practice.",
    sectorIndex: 6,
    harvestTier: 2,
    archetype: "tropical",
  }),
  shell({
    id: "sector_07_village",
    kind: "sector",
    modelKey: "sector_07_village",
    assetPath: "islands/sectors/sector_07_village.glb",
    name: "Sector 7 · Settlement",
    blurb: "Village pack — RTS building placement tests.",
    sectorIndex: 7,
    harvestTier: 3,
    archetype: "plains",
  }),
  shell({
    id: "sector_08_skycastle",
    kind: "sector",
    modelKey: "sector_08_skycastle",
    assetPath: "islands/sectors/sector_08_skycastle.glb",
    name: "Sector 8 · Sky Fortress",
    blurb: "Fortress shell — defense and siege tests.",
    sectorIndex: 8,
    harvestTier: 4,
    archetype: "boss",
  }),
  shell({
    id: "sector_09_castle_town",
    kind: "sector",
    modelKey: "sector_09_castle_town",
    assetPath: "islands/sectors/sector_09_castle_town.glb",
    name: "Sector 9 · Castle Town Edge",
    blurb: "Capital edge — late-game sector.",
    sectorIndex: 9,
    harvestTier: 4,
    archetype: "event",
  }),
];

export const FLEET_HOME: FleetShell[] = [
  shell({
    id: "home_pirate",
    kind: "home",
    modelKey: "pirate_test_island",
    assetPath: "islands/pirate_test_island.glb",
    name: "Home · Pirate Island",
    blurb: "Primary home shell — buildings, dock, harvest, defense.",
    harvestTier: 3,
    archetype: "home",
  }),
  shell({
    id: "home_tropical_practice",
    kind: "home",
    modelKey: "tropical_practice_island",
    assetPath: "islands/tropical_practice_island.glb",
    name: "Home · Tropical Practice",
    blurb: "Secondary pad / sail target off home.",
    harvestTier: 3,
    archetype: "tropical",
  }),
];

export const FLEET_LOBBY: FleetShell[] = [
  {
    id: "lobby_hub",
    kind: "lobby",
    modelKey: "lobby_hub_island",
    assetPath: "islands/lobby/lobby_hub_island.glb",
    name: "Lobby Hub",
    blurb: "Pre-game lobby island shell.",
    harvestTier: 1,
  },
  {
    id: "lobby_docks",
    kind: "lobby",
    modelKey: "lobby_docks",
    assetPath: "islands/lobby/lobby_docks.glb",
    name: "Lobby Docks",
    blurb: "Lobby dock dress-up props.",
    harvestTier: 1,
  },
];

export const FLEET_EVENTS: FleetShell[] = [
  {
    id: "event_beach_skirmish",
    kind: "event",
    modelKey: "event_beach_skirmish",
    assetPath: "islands/events/event_beach_skirmish.glb",
    name: "Event · Beach Skirmish",
    blurb: "Timed beach PvE / PvP event.",
    harvestTier: 2,
  },
  {
    id: "event_sky_fort",
    kind: "event",
    modelKey: "event_sky_fort",
    assetPath: "islands/events/event_sky_fort.glb",
    name: "Event · Sky Fort",
    blurb: "Limited-time fortress assault.",
    harvestTier: 3,
  },
  {
    id: "event_turtle_islands",
    kind: "event",
    modelKey: "turtle_event",
    assetPath: "models/events/turtle/turtle_event.glb",
    name: "Event · Turtle Islands",
    blurb:
      "A'Tuin rises from the sector sea — disc islands with treasures, bosses, crystal & rare nodes. Arena3 combat pad.",
    harvestTier: 5,
  },
  {
    id: "event_arena3",
    kind: "event",
    modelKey: "arena3",
    assetPath: "models/events/arena/arena3.glb",
    name: "Event · Arena 3",
    blurb: "Sector-held arena shell for boss / skirmish fights.",
    harvestTier: 2,
  },
  {
    id: "reward_tropical_rich",
    kind: "reward",
    modelKey: "reward_tropical_rich",
    assetPath: "islands/events/reward_tropical_rich.glb",
    name: "Reward · Rich Tropical",
    blurb: "Nicer harvestables after wins / sink rewards.",
    harvestTier: 5,
  },
  {
    id: "sink_salvage_isle",
    kind: "reward",
    modelKey: "sink_salvage_isle",
    assetPath: "islands/events/sink_salvage_isle.glb",
    name: "Sink Salvage Isle",
    blurb: "Post-sink salvage instance.",
    harvestTier: 4,
  },
];

export const FLEET_INSTANCES: FleetShell[] = [
  {
    id: "instance_dungeon_isle",
    kind: "instance",
    modelKey: "instance_dungeon_isle",
    assetPath: "islands/instances/instance_dungeon_isle.glb",
    name: "Instance · Dungeon Isle",
    blurb: "Instanced dungeon island.",
    harvestTier: 3,
  },
  {
    id: "instance_raft_encounter",
    kind: "instance",
    modelKey: "instance_raft_encounter",
    assetPath: "islands/instances/instance_raft_encounter.glb",
    name: "Instance · Raft Encounter",
    blurb: "Open-water raft fight / escort.",
    harvestTier: 1,
  },
];

export const FLEET_WATERCRAFT: FleetShell[] = [
  {
    id: "home_raft",
    kind: "watercraft",
    modelKey: "home_raft",
    assetPath: "islands/home_raft.glb",
    name: "Home Raft",
    blurb: "Starter dock raft.",
  },
  {
    id: "dock_boat",
    kind: "watercraft",
    modelKey: "dock_boat",
    assetPath: "islands/dock_boat.glb",
    name: "Dock Boat",
    blurb: "First boat from pirate dock.",
  },
  {
    id: "upgraded_raft",
    kind: "watercraft",
    modelKey: "upgraded_raft",
    assetPath: "islands/upgraded_raft.glb",
    name: "Upgraded Raft",
    blurb: "Sails + chest + cannon loadout visual.",
  },
];

export function allFleetShells(): FleetShell[] {
  return [
    ...FLEET_HOME,
    ...FLEET_SECTORS,
    ...FLEET_LOBBY,
    ...FLEET_EVENTS,
    ...FLEET_INSTANCES,
    ...FLEET_WATERCRAFT,
  ];
}

export function sectorByIndex(n: number): FleetShell | undefined {
  return FLEET_SECTORS.find((s) => s.sectorIndex === n);
}
