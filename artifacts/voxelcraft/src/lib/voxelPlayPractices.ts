/**
 * Voxel play best practices — SSOT checklist used by bootstrap, avatar, AI.
 *
 * Characters (explorer / TVS / grudge6):
 *  - Always have a body (guest Explorer = Mixamo grudge_explorer, 1.8 m)
 *  - Signed-in play uses era=voxel UUID from Builder `/api/characters`
 *  - Prefer third person for readability of mesh + equipment
 *  - Locomotion via CharacterAnimator; one-shots never kill base forever
 *  - Weapons attach via bone alias lists (handR/handL)
 *
 * Enemies:
 *  - Role brain (foeBrains) scales stats; style picks anim pack
 *  - Boss stages shorten windup and add telegraphs
 *
 * HUD / flow:
 *  - Hold Q radial = combat top / harvest bottom
 *  - Last selected fleet character on every enter path
 *  - Loading phases: auth → roster → world generate → enter play
 */

export const VOXEL_PLAY_PRACTICES = {
  humanHeightM: 1.8,
  explorerCatalogKey: "grudge_explorer",
  explorerTargetHeight: 1.8,
  preferThirdPerson: true,
  skillSlots: 5,
  partySize: 4, // player + 3 crew
  loadingPhases: [
    "session",
    "roster",
    "assets",
    "terrain",
    "entities",
    "ready",
  ] as const,
} as const;

export type LoadingPhase = (typeof VOXEL_PLAY_PRACTICES.loadingPhases)[number];

export interface LoadingStatus {
  phase: LoadingPhase;
  pct: number;
  message: string;
}

export function loadingStatus(
  phase: LoadingPhase,
  detail?: string,
): LoadingStatus {
  const order = VOXEL_PLAY_PRACTICES.loadingPhases;
  const i = order.indexOf(phase);
  const pct = Math.round(((i + 0.5) / order.length) * 100);
  const labels: Record<LoadingPhase, string> = {
    session: "Signing in…",
    roster: "Loading characters…",
    assets: "Streaming voxel assets…",
    terrain: "Generating world…",
    entities: "Spawning explorers & foes…",
    ready: "Ready",
  };
  return {
    phase,
    pct: Math.min(99, pct),
    message: detail || labels[phase],
  };
}

/** Map engine progress (0–100) + mode into a friendlier load message. */
export function refineLoadMessage(pct: number, raw: string): string {
  const m = (raw || "").toLowerCase();
  if (pct >= 100 || m.includes("ready") || m.includes("done"))
    return "Entering world…";
  if (m.includes("char") || m.includes("model") || m.includes("avatar"))
    return "Loading explorers & meshes…";
  if (m.includes("terrain") || m.includes("chunk") || m.includes("height"))
    return "Sculpting terrain…";
  if (m.includes("prop") || m.includes("build") || m.includes("structure"))
    return "Placing buildings & props…";
  if (m.includes("npc") || m.includes("foe") || m.includes("patrol"))
    return "Waking creatures & AI…";
  if (m.includes("light") || m.includes("sky") || m.includes("cloud"))
    return "Lighting the realm…";
  if (pct < 20) return "Bootstrapping play session…";
  if (pct < 45) return "Streaming voxel assets…";
  if (pct < 70) return "Generating world…";
  if (pct < 90) return "Spawning entities…";
  return raw || "Almost ready…";
}
