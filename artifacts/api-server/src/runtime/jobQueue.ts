/**
 * In-process background job queue + worker — the "worker" half of the runtime.
 *
 * Slow or fire-and-forget work (notably AI generation, e.g. the chat-to-dungeon
 * generator) is enqueued here instead of blocking an HTTP request: the request
 * returns a job id immediately and the client polls GET /api/jobs/{id}.
 *
 * Deliberately simple and in-memory (no external broker), matching the
 * single-Reserved-VM model: bounded concurrency, automatic retry, status
 * tracking, lifecycle events on the bus, and a graceful drain on shutdown.
 * Job results are ephemeral (lost on restart) — fine for regenerable AI output.
 */
import { randomUUID } from "node:crypto";
import { bus } from "./eventBus";
import { logger } from "../lib/logger";

export type JobStatus = "queued" | "running" | "completed" | "failed";

/** Public view of a job (no payload). */
export interface JobRecord {
  id: string;
  type: string;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  result: unknown;
  error: string | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
}

interface InternalJob extends JobRecord {
  payload: unknown;
}

export type JobHandler = (
  payload: unknown,
  ctx: { id: string; attempt: number },
) => Promise<unknown>;

/** Max jobs running at once. AI calls are I/O-bound, so a small cap is plenty. */
const CONCURRENCY = 2;
const DEFAULT_MAX_ATTEMPTS = 2;

const handlers = new Map<string, JobHandler>();
const jobs = new Map<string, InternalJob>();
const queue: string[] = [];

let active = 0;
let running = false;
let draining = false;

/** Register the handler that runs jobs of a given type. */
export function registerJobHandler(type: string, handler: JobHandler): void {
  handlers.set(type, handler);
}

/** Enqueue a job; returns its id. Throws if no handler is registered. */
export function enqueueJob(
  type: string,
  payload: unknown,
  opts?: { maxAttempts?: number },
): string {
  if (!handlers.has(type)) {
    throw new Error(`No handler registered for job type "${type}"`);
  }
  const id = randomUUID();
  jobs.set(id, {
    id,
    type,
    status: "queued",
    attempts: 0,
    maxAttempts: opts?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
    result: null,
    error: null,
    createdAt: Date.now(),
    startedAt: null,
    finishedAt: null,
    payload,
  });
  queue.push(id);
  bus.emit("job.enqueued", { id, type });
  pump();
  return id;
}

/** Public status snapshot for a job, or null if unknown/pruned. */
export function getJob(id: string): JobRecord | null {
  const j = jobs.get(id);
  if (!j) return null;
  const { payload: _payload, ...rec } = j;
  return rec;
}

/** Begin processing the queue. Call once at boot. */
export function startWorker(): void {
  running = true;
  pump();
}

function pump(): void {
  if (!running || draining) return;
  while (active < CONCURRENCY && queue.length > 0) {
    const id = queue.shift();
    if (!id) continue;
    const job = jobs.get(id);
    if (!job) continue;
    void runJob(job);
  }
}

async function runJob(job: InternalJob): Promise<void> {
  const handler = handlers.get(job.type);
  if (!handler) {
    job.status = "failed";
    job.error = `No handler for job type "${job.type}"`;
    job.finishedAt = Date.now();
    bus.emit("job.failed", { id: job.id, type: job.type, error: job.error });
    return;
  }

  active += 1;
  job.status = "running";
  job.attempts += 1;
  job.startedAt = job.startedAt ?? Date.now();
  bus.emit("job.started", { id: job.id, type: job.type });

  try {
    job.result = await handler(job.payload, {
      id: job.id,
      attempt: job.attempts,
    });
    job.status = "completed";
    job.finishedAt = Date.now();
    bus.emit("job.completed", {
      id: job.id,
      type: job.type,
      durationMs: job.finishedAt - (job.startedAt ?? job.finishedAt),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (job.attempts < job.maxAttempts) {
      logger.warn(
        { jobId: job.id, type: job.type, attempt: job.attempts, err },
        "Job failed, re-queued for retry",
      );
      job.status = "queued";
      queue.push(job.id);
    } else {
      job.status = "failed";
      job.error = message;
      job.finishedAt = Date.now();
      logger.error({ jobId: job.id, type: job.type, err }, "Job failed");
      bus.emit("job.failed", { id: job.id, type: job.type, error: message });
    }
  } finally {
    active -= 1;
    pump();
  }
}

/** Stop accepting new work and wait (up to timeout) for in-flight jobs. */
export async function drainJobs(timeoutMs = 5000): Promise<void> {
  draining = true;
  const start = Date.now();
  while (active > 0 && Date.now() - start < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Drop terminal (completed/failed) jobs older than maxAgeMs. Returns count. */
export function pruneJobs(maxAgeMs: number): number {
  const now = Date.now();
  let removed = 0;
  for (const [id, job] of jobs) {
    if (
      (job.status === "completed" || job.status === "failed") &&
      job.finishedAt !== null &&
      now - job.finishedAt > maxAgeMs
    ) {
      jobs.delete(id);
      removed += 1;
    }
  }
  return removed;
}

/** Live queue/worker stats (for /metrics). */
export function queueStats(): { queued: number; active: number; total: number } {
  return { queued: queue.length, active, total: jobs.size };
}

/** Test-only: reset all queue state. */
export function _resetQueue(): void {
  handlers.clear();
  jobs.clear();
  queue.length = 0;
  active = 0;
  running = false;
  draining = false;
}
