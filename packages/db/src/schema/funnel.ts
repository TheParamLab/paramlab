import {
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const funnelRequests = pgTable(
  "funnel_request",
  {
    visitor: uuid().notNull(),
    topic: varchar({ length: 24 }).notNull(),
    vehicle: varchar({ length: 110 }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.visitor, t.topic] })],
);
