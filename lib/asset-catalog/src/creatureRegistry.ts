/**
 * Creature registry SSOT for fleet voxel games (Mine-Loader / VoxGrudge / Genesis).
 *
 * Mirrors catalog rows that can be bulk-seeded into ObjectStore/D1 asset_registry
 * or consumed as static JSON. Does NOT store player characters (those stay on
 * Builder Postgres) — only 3D creature binary definitions.
 */
import { CREATURES, PROPS, type ModelDef } from "./modelCatalog";

export type CreatureRegistryRow = {
  id: string;
  key: string;
  name: string;
  r2Key: string;
  format: string;
  targetHeightM: number;
  kind: "creature" | "prop";
  source: "voxgrudge" | "mine-loader" | "shared";
  tags: string[];
};

function titleCase(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function rowFromDef(def: ModelDef, kind: "creature" | "prop", source: CreatureRegistryRow["source"], tags: string[]): CreatureRegistryRow {
  return {
    id: `creature:${def.key}`,
    key: def.key,
    name: titleCase(def.key),
    r2Key: `assets/${def.dir}/${def.file}`,
    format: def.format,
    targetHeightM: def.targetHeight,
    kind,
    source,
    tags,
  };
}

/** Full registry: CREATURES pack + naval cannon prop. */
export function buildCreatureRegistry(): CreatureRegistryRow[] {
  const rows: CreatureRegistryRow[] = CREATURES.map((d) =>
    rowFromDef(d, "creature", "shared", ["combat", "npc", "editor"]),
  );
  const cannon = PROPS.find((p) => p.key === "cannon");
  if (cannon) {
    rows.push(
      rowFromDef(cannon, "prop", "voxgrudge", ["naval", "interactable", "craftable", "boat"]),
    );
  }
  return rows;
}

/** JSON seed payload for ObjectStore / D1 bulk upsert scripts. */
export function creatureRegistryJson(): string {
  return JSON.stringify(
    {
      version: 1,
      updatedAt: new Date().toISOString(),
      count: buildCreatureRegistry().length,
      creatures: buildCreatureRegistry(),
    },
    null,
    2,
  );
}
