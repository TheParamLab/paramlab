import { describe, expect, test } from "bun:test";
import { accountFormSchema } from "./account";
import {
  calcPartPrice,
  estimateMassFromVolume,
  normalizeMaterialId,
  progressiveBillableUnits,
  toInstantMaterialId,
} from "./catalog";
import { deliveryPointParcelProblem, packageDimensions } from "./delivery";
import { loginFormSchema } from "./login";
import { createOrderSchema, partFormatFromFileName } from "./order";
import { otpFormSchema } from "./otp";
import { changePasswordFormSchema } from "./password";
import {
  maxPrintLayer,
  nearestFilamentColorId,
  printColorConfigSchema,
  printColorLayerStartHeight,
} from "./print-colors";
import { profileFormSchema } from "./profile";

describe("profileFormSchema", () => {
  test("accepts a valid profile", () => {
    const result = profileFormSchema.safeParse({
      username: "jane",
      email: "jane@example.com",
      bio: "hello",
    });
    expect(result.success).toBe(true);
  });

  test("allows an empty order signature", () => {
    const result = profileFormSchema.safeParse({
      username: "",
      email: "jane@example.com",
    });
    expect(result.success).toBe(true);
  });

  test("rejects an invalid email", () => {
    const result = profileFormSchema.safeParse({
      username: "jane",
      email: "not-an-email",
    });
    expect(result.success).toBe(false);
  });

  test("rejects a bio longer than 160 chars", () => {
    const result = profileFormSchema.safeParse({
      username: "jane",
      email: "jane@example.com",
      bio: "x".repeat(161),
    });
    expect(result.success).toBe(false);
  });
});

describe("accountFormSchema", () => {
  test("accepts a valid account", () => {
    const result = accountFormSchema.safeParse({
      name: "Jane",
      language: "en",
    });
    expect(result.success).toBe(true);
  });

  test("language is optional", () => {
    const result = accountFormSchema.safeParse({ name: "Jane" });
    expect(result.success).toBe(true);
  });

  test("rejects a too-short name", () => {
    const result = accountFormSchema.safeParse({ name: "J" });
    expect(result.success).toBe(false);
  });
});

describe("loginFormSchema", () => {
  test("accepts a valid email", () => {
    expect(loginFormSchema.safeParse({ email: "a@b.com" }).success).toBe(true);
  });

  test("rejects an empty email", () => {
    expect(loginFormSchema.safeParse({ email: "" }).success).toBe(false);
  });
});

describe("otpFormSchema", () => {
  test("accepts a 6-digit code", () => {
    expect(otpFormSchema.safeParse({ otp: "123456" }).success).toBe(true);
  });

  test("rejects non-digit codes", () => {
    expect(otpFormSchema.safeParse({ otp: "12345a" }).success).toBe(false);
  });

  test("rejects codes that are not exactly 6 digits", () => {
    expect(otpFormSchema.safeParse({ otp: "12345" }).success).toBe(false);
  });
});

describe("changePasswordFormSchema", () => {
  const valid = {
    currentPassword: "old-password",
    newPassword: "new-password-1",
    confirmPassword: "new-password-1",
    revokeOtherSessions: true,
  };

  test("accepts a valid password change", () => {
    expect(changePasswordFormSchema.safeParse(valid).success).toBe(true);
  });

  test("requires the current password", () => {
    const result = changePasswordFormSchema.safeParse({
      ...valid,
      currentPassword: "",
    });
    expect(result.success).toBe(false);
  });

  test("rejects a new password shorter than 8 characters", () => {
    const result = changePasswordFormSchema.safeParse({
      ...valid,
      newPassword: "short",
      confirmPassword: "short",
    });
    expect(result.success).toBe(false);
  });

  test("rejects a new password longer than 128 characters", () => {
    const long = "x".repeat(129);
    const result = changePasswordFormSchema.safeParse({
      ...valid,
      newPassword: long,
      confirmPassword: long,
    });
    expect(result.success).toBe(false);
  });

  test("rejects mismatched confirmation on the confirm field", () => {
    const result = changePasswordFormSchema.safeParse({
      ...valid,
      confirmPassword: "different-password",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });

  test("rejects reusing the current password", () => {
    const result = changePasswordFormSchema.safeParse({
      ...valid,
      newPassword: valid.currentPassword,
      confirmPassword: valid.currentPassword,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["newPassword"]);
  });
});

describe("catalog pricing", () => {
  test("applies the custom minimum order", () => {
    const price = calcPartPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 1,
    });
    expect(price.total).toBe(990);
    expect(price.entryPrice).toBe(true);
    expect(price.smallPart).toBe(true);
    expect(price.channel).toBe("custom");
  });

  test("uses the lower entry price for ParamLab catalog items", () => {
    const price = calcPartPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 1,
      channel: "catalog",
    });
    expect(price.total).toBe(890);
    expect(price.entryPrice).toBe(true);
  });

  test("does not create a price cliff after the minimum tariff", () => {
    const at30 = calcPartPrice({
      massGrams: 30,
      materialId: "petg",
      quantity: 1,
    });
    const at31 = calcPartPrice({
      massGrams: 31,
      materialId: "petg",
      quantity: 1,
    });
    expect(at30.total).toBe(990);
    expect(at31.total).toBe(1000);
    expect(at31.total - at30.total).toBeLessThanOrEqual(16);
  });

  test("applies the progressive series discount only to subsequent pieces", () => {
    const priceFor = (quantity: number) =>
      calcPartPrice({
        massGrams: 100,
        materialId: "petg",
        quantity,
      }).total;

    // 500 + 100 г × 16 ₽ × прогрессивные единицы.
    expect(priceFor(1)).toBe(2100);
    expect(priceFor(2)).toBe(3540);
    expect(priceFor(5)).toBe(7860);
    expect(priceFor(9)).toBe(13620);
    expect(priceFor(10)).toBe(14980);
    expect(priceFor(10)).toBeGreaterThan(priceFor(9));
  });

  test("keeps total price increasing and unit price decreasing", () => {
    for (const channel of ["custom", "catalog"] as const) {
      for (const massGrams of [1, 10, 40, 100]) {
        let previousTotal = 0;
        let previousPerPiece = Number.POSITIVE_INFINITY;
        for (let quantity = 1; quantity <= 60; quantity++) {
          const price = calcPartPrice({
            massGrams,
            materialId: "abs",
            quantity,
            channel,
          });
          expect(price.total).toBeGreaterThan(previousTotal);
          expect(price.perPiece).toBeLessThanOrEqual(previousPerPiece);
          previousTotal = price.total;
          previousPerPiece = price.perPiece;
        }
      }
    }
  });

  test("does not make additional tiny pieces free inside the minimum order", () => {
    const one = calcPartPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 1,
    });
    const two = calcPartPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 2,
    });
    expect(one.total).toBe(990);
    expect(two.total).toBe(1080);
    expect(two.total).toBeGreaterThan(one.total);
    expect(two.perPiece).toBeLessThan(one.perPiece);
  });

  test("computes progressive billable units exactly", () => {
    expect(progressiveBillableUnits(1)).toBe(1);
    expect(progressiveBillableUnits(2)).toBe(1.9);
    expect(progressiveBillableUnits(9)).toBe(8.2);
    expect(progressiveBillableUnits(10)).toBe(9.05);
    expect(progressiveBillableUnits(50)).toBe(43);
  });

  test("adds color changes above the minimum order", () => {
    const price = calcPartPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 1,
      colorChangeCount: 2,
    });
    expect(price.baseTotal).toBe(990);
    expect(price.optionsRub).toBe(198);
    expect(price.total).toBe(1188);
  });

  test("normalizes legacy and human-readable material ids", () => {
    expect(normalizeMaterialId("asa")).toBe("abs");
    expect(normalizeMaterialId("ABS / ASA")).toBe("abs");
    expect(normalizeMaterialId("PA")).toBe("pa12");
    expect(normalizeMaterialId("TPU 95A")).toBe("tpu");
    expect(normalizeMaterialId("PA-CF")).toBe("pa6cf");
    expect(toInstantMaterialId("asa")).toBe("abs");
    expect(toInstantMaterialId("tpu")).toBe("tpu");
  });

  test("estimates mass from volume and clamps it", () => {
    // 100 см³ × 1,27 г/см³ × 0,5 заполнения
    expect(estimateMassFromVolume(100, "petg")).toBe(64);
    expect(estimateMassFromVolume(0, "petg")).toBe(1);
  });
});

describe("order input limits", () => {
  const validOrder = {
    partId: crypto.randomUUID(),
    materialId: "petg",
    quantity: 1,
    recipientName: "Иванов Иван",
    recipientPhone: "+79991234567",
    deliveryPointId: "point-1",
    colorConfig: null,
  };

  test("caps online orders at 30 pieces", () => {
    expect(
      createOrderSchema.safeParse({ ...validOrder, quantity: 30 }).success,
    ).toBe(true);
    expect(
      createOrderSchema.safeParse({ ...validOrder, quantity: 31 }).success,
    ).toBe(false);
  });

  test("defaults the comment to null and caps its length", () => {
    const parsed = createOrderSchema.safeParse(validOrder);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.comment).toBeNull();
    expect(
      createOrderSchema.safeParse({ ...validOrder, comment: "а".repeat(1000) })
        .success,
    ).toBe(true);
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        comment: "а".repeat(1001),
      }).success,
    ).toBe(false);
  });

  test("accepts the complete QIDI Plus5 material lineup in checkout", () => {
    const qidiPlus5Materials = [
      "pla",
      "petg",
      "abs",
      "tpu",
      "pa12",
      "pc",
      "petgcf",
      "pagf",
      "pa6cf",
      "ppscf",
    ] as const;

    for (const materialId of qidiPlus5Materials) {
      expect(
        createOrderSchema.safeParse({ ...validOrder, materialId }).success,
      ).toBe(true);
    }
  });
});

describe("delivery point restrictions", () => {
  const point = {
    maxWeightGrams: 1000,
    maxLengthMm: 250,
    maxWidthMm: 550,
    maxHeightMm: 210,
  };

  test("allows a rotated parcel that fits the sorted point limits", () => {
    // Оси у коробки не закреплены: 500 мм можно повернуть туда, где у ПВЗ
    // ограничение 550 мм, хотя в API это поле называется width.
    const parcel = {
      weight_g: 800,
      length_mm: 500,
      width_mm: 240,
      height_mm: 200,
    };
    expect(deliveryPointParcelProblem(point, parcel)).toBeNull();
  });

  test("rejects overweight and oversized parcels", () => {
    expect(
      deliveryPointParcelProblem(point, {
        weight_g: 1001,
        length_mm: 200,
        width_mm: 200,
        height_mm: 100,
      }),
    ).toBe("weight");
    expect(
      deliveryPointParcelProblem(point, {
        weight_g: 800,
        length_mm: 560,
        width_mm: 200,
        height_mm: 100,
      }),
    ).toBe("dimensions");
  });

  test("uses the same padded parcel dimensions as shipment creation", () => {
    expect(packageDimensions(50, 2, [350, 220, 160])).toEqual({
      weight_g: 250,
      length_mm: 410,
      width_mm: 280,
      height_mm: 380,
    });
  });

  test("includes every part when stacking a batch of more than five", () => {
    expect(packageDimensions(50, 6, [160, 350, 220])).toEqual({
      weight_g: 450,
      length_mm: 410,
      width_mm: 280,
      height_mm: 1020,
    });
  });
});

describe("partFormatFromFileName", () => {
  test("maps supported extensions, case-insensitively", () => {
    expect(partFormatFromFileName("Корпус.STL")).toBe("stl");
    expect(partFormatFromFileName("gear.stp")).toBe("step");
    expect(partFormatFromFileName("a.b.3mf")).toBe("3mf");
  });

  test("rejects everything else", () => {
    expect(partFormatFromFileName("model.obj")).toBeNull();
    expect(partFormatFromFileName("model")).toBeNull();
  });
});

describe("printColorConfigSchema", () => {
  test("accepts layer changes", () => {
    const result = printColorConfigSchema.safeParse({
      baseColor: "black",
      layerChanges: [
        { layer: 12, color: "orange" },
        { layer: 30, color: "white" },
      ],
    });
    expect(result.success).toBe(true);
  });

  test("rejects duplicate layers and unknown colors", () => {
    expect(
      printColorConfigSchema.safeParse({
        baseColor: "black",
        layerChanges: [
          { layer: 12, color: "orange" },
          { layer: 12, color: "white" },
        ],
      }).success,
    ).toBe(false);
    expect(
      printColorConfigSchema.safeParse({
        baseColor: "black",
        layerChanges: [{ layer: 12, color: "transparent" }],
      }).success,
    ).toBe(false);
  });

  test("keeps slicer layer heights and calculates exact color boundaries", () => {
    const result = printColorConfigSchema.safeParse({
      baseColor: "red",
      layerChanges: [{ layer: 18, color: "white" }],
      layerHeightMm: 0.16,
      firstLayerHeightMm: 0.4,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(printColorLayerStartHeight(result.data, 18)).toBeCloseTo(2.96);
    expect(maxPrintLayer(3.76, result.data)).toBe(22);
  });

  test("finds the closest catalog filament color", () => {
    expect(nearestFilamentColorId("#FF0000")).toBe("red");
    expect(nearestFilamentColorId("#f8f8ee")).toBe("white");
    expect(nearestFilamentColorId("not-a-color")).toBeNull();
  });
});
