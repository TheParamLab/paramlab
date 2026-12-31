import { describe, expect, test } from "bun:test";
import { devices } from "~/app/devices/catalog";
import {
  buildDeviceMarkdown,
  buildDevicesIndexMarkdown,
  buildLlmsFull,
  buildLlmsIndex,
  buildServiceMarkdown,
} from "~/lib/llms";

describe("LLM markdown", () => {
  test("llms.txt follows the core format and links every device", () => {
    const index = buildLlmsIndex();
    expect(index.startsWith("# ParamLab\n\n>")).toBe(true);
    expect(index).toContain("Base URL: https://paramlab.ru/");
    expect(index).toContain("[3D-печать на заказ](/index.md)");
    expect(index).toContain("[Готовые устройства](/devices/index.md)");
    for (const device of devices) {
      expect(index).toContain(`/devices/${device.slug}/index.md`);
    }
  });

  test("service markdown states the main constraints and commercial facts", () => {
    const markdown = buildServiceMarkdown();
    expect(markdown).toContain("STL, STEP и 3MF");
    expect(markdown).toContain("не включает моделирование по фотографиям");
    expect(markdown).toContain("±0.1 мм");
    expect(markdown).toContain("PETG-CF");
    expect(markdown).toContain("12–48 часов");
    expect(markdown).toContain("## Частые вопросы");
  });

  test("device markdown preserves the catalog facts and development status", () => {
    for (const device of devices) {
      const markdown = buildDeviceMarkdown(device);
      expect(markdown).toContain(`# ${device.name}`);
      expect(markdown).toContain(device.description);
      expect(markdown).toContain("в разработке");
      for (const feature of device.features) {
        expect(markdown).toContain(feature.title);
        expect(markdown).toContain(feature.body);
      }
    }
  });

  test("full context composes service and device documents", () => {
    const full = buildLlmsFull();
    expect(full).toContain(buildServiceMarkdown().trim());
    expect(full).toContain(buildDevicesIndexMarkdown().trim());
    expect(full).toContain("## Ключевые договорные условия");
  });
});
