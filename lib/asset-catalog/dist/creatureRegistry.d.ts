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
/** Full registry: CREATURES pack + naval cannon prop. */
export declare function buildCreatureRegistry(): CreatureRegistryRow[];
/** JSON seed payload for ObjectStore / D1 bulk upsert scripts. */
export declare function creatureRegistryJson(): string;
//# sourceMappingURL=creatureRegistry.d.ts.map