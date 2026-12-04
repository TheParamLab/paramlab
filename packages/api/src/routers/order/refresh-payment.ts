import { logger } from "@paramlab/config";
import { and, eq, Order } from "@paramlab/db";
import { z } from "zod";

import {
  getYooKassaPayment,
  yookassaConfigured,
} from "../../integrations/yookassa";
import { protectedProcedure } from "../../orpc";
import {
  applyYooKassaPayment,
  yooKassaPaymentEvent,
} from "../../payments/yookassa";

/**
 * Сверить ожидающий оплаты заказ с API YooKassa. Основной путь — webhook,
 * но пользователь может вернуться с оплаты раньше него или webhook может
 * временно не дойти. Платеж перепроверяется серверным ключом, а переход
 * применяется только если metadata ссылается на этот же заказ.
 *
 * @example client.order.refreshPayment({ id })
 */
export const refreshPayment = protectedProcedure
  .errors({
    NOT_FOUND: { message: "Заказ не найден" },
    PAYMENT_CHECK_FAILED: {
      message: "Не удалось проверить платеж — попробуйте еще раз",
    },
  })
  .input(z.object({ id: z.uuid() }))
  .handler(async ({ context, input, errors }) => {
    const [order] = await context.db
      .select({
        id: Order.id,
        status: Order.status,
        paymentProvider: Order.paymentProvider,
        paymentId: Order.paymentId,
      })
      .from(Order)
      .where(
        and(eq(Order.id, input.id), eq(Order.userId, context.session.user.id)),
      );
    if (!order) throw errors.NOT_FOUND();

    if (
      order.status !== "pending_payment" ||
      order.paymentProvider !== "yookassa" ||
      !order.paymentId ||
      !yookassaConfigured()
    ) {
      return { status: order.status, checked: false, paymentStatus: null };
    }

    let payment: Awaited<ReturnType<typeof getYooKassaPayment>>;
    try {
      payment = await getYooKassaPayment(order.paymentId);
    } catch (error) {
      logger.warn("yookassa.manual_check_failed", {
        error: error instanceof Error ? error.message : String(error),
        orderId: order.id,
      });
      throw errors.PAYMENT_CHECK_FAILED();
    }

    if (!payment || payment.metadata?.order_id !== order.id) {
      logger.error(
        "yookassa.manual_check_order_mismatch",
        new Error(order.paymentId),
        { orderId: order.id },
      );
      return {
        status: order.status,
        checked: false,
        paymentStatus: payment?.status ?? null,
      };
    }

    const event = yooKassaPaymentEvent(payment);
    if (event) await applyYooKassaPayment(context.db, payment, event);

    const [fresh] = await context.db
      .select({ status: Order.status })
      .from(Order)
      .where(eq(Order.id, order.id));
    return {
      status: fresh?.status ?? order.status,
      checked: true,
      paymentStatus: payment.status,
    };
  });
