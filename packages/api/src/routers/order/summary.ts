import { eq, Order, sql } from "@paramlab/db";
import { ACTIVE_ORDER_STATUSES } from "@paramlab/validators";

import { protectedProcedure } from "../../orpc";

/**
 * Сводка заказов текущего пользователя: счётчики по ключевым статусам и
 * сумма запущенного производства. Отдельная агрегация нужна, чтобы обзор
 * кабинета не считал только последнюю страницу `order.list` (там не больше
 * 100 записей).
 *
 * @example client.order.summary()
 */
export const summary = protectedProcedure.handler(async ({ context }) => {
  const userId = context.session.user.id;

  const rows = await context.db
    .select({
      status: Order.status,
      count: sql<number>`count(*)::int`,
      payableRub: sql<number>`coalesce(sum(${Order.payableRub}), 0)::int`,
    })
    .from(Order)
    .where(eq(Order.userId, userId))
    .groupBy(Order.status);

  let total = 0;
  let active = 0;
  let pendingPayment = 0;
  let readyForPickup = 0;
  let cancelled = 0;
  let spentRub = 0;
  for (const row of rows) {
    total += row.count;
    if (ACTIVE_ORDER_STATUSES.some((status) => status === row.status)) {
      active += row.count;
    }
    if (row.status === "pending_payment") pendingPayment += row.count;
    if (row.status === "ready_for_pickup") readyForPickup += row.count;
    if (row.status === "cancelled") cancelled += row.count;
    if (row.status !== "pending_payment" && row.status !== "cancelled") {
      spentRub += row.payableRub;
    }
  }

  return {
    total,
    active,
    pendingPayment,
    readyForPickup,
    cancelled,
    spentRub,
  };
});
