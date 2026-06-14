import { and, eq, sql } from "drizzle-orm";
import {
  db,
  persistentWorldsTable,
  worldBlockEditsTable,
  playerWorldProgressTable,
} from "@workspace/db";
import type { ProgressData, SceneBlob } from "@workspace/world-protocol";
import type { WorldState, PendingProgress } from "./room";

/** How many block-edit rows to upsert per statement (stays well under the
 *  Postgres bound parameter limit). */
const BLOCK_CHUNK = 1000;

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
    chunkIdx: 0,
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
