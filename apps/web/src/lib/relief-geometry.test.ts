import { describe, expect, test } from "bun:test";

import type { ModelMesh } from "~/lib/model-mesh";
import {
  horizontalSurfaceLevels,
  inferReliefBaseHeight,
  printLayerForHeight,
  reliefBaseHeightForPick,
  upsertReliefLayerChange,
} from "~/lib/relief-geometry";

type Point = [number, number, number];

function pushQuad(out: number[], a: Point, b: Point, c: Point, d: Point) {
  out.push(...a, ...b, ...c, ...a, ...c, ...d);
}

function pushBox(
  out: number[],
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
) {
  pushQuad(out, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]);
  pushQuad(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  pushQuad(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  pushQuad(out, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  pushQuad(out, [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
  pushQuad(out, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
}

function steppedMesh(): ModelMesh {
  const triangles: number[] = [];
  pushBox(triangles, 0, 0, 0, 40, 40, 2);
  pushBox(triangles, 10, 10, 2, 30, 30, 3);
  return {
    vertices: Float32Array.from(triangles),
    size: [40, 40, 3],
    volumeCm3: 4,
    colors: null,
  };
}

function simpleBoxMesh(): ModelMesh {
  const triangles: number[] = [];
  pushBox(triangles, 0, 0, 0, 40, 40, 3);
  return {
    vertices: Float32Array.from(triangles),
    size: [40, 40, 3],
    volumeCm3: 4.8,
    colors: null,
  };
}

describe("relief geometry", () => {
  test("finds the horizontal plateaus of a stepped relief model", () => {
    const levels = horizontalSurfaceLevels(steppedMesh());

    expect(levels.map((level) => Math.round(level.heightMm * 100))).toEqual([
      0, 200, 300,
    ]);
    expect(inferReliefBaseHeight(steppedMesh())).toBeCloseTo(2);
  });

  test("snaps a click on the relief top back to the base of the relief", () => {
    const mesh = steppedMesh();

    expect(reliefBaseHeightForPick(mesh, 3)).toEqual({
      heightMm: 2,
      inferred: true,
    });
    expect(reliefBaseHeightForPick(mesh, 2.55)).toEqual({
      heightMm: 2,
      inferred: true,
    });
    expect(reliefBaseHeightForPick(mesh, 2)).toEqual({
      heightMm: 2,
      inferred: true,
    });
  });

  test("falls back to the picked height when the model has no interior step", () => {
    expect(reliefBaseHeightForPick(simpleBoxMesh(), 2.4)).toEqual({
      heightMm: 2.4,
      inferred: false,
    });
    expect(inferReliefBaseHeight(simpleBoxMesh())).toBeNull();
  });

  test("turns the matryoshka relief height into the expected print layer", () => {
    const config = {
      baseColor: "red" as const,
      layerChanges: [],
      layerHeightMm: 0.2,
      firstLayerHeightMm: 0.4,
    };

    expect(printLayerForHeight(config, 2, 2.95)).toBe(10);
    const applied = upsertReliefLayerChange(config, 2, 2.95);
    expect(applied.config.layerChanges).toEqual([
      { layer: 10, color: "white" },
    ]);
    expect(applied.startHeightMm).toBeCloseTo(2);
  });
});
