import {
  FILAMENT_COLORS,
  type FilamentColorId,
  type PrintColorConfig,
  printColorLayerStartHeight,
  sortedLayerChanges,
} from "@paramlab/validators";

import type { ModelMesh } from "~/lib/model-mesh";

const FALLBACK_RGB = [0.42, 0.46, 0.52] as const;

function hexToLinearRgb(hex: string): readonly [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  const channels: [number, number, number] = [
    (value >> 16) & 255,
    (value >> 8) & 255,
    value & 255,
  ];
  return channels.map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
}

const FILAMENT_RGB = new Map(
  FILAMENT_COLORS.map((color) => [color.id, hexToLinearRgb(color.hex)]),
);

function rgbFor(id: FilamentColorId) {
  return FILAMENT_RGB.get(id) ?? FALLBACK_RGB;
}

export interface PrintColorShaderConfig {
  baseRgb: readonly [number, number, number];
  changes: {
    height: number;
    rgb: readonly [number, number, number];
  }[];
}

export function meshBaseColors(mesh: ModelMesh): Float32Array {
  if (mesh.colors) return new Float32Array(mesh.colors);
  const colors = new Float32Array(mesh.vertices.length);
  for (let index = 0; index < colors.length; index += 3) {
    colors[index] = FALLBACK_RGB[0];
    colors[index + 1] = FALLBACK_RGB[1];
    colors[index + 2] = FALLBACK_RGB[2];
  }
  return colors;
}

export function meshPrintHeights(mesh: ModelMesh): Float32Array {
  let minZ = Infinity;
  for (let index = 2; index < mesh.vertices.length; index += 3) {
    const z = mesh.vertices[index] ?? 0;
    if (z < minZ) minZ = z;
  }
  if (!Number.isFinite(minZ)) minZ = 0;

  const heights = new Float32Array(mesh.vertices.length / 3);
  for (let vertex = 0; vertex < heights.length; vertex++) {
    heights[vertex] = (mesh.vertices[vertex * 3 + 2] ?? 0) - minZ;
  }
  return heights;
}

export function printColorShaderConfig(
  config: PrintColorConfig | null,
): PrintColorShaderConfig | null {
  if (!config) return null;
  return {
    baseRgb: rgbFor(config.baseColor),
    changes: sortedLayerChanges(config).map((change) => ({
      height: printColorLayerStartHeight(config, change.layer),
      rgb: rgbFor(change.color),
    })),
  };
}
