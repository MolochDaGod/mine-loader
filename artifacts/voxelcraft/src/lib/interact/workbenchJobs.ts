/**
 * Timed station / refinery jobs (uMMORPG craft-time → web).
 * Lumber, ore, mystic, cooking, crafting — assignable to RTS units.
 */

import type {
  WorkbenchJobDef,
  WorkbenchJobFamily,
  WorkbenchJobInstance,
} from "./types";

export const WORKBENCH_JOBS: WorkbenchJobDef[] = [
  {
    family: "lumber",
    name: "Mill lumber",
    emoji: "🪵",
    profession: "woodcutting",
    durationSec: 12,
    input: { itemId: "oak_log", count: 2 },
    output: {
      itemId: "plank",
      name: "Planks",
      emoji: "🧱",
      count: 4,
    },
    xp: 18,
  },
  {
    family: "ore",
    name: "Smelt ore",
    emoji: "⛏️",
    profession: "mining",
    durationSec: 16,
    input: { itemId: "iron_ingot", count: 1 },
    output: {
      itemId: "iron_ingot",
      name: "Refined Iron",
      emoji: "⚙️",
      count: 2,
    },
    xp: 22,
  },
  {
    family: "mystic",
    name: "Distill essence",
    emoji: "✨",
    profession: "herbalism",
    durationSec: 20,
    input: { itemId: "health_potion", count: 1 },
    output: {
      itemId: "mystic_essence",
      name: "Mystic Essence",
      emoji: "💜",
      count: 1,
    },
    xp: 30,
  },
  {
    family: "cooking",
    name: "Cook meal",
    emoji: "🍲",
    profession: "farming",
    durationSec: 10,
    input: { itemId: "apple", count: 1 },
    output: {
      itemId: "cooked_meal",
      name: "Cooked Meal",
      emoji: "🍖",
      count: 1,
    },
    xp: 14,
  },
  {
    family: "crafting",
    name: "Assemble kit",
    emoji: "🔧",
    profession: "building",
    durationSec: 18,
    input: { itemId: "stick", count: 4 },
    output: {
      itemId: "craft_kit",
      name: "Craft Kit",
      emoji: "🧰",
      count: 1,
    },
    xp: 20,
  },
];

const BY_FAMILY = new Map(WORKBENCH_JOBS.map((j) => [j.family, j]));

export function getJobDef(family: WorkbenchJobFamily): WorkbenchJobDef | undefined {
  return BY_FAMILY.get(family);
}

export function jobFamilyFromAction(
  actionId: string,
): WorkbenchJobFamily | null {
  if (actionId === "start_job_lumber") return "lumber";
  if (actionId === "start_job_ore") return "ore";
  if (actionId === "start_job_mystic") return "mystic";
  if (actionId === "start_job_cooking") return "cooking";
  if (actionId === "start_job_crafting") return "crafting";
  return null;
}

let _jobSeq = 0;
export function startJob(
  family: WorkbenchJobFamily,
  stationId: string,
  nowMs: number,
  unitId?: string,
  skillLevel = 1,
): WorkbenchJobInstance | null {
  const def = getJobDef(family);
  if (!def) return null;
  // Higher skill slightly speeds jobs (uMMORPG craft speed feel)
  const scale = Math.max(0.45, 1 - (Math.max(1, skillLevel) - 1) * 0.03);
  const dur = def.durationSec * scale * 1000;
  return {
    id: `job_${++_jobSeq}_${family}`,
    family,
    stationId,
    startedAt: nowMs,
    endsAt: nowMs + dur,
    unitId,
    status: "running",
  };
}

export function jobProgress01(job: WorkbenchJobInstance, nowMs: number): number {
  if (job.status === "done") return 1;
  if (job.status === "cancelled") return 0;
  const span = Math.max(1, job.endsAt - job.startedAt);
  return Math.max(0, Math.min(1, (nowMs - job.startedAt) / span));
}

/** Advance jobs; returns completed ones for reward grant. */
export function tickJobs(
  jobs: WorkbenchJobInstance[],
  nowMs: number,
): { running: WorkbenchJobInstance[]; completed: WorkbenchJobInstance[] } {
  const running: WorkbenchJobInstance[] = [];
  const completed: WorkbenchJobInstance[] = [];
  for (const j of jobs) {
    if (j.status !== "running") continue;
    if (nowMs >= j.endsAt) {
      completed.push({ ...j, status: "done" });
    } else {
      running.push(j);
    }
  }
  return { running, completed };
}
