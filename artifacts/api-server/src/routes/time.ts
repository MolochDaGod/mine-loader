/**
 * GET /api/time — fleet wall-clock game calendar (public).
 * Same formula as Warlords gameClock; not a second clock.
 */
import { Router, type IRouter } from "express";
import { getGameClockSnapshot } from "../lib/gameClock";

const router: IRouter = Router();

router.get("/time", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=5");
  res.json({
    ok: true,
    source: "gameClock",
    ...getGameClockSnapshot(),
  });
});

export default router;
