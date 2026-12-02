/** Запас картонной упаковки по каждому измерению, мм. */
const PACKAGE_PADDING_MM = 60;

/** Объемно-весовые характеристики посылки в формате Ozon Delivery API. */
export interface ParcelDimensions {
  weight_g: number;
  length_mm: number;
  width_mm: number;
  height_mm: number;
}

/**
 * Рассчитать размер коробки под партию деталей. Если известны габариты
 * детали, коробка подбирается под них с запасом на упаковку — иначе
 * используется фиксированный размер по умолчанию.
 */
export function packageDimensions(
  massGrams: number,
  quantity: number,
  size?: readonly [number, number, number] | null,
): ParcelDimensions {
  if (size) {
    const sorted = [...size].sort((a, b) => b - a);
    return {
      weight_g: Math.max(100, massGrams * quantity + 150),
      length_mm: Math.ceil(sorted[0] ?? 0) + PACKAGE_PADDING_MM,
      width_mm: Math.ceil(sorted[1] ?? 0) + PACKAGE_PADDING_MM,
      // Детали партии складываем стопкой по наименьшему измерению.
      height_mm:
        Math.ceil((sorted[2] ?? 0) * Math.min(quantity, 5)) +
        PACKAGE_PADDING_MM,
    };
  }
  return {
    weight_g: Math.max(100, massGrams * quantity + 150),
    length_mm: 300,
    width_mm: 220,
    height_mm: 150,
  };
}

export type DeliveryPointParcelProblem = "weight" | "dimensions";

/**
 * Проверить опубликованные Ozon ограничения пункта выдачи. Коробку можно
 * повернуть любой стороной, поэтому габариты сравниваются после сортировки.
 * Неполный набор габаритных ограничений пропускаем: по нему нельзя надежно
 * сопоставить стороны, а окончательную проверку все равно делает Ozon.
 */
export function deliveryPointParcelProblem(
  point: {
    maxWeightGrams: number | null;
    maxLengthMm: number | null;
    maxWidthMm: number | null;
    maxHeightMm: number | null;
  },
  parcel: ParcelDimensions,
): DeliveryPointParcelProblem | null {
  if (point.maxWeightGrams != null && parcel.weight_g > point.maxWeightGrams) {
    return "weight";
  }

  const limits = [point.maxLengthMm, point.maxWidthMm, point.maxHeightMm];
  if (limits.some((limit) => limit == null)) return null;

  const limitSides = (limits as number[]).sort((a, b) => b - a);
  const parcelSides = [
    parcel.length_mm,
    parcel.width_mm,
    parcel.height_mm,
  ].sort((a, b) => b - a);
  const tooLarge = parcelSides.some(
    (side, index) => side > (limitSides[index] ?? Number.POSITIVE_INFINITY),
  );
  return tooLarge ? "dimensions" : null;
}
