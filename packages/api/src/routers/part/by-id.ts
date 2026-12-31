import {
  and,
  DeliveryPoint,
  desc,
  eq,
  Order,
  OrderItem,
  Part,
} from "@paramlab/db";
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

    const [[last], [latestOrder]] = await Promise.all([
      context.db
        .select({
          quantity: OrderItem.quantity,
          materialId: OrderItem.materialId,
          colorConfig: OrderItem.colorConfig,
        })
        .from(OrderItem)
        .innerJoin(Order, eq(OrderItem.orderId, Order.id))
        .where(and(eq(Order.userId, userId), eq(OrderItem.partId, row.id)))
        .orderBy(desc(Order.createdAt))
        .limit(1),
      // Повторное оформление не должно начинаться с пустых полей: берем
      // получателя и ПВЗ из последнего заказа пользователя по любой детали.
      context.db
        .select({
          recipientName: Order.recipientName,
          recipientPhone: Order.recipientPhone,
          pointId: DeliveryPoint.id,
          pointName: DeliveryPoint.name,
          pointType: DeliveryPoint.type,
          pointCity: DeliveryPoint.city,
          pointAddress: DeliveryPoint.address,
          pointLatitude: DeliveryPoint.latitude,
          pointLongitude: DeliveryPoint.longitude,
          pointMaxWeightGrams: DeliveryPoint.maxWeightGrams,
          pointMaxLengthMm: DeliveryPoint.maxLengthMm,
          pointMaxWidthMm: DeliveryPoint.maxWidthMm,
          pointMaxHeightMm: DeliveryPoint.maxHeightMm,
        })
        .from(Order)
        .leftJoin(
          DeliveryPoint,
          and(
            eq(Order.deliveryPointId, DeliveryPoint.id),
            eq(DeliveryPoint.active, true),
          ),
        )
        .where(eq(Order.userId, userId))
        .orderBy(desc(Order.createdAt))
        .limit(1),
    ]);

    const checkoutDefaults =
      latestOrder?.recipientName && latestOrder.recipientPhone
        ? {
            recipientName: latestOrder.recipientName,
            recipientPhone: latestOrder.recipientPhone,
            deliveryPoint:
              latestOrder.pointId && latestOrder.pointAddress
                ? {
                    id: latestOrder.pointId,
                    name: latestOrder.pointName,
                    type: latestOrder.pointType,
                    city: latestOrder.pointCity,
                    address: latestOrder.pointAddress,
                    latitude: latestOrder.pointLatitude,
                    longitude: latestOrder.pointLongitude,
                    maxWeightGrams: latestOrder.pointMaxWeightGrams,
                    maxLengthMm: latestOrder.pointMaxLengthMm,
                    maxWidthMm: latestOrder.pointMaxWidthMm,
                    maxHeightMm: latestOrder.pointMaxHeightMm,
                  }
                : null,
          }
        : null;

    const { fileKey, previewKey, ...part } = row;
    return {
      ...part,
      fileUrl: await context.storage.downloadUrl(fileKey),
      previewUrl: previewKey
        ? await context.storage.downloadUrl(previewKey)
        : null,
      lastOrder: last ?? null,
      checkoutDefaults,
    };
  });
