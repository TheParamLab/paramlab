import {
  FILAMENT_COLORS,
  type FilamentColorId,
  PRINT_LAYER_HEIGHT_MM,
  type PrintColorConfig,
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

export function meshDisplayColors(
  mesh: ModelMesh,
  config: PrintColorConfig | null,
): Float32Array {
  if (!config) {
    if (mesh.colors) return new Float32Array(mesh.colors);
    const colors = new Float32Array(mesh.vertices.length);
    for (let index = 0; index < colors.length; index += 3) {
      colors[index] = FALLBACK_RGB[0];
      colors[index + 1] = FALLBACK_RGB[1];
      colors[index + 2] = FALLBACK_RGB[2];
    }
    return colors;
  }

  const colors = new Float32Array(mesh.vertices.length);
  let minZ = Infinity;
  for (let index = 2; index < mesh.vertices.length; index += 3) {
    const z = mesh.vertices[index] ?? 0;
    if (z < minZ) minZ = z;
  }
  if (!Number.isFinite(minZ)) minZ = 0;

  const changes = sortedLayerChanges(config);
  const base = rgbFor(config.baseColor);
  for (let triangle = 0; triangle < mesh.vertices.length / 9; triangle++) {
    const baseIndex = triangle * 9;
    const z =
      ((mesh.vertices[baseIndex + 2] ?? 0) +
        (mesh.vertices[baseIndex + 5] ?? 0) +
        (mesh.vertices[baseIndex + 8] ?? 0)) /
      3;
    const layer = Math.max(
      1,
      Math.floor((z - minZ + 1e-5) / PRINT_LAYER_HEIGHT_MM) + 1,
    );
    let rgb = base;
    for (const change of changes) {
      if (layer < change.layer) break;
      rgb = rgbFor(change.color);
    }
    for (let corner = 0; corner < 3; corner++) {
      const target = baseIndex + corner * 3;
      colors[target] = rgb[0];
      colors[target + 1] = rgb[1];
      colors[target + 2] = rgb[2];
    }
  }
  return colors;
}
