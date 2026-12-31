import { z } from "zod";

export const FILAMENT_COLORS = [
  { id: "black", name: "Черный", hex: "#17191f" },
  { id: "white", name: "Белый", hex: "#f0f0e8" },
  { id: "gray", name: "Серый", hex: "#737984" },
  { id: "red", name: "Красный", hex: "#c73532" },
  { id: "orange", name: "Оранжевый", hex: "#e16f21" },
  { id: "yellow", name: "Желтый", hex: "#e6bb2e" },
  { id: "green", name: "Зеленый", hex: "#328b5b" },
  { id: "blue", name: "Синий", hex: "#2e67b1" },
  { id: "purple", name: "Фиолетовый", hex: "#76509f" },
  { id: "natural", name: "Натуральный", hex: "#d7c9b2" },
] as const;

export type FilamentColorId = (typeof FILAMENT_COLORS)[number]["id"];

export const FILAMENT_COLOR_IDS = FILAMENT_COLORS.map((color) => color.id) as [
  FilamentColorId,
  ...FilamentColorId[],
];

export function getFilamentColor(id: FilamentColorId) {
  return FILAMENT_COLORS.find((color) => color.id === id) ?? FILAMENT_COLORS[0];
}

function hexRgb(hex: string): [number, number, number] | null {
  const match = /^#?([\da-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Ближайший цвет из каталога филамента к RGB-цвету из slicer-проекта. */
export function nearestFilamentColorId(hex: string): FilamentColorId | null {
  const rgb = hexRgb(hex);
  if (!rgb) return null;
  let best: FilamentColorId | null = null;
  let bestDistance = Infinity;
  for (const color of FILAMENT_COLORS) {
    const candidate = hexRgb(color.hex);
    if (!candidate) continue;
    const distance =
      (rgb[0] - candidate[0]) ** 2 +
      (rgb[1] - candidate[1]) ** 2 +
      (rgb[2] - candidate[2]) ** 2;
    if (distance < bestDistance) {
      best = color.id;
      bestDistance = distance;
    }
  }
  return best;
}

export const PRINT_LAYER_HEIGHT_MM = 0.2;
export const MAX_LAYER_COLOR_CHANGES = 8;
export const MAX_PRINT_LAYER = 20_000;

const filamentColorSchema = z.enum(FILAMENT_COLOR_IDS);
const layerHeightSchema = z.number().positive().min(0.08).max(0.6);

export const printColorConfigSchema = z
  .object({
    baseColor: filamentColorSchema,
    layerChanges: z
      .array(
        z.object({
          layer: z.number().int().min(2).max(MAX_PRINT_LAYER),
          color: filamentColorSchema,
        }),
      )
      .max(MAX_LAYER_COLOR_CHANGES)
      .default([]),
    /**
     * Толщина обычного слоя в slicer-проекте. Без 3MF-метаданных — 0.2 мм.
     */
    layerHeightMm: layerHeightSchema.optional(),
    /** Высота первого слоя; в проектах QIDI часто отличается от остальных. */
    firstLayerHeightMm: layerHeightSchema.optional(),
  })
  .superRefine((config, context) => {
    const layers = new Set<number>();
    for (const change of config.layerChanges) {
      if (layers.has(change.layer)) {
        context.addIssue({
          code: "custom",
          message: "Для одного слоя можно выбрать только один цвет",
          path: ["layerChanges"],
        });
        return;
      }
      layers.add(change.layer);
    }
  });

export type PrintColorConfig = z.infer<typeof printColorConfigSchema>;

export function defaultPrintColorConfig(): PrintColorConfig {
  return { baseColor: "gray", layerChanges: [] };
}

export function sortedLayerChanges(config: PrintColorConfig) {
  return [...config.layerChanges].sort((a, b) => a.layer - b.layer);
}

export function printLayerHeightMm(config?: PrintColorConfig | null) {
  return config?.layerHeightMm ?? PRINT_LAYER_HEIGHT_MM;
}

export function printFirstLayerHeightMm(config?: PrintColorConfig | null) {
  return config?.firstLayerHeightMm ?? printLayerHeightMm(config);
}

/**
 * Высота, начиная с которой печатается указанный слой. Для второго слоя это
 * верх первого, поэтому при first=0.4 и layer=0.16 слой 18 начинается на 2.96.
 */
export function printColorLayerStartHeight(
  config: PrintColorConfig | null,
  layer: number,
) {
  if (layer <= 1) return 0;
  return (
    printFirstLayerHeightMm(config) + (layer - 2) * printLayerHeightMm(config)
  );
}

/** Номер последнего слоя, который ещё помещается в высоту модели. */
export function maxPrintLayer(
  heightMm: number,
  config?: PrintColorConfig | null,
) {
  const first = printFirstLayerHeightMm(config);
  if (heightMm <= first) return 1;
  return Math.max(
    1,
    1 + Math.ceil((heightMm - first) / printLayerHeightMm(config) - 1e-9),
  );
}
