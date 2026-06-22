import { createServer } from "node:http";
import { ensureBlockCatalog } from "@workspace/db";
import app from "./app";
import { logger } from "./lib/logger";
import { attachWorldServer } from "./world/server";
import { getConfig } from "./config/env";
import { bus } from "./runtime/eventBus";
import { installEventLog } from "./runtime/eventLog";
import {
  startWorker,
  pruneJobs,
  drainJobs,
  queueStats,
} from "./runtime/jobQueue";
import { schedule, stopAllSchedules } from "./runtime/scheduler";
import { onShutdown, installSignalHandlers } from "./runtime/lifecycle";
import { registerAiJobs } from "./ai/aiJobs";

// Validate configuration once, up front, so a misconfigured deploy fails fast
// with a single clear message instead of a confusing crash on first request.
const config = getConfig();

// Fan every bus event into the debug log + the /metrics counters.
installEventLog();

// Register background job handlers, then start the worker pump.
registerAiJobs();
startWorker();

// Reap terminal (completed/failed) job records so the in-memory store can't grow
// unbounded over a long-lived Reserved-VM process.
const JOB_RETENTION_MS = 10 * 60_000;
schedule("job-prune", 60_000, () => {
  const removed = pruneJobs(JOB_RETENTION_MS);
  if (removed) logger.debug({ removed }, "Pruned terminal jobs");
});

// Shutdown order (hooks run in registration order): stop the scheduler so no new
// prune/background work is kicked off, then best-effort drain in-flight jobs, then
// (registered below by attachWorldServer) flush the world, then close HTTP last.
onShutdown("scheduler", () => {
  stopAllSchedules();
});
onShutdown("job-worker", async () => {
  await drainJobs(5_000);
  const { active, queued } = queueStats();
  if (active > 0 || queued > 0) {
    logger.warn(
      { active, queued },
      "Job worker drain timed out; abandoning pending jobs",
    );
  }
});

// Host the Express app on a raw HTTP server so we can also serve the realtime
// persistent-world WebSocket on the same port (it shares the `/api` proxy route).
const server = createServer(app);
attachWorldServer(server);

// Idempotent, count-gated reference-data seed: a fresh/partial production DB
// self-heals the 250-block catalog on boot without a manual seed step. Runs
// non-blocking so a slow DB never delays listen / the health probe.
void ensureBlockCatalog()
  .then(({ seeded, count }) => {
    logger.info(
      { seeded, count },
      seeded ? "Block catalog seeded" : "Block catalog already present",
    );
  })
  .catch((err) => {
    logger.error({ err }, "Failed to ensure block catalog");
  });

// Central graceful shutdown: the world server registers its flush hook itself
// (in attachWorldServer); the http close runs last so in-flight requests finish.
onShutdown("http-server", () => {
  return new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});
installSignalHandlers();

server.listen(config.port, () => {
  logger.info({ port: config.port }, "Server listening");
  bus.emit("server.ready", { port: config.port });
});

server.on("error", (err) => {
  logger.error({ err }, "Error listening on port");
  process.exit(1);
});
