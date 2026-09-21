import { Router, type IRouter } from "express";
import {
  CreateLobbyWorldBody,
  CreateLobbyWorldResponse,
  GetLobbyWorldsResponse,
  JoinLobbyWorldBody,
  JoinLobbyWorldResponse,
  RotateLobbyInviteResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import {
  extractSessionToken,
  verifyGrudgeSession,
} from "../lib/grudge";
import {
  listVisibleWorlds,
  createPrivateWorld,
  rotateInviteCode,
  getWorldByInviteCode,
  addMember,
  getWorldById,
  bannedRecipeIdsFromScene,
  setWorldBannedRecipes,
  canAccessWorld,
  type VisibleWorld,
} from "../world/persistence";
import { getRoomPlayerCount } from "../world/server";

const router: IRouter = Router();

/** Per-account cap on owned private worlds, so the table can't be flooded. */
const MAX_OWNED_WORLDS = 20;

/** Mix the live (in-memory) player count into a stored VisibleWorld. */
function withCount(world: VisibleWorld) {
  return {
    id: world.id,
    name: world.name,
    isPublic: world.isPublic,
    isOwner: world.isOwner,
    seed: world.seed,
    chunkIdx: world.chunkIdx,
    role: world.role ?? undefined,
    inviteCode: world.inviteCode ?? undefined,
    playerCount: getRoomPlayerCount(world.id),
  };
}

/** Every world the authenticated player can see (public + owned + joined). */
router.get("/lobby/worlds", async (req, res) => {
  // Optional auth: extract token but don't require it
  const token = extractSessionToken({
    authorization: req.headers.authorization,
    "x-session-token": req.headers["x-session-token"] as
      | string
      | string[]
      | undefined,
  });

  // Guest users (no valid token) see empty list
  if (!token) {
    res.json({ worlds: [] });
    return;
  }

  const user = await verifyGrudgeSession(token);
  if (!user) {
    res.json({ worlds: [] });
    return;
  }

  // Authenticated user: load their visible worlds
  try {
    const worlds = await listVisibleWorlds(user.id);
    // Public world(s) first, then the player's own, then alphabetical.
    worlds.sort((a, b) => {
      if (a.isPublic !== b.isPublic) return a.isPublic ? -1 : 1;
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    const body = GetLobbyWorldsResponse.parse({
      worlds: worlds.map(withCount),
    });
    res.json(body);
  } catch (err) {
    req.log.error({ err }, "Failed to list lobby worlds");
    res.status(500).json({ error: "Failed to list worlds" });
  }
});

/** Create a new private world owned by the authenticated player. */
router.post("/lobby/worlds", requireAuth, async (req, res) => {
  const player = req.player!;
  const parsed = CreateLobbyWorldBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid world name" });
    return;
  }
  const name = parsed.data.name.trim();
  if (!name) {
    res.status(400).json({ error: "World name cannot be empty" });
    return;
  }

  try {
    const owned = (await listVisibleWorlds(player.id)).filter((w) => w.isOwner);
    if (owned.length >= MAX_OWNED_WORLDS) {
      res
        .status(400)
        .json({ error: "You've reached the maximum number of worlds" });
      return;
    }
    const world = await createPrivateWorld(player.id, name);
    const body = CreateLobbyWorldResponse.parse(withCount(world));
    res.json(body);
  } catch (err) {
    req.log.error({ err }, "Failed to create private world");
    res.status(500).json({ error: "Failed to create world" });
  }
});

/** Generate / rotate the invite code for a world the player owns. */
router.post("/lobby/worlds/:id/invite", requireAuth, async (req, res) => {
  const player = req.player!;
  const worldId = String(req.params.id);
  try {
    const code = await rotateInviteCode(worldId, player.id);
    if (!code) {
      res
        .status(403)
        .json({ error: "Only the world owner can change the invite code" });
      return;
    }
    const body = RotateLobbyInviteResponse.parse({ inviteCode: code });
    res.json(body);
  } catch (err) {
    req.log.error({ err }, "Failed to rotate invite code");
    res.status(500).json({ error: "Failed to update invite code" });
  }
});

/** Join a private world by invite code (idempotent for an existing member). */
router.post("/lobby/join", requireAuth, async (req, res) => {
  const player = req.player!;
  const parsed = JoinLobbyWorldBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid invite code" });
    return;
  }
  const code = parsed.data.code.trim();
  if (!code) {
    res.status(400).json({ error: "Invite code cannot be empty" });
    return;
  }

  try {
    const world = await getWorldByInviteCode(code);
    if (!world) {
      res.status(404).json({ error: "That invite code is no longer valid" });
      return;
    }
    const isOwner = world.ownerId === player.id;
    if (!isOwner) await addMember(world.id, player.id);
    const body = JoinLobbyWorldResponse.parse(
      withCount({
        id: world.id,
        name: world.name,
        isPublic: world.isPublic,
        isOwner,
        seed: world.seed,
        chunkIdx: world.chunkIdx,
        role: isOwner ? "owner" : "member",
        inviteCode: isOwner ? world.inviteCode : null,
      }),
    );
    res.json(body);
  } catch (err) {
    req.log.error({ err }, "Failed to join world by invite");
    res.status(500).json({ error: "Failed to join world" });
  }
});

router.get("/lobby/worlds/:id/rules", requireAuth, async (req, res) => {
  const player = req.player!;
  const worldId = String(req.params.id);
  try {
    if (!(await canAccessWorld(worldId, player.id))) {
      res.status(403).json({ error: "No access to this world" });
      return;
    }
    const world = await getWorldById(worldId);
    if (!world) {
      res.status(404).json({ error: "World not found" });
      return;
    }
    res.json({
      worldId,
      bannedRecipeIds: bannedRecipeIdsFromScene(world.scene),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to read world recipe rules");
    res.status(500).json({ error: "Failed to read world rules" });
  }
});

router.post("/lobby/worlds/:id/rules", requireAuth, async (req, res) => {
  const player = req.player!;
  const worldId = String(req.params.id);
  const raw = req.body?.bannedRecipeIds;
  const ids = Array.isArray(raw)
    ? raw.filter((id: unknown): id is string => typeof id === "string")
    : [];
  try {
    const banned = await setWorldBannedRecipes(worldId, player.id, ids);
    if (!banned) {
      res.status(403).json({ error: "Only the world owner can ban recipes" });
      return;
    }
    res.json({ worldId, bannedRecipeIds: banned });
  } catch (err) {
    req.log.error({ err }, "Failed to set world recipe rules");
    res.status(500).json({ error: "Failed to set world rules" });
  }
});

export default router;
