import { logger } from "@paramlab/config";
import { PaymentEvent } from "@paramlab/db";
import { z } from "zod";

import { getYooKassaPayment } from "../integrations/yookassa";
import {
  applyYooKassaPayment,
  yooKassaPaymentEvent,
} from "../payments/yookassa";

type Db = typeof import("@paramlab/db").db;

export interface YooKassaNotification {
  type: "notification";
  event: "payment.succeeded" | "payment.canceled" | string;
  object: {
    id: string;
    status: string;
    metadata?: { order_id?: string };
  };
}

/**
 * Обработать webhook YooKassa. Доверять телу нельзя: платеж всегда
 * перезапрашивается в API YooKassa серверным ключом, а заказ ищется по
 * metadata.order_id. Переход и запись истории применяются только к
 * pending_payment; уникальный индекс PaymentEvent убирает дубли аудита.
 *
 * Возвращает true, если событие обработано (или уже было обработано).
 */
export async function handleYooKassaNotification(
  db: Db,
  notification: YooKassaNotification,
): Promise<boolean> {
  const paymentId = notification.object?.id;
  if (!paymentId || !notification.event?.startsWith("payment.")) return false;

  let payment: Awaited<ReturnType<typeof getYooKassaPayment>>;
  try {
    payment = await getYooKassaPayment(paymentId);
  } catch (error) {
    logger.error("yookassa.webhook_verify_failed", error);
    throw error;
  }

  if (payment?.id !== paymentId) return false;
  const orderId = payment.metadata?.order_id;
  if (typeof orderId !== "string" || !z.uuid().safeParse(orderId).success) {
    logger.error("yookassa.webhook_no_order", new Error(paymentId));
    return false;
  }
  if (payment.status !== notification.object.status) {
    logger.error(
      "yookassa.webhook_status_mismatch",
      new Error(
        `${paymentId}: ${payment.status} vs ${notification.object.status}`,
      ),
    );
    return false;
  }

  const paymentEvent = yooKassaPaymentEvent(payment);
  if (paymentEvent && paymentEvent === notification.event) {
    await applyYooKassaPayment(db, payment, paymentEvent);
  }

  // Журнал webhook-событий — аудит. Уникальный индекс гасит дубликаты.
  await db
    .insert(PaymentEvent)
    .values({
      provider: "yookassa",
      paymentId,
      event: notification.event,
      payload: notification as unknown as Record<string, unknown>,
    })
    .onConflictDoNothing();
  return true;
}
