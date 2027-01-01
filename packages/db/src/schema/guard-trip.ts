import {
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth/user";

export const guardTrip = pgTable(
  "guard_trip",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tripId: text("trip_id").notNull(),
    summary: jsonb("summary").$type<number[]>().notNull(),
    created: timestamp("created", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.tripId] })],
);
export const guardMobile = pgTable("guard_mobile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  digest: text("digest").notNull().unique(),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});
