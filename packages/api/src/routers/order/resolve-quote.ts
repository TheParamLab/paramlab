import { logger } from "@paramlab/config";
import type { db } from "@paramlab/db";
import { and, DeliveryPoint, eq, Part } from "@paramlab/db";
import {
  calcPartPrice,
  DELIVERY_MIN_RUB,
  deliveryPointParcelProblem,
  type InstantMaterialId,
  PRINT_LAYER_HEIGHT_MM,
  type PrintColorConfig,
  packageDimensions,
  partMassFor,
} from "@paramlab/validators";

import {
  ozonCheckClient,
  ozonCheckout,
  ozonConfigured,
} from "../../integrations/ozon-delivery";

/** Тариф доставки до ПВЗ, когда Ozon API не настроен или недоступен. */
const FLAT_DELIVERY_RUB = DELIVERY_MIN_RUB;

type Db = typeof db;

/**
 * Серверный расчет заказа: печать по тарифу каталога + доставка до ПВЗ Ozon.
 * Единая точка правды для `order.quote` и `order.create` — клиенту нельзя
 * доверять ни цену, ни выбранный пункт.
 */
export async function resolveQuote(
  database: Db,
  input: {
    userId: string;
    partId: string;
    materialId: InstantMaterialId;
    quantity: number;
    recipientPhone: string;
    deliveryPointId: string;
    colorConfig: PrintColorConfig | null;
  },
) {
  const [part, point] = await Promise.all([
    database
      .select()
      .from(Part)
      .where(and(eq(Part.id, input.partId), eq(Part.userId, input.userId)))
      .then((rows) => rows[0]),
    database
      .select()
      .from(DeliveryPoint)
      .where(eq(DeliveryPoint.id, input.deliveryPointId))
      .then((rows) => rows[0]),
  ]);
  if (!part) return { error: "NOT_FOUND" as const };
  if (!point?.active) return { error: "POINT_NOT_FOUND" as const };

  if (part.sizeZ != null && input.colorConfig) {
    const maxLayer = Math.max(1, Math.ceil(part.sizeZ / PRINT_LAYER_HEIGHT_MM));
    if (
      input.colorConfig.layerChanges.some((change) => change.layer > maxLayer)
    ) {
      return { error: "INVALID_COLOR_CONFIG" as const };
    }
  }

  const massGrams = partMassFor(part, input.materialId);
  const size =
    part.sizeX != null && part.sizeY != null && part.sizeZ != null
      ? ([part.sizeX, part.sizeY, part.sizeZ] as const)
      : null;
  const price = calcPartPrice({
    massGrams,
    materialId: input.materialId,
    quantity: input.quantity,
    channel: part.source === "generator" ? "catalog" : "custom",
    colorChangeCount: input.colorConfig?.layerChanges.length ?? 0,
  });

  const parcelDimensions = packageDimensions(massGrams, input.quantity, size);
  if (deliveryPointParcelProblem(point, parcelDimensions)) {
    return { error: "DELIVERY_UNAVAILABLE" as const };
  }

  let deliveryRub = FLAT_DELIVERY_RUB;
  let etaDays: number | null = null;
  let estimated = true;

  if (ozonConfigured() && point.shipmentMethodIds.length > 0) {
    try {
      // Ozon доставляет только получателям с аккаунтом на этот телефон.
      const canDeliver = await ozonCheckClient(input.recipientPhone);
      if (!canDeliver) return { error: "DELIVERY_UNAVAILABLE" as const };
      const results = await ozonCheckout({
        recipientPhone: input.recipientPhone,
        deliveryPointId: point.id,
        shipmentMethodId: point.shipmentMethodIds[0] ?? "",
        declaredValueRub: price.total,
        dimensions: parcelDimensions,
      });
      const posting = results[0]?.posting;
      const cost = posting?.estimated_delivery_cost;
      if (results[0]?.error) return { error: "DELIVERY_UNAVAILABLE" as const };
      if (cost) {
        deliveryRub = Math.max(
          FLAT_DELIVERY_RUB,
          Math.ceil(Number(cost.amount)),
        );
        etaDays = posting?.estimated_delivery_days ?? null;
        estimated = false;
      }
    } catch (error) {
      // Ozon недоступен — оформляем по плоскому тарифу, заказ не должен падать,
      // но сбой интеграции фиксируем, иначе его никогда не заметят.
      logger.warn("ozon.quote_failed", {
        error: error instanceof Error ? error.message : String(error),
        deliveryPointId: input.deliveryPointId,
      });
    }
  }

  return {
    part,
    point,
    massGrams,
    parcelDimensions,
    printRub: price.total,
    deliveryRub,
    payableRub: price.total + deliveryRub,
    deliveryEtaDays: etaDays,
    deliveryEstimated: estimated,
    smallPart: price.smallPart,
  };
}
