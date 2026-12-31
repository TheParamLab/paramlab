import { and, desc, eq, inArray, Order, OrderItem, sql } from "@paramlab/db";
import { ACTIVE_ORDER_STATUSES, MATERIALS } from "@paramlab/validators";
import { z } from "zod";

import { protectedProcedure } from "../../orpc";

const orderFilterSchema = z.enum([
  "all",
  "action",
  "payment",
  "production",
  "ready",
  "cancelled",
]);

/**
 * Заказы текущего пользователя с позициями, новые сверху, постранично.
 * Фильтр и поиск выполняются на сервере, чтобы работать по всей истории,
 * а не только по уже загруженной странице.
 *
 * @example client.order.list({ limit: 50, offset: 0 })
 */
export const list = protectedProcedure
  .input(
    z.object({
      /** Заказов на страницу (1–100, по умолчанию 50). */
      limit: z.number().int().min(1).max(100).default(50),
      offset: z.number().int().min(0).default(0),
      filter: orderFilterSchema.default("all"),
      /** Номер заказа, название/файл детали или код материала. */
      query: z.string().trim().max(120).default(""),
    }),
  )
  .handler(async ({ context, input }) => {
    const conditions = [eq(Order.userId, context.session.user.id)];
    const statuses = filterStatuses(input.filter);
    if (statuses) conditions.push(inArray(Order.status, statuses));
    if (input.query) conditions.push(searchCondition(input.query));

    const page = await context.db
      .select({ id: Order.id })
      .from(Order)
      .where(and(...conditions))
      .orderBy(desc(Order.createdAt))
      .limit(input.limit)
      .offset(input.offset);
    if (page.length === 0) return [];

    const ids = page.map((row) => row.id);
    const rows = await context.db.query.Order.findMany({
      where: (orders, { inArray: inArrayOperator }) =>
        inArrayOperator(orders.id, ids),
      with: { items: { columns: { fileKey: false } } },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [row] : [];
    });
  });

function filterStatuses(filter: z.infer<typeof orderFilterSchema>) {
  switch (filter) {
    case "all":
      return undefined;
    case "action":
      return ["pending_payment", "ready_for_pickup"] as const;
    case "payment":
      return ["pending_payment"] as const;
    case "production":
      return ACTIVE_ORDER_STATUSES;
    case "ready":
      return ["ready_for_pickup"] as const;
    case "cancelled":
      return ["cancelled"] as const;
  }
}

function searchCondition(query: string) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const normalizedQuery = query.toLowerCase();
  const materialIds = MATERIALS.filter((material) =>
    material.code.toLowerCase().includes(normalizedQuery),
  ).map((material) => material.id);
  const materialCodeMatch = materialIds.length
    ? sql`or ${inArray(OrderItem.materialId, materialIds)}`
    : sql.empty();
  return sql`(
    cast(${Order.number} as text) ilike ${pattern}
    or exists (
      select 1 from ${OrderItem}
      where ${OrderItem.orderId} = ${Order.id}
        and (
          ${OrderItem.partName} ilike ${pattern}
          or ${OrderItem.fileName} ilike ${pattern}
          or ${OrderItem.materialId} ilike ${pattern}
          ${materialCodeMatch}
        )
    )
  )`;
}
