import { describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";

import {
  analyze3mfProject,
  ensureProjectPauseColorChange,
  printColorConfigForProject,
} from "./3mf-project";

function projectArchive({
  layerHeight = "0.16",
  firstLayerHeight = "0.4",
  filamentColor = ["#FF0000"] as string | string[],
  pauseXml = `<custom_gcodes_per_layer><plate><layer top_z="3.12" type="4" extruder="1" color="" extra="PAUSE&#xA;M220 S60" gcode="PAUSE&#xA;M220 S60"/></plate></custom_gcodes_per_layer>`,
} = {}) {
  return zipSync({
    "Metadata/project_settings.config": strToU8(
      JSON.stringify({
        layer_height: layerHeight,
        initial_layer_print_height: firstLayerHeight,
        filament_colour: filamentColor,
        filament_type: ["PLA"],
        print_settings_id: "0.20mm Standard @X-Plus 5",
        printer_settings_id: "X-Plus 5 0.4 nozzle",
      }),
    ),
    "Metadata/custom_gcode_per_layer.xml": strToU8(pauseXml),
  }).buffer as ArrayBuffer;
}

describe("analyze3mfProject", () => {
  test("reads a QIDI pause project as a color boundary, not a manual layer puzzle", () => {
    const analysis = analyze3mfProject(projectArchive());

    expect(analysis?.layerHeightMm).toBe(0.16);
    expect(analysis?.firstLayerHeightMm).toBe(0.4);
    expect(analysis?.filamentColorHex).toBe("#FF0000");
    expect(analysis?.filamentType).toBe("PLA");
    expect(analysis?.pause?.topZ).toBe(3.12);
    expect(analysis?.pause?.layer).toBe(18);
    expect(analysis?.pause?.colorStartZ).toBeCloseTo(2.96);
  });

  test("builds a customer-facing color preset from the embedded filament and pause", () => {
    const analysis = analyze3mfProject(projectArchive());
    const config = printColorConfigForProject(analysis);

    expect(config).toEqual({
      baseColor: "red",
      layerChanges: [{ layer: 18, color: "white" }],
      layerHeightMm: 0.16,
      firstLayerHeightMm: 0.4,
    });
  });

  test("reads an AMS tool change and both filament colors", () => {
    const analysis = analyze3mfProject(
      projectArchive({
        layerHeight: "0.2",
        firstLayerHeight: "0.2",
        filamentColor: ["#BD241D", "#FFFFFF"],
        pauseXml:
          '<custom_gcodes_per_layer><plate><layer top_z="3.2" type="2" extruder="2" color="" extra="" gcode="tool_change"/></plate></custom_gcodes_per_layer>',
      }),
    );
    const config = printColorConfigForProject(analysis);

    expect(analysis?.pause?.kind).toBe("tool_change");
    expect(analysis?.pause?.layer).toBe(16);
    expect(analysis?.pause?.colorStartZ).toBeCloseTo(3);
    expect(config?.baseColor).toBe("red");
    expect(config?.layerChanges).toEqual([{ layer: 16, color: "white" }]);
  });

  test("keeps customer colors while adding a missing mandatory pause change", () => {
    const analysis = analyze3mfProject(projectArchive());
    const merged = ensureProjectPauseColorChange(
      { baseColor: "blue", layerChanges: [] },
      analysis,
    );

    expect(merged.baseColor).toBe("blue");
    expect(merged.layerChanges).toEqual([{ layer: 18, color: "white" }]);
    expect(merged.layerHeightMm).toBe(0.16);
  });

  test("understands a percentage first layer height", () => {
    const analysis = analyze3mfProject(
      projectArchive({
        layerHeight: "0.16",
        firstLayerHeight: "250%",
      }),
    );

    expect(analysis?.firstLayerHeightMm).toBeCloseTo(0.4);
    expect(analysis?.pause?.layer).toBe(18);
  });

  test("returns no pause for a plain 3MF without custom layer gcode", () => {
    const archive = zipSync({
      "Metadata/project_settings.config": strToU8(
        JSON.stringify({ layer_height: "0.2" }),
      ),
    }).buffer as ArrayBuffer;

    const analysis = analyze3mfProject(archive);
    expect(analysis?.layerHeightMm).toBe(0.2);
    expect(analysis?.pause).toBeNull();
    expect(printColorConfigForProject(analysis)).toBeNull();
  });
});
