import { describe, expect, test } from "bun:test";
import { accountFormSchema } from "./account";
import { calcPartPrice, estimateMassFromVolume } from "./catalog";
import { deliveryPointParcelProblem, packageDimensions } from "./delivery";
import { loginFormSchema } from "./login";
import { partFormatFromFileName } from "./order";
import { otpFormSchema } from "./otp";
import { changePasswordFormSchema } from "./password";
import { printColorConfigSchema } from "./print-colors";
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

  test("rejects a too-short username", () => {
    const result = profileFormSchema.safeParse({
      username: "j",
      email: "jane@example.com",
    });
    expect(result.success).toBe(false);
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
  test("applies the minimum order", () => {
    const price = calcPartPrice({
      massGrams: 10,
      materialId: "petg",
      quantity: 1,
    });
    expect(price).toEqual({
      total: 1400,
      series: false,
      totalMass: 10,
      smallPart: false,
    });
  });

  test("gives the series discount from 10 pieces", () => {
    // 400 + 50 г × 10 шт. × 18 ₽ × 0,8 = 7 600 ₽
    const price = calcPartPrice({
      massGrams: 50,
      materialId: "petg",
      quantity: 10,
    });
    expect(price.total).toBe(7600);
    expect(price.series).toBe(true);
  });

  test("prices a single small part at the entry tariff", () => {
    // Компактная деталь 25 г и до 100 мм — 990 ₽ вместо минималки 1400 ₽.
    const price = calcPartPrice({
      massGrams: 25,
      materialId: "petg",
      quantity: 1,
      size: [60, 40, 30],
    });
    expect(price.total).toBe(990);
    expect(price.smallPart).toBe(true);
  });

  test("keeps the minimum order for large or batch small parts", () => {
    // Крупная полая деталь может весить мало, но занимает стол принтера.
    expect(
      calcPartPrice({
        massGrams: 25,
        materialId: "petg",
        quantity: 1,
        size: [200, 40, 30],
      }).smallPart,
    ).toBe(false);
    expect(
      calcPartPrice({
        massGrams: 25,
        materialId: "petg",
        quantity: 2,
        size: [60, 40, 30],
      }).smallPart,
    ).toBe(false);
    // Без габаритов тариф консервативно не применяется.
    expect(
      calcPartPrice({ massGrams: 25, materialId: "petg", quantity: 1 })
        .smallPart,
    ).toBe(false);
  });

  test("estimates mass from volume and clamps it", () => {
    // 100 см³ × 1,27 г/см³ × 0,5 заполнения
    expect(estimateMassFromVolume(100, "petg")).toBe(64);
    expect(estimateMassFromVolume(0, "petg")).toBe(1);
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
});
