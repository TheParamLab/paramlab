import {
  maxPrintLayer,
  type PrintColorConfig,
  printColorLayerStartHeight,
  printFirstLayerHeightMm,
  printLayerHeightMm,
  sortedLayerChanges,
} from "@paramlab/validators";

import type { ModelMesh } from "~/lib/model-mesh";

export interface HorizontalSurfaceLevel {
  heightMm: number;
  areaMm2: number;
}

export interface ReliefHeightSnap {
  heightMm: number;
  inferred: boolean;
}

const HORIZONTAL_TRIANGLE_TOLERANCE_MM = 0.015;
const LEVEL_BUCKET_MM = 0.025;
const PICKED_LEVEL_TOLERANCE_MM = 0.08;
const MIN_SIGNIFICANT_AREA_MM2 = 2;
const MIN_SIGNIFICANT_AREA_RATIO = 0.01;
const EDGE_EPSILON_MM = 0.05;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function horizontalSurfaceLevels(
  mesh: ModelMesh,
): HorizontalSurfaceLevel[] {
  let minZ = Infinity;
  for (let index = 2; index < mesh.vertices.length; index += 3) {
    const z = mesh.vertices[index] ?? 0;
    if (z < minZ) minZ = z;
  }
  if (!Number.isFinite(minZ)) return [];

  const buckets = new Map<
    number,
    { areaMm2: number; weightedHeightMm: number }
  >();
  for (let base = 0; base + 8 < mesh.vertices.length; base += 9) {
    const z1 = (mesh.vertices[base + 2] ?? 0) - minZ;
    const z2 = (mesh.vertices[base + 5] ?? 0) - minZ;
    const z3 = (mesh.vertices[base + 8] ?? 0) - minZ;
    if (
      Math.max(z1, z2, z3) - Math.min(z1, z2, z3) >
      HORIZONTAL_TRIANGLE_TOLERANCE_MM
    ) {
      continue;
    }

    const ax = mesh.vertices[base] ?? 0;
    const ay = mesh.vertices[base + 1] ?? 0;
    const bx = mesh.vertices[base + 3] ?? 0;
    const by = mesh.vertices[base + 4] ?? 0;
    const cx = mesh.vertices[base + 6] ?? 0;
    const cy = mesh.vertices[base + 7] ?? 0;
    const areaMm2 = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
    if (areaMm2 < 0.001) continue;

    const heightMm = (z1 + z2 + z3) / 3;
    const key = Math.round(heightMm / LEVEL_BUCKET_MM);
    const bucket = buckets.get(key) ?? {
      areaMm2: 0,
      weightedHeightMm: 0,
    };
    bucket.areaMm2 += areaMm2;
    bucket.weightedHeightMm += heightMm * areaMm2;
    buckets.set(key, bucket);
  }

  return [...buckets.values()]
    .map((bucket) => ({
      heightMm: bucket.weightedHeightMm / bucket.areaMm2,
      areaMm2: bucket.areaMm2,
    }))
    .sort((a, b) => a.heightMm - b.heightMm);
}

function significantHorizontalSurfaceLevels(mesh: ModelMesh) {
  const levels = horizontalSurfaceLevels(mesh);
  const maxArea = Math.max(0, ...levels.map((level) => level.areaMm2));
  const threshold = Math.max(
    MIN_SIGNIFICANT_AREA_MM2,
    maxArea * MIN_SIGNIFICANT_AREA_RATIO,
  );
  return levels.filter((level) => level.areaMm2 >= threshold);
}

function interiorLevels(
  mesh: ModelMesh,
  levels = significantHorizontalSurfaceLevels(mesh),
) {
  const maxHeight = mesh.size[2];
  return levels.filter(
    (level) =>
      level.heightMm > EDGE_EPSILON_MM &&
      level.heightMm < maxHeight - EDGE_EPSILON_MM,
  );
}

export function inferReliefBaseHeight(mesh: ModelMesh) {
  const levels = interiorLevels(mesh);
  if (levels.length === 0) return null;
  return levels.reduce((best, level) =>
    level.areaMm2 > best.areaMm2 ? level : best,
  ).heightMm;
}

export function reliefBaseHeightForPick(
  mesh: ModelMesh,
  pickedHeightMm: number,
): ReliefHeightSnap {
  const heightMm = clamp(pickedHeightMm, 0, mesh.size[2]);
  const levels = significantHorizontalSurfaceLevels(mesh);
  const interior = interiorLevels(mesh, levels);
  if (levels.length === 0 || interior.length === 0) {
    return { heightMm, inferred: false };
  }

  const nearest = levels.reduce((best, level) =>
    Math.abs(level.heightMm - heightMm) < Math.abs(best.heightMm - heightMm)
      ? level
      : best,
  );
  if (Math.abs(nearest.heightMm - heightMm) <= PICKED_LEVEL_TOLERANCE_MM) {
    const hasAbove = levels.some(
      (level) => level.heightMm > nearest.heightMm + EDGE_EPSILON_MM,
    );
    if (nearest.heightMm > EDGE_EPSILON_MM && hasAbove) {
      return { heightMm: nearest.heightMm, inferred: true };
    }
    const below = interior
      .filter((level) => level.heightMm < nearest.heightMm - EDGE_EPSILON_MM)
      .at(-1);
    if (below) return { heightMm: below.heightMm, inferred: true };
  }

  const below = interior
    .filter((level) => level.heightMm < heightMm - EDGE_EPSILON_MM)
    .at(-1);
  return below
    ? { heightMm: below.heightMm, inferred: true }
    : { heightMm, inferred: false };
}

export function printLayerForHeight(
  config: PrintColorConfig,
  heightMm: number,
  modelHeightMm: number,
) {
  const firstLayerHeight = printFirstLayerHeightMm(config);
  const layerHeight = printLayerHeightMm(config);
  const rawLayer = (heightMm - firstLayerHeight) / layerHeight + 2;
  return clamp(Math.round(rawLayer), 2, maxPrintLayer(modelHeightMm, config));
}

export function upsertReliefLayerChange(
  config: PrintColorConfig,
  heightMm: number,
  modelHeightMm: number,
) {
  const layer = printLayerForHeight(config, heightMm, modelHeightMm);
  const changes = sortedLayerChanges(config);
  const first = changes[0];
  const color =
    first?.color ?? (config.baseColor === "white" ? "black" : "white");
  const rest = changes.slice(1).filter((change) => change.layer !== layer);
  const next = {
    ...config,
    layerChanges: sortedLayerChanges({
      ...config,
      layerChanges: [{ layer, color }, ...rest],
    }),
  };
  return {
    config: next,
    layer,
    color,
    startHeightMm: printColorLayerStartHeight(next, layer),
  };
}
