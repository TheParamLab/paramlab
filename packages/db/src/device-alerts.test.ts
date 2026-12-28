import { expect, test } from "bun:test";
import { notifyPending } from "./device-alerts";
import { deviceAlerts } from "./schema";
import { createTestDb } from "./testing";

test("device alerts deduplicate, isolate releases and hold uncertain deliveries", async () => {
  const { db, close } = await createTestDb();
  try {
    const email = "sample@example.invalid";
    await db
      .insert(deviceAlerts)
      .values(
        ["funnel", "other", "funnel"].map((device) => ({ device, email })),
      )
      .onConflictDoNothing();
    expect(await notifyPending(db, "funnel")).toEqual({
      count: 1,
      held: 0,
      accepted: 0,
    });
    const recipients: string[] = [];
    async function deliver(to: string) {
      recipients.push(to);
    }
    await Promise.all([
      notifyPending(db, "funnel", deliver),
      notifyPending(db, "funnel", deliver),
    ]);
    await notifyPending(db, "funnel", deliver);
    expect(recipients).toEqual([email]);
    expect((await notifyPending(db, "other")).count).toBe(1);
    await expect(
      notifyPending(db, "other", async () => {
        throw new Error("timeout");
      }),
    ).rejects.toThrow("удержана");
    expect(await notifyPending(db, "other", deliver)).toEqual({
      count: 0,
      held: 1,
      accepted: 0,
    });
  } finally {
    await close();
  }
}, 20000);
