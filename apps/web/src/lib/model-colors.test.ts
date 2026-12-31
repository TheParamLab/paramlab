import { describe, expect, test } from "bun:test";

import {
  meshBaseColors,
  meshPrintHeights,
  printColorShaderConfig,
} from "./model-colors";
import type { ModelMesh } from "./model-mesh";

function mesh(vertices: number[], colors?: number[]): ModelMesh {
  return {
    vertices: Float32Array.from(vertices),
    colors: colors ? Float32Array.from(colors) : null,
    size: [1, 1, 1],
    volumeCm3: 1,
  };
}

describe("model color shader data", () => {
  test("keeps embedded model colors", () => {
    const source = mesh(
      [0, 0, 0, 1, 0, 0, 0, 1, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 0],
    );
    expect(Array.from(meshBaseColors(source))).toEqual(
      Array.from(source.colors ?? []),
    );
  });

  test("passes original Z relative to the model bottom", () => {
    const source = mesh([
      0, 0, -0.2, 1, 0, 0.1, 0, 1, 0.5, 0, 0, 0.4, 1, 0, -0.1, 0, 1, 0.2,
    ]);

    const heights = Array.from(meshPrintHeights(source));
    expect(heights[0]).toBeCloseTo(0);
    expect(heights[1]).toBeCloseTo(0.3);
    expect(heights[2]).toBeCloseTo(0.7);
    expect(heights[3]).toBeCloseTo(0.6);
    expect(heights[4]).toBeCloseTo(0.1);
    expect(heights[5]).toBeCloseTo(0.4);
  });

  test("converts layer changes to exact heights for the fragment shader", () => {
    const config = printColorShaderConfig({
      baseColor: "black",
      layerChanges: [
        { layer: 3, color: "orange" },
        { layer: 6, color: "white" },
      ],
    });

    expect(config?.changes.map((change) => change.height)).toEqual([0.4, 1]);
    expect(config?.changes[0]?.rgb[0]).toBeGreaterThan(0.7);
    expect(config?.changes[0]?.rgb[1]).toBeGreaterThan(
      config?.changes[0]?.rgb[2] ?? 1,
    );
  });

  test("uses the slicer first-layer and layer heights from a 3MF project", () => {
    const config = printColorShaderConfig({
      baseColor: "red",
      layerChanges: [{ layer: 18, color: "white" }],
      layerHeightMm: 0.16,
      firstLayerHeightMm: 0.4,
    });

    expect(config?.changes[0]?.height).toBeCloseTo(2.96);
  });

  test("omits print colors without a config", () => {
    expect(printColorShaderConfig(null)).toBeNull();
  });
});
