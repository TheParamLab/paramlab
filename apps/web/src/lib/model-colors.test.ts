import { describe, expect, test } from "bun:test";

import { meshDisplayColors } from "./model-colors";
import type { ModelMesh } from "./model-mesh";

function mesh(vertices: number[], colors?: number[]): ModelMesh {
  return {
    vertices: Float32Array.from(vertices),
    colors: colors ? Float32Array.from(colors) : null,
    size: [1, 1, 1],
    volumeCm3: 1,
  };
}

describe("meshDisplayColors", () => {
  test("keeps embedded model colors without a print color config", () => {
    const source = mesh(
      [0, 0, 0, 1, 0, 0, 0, 1, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 0],
    );
    expect(Array.from(meshDisplayColors(source, null))).toEqual(
      Array.from(source.colors ?? []),
    );
  });

  test("switches filament color from the requested layer upward", () => {
    const source = mesh([
      0, 0, 0.1, 1, 0, 0.1, 0, 1, 0.1, 0, 0, 0.5, 1, 0, 0.5, 0, 1, 0.5,
    ]);
    const colors = meshDisplayColors(source, {
      baseColor: "black",
      layerChanges: [{ layer: 3, color: "orange" }],
    });

    const lower = Array.from(colors.slice(0, 3));
    const upper = Array.from(colors.slice(9, 12));
    expect(lower[0]).toBeCloseTo(0.01, 2);
    expect(upper[0]).toBeGreaterThan(0.7);
    expect(upper[1]).toBeGreaterThan(upper[2]);
  });
});
