import { DeliveryPoint, sql } from "@paramlab/db";
import { z } from "zod";

import { protectedProcedure } from "../../orpc";

// Размеры детали не ограничены при создании. Сохраняем целые миллиметры
// без верхней границы, чтобы искать ПВЗ даже для очень большой посылки.
const parcelSideMm = z.number().positive().refine(Number.isInteger);

/**
 * Поиск пунктов выдачи Ozon в локальном справочнике. Справочник наполняется
 * синхронизацией `deliveryPoint.sync`; поиск идет по городу и адресу.
 *
 * @example client.deliveryPoint.search({ query: "Москва", limit: 20 })
 */
export const search = protectedProcedure
  .input(
    z.object({
      query: z.string().trim().min(2).max(120),
      limit: z.number().int().min(1).max(50).default(20),
      /** Текущая посылка checkout — поднимает подходящие ПВЗ выше в выдаче. */
      parcel: z
        .object({
          weightGrams: z.number().int().positive().max(1_000_000),
          lengthMm: parcelSideMm,
          widthMm: parcelSideMm,
          heightMm: parcelSideMm,
        })
        .optional(),
    }),
  )
  .handler(async ({ context, input }) => {
    const pattern = `%${input.query.replaceAll("%", "").replaceAll("_", "")}%`;
    const parcel = input.parcel;
    const parcelSides = parcel
      ? [parcel.lengthMm, parcel.widthMm, parcel.heightMm].sort((a, b) => b - a)
      : null;
    const weightGrams = parcel?.weightGrams ?? 0;
    const largest = parcelSides?.[0] ?? 0;
    const middle = parcelSides?.[1] ?? 0;
    const smallest = parcelSides?.[2] ?? 0;
    // Повторяет `deliveryPointParcelProblem` в SQL: ограничения без одной
    // стороны не проверяем, а заданные стороны сравниваем после сортировки.
    const fitsParcel = parcelSides
      ? sql`((${DeliveryPoint.maxWeightGrams} is null
          or ${DeliveryPoint.maxWeightGrams} >= ${weightGrams})
        and (${DeliveryPoint.maxLengthMm} is null
          or ${DeliveryPoint.maxWidthMm} is null
          or ${DeliveryPoint.maxHeightMm} is null
          or (greatest(${DeliveryPoint.maxLengthMm}, ${DeliveryPoint.maxWidthMm}, ${DeliveryPoint.maxHeightMm}) >= ${largest}::double precision
            and ((${DeliveryPoint.maxLengthMm} + ${DeliveryPoint.maxWidthMm} + ${DeliveryPoint.maxHeightMm})
              - greatest(${DeliveryPoint.maxLengthMm}, ${DeliveryPoint.maxWidthMm}, ${DeliveryPoint.maxHeightMm})
              - least(${DeliveryPoint.maxLengthMm}, ${DeliveryPoint.maxWidthMm}, ${DeliveryPoint.maxHeightMm})) >= ${middle}::double precision
            and least(${DeliveryPoint.maxLengthMm}, ${DeliveryPoint.maxWidthMm}, ${DeliveryPoint.maxHeightMm}) >= ${smallest}::double precision)))`
      : sql`true`;
    const points = await context.db
      .select({
        id: DeliveryPoint.id,
        name: DeliveryPoint.name,
        type: DeliveryPoint.type,
        city: DeliveryPoint.city,
        address: DeliveryPoint.address,
        latitude: DeliveryPoint.latitude,
        longitude: DeliveryPoint.longitude,
        maxWeightGrams: DeliveryPoint.maxWeightGrams,
        maxLengthMm: DeliveryPoint.maxLengthMm,
        maxWidthMm: DeliveryPoint.maxWidthMm,
        maxHeightMm: DeliveryPoint.maxHeightMm,
      })
      .from(DeliveryPoint)
      .where(
        sql`${DeliveryPoint.active}
          and (${DeliveryPoint.city} ilike ${pattern}
            or ${DeliveryPoint.address} ilike ${pattern}
            or ${DeliveryPoint.name} ilike ${pattern})`,
      )
      .orderBy(
        sql`${fitsParcel} desc`,
        DeliveryPoint.city,
        DeliveryPoint.address,
      )
      .limit(input.limit);
    return { points };
  });
