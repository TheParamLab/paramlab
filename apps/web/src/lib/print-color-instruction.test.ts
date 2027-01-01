import { describe, expect, test } from "bun:test";

import {
  applyPrintColorInstruction,
  parsePrintColorInstruction,
} from "~/lib/print-color-instruction";

describe("parsePrintColorInstruction", () => {
  test.each([
    "основа красная, рельеф белый",
    "сделай рельеф белым, а основу красной",
    "красная основа и белый рельеф",
    "хочу белый рельеф на красной основе",
  ])("understands %s", (input) => {
    expect(parsePrintColorInstruction(input)).toEqual({
      baseColor: "red",
      reliefColor: "white",
      colorCount: 2,
    });
  });

  test("understands common color synonyms", () => {
    expect(
      parsePrintColorInstruction("основа алая, рельеф молочно-белый"),
    ).toEqual({
      baseColor: "red",
      reliefColor: "white",
      colorCount: 2,
    });
  });

  test("understands top and bottom as print roles", () => {
    expect(parsePrintColorInstruction("низ чёрный, верх синий")).toEqual({
      baseColor: "black",
      reliefColor: "blue",
      colorCount: 2,
    });
  });

  test("uses the color order when roles are omitted", () => {
    expect(parsePrintColorInstruction("красный и белый")).toEqual({
      baseColor: "red",
      reliefColor: "white",
      colorCount: 2,
    });
  });

  test("keeps a single roleless color ambiguous", () => {
    expect(parsePrintColorInstruction("белый")).toEqual({
      baseColor: null,
      reliefColor: null,
      colorCount: 1,
    });
    expect(parsePrintColorInstruction("белый рельеф").reliefColor).toBe(
      "white",
    );
  });
});

describe("applyPrintColorInstruction", () => {
  test("applies colors and creates the inferred relief transition", () => {
    const result = applyPrintColorInstruction(
      { baseColor: "gray", layerChanges: [] },
      "основа красная, рельеф белый",
      10,
    );

    expect(result).toMatchObject({
      ok: true,
      baseColor: "red",
      reliefColor: "white",
      layer: 10,
    });
    if (result.ok) {
      expect(result.config).toEqual({
        baseColor: "red",
        layerChanges: [{ layer: 10, color: "white" }],
      });
    }
  });

  test("keeps an existing transition layer and only changes its color", () => {
    const result = applyPrintColorInstruction(
      { baseColor: "red", layerChanges: [{ layer: 12, color: "black" }] },
      "рельеф белый",
      10,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.layerChanges).toEqual([
        { layer: 12, color: "white" },
      ]);
    }
  });

  test("asks for a boundary when geometry did not provide one", () => {
    const result = applyPrintColorInstruction(
      { baseColor: "gray", layerChanges: [] },
      "рельеф белый",
      null,
    );

    expect(result).toMatchObject({ ok: false, reason: "no-relief-boundary" });
  });
});
