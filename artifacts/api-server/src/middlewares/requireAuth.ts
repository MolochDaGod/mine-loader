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
  activeCharacterId: string | null;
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
async function upsertPlayer(
  user: GrudgeUser,
  activeCharacterId?: string | null,
): Promise<AuthedPlayer> {
  const displayName = user.displayName ?? user.username ?? user.id;
  const now = new Date();
  const values = {
    id: user.id,
    grudgeId: user.grudgeId ?? null,
    username: user.username ?? null,
    displayName,
    activeCharacterId: activeCharacterId ?? null,
    lastSeenAt: now,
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
        lastSeenAt: now,
        updatedAt: now,
        ...(activeCharacterId
          ? { activeCharacterId }
          : {}),
      },
    });
  return {
    id: values.id,
    grudgeId: values.grudgeId,
    username: values.username,
    displayName: values.displayName,
    activeCharacterId: values.activeCharacterId,
  };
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
    // Optional Builder hero UUID from client handoff headers (Bearer still SSOT for identity)
    const charHeader = req.headers["x-character-id"] ?? req.headers["x-active-character-id"];
    const activeCharacterId =
      typeof charHeader === "string" && charHeader.trim()
        ? charHeader.trim()
        : null;
    req.player = await upsertPlayer(user, activeCharacterId);
  } catch (err) {
    req.log.error({ err }, "Failed to upsert player profile");
    res.status(500).json({ error: "Could not load player profile" });
    return;
  }
  next();
}
