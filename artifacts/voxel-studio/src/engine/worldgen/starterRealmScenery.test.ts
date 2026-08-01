import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ChunkWorld } from "../core/ChunkWorld";
import { createDefaultRegistry } from "../blocks/BlockRegistry";
import { sceneryUrl } from "../assets/modelCatalog";
import { TERRAIN } from "./Terrain";
import { buildStarterRealm } from "./StarterRealm";

// The starter map carries NO decorative GLB props — the TVS palette-strip pack
// and later the frontier dressing (stalls, lanterns, chair, mascot, totem) plus
// the smithy 28-weapon display were all removed at the user's request. Only
// functional GLBs remain (harbor dock pieces; the wagon/train/boats are placed
// by their own engine systems). Every scenery anchor the realm still emits must
// resolve to a real model URL (a broken kind silently becomes AssetManager's
// magenta fallback box) and rest on dry ground.

const PUBLIC_DIR = join(__dirname, "../../../public");

describe("starter realm scenery anchors", () => {
  const world = new ChunkWorld(createDefaultRegistry());
  world.suppressEdits = true;
  const realm = buildStarterRealm(world);
  world.suppressEdits = false;

  it("places no decorative props: no frontier dressing, no smithy weapon display, no scatter scenery", () => {
    const scatterKinds = new Set(["oakA", "oakB", "pineA", "pineB", "bush", "dead"]);
    const kinds = realm.scenery.map((a) => a.kind);
    const decorative = kinds.filter(
      (k) => k.startsWith("frontier") || /^weapon\d\d$/.test(k) || scatterKinds.has(k),
    );
    expect(
      decorative,
      "decorative GLB props must not be placed on the starter map",
    ).toEqual([]);
  });

  it("places no TVS palette-strip props anywhere (removed at user request)", () => {
    const tvs = realm.scenery.filter((a) => a.kind.startsWith("tvs"));
    expect(
      tvs.map((a) => a.kind),
      "TVS props must not be placed on the starter map",
    ).toEqual([]);
  });

  it("every anchor kind resolves to a model URL and the file exists locally", () => {
    const kinds = new Set(realm.scenery.map((a) => a.kind));
    for (const kind of kinds) {
      const url = sceneryUrl(kind);
      expect(url, `sceneryUrl(${kind}) returned null`).toBeTruthy();
      // Local (non-CDN) URLs point into public/ — verify the GLB is on disk.
      const rel = (url as string).replace(/^.*?\/assets\//, "assets/");
      expect(
        existsSync(join(PUBLIC_DIR, rel)),
        `${kind} -> ${url} not found under public/`,
      ).toBe(true);
    }
  });

  it("anchors sit on dry ground above sea level (except harbor deck pieces)", () => {
    const harborKinds = new Set(["dockLarge", "dockPier", "dockPlatform"]);
    for (const a of realm.scenery) {
      if (harborKinds.has(a.kind)) continue;
      expect(a.y, `${a.kind}@(${a.x},${a.z}) below sea`).toBeGreaterThan(TERRAIN.sea);
    }
  });

  it("player spawn is clear of the plaza centre", () => {
    const d = Math.hypot(realm.playerSpawn.x, realm.playerSpawn.z);
    expect(d).toBeGreaterThan(2.5);
  });

  it("still anchors the Court Wizard NPC north of the rail loop", () => {
    expect(realm.npcs.wizard, "missing wizard NPC anchor").toBeTruthy();
    expect(realm.npcs.wizard.z).toBeLessThan(-60);
  });
});
