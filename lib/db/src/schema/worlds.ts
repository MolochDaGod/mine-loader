import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * Server-stored shared worlds. The `code` is a short, URL-safe share id used in
 * links (e.g. `?w=ab12cd34`). `data` holds the full WorldFile JSON authored on
 * the client.
 */
export const sharedWorldsTable = pgTable("shared_worlds", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertSharedWorldSchema = createInsertSchema(sharedWorldsTable).omit(
  { createdAt: true },
);
export type InsertSharedWorld = z.infer<typeof insertSharedWorldSchema>;
export type SharedWorld = typeof sharedWorldsTable.$inferSelect;
