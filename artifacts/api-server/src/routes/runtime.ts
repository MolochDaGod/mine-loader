import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  ReadinessCheckResponse,
  GetRuntimeMetricsResponse,
} from "@workspace/api-zod";
import { eventCounts } from "../runtime/eventLog";
import { queueStats } from "../runtime/jobQueue";

const router: IRouter = Router();

/**
 * Readiness probe: distinct from /healthz (liveness). Verifies the database is
 * actually reachable and returns 503 when it isn't, so a load balancer / deploy
 * health gate can hold traffic until dependencies are up.
 */
router.get("/readyz", async (req, res) => {
  let database = false;
  try {
    await db.execute(sql`select 1`);
    database = true;
  } catch (err) {
    req.log.error({ err }, "Readiness DB check failed");
  }
  const body = ReadinessCheckResponse.parse({
    status: database ? "ready" : "degraded",
    checks: { database },
    uptimeSeconds: Math.round(process.uptime()),
  });
  res.status(database ? 200 : 503).json(body);
});

/** Runtime observability: uptime + event-bus counters + job-queue stats. */
router.get("/metrics", (_req, res) => {
  const body = GetRuntimeMetricsResponse.parse({
    uptimeSeconds: Math.round(process.uptime()),
    events: eventCounts(),
    jobs: queueStats(),
  });
  res.json(body);
});

export default router;
