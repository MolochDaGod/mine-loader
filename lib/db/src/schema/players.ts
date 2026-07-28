import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * Server-side player profile. The primary key `id` is the authenticated Grudge
 * user id (stable across devices/sessions). `grudgeId` is the human-facing
 * GRUDGE-… identifier, `username` the login handle, and `displayName` what we
 * show in-game. The row is upserted on the first authenticated request.
 *
 * Characters / bag / wallet are NOT stored here — those live on Builder Postgres
 * (grudge-api-production). This table is a Realms cache of the Grudge identity
 * plus optional active Builder character UUID for world join handoff.
 */
export const playersTable = pgTable("players", {
  id: text("id").primaryKey(),
  grudgeId: text("grudge_id"),
  username: text("username"),
  displayName: text("display_name").notNull(),
  /**
   * Selected Builder character UUID (fleet heroes on grudge-api Postgres).
   * Optional cache so lobby/WS can attach a hero without re-querying Builder.
   */
  activeCharacterId: text("active_character_id"),
  /** Last authenticated request (ops / idle purge). */
  lastSeenAt: timestamp("last_seen_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertPlayerSchema = createInsertSchema(playersTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type Player = typeof playersTable.$inferSelect;
