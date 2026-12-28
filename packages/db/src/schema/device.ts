import { pgTable, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";

export const deviceAlerts = pgTable(
  "device_alert",
  {
    id: uuid().defaultRandom().primaryKey(),
    device: varchar({ length: 64 }).notNull(),
    email: varchar({ length: 254 }).notNull(),
    consentAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    claimedAt: timestamp({ withTimezone: true }),
    sentAt: timestamp({ withTimezone: true }),
  },
  (table) => [unique().on(table.device, table.email)],
);
