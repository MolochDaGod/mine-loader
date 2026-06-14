import {
  pgTable,
  text,
  integer,
  boolean,
  doublePrecision,
  jsonb,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * The authoritative, server-owned persistent world(s). Unlike `shared_worlds`
 * (a static snapshot stored behind a share code), a persistent world is a LIVE
 * world the server simulates: it owns the seed + authored scene and accumulates
 * runtime block edits over time. `id` is a stable room id (the first milestone
 * ships a single `"main"` world but the schema is keyed so more rooms can be
 * added later). `scene` holds the authored content (props/npcs/colliders/
 * triggers/paths/spawn) WITHOUT terrain block edits — those live, one row per
 * cell, in `world_block_edits` so they can be batched/flushed independently.
 */
export const persistentWorldsTable = pgTable("persistent_worlds", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  seed: integer("seed").notNull(),
  chunkIdx: integer("chunk_idx").notNull(),
  tod: doublePrecision("tod").notNull(),
  /** Authored scene JSON (props/npcs/colliders/triggers/paths/spawn). */
  scene: jsonb("scene").notNull(),
  /**
   * The Grudge player id that owns this world, or NULL for the always-on shared
   * public world (which is server-owned, not player-owned). Owners can rotate the
   * invite code; only owners + members may join a non-public world.
   */
  ownerId: text("owner_id"),
  /** When true the world is visible to / joinable by every signed-in player. */
  isPublic: boolean("is_public").notNull().default(false),
  /** Opaque code that lets a player join a private world (owner can rotate it). */
  inviteCode: text("invite_code").unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertPersistentWorldSchema = createInsertSchema(
  persistentWorldsTable,
).omit({ createdAt: true, updatedAt: true });
export type InsertPersistentWorld = z.infer<typeof insertPersistentWorldSchema>;
export type PersistentWorld = typeof persistentWorldsTable.$inferSelect;

/**
 * Authoritative terrain edits for a persistent world: one row per edited cell.
 * `type` is the block type name, or NULL when the cell was carved to air. The
 * composite (worldId, x, y, z) primary key makes a place/break an upsert and a
 * "reset to procedural" a delete, so the table is the canonical diff against the
 * seed-generated terrain. Flushed in batches from the in-memory world room.
 */
export const worldBlockEditsTable = pgTable(
  "world_block_edits",
  {
    worldId: text("world_id").notNull(),
    x: integer("x").notNull(),
    y: integer("y").notNull(),
    z: integer("z").notNull(),
    /** Block type name, or null when the cell was carved to air. */
    type: text("type"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.worldId, t.x, t.y, t.z] })],
);

export type WorldBlockEdit = typeof worldBlockEditsTable.$inferSelect;

/**
 * Per-player progress within a persistent world. Game saves were previously
 * client-only (localStorage); for the shared world the server owns progress so
 * it follows the account across devices. `data` holds inventory/stats/quests/
 * discovered/etc. as JSON; the last standing position is broken out into columns
 * for quick reads. Keyed by (playerId, worldId) so a player can have progress in
 * several worlds.
 */
export const playerWorldProgressTable = pgTable(
  "player_world_progress",
  {
    playerId: text("player_id").notNull(),
    worldId: text("world_id").notNull(),
    /** Inventory / stats / quests / discovered recipes / equipment etc. */
    data: jsonb("data").notNull(),
    posX: doublePrecision("pos_x"),
    posY: doublePrecision("pos_y"),
    posZ: doublePrecision("pos_z"),
    yaw: doublePrecision("yaw"),
    pitch: doublePrecision("pitch"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.playerId, t.worldId] })],
);

export type PlayerWorldProgress =
  typeof playerWorldProgressTable.$inferSelect;

/**
 * Membership of a (private/friend) persistent world. The always-on public world
 * needs no rows here — it's open to everyone. A private world gets one row for
 * its owner (`role: "owner"`) at creation, plus a row per player who joins via
 * an invite code (`role: "member"`). Server-side access checks consult this table
 * (plus `is_public` / `owner_id`) both on the lobby `join` endpoint AND on the
 * realtime WebSocket handshake, so an unauthorised id can never enter a room.
 */
export const worldMembersTable = pgTable(
  "world_members",
  {
    worldId: text("world_id").notNull(),
    playerId: text("player_id").notNull(),
    /** "owner" | "member" — only owner+member exist in this milestone. */
    role: text("role").notNull().default("member"),
    joinedAt: timestamp("joined_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.worldId, t.playerId] })],
);

export type WorldMember = typeof worldMembersTable.$inferSelect;
