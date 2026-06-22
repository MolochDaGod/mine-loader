import { Router, type IRouter } from "express";
import { EnqueueAiJobBody, GetJobStatusResponse } from "@workspace/api-zod";
import { enqueueJob, getJob } from "../runtime/jobQueue";
import { AI_GENERATE } from "../ai/aiJobs";

const router: IRouter = Router();

// AI jobs are expensive; cap enqueues per client IP (open, like /npc/chat).
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

/** Enqueue an async AI generation job; returns immediately with a job id. */
router.post("/jobs/ai", (req, res) => {
  if (rateLimited(req.ip ?? "unknown")) {
    res.status(429).json({ error: "Too many requests. Slow down a moment." });
    return;
  }
  const parsed = EnqueueAiJobBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const id = enqueueJob(AI_GENERATE, parsed.data);
  res.status(202).json({ id, status: "queued" });
});

/** Poll a background job's status/result. */
router.get("/jobs/:id", (req, res) => {
  const job = getJob(req.params.id);
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }
  const body = GetJobStatusResponse.parse({
    id: job.id,
    type: job.type,
    status: job.status,
    attempts: job.attempts,
    result:
      job.result && typeof job.result === "object"
        ? (job.result as Record<string, unknown>)
        : null,
    error: job.error,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
  });
  res.json(body);
});

export default router;
