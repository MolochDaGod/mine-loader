import type { Request, Response, NextFunction } from "express";
import { db, playersTable } from "@workspace/db";
import {
  verifyGrudgeSession,
  extractSessionToken,
  type GrudgeUser,
} from "../lib/grudge";

/** The server-side player attached to an authenticated request. */
export interface AuthedPlayer {
  id: string;
  grudgeId: string | null;
  username: string | null;
  displayName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      player?: AuthedPlayer;
    }
  }
}

/** Upsert the verified Grudge identity into our `players` table. */
async function upsertPlayer(user: GrudgeUser): Promise<AuthedPlayer> {
  const displayName = user.displayName ?? user.username ?? user.id;
  const values = {
    id: user.id,
    grudgeId: user.grudgeId ?? null,
    username: user.username ?? null,
    displayName,
  };
  await db
    .insert(playersTable)
    .values(values)
    .onConflictDoUpdate({
      target: playersTable.id,
      set: {
        grudgeId: values.grudgeId,
        username: values.username,
        displayName: values.displayName,
        updatedAt: new Date(),
      },
    });
  return values;
}

/**
 * Express middleware that authenticates the request against Grudge ID. On
 * success it upserts the player profile and attaches `req.player`; otherwise it
 * responds 401 and the handler never runs.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractSessionToken({
    authorization: req.headers.authorization,
    "x-session-token": req.headers["x-session-token"] as
      | string
      | string[]
      | undefined,
  });

  const user = await verifyGrudgeSession(token);
  if (!user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  try {
    req.player = await upsertPlayer(user);
  } catch (err) {
    req.log.error({ err }, "Failed to upsert player profile");
    res.status(500).json({ error: "Could not load player profile" });
    return;
  }
  next();
}
