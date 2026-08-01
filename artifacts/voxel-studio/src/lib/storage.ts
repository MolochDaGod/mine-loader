const KEY = "voxelforge.project.v1";
const WGV_KEY = "voxelforge.worldgen.v1";

/**
 * Starter-world generation version. Bump when Hearthmere worldgen changes so
 * meaningfully that stale saved worlds should be regenerated instead of
 * loaded (saved projects are full voxel snapshots — they never pick up
 * worldgen fixes on their own).
 *
 * v2: smithy/shop props recolored (were solid black), meteorite blobs
 *     removed, town texture pass.
 * v3: purge saves poisoned by the v2 stamping hole — a session that loaded a
 *     pre-v2 world (black voxelized-prop patches, meteorite crash sites) and
 *     then saved would re-stamp the stale snapshot as v2, making it survive
 *     every reload. `saveProject` now stamps the version that was valid when
 *     the world was loaded, so this cannot recur.
 * v4: town rebuilt with TVS voxel props — fountain plaza, market row,
 *     farmstead, north gate, watchtowers; new street plan + building
 *     positions; player spawn moved off the fountain.
 * v5: streets/plaza recobbled with a hashed multi-tone stone palette; train
 *     stop "Hearthmere Central" renamed "Town Central".
 * v6: streets/plaza/training-yard floors switched to staggered wood-plank
 *     boardwalk decking (user request — the stone read as untextured blobs).
 * v7: Castle Ward built north of the rail loop — knights keep, gatehouse,
 *     curtain walls, flanking towers, banners, courtyard furniture, a
 *     cathedral + graveyard wing and a wizards' stone circle (TVS packs),
 *     plus the new Court Wizard NPC and a plank road out the north gate.
 * v8: mineable underground strata beneath all natural terrain — depth-gated
 *     ore pockets (coal/iron/gold/lapis/redstone/diamond), lava pools near
 *     the floor, an unbreakable bedrock layer at y=0, and an open test
 *     quarry east of town exposing the veins.
 * v9: removed all TVS palette-strip GLB scenery from the starter map (plaza
 *     fountain/lampposts/statue, market stalls, inn-yard carriage, village
 *     trees, north gate, rangers camp, farm crops/barn/windmill/fence, the
 *     wizards-tower + sword-in-stone landmarks and the entire Castle Ward);
 *     nature now scatters over the former ward plateau.
 * v10: removed the countryside rock outcrops (gray voxel mounds) and all GLB
 *     scatter scenery (hero trees, bushes, dead trees) plus the frontier
 *     market dressing and the smithy weapon display (user request — they
 *     read as ugly unusable blobs); voxel forests remain.
 * v11: seeded worlds + altitude-banded biome forests — each world has a
 *     persistent terrain seed (new key `voxelforge.worldseed.v1`) driving the
 *     hill/detail noise, forest scatter, and ore layout; forests are now
 *     altitude-zoned (mixed oak/autumn/golden lowland woods, pine slopes,
 *     sparse pines at the treeline, bare snow caps, no trees on beaches)
 *     with trunk spacing.
 */
export const WORLDGEN_VERSION = 11;

/**
 * The worldgen version of the world currently held in memory. Set by
 * `loadProject` (accepted save = its stamped version; discarded/absent save =
 * current version, because the caller regenerates fresh). `saveProject`
 * stamps THIS — never blindly the current constant — so a stale world kept
 * alive in an open session can never re-stamp itself as current and dodge
 * the regeneration gate after a version bump.
 */
let sessionWorldVersion: number | null = null;

export function saveProject(json: string): void {
  try {
    // Version first: if the (larger) project write then fails on quota, a
    // stale KEY + fresh WGV_KEY just reloads the old world — whereas the
    // reverse order (fresh KEY + stale WGV_KEY) would delete the save on the
    // next load. If no provenance was established this module lifetime (e.g.
    // the module was hot-swapped into a session that loaded under older
    // code), leave the existing stamp untouched — never invent a fresh one.
    if (sessionWorldVersion !== null) {
      localStorage.setItem(WGV_KEY, String(sessionWorldVersion));
    }
    localStorage.setItem(KEY, json);
  } catch {
    /* quota or unavailable */
  }
}

export function loadProject(): string | null {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === null) {
      sessionWorldVersion = WORLDGEN_VERSION;
      return null;
    }
    // Regenerate outdated worlds: a snapshot from an older worldgen keeps its
    // baked-in problems (black props, removed landmarks) forever if loaded.
    const stamped = localStorage.getItem(WGV_KEY);
    if (stamped !== String(WORLDGEN_VERSION)) {
      // Stash rather than destroy: the stale snapshot moves to a backup key
      // (one per old version) in case the user built something they miss.
      try {
        localStorage.setItem(`voxelforge.project.backup.v${stamped ?? "0"}`, saved);
      } catch {
        /* quota — the backup is best-effort */
      }
      localStorage.removeItem(KEY);
      localStorage.removeItem(WGV_KEY);
      sessionWorldVersion = WORLDGEN_VERSION;
      return null;
    }
    sessionWorldVersion = WORLDGEN_VERSION;
    return saved;
  } catch {
    return null;
  }
}

export function clearProject(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(WGV_KEY);
    sessionWorldVersion = WORLDGEN_VERSION;
    // "New World" means a genuinely new world: roll a fresh terrain seed so
    // the regenerated countryside (hills, forests, ore veins) is different.
    rollWorldSeed();
  } catch {
    /* ignore */
  }
}

// ------------------------------------------------------------- world seed
/**
 * The world seed drives the terrain noise, forest scatter, and ore layout of
 * the regenerated starter world (the town/rail/island ring stay fixed). It is
 * persisted separately from the voxel snapshot so a reload — or a worldgen
 * version bump that regenerates the world — reproduces the SAME landscape,
 * while "New World" rolls a fresh one.
 */
const SEED_KEY = "voxelforge.worldseed.v1";

/** Current world seed; rolls (and persists) one on first ever load. */
export function loadWorldSeed(): number {
  try {
    const raw = localStorage.getItem(SEED_KEY);
    const n = raw === null ? NaN : Number(raw);
    if (Number.isInteger(n) && n > 0) return n;
  } catch {
    /* unavailable — fall through to a fresh roll */
  }
  return rollWorldSeed();
}

/** Roll + persist a fresh random world seed (positive 31-bit int). */
export function rollWorldSeed(): number {
  const seed = (Math.floor(Math.random() * 0x7fffffff) | 0) + 1;
  try {
    localStorage.setItem(SEED_KEY, String(seed));
  } catch {
    /* quota or unavailable — the in-memory value still applies this session */
  }
  return seed;
}

const SCENERY_REMOVED_KEY = "voxelforge.scenery.removed.v1";

/**
 * Scenery props (decorative GLB models — stalls, lamps, trees, docks...) are
 * regenerated deterministically from worldgen anchors every load, so deleting
 * one must be remembered separately from the voxel snapshot. This is the list
 * of removed anchor keys (`kind@x,z`); the engine skips them on load.
 */
export function loadRemovedScenery(): string[] {
  try {
    const raw = localStorage.getItem(SCENERY_REMOVED_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(arr) ? arr.filter((s): s is string => typeof s === "string") : [];
  } catch {
    return [];
  }
}

export function addRemovedScenery(key: string): void {
  try {
    const list = loadRemovedScenery();
    if (!list.includes(key)) {
      list.push(key);
      localStorage.setItem(SCENERY_REMOVED_KEY, JSON.stringify(list));
    }
  } catch {
    /* persistence is best-effort */
  }
}

export function clearRemovedScenery(): void {
  try {
    localStorage.removeItem(SCENERY_REMOVED_KEY);
  } catch {
    /* ignore */
  }
}

const GAME_UI_KEY = "voxelforge.gameui.v1";

export function saveGameUi(json: string): void {
  try {
    localStorage.setItem(GAME_UI_KEY, json);
  } catch {
    /* quota or unavailable */
  }
}

export function loadGameUi(): string | null {
  try {
    return localStorage.getItem(GAME_UI_KEY);
  } catch {
    return null;
  }
}
