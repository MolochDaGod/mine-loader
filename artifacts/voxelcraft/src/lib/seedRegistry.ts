/**
 * Featured seed deployments — shared contract for Lobby cards + Open → Realms.
 * SSOT: this file. Keep `public/seed-deployments.json` + `docs/seed-deployments.json` in sync.
 *
 * Law: each featured overworld seed MUST be unique (duplicate seed = duplicate map).
 */

import { emptyScene } from "./editorTypes";
import { WORLD_FILE_FORMAT, type WorldFile } from "./worldShare";

export type SeedDeployMode = "seed-overworld" | "arena-shell";

export interface SeedDeployment {
  id: string;
  name: string;
  seed: number;
  chunkIdx: number;
  mode: SeedDeployMode;
  tags: string[];
  featured: boolean;
  blurb?: string;
  shellModel?: string;
}

/** Canonical featured list (also written to public/seed-deployments.json). */
export const FEATURED_SEED_DEPLOYMENTS: SeedDeployment[] = [
  {
    id: "grudge-plains",
    name: "Grudge Plains",
    seed: 42,
    chunkIdx: 5,
    mode: "seed-overworld",
    tags: ["plains", "starter"],
    featured: true,
    blurb: "Classic survival window — 16×16 MC chunks.",
  },
  {
    id: "survival-classic",
    name: "Survival Classic",
    seed: 4242,
    chunkIdx: 5,
    mode: "seed-overworld",
    tags: ["survival", "starter"],
    featured: true,
    blurb: "Second starter seed — not a clone of Grudge Plains.",
  },
  {
    id: "rugged-hills",
    name: "Rugged Hills",
    seed: 777,
    chunkIdx: 5,
    mode: "seed-overworld",
    tags: ["hills", "ore"],
    featured: true,
    blurb: "Steeper relief, denser ore pockets.",
  },
  {
    id: "coastal-seed",
    name: "Coastal Seed",
    seed: 1337,
    chunkIdx: 6,
    mode: "seed-overworld",
    tags: ["coast", "sail"],
    featured: true,
  },
  {
    id: "sector-02-tropical",
    name: "Sector 2 · Tropical",
    seed: 50194,
    chunkIdx: 4,
    mode: "arena-shell",
    tags: ["sector", "tropical"],
    featured: true,
    shellModel: "sector_02_tropical",
  },
  {
    id: "sector-08-skycastle",
    name: "Sector 8 · Sky Fortress",
    seed: 50776,
    chunkIdx: 4,
    mode: "arena-shell",
    tags: ["sector", "combat"],
    featured: true,
    shellModel: "sector_08_skycastle",
  },
  {
    id: "prefab-volcanic-ash",
    name: "Volcanic · Glowstone Mountain",
    seed: 88002,
    chunkIdx: 4,
    mode: "arena-shell",
    tags: ["volcanic", "hot-zone", "glowstone", "koth"],
    featured: true,
    shellModel: "glowstone_mountain",
  },
  {
    id: "prefab-volcanic-koth",
    name: "Volcanic · KOTH Peak",
    seed: 88100,
    chunkIdx: 4,
    mode: "arena-shell",
    tags: ["volcanic", "hot-zone", "koth"],
    featured: true,
    shellModel: "glowstone_mountain",
  },
  {
    id: "mc-survival-plains",
    name: "MC Survival Plains",
    seed: 42042,
    chunkIdx: 5,
    mode: "seed-overworld",
    tags: ["minecraft", "survival", "starter", "plains"],
    featured: true,
    blurb: "Grass/dirt/stone seed with ore pockets, planks loot, classic survival feel.",
  },
  {
    id: "mc-coastal-drowned",
    name: "MC Coastal Drowned",
    seed: 13371,
    chunkIdx: 6,
    mode: "seed-overworld",
    tags: ["minecraft", "coast", "combat", "sail"],
    featured: true,
    blurb: "Sand shore, boat, medkit loot, mutant drowned threat.",
  },
  {
    id: "mc-mine-rail",
    name: "MC Mine + Rail",
    seed: 7771,
    chunkIdx: 5,
    mode: "seed-overworld",
    tags: ["minecraft", "mine", "ore", "rail"],
    featured: true,
    blurb: "Stone depths, gold/diamond/iron ore, minecarts and rails.",
  },
  {
    id: "mc-adventure-kit",
    name: "MC Adventure Start",
    seed: 9001,
    chunkIdx: 5,
    mode: "seed-overworld",
    tags: ["minecraft", "kit", "adventure"],
    featured: true,
    blurb: "Starter kit landmark + build blocks + TNT hazard props.",
  },
];

export function featuredSeeds(): SeedDeployment[] {
  return FEATURED_SEED_DEPLOYMENTS.filter((d) => d.featured);
}

export function seedById(id: string): SeedDeployment | undefined {
  if (!id) return undefined;
  const key = id.toLowerCase().trim();
  return FEATURED_SEED_DEPLOYMENTS.find(
    (d) => d.id === id || d.id.toLowerCase() === key,
  );
}

/** Query string for Open → Realms handoff. */
export function seedDeployQuery(d: SeedDeployment): string {
  const q = new URLSearchParams({
    mode: d.mode,
    seed: String(d.seed),
    chunkIdx: String(d.chunkIdx),
    deploymentId: d.id,
  });
  if (d.shellModel) q.set("shell", d.shellModel);
  return q.toString();
}

/**
 * Build a playable WorldFile from a featured deployment.
 * Arena shells are lobby identity only — play is seed + chunk window (realm shell law).
 */
export function worldFileFromDeployment(d: SeedDeployment): WorldFile {
  return {
    format: WORLD_FILE_FORMAT,
    version: 1,
    name: d.name,
    createdAt: Date.now(),
    world: { seed: d.seed, chunkIdx: d.chunkIdx, tod: 12 },
    scene: emptyScene(),
  };
}
