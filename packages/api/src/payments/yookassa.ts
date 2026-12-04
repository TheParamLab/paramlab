import { and, type Database, eq, Order, OrderEvent, sql } from "@paramlab/db";

import type { YooKassaPayment } from "../integrations/yookassa";
import { notifyOrderStatus } from "../notifications/order-status";

/** Событие перехода заказа, которое соответствует проверенному платежу. */
export function yooKassaPaymentEvent(payment: YooKassaPayment) {
  if (payment.status === "succeeded" && payment.paid === true) {
    return "payment.succeeded" as const;
  }
  if (payment.status === "canceled") return "payment.canceled" as const;
  return null;
}

/**
 * Применить уже проверенный платеж YooKassa к заказу. Переход и событие
 * пишутся одним SQL-запросом только из `pending_payment`, поэтому гонка
 * webhook и ручной сверки не создает дубликаты события или письма.
 *
 * Возвращает true, если именно этот вызов изменил статус заказа.
 */
export async function applyYooKassaPayment(
  db: Database,
  payment: YooKassaPayment,
  event: "payment.succeeded" | "payment.canceled",
): Promise<boolean> {
  const orderId = payment.metadata?.order_id;
  if (typeof orderId !== "string") return false;

  const transition =
    event === "payment.succeeded"
      ? ({ status: "paid", note: "Оплата подтверждена YooKassa" } as const)
      : ({ status: "cancelled", note: "Платеж отменен или истек" } as const);

  const updated = db.$with("updated").as(
    db
      .update(Order)
      .set({
        status: transition.status,
        paidAt: transition.status === "paid" ? new Date() : undefined,
      })
      .where(
        and(
          eq(Order.id, orderId),
          eq(Order.paymentId, payment.id),
          eq(Order.status, "pending_payment"),
        ),
      )
      .returning({
        id: Order.id,
        number: Order.number,
        userId: Order.userId,
        status: Order.status,
        trackingUrl: Order.trackingUrl,
      }),
  );
  const orderEvent = db.$with("event").as(
    db
      .insert(OrderEvent)
      .select(
        db
          .select({
            id: sql<string>`gen_random_uuid()`.as("id"),
            orderId: updated.id,
            status: updated.status,
            note: sql<string>`${transition.note}`.as("note"),
            photoKey: sql<null>`null`.as("photo_key"),
            createdAt: sql<Date>`clock_timestamp()`.as("created_at"),
            seq: sql<number>`nextval('order_events_seq_seq')`.as("seq"),
          })
          .from(updated),
      )
      .returning({ orderId: OrderEvent.orderId }),
  );
  const [order] = await db
    .with(updated, orderEvent)
    .select({
      id: updated.id,
      number: updated.number,
      userId: updated.userId,
      status: updated.status,
      trackingUrl: updated.trackingUrl,
    })
    .from(updated)
    .innerJoin(orderEvent, eq(orderEvent.orderId, updated.id));

  if (!order) return false;
  await notifyOrderStatus(db, order, transition.note);
  return true;
}
