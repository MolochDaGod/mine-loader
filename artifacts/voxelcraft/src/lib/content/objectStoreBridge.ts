/**
 * ObjectStore → Mine-Loader Codex resolve helpers.
 * Prefab / item / building / material ids enter play only through this file
 * or content/registry.ts — never as ad-hoc strings in Game.tsx.
 */

export const OBJECTSTORE_BRIDGE_URL =
  "https://objectstore.grudge-studio.com/api/v1/voxel-codex-bridge.json";

export const FORBIDDEN_VOXEL_CLASS_KITS = [
  "WAND",
  "GRIMOIRE",
  "RANGER_LOG",
  "BATTLE_DUAL",
] as const;

/** Live station meshes after the Aug 2026 404 sweep. */
export const STATION_MESH_ALIASES: Record<string, string> = {
  workbench: "stations/workbench_advanced",
  blacksmith_workbench: "stations/workbench_advanced",
  "miner's forge": "stations/workbench_advanced",
  forge: "blacksmith/forge",
  smeltery: "blacksmith/forge",
  "engineer's workshop": "blacksmith/forge",
  "advanced forge": "blacksmith/forge",
  shelving: "crate",
  shelving_unit: "crate",
  meat_rack: "crate",
  fur_rack: "crate",
  stump: "crate",
  "storage chest": "crate",
  "reinforced vault": "crate",
};

export function resolveStationMesh(id: string): string {
  const key = id.trim().toLowerCase();
  return STATION_MESH_ALIASES[key] ?? id;
}

export function assertVoxelWeaponAllowed(weaponType: string): void {
  if ((FORBIDDEN_VOXEL_CLASS_KITS as readonly string[]).includes(weaponType)) {
    throw new Error(
      `Warlords class kit ${weaponType} is not a voxel prefab (see WARLORDS_VOXEL_PREFAB_MIGRATION.md)`,
    );
  }
}

export function catalogPlaceType(slugOrType: string): string {
  if (slugOrType.startsWith("cat:")) return slugOrType;
  if (slugOrType.includes("/")) return slugOrType;
  const knownTerrain = new Set([
    "grass",
    "dirt",
    "stone",
    "sand",
    "snow",
    "log",
    "woodPlanks",
    "leaves",
    "brickRed",
    "brickGrey",
    "brickDark",
    "brickYellow",
    "ice",
    "diamond",
    "coal",
    "question",
    "exclamation",
    "blockSquare",
    "blockBlank",
    "deep",
    "water",
    "lava",
  ]);
  if (knownTerrain.has(slugOrType)) return slugOrType;
  return `cat:${slugOrType}`;
}

export function buildableAsProp(
  prefabId: string,
  position: { x: number; y: number; z: number },
  extra: Record<string, unknown> = {},
) {
  return {
    id: prefabId,
    kind: "buildable",
    model: prefabId,
    x: position.x,
    y: position.y,
    z: position.z,
    ...extra,
  };
}
