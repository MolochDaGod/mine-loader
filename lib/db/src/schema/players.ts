import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * Server-side player profile. The primary key `id` is the authenticated Grudge
 * user id (stable across devices/sessions). `grudgeId` is the human-facing
 * GRUDGE-… identifier, `username` the login handle, and `displayName` what we
 * show in-game. The row is upserted on the first authenticated request.
 */
export const playersTable = pgTable("players", {
  id: text("id").primaryKey(),
  grudgeId: text("grudge_id"),
  username: text("username"),
  displayName: text("display_name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertPlayerSchema = createInsertSchema(playersTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type Player = typeof playersTable.$inferSelect;
