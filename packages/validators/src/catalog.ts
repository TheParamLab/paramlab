/**
 * Каталог материалов и расчет стоимости печати.
 *
 * Единый источник для API (цена всегда считается на сервере), кабинета
 * и лендинга. Тарифы разделяются на два канала: проверенное изделие
 * ParamLab (`catalog`) и модель клиента (`custom`).
 */

export const INSTANT_MATERIALS = [
  {
    id: "petg",
    code: "PETG",
    title: "Базовый конструкционный",
    temp: "до 75 °C",
    description: "Корпуса приборов, кронштейны, технические крепления",
    rate: 16,
    density: 1.27,
    catalogSetupRub: 300,
    customSetupRub: 500,
    color: "#384152",
    shade: "#232936",
    specular: "#64748B",
    strengthMpa: 52,
    maxTempC: 75,
  },
  {
    id: "pla",
    code: "PLA",
    title: "Легкий базовый",
    temp: "до 60 °C",
    description: "Визуальные модели, оснастка и ненагруженные корпуса",
    rate: 12,
    density: 1.24,
    catalogSetupRub: 250,
    customSetupRub: 450,
    color: "#46505D",
    shade: "#2D343E",
    specular: "#7B8794",
    strengthMpa: 60,
    maxTempC: 60,
  },
  {
    id: "abs",
    code: "ABS / ASA",
    title: "Термостойкий технический",
    temp: "до 105 °C",
    description: "Автомобильные узлы, уличные кожухи, работа под нагрузкой",
    rate: 21,
    density: 1.06,
    catalogSetupRub: 350,
    customSetupRub: 550,
    color: "#2E3A46",
    shade: "#1D252E",
    specular: "#52667A",
    strengthMpa: 64,
    maxTempC: 105,
  },
  {
    id: "tpu",
    code: "TPU 95A",
    title: "Гибкий демпфер",
    temp: "до 80 °C",
    description: "Уплотнители, демпферы, проставки и гибкие элементы",
    rate: 28,
    density: 1.21,
    catalogSetupRub: 500,
    customSetupRub: 700,
    color: "#2F3438",
    shade: "#1B1E21",
    specular: "#5C646C",
    strengthMpa: 35,
    maxTempC: 80,
  },
  {
    id: "pa12",
    code: "PA12 / PA",
    title: "Инженерный полиамид",
    temp: "до 135 °C",
    description: "Шестерни, силовые втулки скольжения, износостойкие узлы",
    rate: 32,
    density: 1.02,
    catalogSetupRub: 500,
    customSetupRub: 700,
    color: "#434957",
    shade: "#2A2E38",
    specular: "#8B95A8",
    strengthMpa: 78,
    maxTempC: 135,
  },
  {
    id: "pc",
    code: "PC",
    title: "Поликарбонат",
    temp: "до 115 °C",
    description: "Ударопрочные технические детали и защитные кожухи",
    rate: 36,
    density: 1.2,
    catalogSetupRub: 550,
    customSetupRub: 750,
    color: "#D8DEE8",
    shade: "#AAB3C1",
    specular: "#FFFFFF",
    strengthMpa: 68,
    maxTempC: 115,
  },
  {
    id: "petgcf",
    code: "PETG-CF",
    title: "Угленаполненный композит",
    temp: "до 115 °C",
    description: "Матрица с рубленым углеволокном (15% CF), высокая жесткость",
    rate: 28,
    density: 1.32,
    catalogSetupRub: 450,
    customSetupRub: 650,
    carbon: true,
    color: "#1E222B",
    shade: "#12151B",
    specular: "#485164",
    strengthMpa: 88,
    maxTempC: 115,
  },
  {
    id: "pagf",
    code: "PA-GF",
    title: "Полиамид со стекловолокном",
    temp: "до 145 °C",
    description: "Жесткие нагруженные детали со стабильной геометрией",
    rate: 40,
    density: 1.25,
    catalogSetupRub: 600,
    customSetupRub: 800,
    color: "#5A5F62",
    shade: "#383C3F",
    specular: "#9BA1A5",
    strengthMpa: 96,
    maxTempC: 145,
  },
  {
    id: "pa6cf",
    code: "PA-CF",
    title: "Полиамид с углеволокном",
    temp: "до 150 °C",
    description: "Максимальная жесткость и термостойкость нагруженных узлов",
    rate: 42,
    density: 1.2,
    catalogSetupRub: 600,
    customSetupRub: 800,
    carbon: true,
    color: "#171A20",
    shade: "#0F1116",
    specular: "#4A5262",
    strengthMpa: 105,
    maxTempC: 150,
  },
  {
    id: "ppscf",
    code: "PPS-CF",
    title: "Высокотемпературный композит",
    temp: "до 200 °C",
    description: "Предельная термо- и химостойкость ответственных узлов",
    rate: 78,
    density: 1.43,
    catalogSetupRub: 900,
    customSetupRub: 1200,
    carbon: true,
    color: "#191714",
    shade: "#0D0C0A",
    specular: "#5B5145",
    strengthMpa: 120,
    maxTempC: 200,
  },
] as const;

export type InstantMaterialId = (typeof INSTANT_MATERIALS)[number]["id"];

export const MATERIALS = [...INSTANT_MATERIALS] as const;

export type MaterialId = (typeof MATERIALS)[number]["id"];

export const MATERIAL_IDS = MATERIALS.map((m) => m.id) as [
  MaterialId,
  ...MaterialId[],
];

export const INSTANT_MATERIAL_IDS = INSTANT_MATERIALS.map((m) => m.id) as [
  InstantMaterialId,
  ...InstantMaterialId[],
];

const MATERIAL_ALIASES: Record<string, MaterialId> = {
  asa: "abs",
  absasa: "abs",
  tpe: "tpu",
  tpu95a: "tpu",
  pa: "pa12",
  pa12pa: "pa12",
  nylon: "pa12",
  pacf: "pa6cf",
  nyloncf: "pa6cf",
};

/** Нормализует старые и человекочитаемые идентификаторы материалов. */
export function normalizeMaterialId(
  value: string | null | undefined,
): MaterialId | null {
  if (!value) return null;
  const key = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const id = MATERIAL_ALIASES[key] ?? key;
  return MATERIALS.find((material) => material.id === id)?.id ?? null;
}

export function isInstantMaterialId(
  value: string | null | undefined,
): value is InstantMaterialId {
  const id = normalizeMaterialId(value);
  return id != null && INSTANT_MATERIAL_IDS.includes(id as InstantMaterialId);
}

/**
 * Материал, доступный для мгновенного заказа. Старые идентификаторы (`asa`,
 * `pa`) мягко переводятся в актуальный каталог.
 */
export function toInstantMaterialId(
  value: string | null | undefined,
  fallback: InstantMaterialId = "petg",
): InstantMaterialId {
  const id = normalizeMaterialId(value);
  return isInstantMaterialId(id) ? id : fallback;
}

export function getMaterial(id: MaterialId | string) {
  const normalized = normalizeMaterialId(id) ?? "petg";
  return MATERIALS.find((m) => m.id === normalized) ?? MATERIALS[0];
}

/** Доля объема модели, занятая пластиком (стенки + заполнение). */
const FILL_FACTOR = 0.5;

/** Оценка массы детали по объему модели, г. */
export function estimateMassFromVolume(
  volumeCm3: number,
  materialId: MaterialId,
) {
  const grams = volumeCm3 * getMaterial(materialId).density * FILL_FACTOR;
  return Math.min(PART_MASS.max, Math.max(PART_MASS.min, Math.round(grams)));
}

/**
 * Масса детали в выбранном материале, г. Если известен объем модели, масса
 * пересчитывается по плотности пластика; иначе берется сохраненная.
 */
export function partMassFor(
  part: { massGrams: number; volumeCm3: number | null },
  materialId: MaterialId,
) {
  return part.volumeCm3 == null
    ? part.massGrams
    : estimateMassFromVolume(part.volumeCm3, materialId);
}

export type PriceChannel = "catalog" | "custom";

/** Минимальная стоимость печати одной детали без доставки и платных опций. */
export const MIN_ORDER_RUB = {
  catalog: 890,
  custom: 990,
} as const;

/**
 * Минимальный экономически значимый вклад каждой следующей детали до скидки.
 * Даже очень маленькая деталь занимает машинное время и требует ОТК, поэтому
 * дополнительные экземпляры не должны становиться бесплатными внутри минимального заказа.
 */
export const MIN_EXTRA_PIECE_RUB = 100;

/** Плата за каждый пользовательский переход цвета — сверх минимального заказа. */
export const COLOR_CHANGE_PRICE_RUB = 99;

/** Минимальная стоимость доставки до ПВЗ Ozon; точный тариф считается через API. */
export const DELIVERY_MIN_RUB = 199;

/**
 * Прогрессивная серийная скидка: она применяется только к следующей детали,
 * а не ретроактивно ко всей партии. Поэтому цена заказа всегда растет с
 * количеством, а цена за штуку всегда снижается.
 */
export const SERIES_DISCOUNT_TIERS = [
  { from: 2, factor: 0.9, label: "2–9 шт. · −10%" },
  { from: 10, factor: 0.85, label: "10–49 шт. · −15%" },
  { from: 50, factor: 0.8, label: "от 50 шт. · −20%" },
] as const;

export const PART_MASS = { min: 1, max: 5000 } as const;

/**
 * Онлайн-заказ ограничен мелкой серией, которую реально планировать на одном
 * принтере. Более крупные партии рассчитываются индивидуально по срокам.
 */
export const ORDER_QUANTITY = { min: 1, max: 30 } as const;

function piecesInRange(quantity: number, from: number, to: number) {
  return Math.max(0, Math.min(quantity, to) - from + 1);
}

/**
 * Условное количество деталей к оплате после прогрессивной скидки.
 * Первая деталь стоит 100%, 2–9-я — 90%, 10–49-я — 85%, с 50-й — 80%.
 */
export function progressiveBillableUnits(quantity: number) {
  const q = Math.max(0, Math.floor(quantity));
  if (q === 0) return 0;
  const unitsPerMille =
    1000 +
    piecesInRange(q, 2, 9) * 900 +
    piecesInRange(q, 10, 49) * 850 +
    (q >= 50 ? q - 49 : 0) * 800;
  return unitsPerMille / 1000;
}

function roundToTen(value: number) {
  return Math.round(value / 10) * 10;
}

/** Стоимость печати партии одной детали без доставки, ₽. */
export function calcPartPrice(input: {
  /** Масса одной детали, г. */
  massGrams: number;
  materialId: MaterialId;
  quantity: number;
  /** `catalog` — проверенная параметрическая модель, `custom` — файл клиента. */
  channel?: PriceChannel;
  /** Количество пользовательских переходов цвета в задании печати. */
  colorChangeCount?: number;
  /** Переходы цвета, уже включенные в конструкцию изделия ParamLab. */
  includedColorChanges?: number;
  /** Дополнительные платные опции, ₽ — всегда сверх минимального заказа. */
  extrasRub?: number;
}) {
  const channel = input.channel ?? "custom";
  const material = getMaterial(input.materialId);
  const quantity = Math.max(ORDER_QUANTITY.min, Math.floor(input.quantity));
  const totalMass = input.massGrams * quantity;
  const billableUnits = progressiveBillableUnits(quantity);
  const setupRub =
    channel === "catalog" ? material.catalogSetupRub : material.customSetupRub;
  const printRawRub =
    setupRub + input.massGrams * material.rate * billableUnits;
  const minOrderRub = MIN_ORDER_RUB[channel];
  const seriesFloorRub =
    minOrderRub + MIN_EXTRA_PIECE_RUB * (billableUnits - 1);
  const baseTotalRub = Math.max(
    roundToTen(printRawRub),
    roundToTen(seriesFloorRub),
  );
  const payableColorChanges = Math.max(
    0,
    Math.floor(input.colorChangeCount ?? 0) -
      Math.max(0, Math.floor(input.includedColorChanges ?? 0)),
  );
  const optionsRub =
    payableColorChanges * COLOR_CHANGE_PRICE_RUB +
    Math.max(0, Math.round(input.extrasRub ?? 0));
  const total = baseTotalRub + optionsRub;
  const entryPrice = quantity === 1 && baseTotalRub === minOrderRub;

  return {
    total,
    series: quantity > 1,
    totalMass,
    /** Совместимое имя: теперь означает входной тариф без отдельного расчета. */
    smallPart: entryPrice,
    entryPrice,
    baseTotal: baseTotalRub,
    optionsRub,
    setupRub,
    billableUnits,
    perPiece: Math.round(total / quantity),
    minOrderRub,
    channel,
  };
}
