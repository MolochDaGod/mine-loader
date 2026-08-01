/**
 * Featured seed deployments — shared contract for Lobby cards + Open → Realms.
 * Mirrors docs/seed-deployments.json (bundled at build time).
 */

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
    seed: 42,
    chunkIdx: 5,
    mode: "seed-overworld",
    tags: ["survival", "starter"],
    featured: true,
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
];

export function featuredSeeds(): SeedDeployment[] {
  return FEATURED_SEED_DEPLOYMENTS.filter((d) => d.featured);
}

export function seedById(id: string): SeedDeployment | undefined {
  return FEATURED_SEED_DEPLOYMENTS.find((d) => d.id === id);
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
