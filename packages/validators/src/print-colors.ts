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

export const PRINT_LAYER_HEIGHT_MM = 0.2;
export const MAX_LAYER_COLOR_CHANGES = 8;

const filamentColorSchema = z.enum(FILAMENT_COLOR_IDS);

export const printColorConfigSchema = z
  .object({
    baseColor: filamentColorSchema,
    layerChanges: z
      .array(
        z.object({
          layer: z.number().int().min(2).max(20_000),
          color: filamentColorSchema,
        }),
      )
      .max(MAX_LAYER_COLOR_CHANGES)
      .default([]),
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
