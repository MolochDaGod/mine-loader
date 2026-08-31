/**
 * Grudge-style UUID helpers for harvest locations & instances.
 *
 * Conventions (fleet-aligned):
 *  - Location:  `hrvl_<uuid-v4>`  — stable map pin for a harvest site
 *  - Instance:  `hrvi_<uuid-v4>`  — live node in a scene (can respawn, same location)
 *  - Definition:`hrvd_<slug>`     — template id from the harvest catalog
 *  - Animal:    `hrva_<uuid-v4>`  — fauna that can flee / respawn
 *  - Scrap:     `hrvs_<uuid-v4>`  — wash-up / scrap piles
 *
 * Location UUIDs are deterministic when seeded from world seed + cell, so the
 * same map always yields the same harvest location ids across clients.
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type HarvestIdKind =
  | "location"
  | "instance"
  | "definition"
  | "animal"
  | "scrap";

const PREFIX: Record<HarvestIdKind, string> = {
  location: "hrvl_",
  instance: "hrvi_",
  definition: "hrvd_",
  animal: "hrva_",
  scrap: "hrvs_",
};

/** Crypto-random UUID v4 when available; falls back to Math.random. */
export function randomUuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // RFC4122-ish fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Deterministic UUID from a string seed (fnv1a → uuid layout). Stable across peers. */
export function uuidFromSeed(seed: string): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // expand with a second pass for more bits
  let h2 = 0x811c9dc5 >>> 0;
  for (let i = seed.length - 1; i >= 0; i--) {
    h2 ^= seed.charCodeAt(i);
    h2 = Math.imul(h2, 16777619);
  }
  const hex = (n: number, w: number) =>
    (n >>> 0).toString(16).padStart(w, "0").slice(-w);
  const a = hex(h, 8);
  const b = hex((h ^ h2) >>> 16, 4);
  const c = "4" + hex(h2, 4).slice(1); // version 4 nibble
  const d = ((8 + (h & 3)) << 12) | (h2 & 0x0fff);
  const e = hex(h ^ (h2 << 1), 12);
  return `${a}-${b}-${c}-${hex(d, 4)}-${e}`;
}

export function makeHarvestId(kind: HarvestIdKind, uuid?: string): string {
  if (kind === "definition") {
    const slug = (uuid ?? "unknown")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-|-$/g, "");
    return `${PREFIX.definition}${slug}`;
  }
  const id = uuid && UUID_RE.test(uuid) ? uuid : randomUuid();
  return `${PREFIX[kind]}${id}`;
}

export function parseHarvestId(
  id: string,
): { kind: HarvestIdKind; body: string } | null {
  for (const [kind, prefix] of Object.entries(PREFIX) as [HarvestIdKind, string][]) {
    if (id.startsWith(prefix)) {
      return { kind, body: id.slice(prefix.length) };
    }
  }
  return null;
}

export function isHarvestId(id: string, kind?: HarvestIdKind): boolean {
  const p = parseHarvestId(id);
  if (!p) return false;
  return kind ? p.kind === kind : true;
}

/**
 * Stable harvest *location* for a world cell / prop anchor.
 * Same worldSeed + grid coords → same hrvl_ id on every client.
 */
export function locationIdForCell(
  worldSeed: number | string,
  x: number,
  y: number,
  z: number,
  defSlug?: string,
): string {
  const key = `ws:${worldSeed}|x:${Math.floor(x)}|y:${Math.floor(y)}|z:${Math.floor(z)}|d:${defSlug ?? ""}`;
  return makeHarvestId("location", uuidFromSeed(key));
}

export function newInstanceId(): string {
  return makeHarvestId("instance");
}

export function newAnimalId(): string {
  return makeHarvestId("animal");
}

export function newScrapId(): string {
  return makeHarvestId("scrap");
}

export function definitionId(slug: string): string {
  return makeHarvestId("definition", slug);
}

/** FNV-1a 32 — same hash family as uuidFromSeed. */
export function hashSeed(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic 0..1 stream. Same seed → same sequence on every peer. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Chip / IK RNG keyed to the harvest instance (not Math.random, not player UUID).
 * Same `hrvi_` + hit index → same debris and fracture seed.
 */
export function rngForHarvestHit(instanceId: string, hitIndex = 0): () => number {
  return mulberry32(hashSeed(`${instanceId}|h:${hitIndex}`));
}

/** Stable live instance for a location pin — generation bumps on full replace. */
export function instanceIdForLocation(
  locationId: string,
  generation = 0,
): string {
  return makeHarvestId("instance", uuidFromSeed(`${locationId}|g:${generation}`));
}
