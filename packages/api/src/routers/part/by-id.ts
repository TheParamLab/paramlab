import { and, desc, eq, Order, OrderItem, Part } from "@paramlab/db";
import { z } from "zod";

import { protectedProcedure } from "../../orpc";

/**
 * Одна деталь из библиотеки текущего пользователя для страницы оформления
 * заказа. Возвращает превью и параметры последнего заказа без сырого fileKey.
 *
 * @example client.part.byId({ id })
 */
export const byId = protectedProcedure
  .errors({ NOT_FOUND: { message: "Деталь не найдена" } })
  .input(z.object({ id: z.uuid() }))
  .handler(async ({ context, input, errors }) => {
    const userId = context.session.user.id;
    const [row] = await context.db
      .select()
      .from(Part)
      .where(and(eq(Part.id, input.id), eq(Part.userId, userId)));
    if (!row) throw errors.NOT_FOUND();

    const [last] = await context.db
      .select({
        quantity: OrderItem.quantity,
        materialId: OrderItem.materialId,
        colorConfig: OrderItem.colorConfig,
      })
      .from(OrderItem)
      .innerJoin(Order, eq(OrderItem.orderId, Order.id))
      .where(and(eq(Order.userId, userId), eq(OrderItem.partId, row.id)))
      .orderBy(desc(Order.createdAt))
      .limit(1);

    const { fileKey, previewKey, ...part } = row;
    return {
      ...part,
      fileUrl: await context.storage.downloadUrl(fileKey),
      previewUrl: previewKey
        ? await context.storage.downloadUrl(previewKey)
        : null,
      lastOrder: last ?? null,
    };
  });
