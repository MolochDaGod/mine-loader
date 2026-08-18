import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, or, sql } from "drizzle-orm";
import {
  db,
  persistentWorldsTable,
  worldBlockEditsTable,
  playerWorldProgressTable,
  worldMembersTable,
} from "@workspace/db";
import type { ProgressData, SceneBlob } from "@workspace/world-protocol";
import type { WorldState, PendingProgress } from "./room";

/** How many block-edit rows to upsert per statement (stays well under the
 *  Postgres bound parameter limit). */
const BLOCK_CHUNK = 1000;

/** A lobby world as seen by a given player (what world rows + role look like to
 *  them, before live player counts are mixed in by the route). */
export interface VisibleWorld {
  id: string;
  name: string;
  isPublic: boolean;
  isOwner: boolean;
  /** World-generation seed — drives the pre-game overhead map preview. */
  seed: number;
  /** World size index into the engine's CHUNK_SIZES table. */
  chunkIdx: number;
  /** "owner" | "member" | null (null for a public world the player hasn't joined). */
  role: string | null;
  /** Only ever surfaced to the world's owner. */
  inviteCode: string | null;
}

/** Generate a short, URL-safe invite code for a private world. */
function makeInviteCode(): string {
  return randomBytes(9).toString("base64url");
}

/** Map a world row + the player's membership row into a VisibleWorld. */
function toVisibleWorld(
  world: typeof persistentWorldsTable.$inferSelect,
  playerId: string,
  role: string | null,
): VisibleWorld {
  const isOwner = world.ownerId === playerId;
  return {
    id: world.id,
    name: world.name,
    isPublic: world.isPublic,
    isOwner,
    seed: world.seed,
    chunkIdx: world.chunkIdx,
    role: isOwner ? "owner" : role,
    inviteCode: isOwner ? world.inviteCode : null,
  };
}

/** Load the persistent world row, creating it with a fresh random seed on first
 *  boot. Returns the world params + authored scene the room is built from. */
export async function loadOrCreateWorld(worldId: string): Promise<WorldState> {
  const [existing] = await db
    .select()
    .from(persistentWorldsTable)
    .where(eq(persistentWorldsTable.id, worldId))
    .limit(1);

  if (existing) {
    return {
      seed: existing.seed,
      chunkIdx: existing.chunkIdx,
      tod: existing.tod,
      scene: (existing.scene ?? {}) as SceneBlob,
    };
  }

  const fresh: WorldState = {
    seed: Math.floor(Math.random() * 1_000_000_000),
    // 7 = CHUNK_SIZES[7] = 1024^2 playable area (4x the prior 512^2 default).
    chunkIdx: 7,
    tod: 12,
    scene: {},
  };
  await db.insert(persistentWorldsTable).values({
    id: worldId,
    name: worldId,
    seed: fresh.seed,
    chunkIdx: fresh.chunkIdx,
    tod: fresh.tod,
    scene: fresh.scene,
  });
  return fresh;
}

/** Load every terrain edit for a world as [cellKey, type] pairs. */
export async function loadBlockEdits(
  worldId: string,
): Promise<[string, string | null][]> {
  const rows = await db
    .select({
      x: worldBlockEditsTable.x,
      y: worldBlockEditsTable.y,
      z: worldBlockEditsTable.z,
      type: worldBlockEditsTable.type,
    })
    .from(worldBlockEditsTable)
    .where(eq(worldBlockEditsTable.worldId, worldId));
  return rows.map((r) => [`${r.x},${r.y},${r.z}`, r.type] as [string, string | null]);
}

/** Load a player's stored progress for a world, or null if they have none. */
export async function loadProgress(
  playerId: string,
  worldId: string,
): Promise<ProgressData | null> {
  const [row] = await db
    .select()
    .from(playerWorldProgressTable)
    .where(
      and(
        eq(playerWorldProgressTable.playerId, playerId),
        eq(playerWorldProgressTable.worldId, worldId),
      ),
    )
    .limit(1);
  if (!row) return null;
  const pos =
    row.posX != null && row.posY != null && row.posZ != null
      ? {
          x: row.posX,
          y: row.posY,
          z: row.posZ,
          yaw: row.yaw ?? 0,
          pitch: row.pitch ?? 0,
        }
      : null;
  return { data: (row.data ?? {}) as SceneBlob, pos };
}

/** Batch-upsert terrain edits (place/break) for a world. */
export async function flushBlocks(
  worldId: string,
  rows: { x: number; y: number; z: number; type: string | null }[],
): Promise<void> {
  if (rows.length === 0) return;
  const now = new Date();
  for (let i = 0; i < rows.length; i += BLOCK_CHUNK) {
    const chunk = rows.slice(i, i + BLOCK_CHUNK);
    await db
      .insert(worldBlockEditsTable)
      .values(
        chunk.map((r) => ({
          worldId,
          x: r.x,
          y: r.y,
          z: r.z,
          type: r.type,
          updatedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [
          worldBlockEditsTable.worldId,
          worldBlockEditsTable.x,
          worldBlockEditsTable.y,
          worldBlockEditsTable.z,
        ],
        set: { type: sql`excluded.type`, updatedAt: now },
      });
  }
}

/** Persist a changed authored scene. */
export async function flushScene(
  worldId: string,
  scene: SceneBlob,
): Promise<void> {
  await db
    .update(persistentWorldsTable)
    .set({ scene, updatedAt: new Date() })
    .where(eq(persistentWorldsTable.id, worldId));
}

/** Persist changed world meta (seed/chunkIdx/tod + scene). */
export async function flushMeta(
  worldId: string,
  meta: WorldState,
): Promise<void> {
  await db
    .update(persistentWorldsTable)
    .set({
      seed: meta.seed,
      chunkIdx: meta.chunkIdx,
      tod: meta.tod,
      scene: meta.scene,
      updatedAt: new Date(),
    })
    .where(eq(persistentWorldsTable.id, worldId));
}

/**
 * Ensure the always-on shared world row exists and is marked public. Called once
 * at boot so the public world is joinable by every signed-in player without an
 * explicit membership row. Idempotent: creates the row with a fresh seed on the
 * very first boot, otherwise just (re)asserts `is_public`.
 */
export async function ensurePublicWorld(
  worldId: string,
  name: string,
): Promise<void> {
  await db
    .insert(persistentWorldsTable)
    .values({
      id: worldId,
      name,
      seed: Math.floor(Math.random() * 1_000_000_000),
      // 7 = CHUNK_SIZES[7] = 1024^2 playable area (4x the prior 512^2 default).
      chunkIdx: 7,
      tod: 12,
      scene: {},
      isPublic: true,
    })
    .onConflictDoUpdate({
      target: persistentWorldsTable.id,
      // Self-heal the shared world upward only — enlarging keeps existing block
      // edits in-bounds; GREATEST never shrinks a world someone already built in.
      set: {
        isPublic: true,
        chunkIdx: sql`GREATEST(${persistentWorldsTable.chunkIdx}, 7)`,
      },
    });
}

/**
 * Create a new private world owned by `ownerId`, seeded fresh, with an invite
 * code and an owner membership row. Returns it as a VisibleWorld for the owner.
 */
export async function createPrivateWorld(
  ownerId: string,
  name: string,
): Promise<VisibleWorld> {
  const id = randomUUID();
  const inviteCode = makeInviteCode();
  const [row] = await db
    .insert(persistentWorldsTable)
    .values({
      id,
      name,
      seed: Math.floor(Math.random() * 1_000_000_000),
      // 7 = CHUNK_SIZES[7] = 1024^2 playable area (4x the prior 512^2 default).
      chunkIdx: 7,
      tod: 12,
      scene: {},
      ownerId,
      isPublic: false,
      inviteCode,
    })
    .returning();
  await db
    .insert(worldMembersTable)
    .values({ worldId: id, playerId: ownerId, role: "owner" })
    .onConflictDoNothing();
  return toVisibleWorld(row, ownerId, "owner");
}

/** Rotate (regenerate) a world's invite code. Returns the new code, or null if
 *  the caller doesn't own the world. */
export async function rotateInviteCode(
  worldId: string,
  ownerId: string,
): Promise<string | null> {
  const code = makeInviteCode();
  const rows = await db
    .update(persistentWorldsTable)
    .set({ inviteCode: code, updatedAt: new Date() })
    .where(
      and(
        eq(persistentWorldsTable.id, worldId),
        eq(persistentWorldsTable.ownerId, ownerId),
      ),
    )
    .returning({ id: persistentWorldsTable.id });
  return rows.length ? code : null;
}

/** Load a persistent world row by id. */
export async function getWorldById(
  worldId: string,
): Promise<typeof persistentWorldsTable.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(persistentWorldsTable)
    .where(eq(persistentWorldsTable.id, worldId))
    .limit(1);
  return row ?? null;
}

export function bannedRecipeIdsFromScene(scene: unknown): string[] {
  if (!scene || typeof scene !== "object") return [];
  const rules = (scene as { rules?: { bannedRecipeIds?: unknown } }).rules;
  if (!Array.isArray(rules?.bannedRecipeIds)) return [];
  return rules.bannedRecipeIds
    .filter((id): id is string => typeof id === "string")
    .map((id) => id.trim().toLowerCase())
    .filter((id) => /^[a-z0-9_]{2,64}$/.test(id))
    .slice(0, 256);
}

export async function setWorldBannedRecipes(
  worldId: string,
  ownerId: string,
  bannedRecipeIds: string[],
): Promise<string[] | null> {
  const world = await getWorldById(worldId);
  if (!world || world.ownerId !== ownerId) return null;
  const cleaned = [...new Set(bannedRecipeIds.map((id) => id.trim().toLowerCase()))]
    .filter((id) => /^[a-z0-9_]{2,64}$/.test(id))
    .slice(0, 256);
  const scene = {
    ...((world.scene && typeof world.scene === "object" ? world.scene : {}) as Record<string, unknown>),
    rules: { bannedRecipeIds: cleaned },
  };
  await db
    .update(persistentWorldsTable)
    .set({ scene, updatedAt: new Date() })
    .where(eq(persistentWorldsTable.id, worldId));
  return cleaned;
}

/** Look up a private world by its invite code (null if none matches). */
export async function getWorldByInviteCode(
  code: string,
): Promise<typeof persistentWorldsTable.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(persistentWorldsTable)
    .where(eq(persistentWorldsTable.inviteCode, code))
    .limit(1);
  return row ?? null;
}

/** Add a player as a member of a world (no-op if already a member/owner). */
export async function addMember(
  worldId: string,
  playerId: string,
  role = "member",
): Promise<void> {
  await db
    .insert(worldMembersTable)
    .values({ worldId, playerId, role })
    .onConflictDoNothing();
}

/**
 * Whether `playerId` may enter `worldId`. True for any public world, the world's
 * owner, or a player with a membership row. Used on BOTH the lobby join endpoint
 * and the realtime WS handshake. A non-existent world is never accessible.
 */
export async function canAccessWorld(
  worldId: string,
  playerId: string,
): Promise<boolean> {
  const [world] = await db
    .select({
      isPublic: persistentWorldsTable.isPublic,
      ownerId: persistentWorldsTable.ownerId,
    })
    .from(persistentWorldsTable)
    .where(eq(persistentWorldsTable.id, worldId))
    .limit(1);
  if (!world) return false;
  if (world.isPublic) return true;
  if (world.ownerId === playerId) return true;
  const [member] = await db
    .select({ playerId: worldMembersTable.playerId })
    .from(worldMembersTable)
    .where(
      and(
        eq(worldMembersTable.worldId, worldId),
        eq(worldMembersTable.playerId, playerId),
      ),
    )
    .limit(1);
  return !!member;
}

/**
 * Every world visible to `playerId`: all public worlds, plus any world they own
 * or are a member of. A left join against the player's own membership row keeps
 * the result one row per world (and carries their role).
 */
export async function listVisibleWorlds(
  playerId: string,
): Promise<VisibleWorld[]> {
  const rows = await db
    .select({
      world: persistentWorldsTable,
      role: worldMembersTable.role,
    })
    .from(persistentWorldsTable)
    .leftJoin(
      worldMembersTable,
      and(
        eq(worldMembersTable.worldId, persistentWorldsTable.id),
        eq(worldMembersTable.playerId, playerId),
      ),
    )
    .where(
      or(
        eq(persistentWorldsTable.isPublic, true),
        eq(persistentWorldsTable.ownerId, playerId),
        eq(worldMembersTable.playerId, playerId),
      ),
    );
  return rows.map((r) => toVisibleWorld(r.world, playerId, r.role));
}

/** Upsert per-player progress rows for a world. */
export async function flushProgress(
  worldId: string,
  rows: PendingProgress[],
): Promise<void> {
  const now = new Date();
  for (const r of rows) {
    await db
      .insert(playerWorldProgressTable)
      .values({
        playerId: r.playerId,
        worldId,
        data: r.data,
        posX: r.pos?.x ?? null,
        posY: r.pos?.y ?? null,
        posZ: r.pos?.z ?? null,
        yaw: r.pos?.yaw ?? null,
        pitch: r.pos?.pitch ?? null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          playerWorldProgressTable.playerId,
          playerWorldProgressTable.worldId,
        ],
        set: {
          data: r.data,
          posX: r.pos?.x ?? null,
          posY: r.pos?.y ?? null,
          posZ: r.pos?.z ?? null,
          yaw: r.pos?.yaw ?? null,
          pitch: r.pos?.pitch ?? null,
          updatedAt: now,
        },
      });
  }
}
