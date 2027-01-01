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

function tileSurface(
  out: number[],
  size: number,
  subdivisions: number,
  heightAtX: (x: number) => number,
) {
  const step = size / subdivisions;
  for (let i = 0; i < subdivisions; i++) {
    for (let j = 0; j < subdivisions; j++) {
      const x = i * step;
      const y = j * step;
      const nextX = (i + 1) * step;
      const nextY = (j + 1) * step;
      pushQuad(
        out,
        [x, y, heightAtX(x)],
        [nextX, y, heightAtX(nextX)],
        [nextX, nextY, heightAtX(nextX)],
        [x, nextY, heightAtX(x)],
      );
    }
  }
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

  test.each([1, 100])("ignores a ramp at %s subdivisions", (subdivisions) => {
    const triangles: number[] = [];
    tileSurface(triangles, 40, 1, () => 0);
    tileSurface(triangles, 40, subdivisions, (x) => 1 + x / 40);
    const mesh = {
      ...simpleBoxMesh(),
      size: [40, 40, 2] as Point,
      vertices: Float32Array.from(triangles),
    };
    expect(horizontalSurfaceLevels(mesh)).toEqual([
      { heightMm: 0, areaMm2: 1600 },
    ]);
    expect(inferReliefBaseHeight(mesh)).toBeNull();
  });

  test("sums tiny triangles before testing the area of a plateau", () => {
    const triangles: number[] = [];
    tileSurface(triangles, 4, 100, () => 0);
    tileSurface(triangles, 4, 100, () => 2);
    tileSurface(triangles, 2, 100, () => 3);
    const mesh = {
      ...steppedMesh(),
      size: [4, 4, 3] as Point,
      vertices: Float32Array.from(triangles),
    };
    expect(inferReliefBaseHeight(mesh)).toBeCloseTo(2);
  });

  test("follows the picked raised surface to its own base", () => {
    const triangles: number[] = [];
    // The narrow feature shares edges with a small platform at 2 mm.
    pushQuad(triangles, [0, 0, 2], [2, 0, 2], [2, 2, 2], [0, 2, 2]);
    const topFace = triangles.length / 9;
    pushBox(triangles, 2, 0, 2, 4, 2, 3);
    // These unrelated surfaces are wider than the local platform.
    pushBox(triangles, 10, 10, 0, 30, 30, 2.5);
    pushBox(triangles, 11, 11, 2.5, 25, 25, 4);
    const mesh = {
      ...steppedMesh(),
      size: [30, 30, 4] as Point,
      vertices: Float32Array.from(triangles),
    };

    expect(inferReliefBaseHeight(mesh)).toBeCloseTo(2.5);
    expect(reliefBaseHeightForPick(mesh, 3, topFace + 2)).toEqual({
      heightMm: 2,
      inferred: true,
    });
    expect(reliefBaseHeightForPick(mesh, 2.8, topFace + 4).heightMm).toBe(2);
    expect(reliefBaseHeightForPick(mesh, 2, 0).heightMm).toBe(2);
  });

  test("does not create a transition in a single-layer model", () => {
    const config = { baseColor: "red" as const, layerChanges: [] };
    expect(printLayerForHeight(config, 0.075, 0.15)).toBeNull();
    expect(upsertReliefLayerChange(config, 0.075, 0.15)).toBeNull();
  });

  test("keeps editing the same relief transition after reordering", () => {
    const first = upsertReliefLayerChange(
      {
        baseColor: "red",
        layerChanges: [
          { layer: 5, color: "white" },
          { layer: 10, color: "black" },
        ],
      },
      2.8,
      4,
    );
    if (!first) throw new Error("Expected a valid transition");
    expect(first.layer).toBe(15);
    const second = upsertReliefLayerChange(first.config, 2.8, 4, first.layer);
    expect(second?.config.layerChanges).toEqual([
      { layer: 10, color: "black" },
      { layer: 15, color: "white" },
    ]);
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
    expect(applied?.config.layerChanges).toEqual([
      { layer: 10, color: "white" },
    ]);
    expect(applied?.startHeightMm).toBeCloseTo(2);
  });
});
