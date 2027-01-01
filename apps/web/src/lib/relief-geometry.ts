import {
  MAX_PRINT_LAYER,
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

// Tangent of the maximum tilt from horizontal (approximately 0.57°).
const MAX_HORIZONTAL_SLOPE = 0.01;
const LEVEL_BUCKET_MM = 0.025;
const PICKED_LEVEL_TOLERANCE_MM = 0.08;
const MIN_SIGNIFICANT_AREA_MM2 = 2;
const MIN_SIGNIFICANT_AREA_RATIO = 0.01;
const EDGE_EPSILON_MM = 0.05;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function meshMinZ(vertices: Float32Array) {
  let minZ = Infinity;
  for (let index = 2; index < vertices.length; index += 3) {
    minZ = Math.min(minZ, vertices[index] ?? Infinity);
  }
  return minZ;
}

function horizontalArea(vertices: Float32Array, base: number) {
  const ux = (vertices[base + 3] ?? 0) - (vertices[base] ?? 0);
  const uy = (vertices[base + 4] ?? 0) - (vertices[base + 1] ?? 0);
  const uz = (vertices[base + 5] ?? 0) - (vertices[base + 2] ?? 0);
  const vx = (vertices[base + 6] ?? 0) - (vertices[base] ?? 0);
  const vy = (vertices[base + 7] ?? 0) - (vertices[base + 1] ?? 0);
  const vz = (vertices[base + 8] ?? 0) - (vertices[base + 2] ?? 0);
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = Math.abs(ux * vy - uy * vx);
  return nz > 0 && Math.hypot(nx, ny) <= MAX_HORIZONTAL_SLOPE * nz ? nz / 2 : 0;
}

export function horizontalSurfaceLevels(
  mesh: ModelMesh,
): HorizontalSurfaceLevel[] {
  const minZ = meshMinZ(mesh.vertices);
  if (!Number.isFinite(minZ)) return [];

  const buckets = new Map<
    number,
    { areaMm2: number; weightedHeightMm: number }
  >();
  for (let base = 0; base + 8 < mesh.vertices.length; base += 9) {
    const z1 = (mesh.vertices[base + 2] ?? 0) - minZ;
    const z2 = (mesh.vertices[base + 5] ?? 0) - minZ;
    const z3 = (mesh.vertices[base + 8] ?? 0) - minZ;
    const areaMm2 = horizontalArea(mesh.vertices, base);
    if (areaMm2 === 0) continue;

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
  const maxArea = levels.reduce(
    (max, level) => Math.max(max, level.areaMm2),
    0,
  );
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

function connectedBaseHeight(
  mesh: ModelMesh,
  faceIndex: number,
  heightMm: number,
) {
  const { vertices } = mesh;
  const start = faceIndex * 9;
  if (start < 0 || start + 8 >= vertices.length) return null;
  const minZ = meshMinZ(vertices);
  const pickedZ = heightMm + minZ;
  const isTop = horizontalArea(vertices, start) > 0;
  const vertexKey = (index: number) =>
    `${vertices[index]},${vertices[index + 1]},${vertices[index + 2]}`;
  const facesByVertex = new Map<string, number[]>();
  for (let face = 0; face + 8 < vertices.length; face += 9) {
    for (let index = face; index < face + 9; index += 3) {
      const key = vertexKey(index);
      const faces = facesByVertex.get(key);
      if (faces) faces.push(face);
      else facesByVertex.set(key, [face]);
    }
  }

  // Walk down the picked feature until it meets a horizontal surface.
  const queue = [start];
  const seen = new Set(queue);
  let best = -Infinity;
  for (const face of queue) {
    const a = vertices[face + 2] ?? 0;
    const b = vertices[face + 5] ?? 0;
    const c = vertices[face + 8] ?? 0;
    const top = Math.max(a, b, c);
    const bottom = Math.min(a, b, c);
    const level = (a + b + c) / 3;
    if (
      level > minZ + EDGE_EPSILON_MM &&
      top < pickedZ - EDGE_EPSILON_MM &&
      horizontalArea(vertices, face) > 0
    ) {
      best = Math.max(best, level);
      continue;
    }

    for (let index = face; index < face + 9; index += 3) {
      const neighbors = facesByVertex.get(vertexKey(index)) ?? [];
      for (const next of neighbors) {
        if (seen.has(next)) continue;
        const x = vertices[next + 2] ?? 0;
        const y = vertices[next + 5] ?? 0;
        const z = vertices[next + 8] ?? 0;
        if (
          isTop &&
          bottom >= pickedZ - EDGE_EPSILON_MM &&
          Math.min(x, y, z) >= pickedZ - EDGE_EPSILON_MM &&
          Math.max(x, y, z) > pickedZ + EDGE_EPSILON_MM
        ) {
          // This terrace has a wall rising directly from its surface.
          return heightMm;
        }
        if (Math.max(x, y, z) > top + EDGE_EPSILON_MM) continue;
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return Number.isFinite(best) ? best - minZ : null;
}

export function reliefBaseHeightForPick(
  mesh: ModelMesh,
  pickedHeightMm: number,
  faceIndex?: number,
): ReliefHeightSnap {
  const heightMm = clamp(pickedHeightMm, 0, mesh.size[2]);
  const interior = interiorLevels(mesh);
  if (interior.length === 0) return { heightMm, inferred: false };

  const connectedHeight =
    faceIndex == null ? null : connectedBaseHeight(mesh, faceIndex, heightMm);
  if (connectedHeight != null) {
    return { heightMm: connectedHeight, inferred: true };
  }

  // Meshes made from separate shells may not share vertices with the base.
  const candidates = interior.filter(
    (level) => level.heightMm <= heightMm + PICKED_LEVEL_TOLERANCE_MM,
  );
  const base = candidates.reduce<HorizontalSurfaceLevel | null>(
    (best, level) => (!best || level.areaMm2 > best.areaMm2 ? level : best),
    null,
  );
  return base
    ? { heightMm: base.heightMm, inferred: true }
    : { heightMm, inferred: false };
}

export function printLayerForHeight(
  config: PrintColorConfig,
  heightMm: number,
  modelHeightMm: number,
) {
  const maxLayer = Math.min(
    MAX_PRINT_LAYER,
    maxPrintLayer(modelHeightMm, config),
  );
  if (maxLayer < 2) return null;
  const firstLayerHeight = printFirstLayerHeightMm(config);
  const layerHeight = printLayerHeightMm(config);
  const rawLayer = (heightMm - firstLayerHeight) / layerHeight + 2;
  return clamp(Math.round(rawLayer), 2, maxLayer);
}

export function upsertReliefLayerChange(
  config: PrintColorConfig,
  heightMm: number,
  modelHeightMm: number,
  targetReliefLayer?: number,
) {
  const layer = printLayerForHeight(config, heightMm, modelHeightMm);
  if (layer == null) return null;
  const changes = sortedLayerChanges(config);
  const relief =
    targetReliefLayer == null
      ? changes[0]
      : changes.find((change) => change.layer === targetReliefLayer);
  const color =
    relief?.color ?? (config.baseColor === "white" ? "black" : "white");
  const rest = changes.filter(
    (change) => change !== relief && change.layer !== layer,
  );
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
