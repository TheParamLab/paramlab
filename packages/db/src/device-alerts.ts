import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { Database } from "./client";
import { deviceAlerts as alerts } from "./schema";

export async function notifyPending(
  db: Database,
  device: string,
  send?: (email: string) => Promise<void>,
) {
  const pending = and(eq(alerts.device, device), isNull(alerts.sentAt));
  const waiting = and(pending, isNull(alerts.claimedAt));
  const held = await db.$count(
    alerts,
    and(pending, isNotNull(alerts.claimedAt)),
  );
  const count = await db.$count(alerts, waiting);
  let accepted = 0;
  if (send) {
    for (;;) {
      const rows = await db
        .select({ id: alerts.id })
        .from(alerts)
        .where(waiting)
        .limit(100);
      if (!rows.length) break;
      for (const { id } of rows) {
        const [claimed] = await db
          .update(alerts)
          .set({ claimedAt: new Date() })
          .where(and(eq(alerts.id, id), waiting))
          .returning({ email: alerts.email });
        if (!claimed) continue;
        try {
          await send(claimed.email);
          await db
            .update(alerts)
            .set({ sentAt: new Date() })
            .where(eq(alerts.id, id));
          accepted++;
        } catch {
          throw new Error(
            `Проверьте статус доставки перед повтором. Заявка удержана: ${id}`,
          );
        }
      }
    }
  }
  return { count, held, accepted };
}
