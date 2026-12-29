import { describe, expect, test } from "bun:test";
import {
  calcPrice,
  estimateMass,
  parseBinaryStl,
} from "~/components/landing/pricing";

describe("calcPrice", () => {
  test("uses the catalog setup and material rate", () => {
    const price = calcPrice({
      massGrams: 85,
      materialId: "petg",
      quantity: 1,
    });
    // 300 ₽ запуск каталога + 85 г × 16 ₽/г.
    expect(price.total).toBe(1660);
    expect(price.series).toBe(false);
  });

  test("never goes below the catalog minimum order", () => {
    const price = calcPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 1,
    });
    expect(price.total).toBe(890);
    expect(price.entryPrice).toBe(true);
  });

  test("applies the progressive series discount without a retroactive drop", () => {
    const input = { massGrams: 100, materialId: "petg" } as const;
    const nine = calcPrice({ ...input, quantity: 9 });
    const ten = calcPrice({ ...input, quantity: 10 });
    expect(nine.total).toBe(13420);
    expect(ten.series).toBe(true);
    expect(ten.total).toBe(14780);
    expect(ten.total).toBeGreaterThan(nine.total);
    expect(ten.perPiece).toBeLessThan(nine.perPiece);
  });

  test("adds color changes above the minimum order", () => {
    const price = calcPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 1,
      colorChangeCount: 1,
    });
    expect(price.baseTotal).toBe(890);
    expect(price.total).toBe(989);
  });
});

describe("estimateMass", () => {
  test("grows with dimensions for every part type", () => {
    for (const type of [
      "adapter",
      "flange-nozzle",
      "bushing",
      "spacer-ring",
      "gear",
      "belt-pulley",
      "din-box",
      "junction-box",
      "end-cap",
      "bracket",
      "pipe-clamp",
      "organizer",
      "plant-tag",
    ] as const) {
      const small = estimateMass(type, { d1: 50, d2: 35, h: 30 }, 1.2);
      const large = estimateMass(type, { d1: 100, d2: 35, h: 30 }, 1.2);
      expect(small).toBeGreaterThan(0);
      expect(large).toBeGreaterThan(small);
    }
  });

  test("keeps a bushing wall when the bore exceeds the outer diameter", () => {
    expect(estimateMass("bushing", { d1: 20, d2: 200, h: 50 }, 1.2)).toBe(
      estimateMass("bushing", { d1: 20, d2: 16, h: 50 }, 1.2),
    );
  });
});

describe("parseBinaryStl", () => {
  test("reads bounding box and volume of a tetrahedron", () => {
    const o = [0, 0, 0];
    const x = [10, 0, 0];
    const y = [0, 20, 0];
    const z = [0, 0, 30];
    // Outward-facing winding.
    const faces = [
      [o, y, x],
      [o, x, z],
      [o, z, y],
      [x, y, z],
    ];
    const buffer = new ArrayBuffer(84 + faces.length * 50);
    const view = new DataView(buffer);
    view.setUint32(80, faces.length, true);
    faces.forEach((face, i) => {
      face.flat().forEach((value, j) => {
        view.setFloat32(84 + i * 50 + 12 + j * 4, value, true);
      });
    });

    const result = parseBinaryStl(buffer);
    expect(result?.size).toEqual([10, 20, 30]);
    expect(result?.volumeCm3).toBeCloseTo(1, 5);
  });

  test("rejects non-binary input", () => {
    expect(
      parseBinaryStl(new TextEncoder().encode("solid x").buffer),
    ).toBeNull();
  });
});
