import { createHash } from "node:crypto";
import { env } from "@paramlab/config";
import { eq, Order, OrderEvent, OrderItem, sql } from "@paramlab/db";
import {
  createOrderSchema,
  normalizeRecipientPhone,
  PRINT_LAYER_HEIGHT_MM,
} from "@paramlab/validators";
import { z } from "zod";

import {
  createYooKassaPayment,
  yookassaConfigured,
} from "../../integrations/yookassa";
import { protectedProcedure } from "../../orpc";
import { resolveQuote } from "./resolve-quote";

/**
 * Оформить заказ на печать детали из библиотеки с доставкой в ПВЗ Ozon.
 * Цена печати и доставки считается на сервере (`resolveQuote`); заказ
 * создается в статусе «Ожидает оплаты». Если настроена YooKassa, сразу
 * создается платеж и возвращается `paymentUrl` для редиректа клиента.
 *
 * Заказ, позиция и первое событие пишутся одним SQL-запросом (CTE): либо
 * сохраняется все, либо ничего. Транзакции недоступны на драйвере neon-http.
 */
export const create = protectedProcedure
  .errors({
    CHECKOUT_CONFLICT: { message: "Не удалось повторить оформление заказа" },
    NOT_FOUND: { message: "Деталь или пункт выдачи не найден" },
    DELIVERY_UNAVAILABLE: {
      message: "Доставка в этот пункт недоступна, выберите другой",
    },
    INVALID_COLOR_CONFIG: {
      message: "Смена цвета выходит за высоту модели",
    },
  })
  .input(createOrderSchema.extend({ checkoutId: z.uuid().optional() }))
  .handler(async ({ context, input, errors }) => {
    const userId = context.session.user.id;
    const { db } = context;
    const orderId = input.checkoutId ?? crypto.randomUUID();
    async function findExistingOrder() {
      const [order] = await db
        .select()
        .from(Order)
        .where(eq(Order.id, orderId));
      if (order && order.userId !== userId) throw errors.CHECKOUT_CONFLICT();
      return order;
    }

    if (input.checkoutId) {
      const existing = await findExistingOrder();
      if (existing) return existing;
    }

    const recipientPhone = normalizeRecipientPhone(input.recipientPhone);
    const resolved = await resolveQuote(context.db, {
      userId,
      ...input,
      recipientPhone,
    });
    if (resolved.error === "DELIVERY_UNAVAILABLE") {
      throw errors.DELIVERY_UNAVAILABLE();
    }
    if (resolved.error) throw errors.NOT_FOUND();

    const { part, point, massGrams, printRub, deliveryRub, payableRub } =
      resolved;

    if (part.sizeZ != null && input.colorConfig) {
      const maxLayer = Math.max(
        1,
        Math.ceil(part.sizeZ / PRINT_LAYER_HEIGHT_MM),
      );
      if (
        input.colorConfig.layerChanges.some((change) => change.layer > maxLayer)
      ) {
        throw errors.INVALID_COLOR_CONFIG();
      }
    }

    // Платеж создается до записи заказа; повтор с тем же checkoutId
    // передает тот же ключ идемпотентности YooKassa.
    let paymentProvider: "yookassa" | null = null;
    let paymentId: string | null = null;
    let paymentUrl: string | null = null;
    if (yookassaConfigured()) {
      const payment = await createYooKassaPayment({
        orderId,
        description: `Печать «${part.name}»`.slice(0, 128),
        amountRub: payableRub,
        returnUrl: `${env.APP_URL}/cabinet/orders/${orderId}`,
        idempotenceKey: createHash("sha256")
          .update(JSON.stringify([userId, orderId]))
          .digest("hex"),
      });
      paymentProvider = "yookassa";
      paymentId = payment.id;
      paymentUrl = payment.confirmation?.confirmation_url ?? null;
    }

    const created = db.$with("created").as(
      db
        .insert(Order)
        .values({
          id: orderId,
          userId,
          totalRub: printRub,
          deliveryRub,
          payableRub,
          deliveryMethod: "ozon_pvz",
          deliveryPointId: point.id,
          deliveryPointName: point.name,
          deliveryPointAddress: point.address,
          deliveryCity: point.city,
          recipientPhone,
          recipientName: input.recipientName,
          deliveryEtaDays: resolved.deliveryEtaDays,
          parcelDimensions: resolved.parcelDimensions,
          paymentProvider,
          paymentId,
          paymentUrl,
        })
        .onConflictDoNothing({ target: Order.id })
        .returning(),
    );
    const item = db.$with("item").as(
      db
        .insert(OrderItem)
        .select(
          db
            .select({
              id: sql<string>`gen_random_uuid()`.as("id"),
              orderId: created.id,
              partId: sql<string>`${part.id}::uuid`.as("part_id"),
              partName: sql<string>`${part.name}::varchar`.as("part_name"),
              fileKey: sql<string>`${part.fileKey}::text`.as("file_key"),
              fileName: sql<string>`${part.fileName}::varchar`.as("file_name"),
              materialId: sql<
                typeof input.materialId
              >`${input.materialId}::text`.as("material_id"),
              colorConfig: sql<
                typeof input.colorConfig
              >`${input.colorConfig ? JSON.stringify(input.colorConfig) : null}::jsonb`.as(
                "color_config",
              ),
              quantity: sql<number>`${input.quantity}::int`.as("quantity"),
              massGrams: sql<number>`${massGrams}::int`.as("mass_grams"),
              priceRub: sql<number>`${printRub}::int`.as("price_rub"),
            })
            .from(created),
        )
        .returning({ id: OrderItem.id }),
    );
    const event = db.$with("event").as(
      db
        .insert(OrderEvent)
        .select(
          db
            .select({
              id: sql<string>`gen_random_uuid()`.as("id"),
              orderId: created.id,
              status: created.status,
              note: sql<string | null>`null::text`.as("note"),
              photoKey: sql<string | null>`null::text`.as("photo_key"),
              createdAt: sql<Date>`now()`.as("created_at"),
              seq: sql<number>`nextval('order_events_seq_seq')`.as("seq"),
            })
            .from(created),
        )
        .returning({ id: OrderEvent.id }),
    );

    const [order] = await db.with(created, item, event).select().from(created);
    if (order) return order;

    // При параллельных запросах проигравший INSERT не создает позицию
    // или событие. Отдельный SELECT уже видит результат победителя.
    const existing = await findExistingOrder();
    if (!existing) throw errors.CHECKOUT_CONFLICT();
    return existing;
  });
