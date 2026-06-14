import { Router, type IRouter } from "express";
import { GetMeResponse } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

/**
 * Returns the authenticated player's server-side profile. `requireAuth` has
 * already verified the Grudge session token and upserted `req.player`.
 */
router.get("/me", requireAuth, (req, res) => {
  const player = req.player;
  if (!player) {
    // Should never happen — requireAuth guarantees it — but keep TS happy.
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const body = GetMeResponse.parse({
    id: player.id,
    grudgeId: player.grudgeId ?? undefined,
    username: player.username ?? undefined,
    displayName: player.displayName,
  });
  res.json(body);
});

export default router;
