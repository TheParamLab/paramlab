import {
  MAX_LAYER_COLOR_CHANGES,
  MAX_PRINT_LAYER,
  nearestFilamentColorId,
  PRINT_LAYER_HEIGHT_MM,
  type PrintColorConfig,
  printColorConfigSchema,
} from "@paramlab/validators";
import { strFromU8, unzipSync } from "fflate";

export interface PrintProjectPause {
  /** Z верха слоя, перед которым slicer вставил переход цвета. */
  topZ: number;
  /** Номер первого слоя после перехода. */
  layer: number;
  /** Высота, с которой начинается этот слой — фактическая граница цветов. */
  colorStartZ: number;
  /** Ручная пауза или автоматическая смена инструмента/филамента AMS. */
  kind: "pause" | "tool_change";
  /** Номер экструдера после перехода, если slicer его записал. */
  extruder: number | null;
  gcode: string;
}

export interface PrintProjectAnalysis {
  pause: PrintProjectPause | null;
  pauseCount: number;
  unsupportedLayerHeights: boolean;
  layerHeightMm: number | null;
  firstLayerHeightMm: number | null;
  filamentColorHex: string | null;
  filamentColorHexes: string[];
  filamentType: string | null;
  printSettingsId: string | null;
  printerSettingsId: string | null;
}

const MAX_PROJECT_ENTRY_BYTES = 5 * 1024 * 1024;
const PROJECT_SETTINGS = "Metadata/project_settings.config";
const CUSTOM_GCODE = "Metadata/custom_gcode_per_layer.xml";

/**
 * Читает print-ready 3MF как проект slicer'а, а не просто mesh: профиль,
 * цвет филамента и пользовательскую паузу для смены цвета. Нужно, чтобы
 * клиент не считал слои руками и не описывал цвета в переписке.
 */
export function analyze3mfProject(
  buffer: ArrayBuffer,
): PrintProjectAnalysis | null {
  try {
    const files = unzipSync(new Uint8Array(buffer), {
      filter: (file) => {
        if (file.name !== PROJECT_SETTINGS && file.name !== CUSTOM_GCODE) {
          return false;
        }
        if (
          file.originalSize > MAX_PROJECT_ENTRY_BYTES ||
          (file.compression === 0 && file.size > MAX_PROJECT_ENTRY_BYTES)
        ) {
          throw new Error("3MF project metadata exceeds the size limit");
        }
        return true;
      },
    });
    const settingsFile = files[PROJECT_SETTINGS];
    const customGcodeFile = files[CUSTOM_GCODE];
    if (!settingsFile && !customGcodeFile) return null;

    const settings = settingsFile ? parseSettings(strFromU8(settingsFile)) : {};
    const layerHeightMm = numberSetting(settings, "layer_height");
    const firstLayerHeightMm = firstLayerHeightSetting(
      settings,
      layerHeightMm ?? PRINT_LAYER_HEIGHT_MM,
    );
    const filamentColorHexes = stringValues(settings.filament_colour);
    const filamentTypes = stringValues(settings.filament_type);
    const unsupportedLayerHeights = !printColorConfigSchema.safeParse({
      baseColor: "gray",
      layerHeightMm: layerHeightMm ?? undefined,
      firstLayerHeightMm: firstLayerHeightMm ?? undefined,
    }).success;
    const analysis: PrintProjectAnalysis = {
      pause: null,
      pauseCount: 0,
      unsupportedLayerHeights,
      layerHeightMm,
      firstLayerHeightMm,
      filamentColorHex: filamentColorHexes[0] ?? null,
      filamentColorHexes,
      filamentType: filamentTypes[0] ?? null,
      printSettingsId: stringSetting(settings, "print_settings_id"),
      printerSettingsId: stringSetting(settings, "printer_settings_id"),
    };

    if (!customGcodeFile || unsupportedLayerHeights) return analysis;

    const layerHeight = layerHeightMm ?? PRINT_LAYER_HEIGHT_MM;
    const firstLayerHeight = firstLayerHeightMm ?? layerHeight;
    for (const pause of projectPauses(strFromU8(customGcodeFile))) {
      analysis.pauseCount++;
      const rawLayer = (pause.topZ - firstLayerHeight) / layerHeight + 1;
      const layer = Math.round(rawLayer);
      if (
        analysis.pause ||
        layer < 2 ||
        layer > MAX_PRINT_LAYER ||
        Math.abs(rawLayer - layer) > 0.2
      )
        continue;

      analysis.pause = {
        ...pause,
        layer,
        colorStartZ: firstLayerHeight + (layer - 2) * layerHeight,
      };
    }
    return analysis;
  } catch {
    return null;
  }
}

/** Цвета по умолчанию для проекта с паузой: база из 3MF, рельеф — контрастный. */
export function printColorConfigForProject(
  project: PrintProjectAnalysis | null,
): PrintColorConfig | null {
  const pause = project?.pause;
  if (!project) return null;
  if (
    !pause &&
    project.layerHeightMm == null &&
    project.firstLayerHeightMm == null
  ) {
    return null;
  }
  const baseColor =
    (project.filamentColorHex
      ? nearestFilamentColorId(project.filamentColorHex)
      : null) ?? "gray";
  if (project.unsupportedLayerHeights) return { baseColor, layerChanges: [] };

  const reliefHex =
    (pause?.kind === "tool_change" && pause.extruder != null
      ? project.filamentColorHexes[pause.extruder - 1]
      : null) ?? project.filamentColorHexes[1];
  const reliefColor =
    (reliefHex ? nearestFilamentColorId(reliefHex) : null) ??
    (baseColor === "white" ? "black" : "white");
  return {
    baseColor,
    layerChanges: pause ? [{ layer: pause.layer, color: reliefColor }] : [],
    ...(project.layerHeightMm != null
      ? { layerHeightMm: project.layerHeightMm }
      : {}),
    ...(project.firstLayerHeightMm != null
      ? { firstLayerHeightMm: project.firstLayerHeightMm }
      : {}),
  };
}

/** Признак ещё не тронутой клиентом стартовой конфигурации редактора. */
export function isUntouchedDefaultColorConfig(config: PrintColorConfig) {
  return (
    config.baseColor === "gray" &&
    config.layerChanges.length === 0 &&
    config.layerHeightMm == null &&
    config.firstLayerHeightMm == null
  );
}

/**
 * Переносит высоты слоёв из 3MF и добавляет переход на паузе, если есть место.
 * Пользовательские цвета не перезаписываются.
 */
export function ensureProjectPauseColorChange(
  config: PrintColorConfig,
  project: PrintProjectAnalysis | null,
): PrintColorConfig {
  const generated = printColorConfigForProject(project);
  if (!generated || project?.unsupportedLayerHeights) return config;
  const generatedChange = generated.layerChanges[0];
  return {
    ...config,
    layerHeightMm: generated.layerHeightMm,
    firstLayerHeightMm: generated.firstLayerHeightMm,
    layerChanges:
      generatedChange &&
      config.layerChanges.length < MAX_LAYER_COLOR_CHANGES &&
      hasMissingProjectPause(config, project)
        ? [...config.layerChanges, generatedChange]
        : config.layerChanges,
  };
}

export function hasMissingProjectPause(
  config: PrintColorConfig,
  project: PrintProjectAnalysis | null,
) {
  const pause = project?.pause;
  return (
    !!pause &&
    !config.layerChanges.some((change) => change.layer === pause.layer)
  );
}

function parseSettings(source: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(source);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function scalar(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

function numberSetting(settings: Record<string, unknown>, key: string) {
  const value = Number.parseFloat(String(scalar(settings[key]) ?? ""));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function firstLayerHeightSetting(
  settings: Record<string, unknown>,
  layerHeightMm: number,
) {
  const raw = scalar(
    settings.initial_layer_print_height ?? settings.first_layer_height,
  );
  if (raw == null) return null;
  const text = String(raw).trim();
  const value = Number.parseFloat(text);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (text.endsWith("%")) return (value / 100) * layerHeightMm;
  return value;
}

function stringValues(value: unknown) {
  const values = Array.isArray(value) ? value : [value];
  return values.filter(
    (item): item is string =>
      typeof item === "string" && item.trim().length > 0,
  );
}

function stringSetting(settings: Record<string, unknown>, key: string) {
  const value = scalar(settings[key]);
  if (typeof value !== "string" || !value.trim()) return null;
  return value.trim();
}

function* projectPauses(xml: string) {
  for (const match of xml.matchAll(/<layer\b[^>]*>/g)) {
    const attrs = attributes(match[0]);
    const gcode = attrs.gcode ?? attrs.extra ?? "";
    const type = attrs.type ?? "";
    const manualPause =
      type === "1" || /(^|\s)(PAUSE|M600|M601)(\s|;|$)/i.test(gcode);
    const toolChange = type === "2" || /tool_change/i.test(gcode);
    if (!manualPause && !toolChange) continue;
    const topZ = Number.parseFloat(attrs.top_z ?? "");
    if (!Number.isFinite(topZ) || topZ <= 0) continue;
    const extruder = Number.parseInt(attrs.extruder ?? "", 10);
    yield {
      topZ,
      kind: manualPause ? ("pause" as const) : ("tool_change" as const),
      extruder: Number.isFinite(extruder) ? extruder : null,
      gcode,
    };
  }
}

function attributes(tag: string) {
  const result: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)="([^"]*)"/g)) {
    const key = match[1];
    const value = match[2];
    if (key && value != null) result[key] = decodeXmlEntities(value);
  }
  return result;
}

function decodeXmlEntities(value: string) {
  return value
    .replace(/&#x([\da-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 10)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
