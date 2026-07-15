export type ModelKind = "character" | "prop" | "animal" | "tool";
/** Placement metadata for large "structure" props (houses, shops, villas…).
 *  Lets the site-preparation system level a terrain pad under the footprint
 *  and rotate the building so its door faces open, walkable ground. */
export interface StructureMeta {
    /** ground footprint in whole voxel blocks at scale 1 / yaw 0
     *  (w along local X, d along local Z). Derived from each GLB's bounding box
     *  scaled by targetHeight / bboxHeight (measured offline via gltf-transform);
     *  the FBX `building` footprint is estimated from its proportions. */
    footprint: {
        w: number;
        d: number;
    };
    /** which local footprint edge the door sits on (facing outward from that
     *  edge) plus its lateral offset in voxels from the edge's centre.
     *  NOTE: sides are reasoned from the models' front elevations, not yet
     *  visually verified in-engine — flip the side if a door ends up buried. */
    door: {
        side: "+x" | "-x" | "+z" | "-z";
        offset: number;
    };
}
export interface ModelDef {
    key: string;
    kind: ModelKind;
    format: "fbx" | "obj" | "glb" | "gltf" | "efjson";
    /** subfolder under /assets and the file name */
    dir: string;
    file: string;
    /** desired height in voxel blocks once placed in-world */
    targetHeight: number;
    /** force this texture (in the same dir) onto every material — used for
     *  MagicaVoxel/Synty palette characters whose per-part PNGs are missing.
     *  For `efjson` models this is the figure's (single) texture map. */
    paletteOverride?: string;
    /** extra yaw applied so the model faces a sensible default direction */
    yaw?: number;
    /** Epic Fight `efjson` only: extra animation-only JSON files in the same dir,
     *  each loaded as a named clip alongside the model's own embedded clip. */
    animationFiles?: {
        name: string;
        file: string;
    }[];
    /** large placeable buildings only: footprint + door metadata used by the
     *  site-preparation / smart-placement system. */
    structure?: StructureMeta;
}
export declare const CHARACTERS: ModelDef[];
export declare const PROPS: ModelDef[];
export declare const ANIMALS: ModelDef[];
export declare const CREATURES: ModelDef[];
export declare const TOOLS: ModelDef[];
export declare const WEAPONS: ModelDef[];
/** Lookup a model def by key across every catalog. */
export declare function findModelDef(key: string): ModelDef | undefined;
//# sourceMappingURL=modelCatalog.d.ts.map