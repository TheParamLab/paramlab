import { afterAll, beforeAll, describe, expect, it, spyOn } from "bun:test";
import { call } from "@orpc/server";
import type { Session } from "@paramlab/auth";
import { env } from "@paramlab/config";
import {
  DeliveryPoint,
  eq,
  Order,
  OrderEvent,
  OrderItem,
  Part,
} from "@paramlab/db";
import { STL_SERVER_PARSE_MAX_BYTES } from "@paramlab/validators";

import { createSession, setupTestApi } from "../../../test/helpers";
import { handleYooKassaNotification } from "../../webhooks/yookassa";
import { adminOrdersRouter } from "../admin/orders";
import { deliveryPointRouter } from "../delivery-point";
import { partRouter } from "../part";
import { orderRouter } from ".";

let api: Awaited<ReturnType<typeof setupTestApi>>;

beforeAll(async () => {
  api = await setupTestApi();
  // Локальный справочник ПВЗ Ozon: в тестах методы доставки пусты, поэтому
  // расчет идет по плоскому тарифу 199 ₽ без вызова Ozon API.
  await api.db.insert(DeliveryPoint).values([
    {
      id: "test-point",
      name: "ПВЗ Тестовый",
      type: "pvz",
      city: "Москва",
      address: "г. Москва, ул. Тестовая, д. 1",
      active: true,
      shipmentMethodIds: [],
    },
    {
      id: "small-point",
      name: "ПВЗ Малый",
      type: "postamat",
      city: "Москва",
      address: "г. Москва, ул. Малая, д. 2",
      active: true,
      shipmentMethodIds: [],
      maxWeightGrams: 1000,
      maxLengthMm: 500,
      maxWidthMm: 500,
      maxHeightMm: 500,
    },
    {
      id: "rank-small-point",
      name: "Постамат Ранжирования",
      type: "postamat",
      city: "Аранкинг",
      address: "г. Аранкинг, ул. Первой очереди, д. 1",
      active: true,
      shipmentMethodIds: [],
      maxWeightGrams: 1000,
      maxLengthMm: 500,
      maxWidthMm: 500,
      maxHeightMm: 500,
    },
    {
      id: "rank-large-point",
      name: "ПВЗ Ранжирования",
      type: "pvz",
      city: "Яранкинг",
      address: "г. Яранкинг, ул. Второй очереди, д. 2",
      active: true,
      shipmentMethodIds: [],
    },
  ]);
});
afterAll(() => api.close());

/** Бинарный STL-тетраэдр 10×20×30 мм (объем ровно 1 см³), 4 грани. */
function binaryTetrahedron() {
  const o = [0, 0, 0];
  const x = [10, 0, 0];
  const y = [0, 20, 0];
  const z = [0, 0, 30];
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
  return buffer;
}

/** Полный ввод оформления заказа: реквизиты получателя и ПВЗ для checkout. */
function checkout<T extends object>(input: T) {
  return {
    recipientName: "Иван Иванов",
    recipientPhone: "+79991234567",
    deliveryPointId: "test-point",
    ...input,
  };
}

/** Загружает «файл» и сохраняет деталь массой 50 г. */
async function createPart(
  session: Session,
  fileName = "bushing.step",
  size: [number, number, number] = [40, 40, 25],
) {
  const upload = await call(
    partRouter.requestUpload,
    { fileName, fileSize: 1024, previewSize: 2048 },
    { context: api.context(session) },
  );
  api.upload(upload.file.key, 1024);
  if (upload.preview) api.upload(upload.preview.key, 2048);
  return call(
    partRouter.create,
    {
      name: "Втулка",
      fileKey: upload.file.key,
      fileName,
      fileSize: 1024,
      previewKey: upload.preview?.key ?? null,
      size,
      massGrams: 50,
      materialId: "petg",
    },
    { context: api.context(session) },
  );
}

describe("part", () => {
  it("rejects unsupported file formats", async () => {
    const session = await createSession(api.db);
    const promise = call(
      partRouter.requestUpload,
      { fileName: "virus.exe", fileSize: 10 },
      { context: api.context(session) },
    );
    await expect(promise).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("scopes upload keys to the user and rejects foreign keys", async () => {
    const owner = await createSession(api.db);
    const thief = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "a.step", fileSize: 10 },
      { context: api.context(owner) },
    );
    expect(upload.file.key).toStartWith(`parts/${owner.user.id}/`);
    expect(upload.file.key).toEndWith(".step");
    expect(upload.preview).toBeNull();

    const promise = call(
      partRouter.create,
      {
        name: "Чужая",
        fileKey: upload.file.key,
        fileName: "a.step",
        fileSize: 10,
        massGrams: 10,
        materialId: "abs",
      },
      { context: api.context(thief) },
    );
    await expect(promise).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("lists only the caller's parts, without the raw file key", async () => {
    const session = await createSession(api.db);
    const other = await createSession(api.db);
    const part = await createPart(session);
    await createPart(other);

    const list = await call(partRouter.list, undefined, {
      context: api.context(session),
    });
    expect(list.map((p) => p.id)).toEqual([part.id]);
    expect(list[0]).toMatchObject({
      format: "step",
      sizeX: 40,
      massGrams: 50,
      lastOrder: null,
    });
    expect(list[0]?.previewUrl).toContain(`parts/${session.user.id}/`);
    expect(list[0]).not.toHaveProperty("fileKey");
  });

  it("returns one owned part for checkout and hides it from other users", async () => {
    const owner = await createSession(api.db);
    const other = await createSession(api.db);
    const created = await createPart(owner);

    const part = await call(
      partRouter.byId,
      { id: created.id },
      { context: api.context(owner) },
    );
    expect(part).toMatchObject({
      id: created.id,
      name: "Втулка",
      massGrams: 50,
      lastOrder: null,
    });
    expect(part.previewUrl).toContain(`parts/${owner.user.id}/`);
    expect(part).not.toHaveProperty("fileKey");

    await expect(
      call(
        partRouter.byId,
        { id: created.id },
        { context: api.context(other) },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("recomputes size, volume and mass from the STL file itself", async () => {
    const session = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "tetra.stl", fileSize: 284 },
      { context: api.context(session) },
    );
    api.upload(upload.file.key, 284, new Uint8Array(binaryTetrahedron()));

    // Клиент прислал завышенную массу: файл — источник правды, объем
    // тетраэдра 10×20×30 мм = 1 см³, то есть 1 г PETG после округления.
    const part = await call(
      partRouter.create,
      {
        name: "Тетраэдр",
        fileKey: upload.file.key,
        fileName: "tetra.stl",
        fileSize: 284,
        massGrams: 999,
        materialId: "petg",
      },
      { context: api.context(session) },
    );
    expect(part).toMatchObject({
      sizeX: 10,
      sizeY: 20,
      sizeZ: 30,
      volumeCm3: 1,
      massGrams: 1,
    });
  });

  it("rejects an out-of-bounds STL color change before writing a verified copy", async () => {
    const session = await createSession(api.db);
    const context = api.context(session);
    const bytes = new Uint8Array(binaryTetrahedron());
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "tetra.stl", fileSize: bytes.byteLength },
      { context },
    );
    api.upload(upload.file.key, bytes.byteLength, bytes);
    const store = spyOn(context.storage, "storeObject");

    await expect(
      call(
        partRouter.create,
        {
          name: "Тетраэдр",
          fileName: "tetra.stl",
          fileKey: upload.file.key,
          fileSize: bytes.byteLength,
          massGrams: 50,
          materialId: "petg",
          colorConfig: {
            baseColor: "red",
            layerChanges: [{ layer: 151, color: "blue" }],
          },
        },
        { context },
      ),
    ).rejects.toMatchObject({ code: "INVALID_COLOR_CONFIG" });
    expect(store).not.toHaveBeenCalled();
  });

  it("rejects an STL file that does not parse", async () => {
    const session = await createSession(api.db);
    const garbage = new TextEncoder().encode("not an stl at all");
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "broken.stl", fileSize: garbage.byteLength },
      { context: api.context(session) },
    );
    api.upload(upload.file.key, garbage.byteLength, garbage);

    // Файл в хранилище есть, но не читается как STL: клиентские массу и
    // габариты принимать нельзя — от них зависит цена.
    await expect(
      call(
        partRouter.create,
        {
          name: "Мусор",
          fileKey: upload.file.key,
          fileName: "broken.stl",
          fileSize: garbage.byteLength,
          massGrams: 1,
          materialId: "petg",
        },
        { context: api.context(session) },
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it.each(["missing", "unreadable", "oversized"] as const)(
    "rejects an STL with a %s body without persisting client values",
    async (reason) => {
      const session = await createSession(api.db);
      const context = api.context(session);
      const fileSize =
        reason === "oversized" ? STL_SERVER_PARSE_MAX_BYTES + 1 : 284;
      const upload = await call(
        partRouter.requestUpload,
        { fileName: "tetra.stl", fileSize },
        { context },
      );
      api.upload(upload.file.key, fileSize);
      const download = spyOn(context.storage, "downloadObject");
      if (reason === "unreadable") {
        download.mockRejectedValueOnce(new Error("Storage unavailable"));
      }

      await expect(
        call(
          partRouter.create,
          {
            name: "Тетраэдр",
            fileKey: upload.file.key,
            fileName: "tetra.stl",
            fileSize,
            size: [40, 40, 25],
            massGrams: 50,
            materialId: "petg",
          },
          { context },
        ),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      if (reason === "oversized") expect(download).not.toHaveBeenCalled();
      expect(
        await api.db
          .select()
          .from(Part)
          .where(eq(Part.userId, session.user.id)),
      ).toEqual([]);
    },
  );

  it("does not let another user delete a part", async () => {
    const session = await createSession(api.db);
    const other = await createSession(api.db);
    const part = await createPart(session);

    await expect(
      call(partRouter.delete, { id: part.id }, { context: api.context(other) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("stores default print colors and validates them against the height", async () => {
    const session = await createSession(api.db);
    const other = await createSession(api.db);
    // Высота 25 мм при слое 0,2 мм — 125 слоев.
    const part = await createPart(session);

    const colorConfig = {
      baseColor: "black" as const,
      layerChanges: [{ layer: 100, color: "white" as const }],
    };
    const updated = await call(
      partRouter.update,
      { id: part.id, colorConfig },
      { context: api.context(session) },
    );
    expect(updated.colorConfig).toEqual(colorConfig);

    const listed = await call(partRouter.list, undefined, {
      context: api.context(session),
    });
    expect(listed[0]?.colorConfig).toEqual(colorConfig);

    // Смена за пределами высоты модели отклоняется, как и при оформлении.
    await expect(
      call(
        partRouter.update,
        {
          id: part.id,
          colorConfig: {
            baseColor: "black" as const,
            layerChanges: [{ layer: 126, color: "white" as const }],
          },
        },
        { context: api.context(session) },
      ),
    ).rejects.toMatchObject({ code: "INVALID_COLOR_CONFIG" });

    // Если высоты слоёв пришли из 3MF-проекта, предел считается по ним,
    // а не по стандартным 0,2 мм: 25 мм при first=0,4 и layer=0,16 — 155 слоёв.
    const projectColorConfig = {
      baseColor: "red" as const,
      layerChanges: [{ layer: 154, color: "white" as const }],
      layerHeightMm: 0.16,
      firstLayerHeightMm: 0.4,
    };
    const projectUpdated = await call(
      partRouter.update,
      { id: part.id, colorConfig: projectColorConfig },
      { context: api.context(session) },
    );
    expect(projectUpdated.colorConfig).toEqual(projectColorConfig);
    await expect(
      call(
        partRouter.update,
        {
          id: part.id,
          colorConfig: {
            ...projectColorConfig,
            layerChanges: [{ layer: 156, color: "white" as const }],
          },
        },
        { context: api.context(session) },
      ),
    ).rejects.toMatchObject({ code: "INVALID_COLOR_CONFIG" });

    // Чужую деталь настроить нельзя.
    await expect(
      call(
        partRouter.update,
        { id: part.id, colorConfig: null },
        { context: api.context(other) },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // null сбрасывает цвета к выбору при оформлении.
    const cleared = await call(
      partRouter.update,
      { id: part.id, colorConfig: null },
      { context: api.context(session) },
    );
    expect(cleared.colorConfig).toBeNull();
  });
});

describe("order", () => {
  it("prices the order on the server and starts the tracker", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);

    const colorConfig = {
      baseColor: "black" as const,
      layerChanges: [{ layer: 10, color: "orange" as const }],
    };
    const input = checkout({
      partId: part.id,
      materialId: "petg",
      quantity: 10,
      colorConfig,
    });
    const quote = await call(orderRouter.quote, input, {
      context: api.context(session),
    });
    const order = await call(orderRouter.create, input, {
      context: api.context(session),
    });
    // 500 + 50 г × 16 ₽ × 9,05 прогрессивной серии + 99 ₽ смена цвета.
    expect(order.totalRub).toBe(7839);
    expect(quote.printRub).toBe(order.totalRub);
    expect(order.status).toBe("pending_payment");
    expect(order.number).toBeGreaterThanOrEqual(1001);

    const found = await call(
      orderRouter.byId,
      { id: order.id },
      { context: api.context(session) },
    );
    expect(found.items).toHaveLength(1);
    expect(found.items[0]).toMatchObject({
      partName: "Втулка",
      quantity: 10,
      priceRub: 7839,
      colorConfig,
    });
    expect(found.events.map((e) => e.status)).toEqual(["pending_payment"]);

    const parts = await call(partRouter.list, undefined, {
      context: api.context(session),
    });
    expect(parts[0]?.lastOrder).toEqual({
      quantity: 10,
      materialId: "petg",
      colorConfig,
    });

    const checkoutPart = await call(
      partRouter.byId,
      { id: part.id },
      { context: api.context(session) },
    );
    expect(checkoutPart.checkoutDefaults).toMatchObject({
      recipientName: "Иван Иванов",
      recipientPhone: "+79991234567",
      deliveryPoint: { id: "test-point" },
    });
  });

  it("keeps the customer comment on the order", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);

    const order = await call(
      orderRouter.create,
      checkout({
        partId: part.id,
        materialId: "petg",
        quantity: 1,
        colorConfig: null,
        comment: "Рельеф печатать белым, без постобработки",
      }),
      { context: api.context(session) },
    );
    expect(order.comment).toBe("Рельеф печатать белым, без постобработки");

    const found = await call(
      orderRouter.byId,
      { id: order.id },
      { context: api.context(session) },
    );
    expect(found.comment).toBe(order.comment);

    // Без комментария поле остается пустым, а не пустой строкой.
    const silent = await call(
      orderRouter.create,
      checkout({
        partId: part.id,
        materialId: "petg",
        quantity: 1,
        colorConfig: null,
      }),
      { context: api.context(session) },
    );
    expect(silent.comment).toBeNull();
  });

  it("validates color change layers against a known part height", async () => {
    const session = await createSession(api.db);
    const flat = await createPart(session, "flat.step", [40, 40, 1]);
    await api.db.update(Part).set({ sizeZ: 0 }).where(eq(Part.id, flat.id));

    const invalidInput = checkout({
      partId: flat.id,
      materialId: "petg",
      quantity: 1,
      colorConfig: {
        baseColor: "black" as const,
        layerChanges: [{ layer: 2, color: "orange" as const }],
      },
    });
    await expect(
      call(orderRouter.quote, invalidInput, { context: api.context(session) }),
    ).rejects.toMatchObject({ code: "INVALID_COLOR_CONFIG" });
    await expect(
      call(orderRouter.create, invalidInput, { context: api.context(session) }),
    ).rejects.toMatchObject({ code: "INVALID_COLOR_CONFIG" });

    const unknownHeight = await createPart(session, "unknown.step");
    await api.db
      .update(Part)
      .set({ sizeZ: null })
      .where(eq(Part.id, unknownHeight.id));
    const order = await call(
      orderRouter.create,
      checkout({
        partId: unknownHeight.id,
        materialId: "petg",
        quantity: 1,
        colorConfig: {
          baseColor: "black" as const,
          layerChanges: [{ layer: 20_000, color: "orange" as const }],
        },
      }),
      { context: api.context(session) },
    );
    expect(order.id).toBeString();
  });

  it("reuses the order and payment for a checkout retry", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);
    const input = checkout({
      partId: part.id,
      materialId: "petg" as const,
      quantity: 1,
      checkoutId: crypto.randomUUID(),
    });
    const context = api.context(session);
    const [order, duplicate] = await Promise.all([
      call(orderRouter.create, input, { context }),
      call(orderRouter.create, input, { context }),
    ]);
    const payment = {
      paymentId: "existing-payment",
      paymentUrl: "https://pay.test/1",
    };
    await api.db.update(Order).set(payment).where(eq(Order.id, order.id));
    await call(partRouter.delete, { id: part.id }, { context });

    expect(duplicate.id).toBe(order.id);
    const retry = await call(orderRouter.create, input, { context });
    expect(retry).toMatchObject({ id: order.id, ...payment });
    const found = await call(orderRouter.byId, { id: order.id }, { context });
    expect(found.items).toHaveLength(1);
    expect(found.events).toHaveLength(1);

    const other = await createSession(api.db);
    await expect(
      call(orderRouter.create, input, { context: api.context(other) }),
    ).rejects.toMatchObject({ code: "CHECKOUT_CONFLICT" });
  });

  it("reconciles a successful payment when the webhook is delayed", async () => {
    const session = await createSession(api.db);
    const context = api.context(session);
    const part = await createPart(session);
    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
      { context },
    );
    const paymentId = crypto.randomUUID();
    await api.db
      .update(Order)
      .set({ paymentProvider: "yookassa", paymentId })
      .where(eq(Order.id, order.id));

    const shop = env.YOOKASSA_SHOP_ID;
    const secret = env.YOOKASSA_SECRET_KEY;
    env.YOOKASSA_SHOP_ID = "test-shop";
    env.YOOKASSA_SECRET_KEY = "test-secret";
    const fetch = spyOn(globalThis, "fetch");
    const payment = (status: string, paid: boolean) =>
      Response.json({
        id: paymentId,
        status,
        paid,
        metadata: { order_id: order.id },
      });
    try {
      fetch
        .mockResolvedValueOnce(payment("pending", false))
        .mockResolvedValueOnce(payment("succeeded", true));

      const pending = await call(
        orderRouter.refreshPayment,
        { id: order.id },
        { context },
      );
      expect(pending).toMatchObject({
        status: "pending_payment",
        checked: true,
        paymentStatus: "pending",
      });

      const paid = await call(
        orderRouter.refreshPayment,
        { id: order.id },
        { context },
      );
      expect(paid).toMatchObject({
        status: "paid",
        checked: true,
        paymentStatus: "succeeded",
      });
      const found = await call(orderRouter.byId, { id: order.id }, { context });
      expect(found.events.map((event) => event.status)).toEqual([
        "pending_payment",
        "paid",
      ]);
    } finally {
      fetch.mockRestore();
      env.YOOKASSA_SHOP_ID = shop;
      env.YOOKASSA_SECRET_KEY = secret;
    }
  });

  it("applies the minimum order price", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);
    await api.db
      .update(Part)
      .set({ massGrams: 10 })
      .where(eq(Part.id, part.id));
    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
      { context: api.context(session) },
    );
    expect(order.totalRub).toBe(990);
  });

  it("rejects a pickup point that cannot fit the parcel", async () => {
    const session = await createSession(api.db);
    const context = api.context(session);
    const part = await createPart(session, "large.step", [350, 220, 160]);
    const input = checkout({
      partId: part.id,
      materialId: "petg" as const,
      quantity: 5,
      deliveryPointId: "small-point",
    });

    // Упакованная стопка 410 × 280 × 860 мм не проходит в постамат 500³ мм.
    await expect(
      call(orderRouter.quote, input, { context }),
    ).rejects.toMatchObject({ code: "DELIVERY_UNAVAILABLE" });
    await expect(
      call(orderRouter.create, input, { context }),
    ).rejects.toMatchObject({ code: "DELIVERY_UNAVAILABLE" });
  });

  it.each([860, 16_060, 3_100_000_060])(
    "ranks pickup points that fit a parcel with a %i mm side first",
    async (lengthMm) => {
      const session = await createSession(api.db);
      const result = await call(
        deliveryPointRouter.search,
        {
          query: "ранкинг",
          limit: 1,
          parcel: {
            weightGrams: 400,
            lengthMm,
            widthMm: 410,
            heightMm: 280,
          },
        },
        { context: api.context(session) },
      );

      // Без учета посылки постамат из «Аранкинга» стоит выше по алфавиту,
      // но посылка туда не помещается.
      expect(result.points.map((point) => point.id)).toEqual([
        "rank-large-point",
      ]);
    },
  );

  it("does not order someone else's part or expose someone else's order", async () => {
    const owner = await createSession(api.db);
    const other = await createSession(api.db);
    const part = await createPart(owner);

    await expect(
      call(
        orderRouter.create,
        checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
        { context: api.context(other) },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
      { context: api.context(owner) },
    );
    await expect(
      call(orderRouter.byId, { id: order.id }, { context: api.context(other) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(
      await call(
        orderRouter.list,
        {},
        {
          context: api.context(other),
        },
      ),
    ).toEqual([]);
  });

  it("keeps the order and its parcel dimensions when the part is deleted", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session, "large.step", [350, 220, 160]);
    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petgcf", quantity: 2 }),
      { context: api.context(session) },
    );
    await call(
      partRouter.delete,
      { id: part.id },
      { context: api.context(session) },
    );

    const found = await call(
      orderRouter.byId,
      { id: order.id },
      { context: api.context(session) },
    );
    expect(found.items[0]).toMatchObject({ partId: null, partName: "Втулка" });
    expect(found.parcelDimensions).toMatchObject({
      length_mm: 410,
      width_mm: 280,
      height_mm: 380,
      weight_g: 250,
    });
  });
});

describe("YooKassa webhook", () => {
  it("retries failed verification and records only the verified transition once", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);
    const context = api.context(session);
    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
      { context },
    );
    const id = crypto.randomUUID();
    await api.db
      .update(Order)
      .set({ paymentId: id })
      .where(eq(Order.id, order.id));
    const shop = env.YOOKASSA_SHOP_ID;
    const secret = env.YOOKASSA_SECRET_KEY;
    env.YOOKASSA_SHOP_ID = "test-shop";
    env.YOOKASSA_SECRET_KEY = "test-secret";
    const fetch = spyOn(globalThis, "fetch");
    const notification = {
      type: "notification" as const,
      event: "payment.succeeded",
      object: { id, status: "succeeded" },
    };
    function verified(status: string, paid: boolean) {
      return Response.json({
        id,
        status,
        paid,
        metadata: { order_id: order.id },
      });
    }
    try {
      fetch.mockResolvedValueOnce(new Response(null, { status: 400 }));
      await expect(
        handleYooKassaNotification(api.db, notification),
      ).resolves.toBe(false);
      fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
      await expect(
        handleYooKassaNotification(api.db, notification),
      ).rejects.toThrow("503");
      fetch.mockResolvedValueOnce(verified("succeeded", true));
      await handleYooKassaNotification(api.db, {
        ...notification,
        event: "payment.canceled",
      });
      expect(
        (await call(orderRouter.byId, { id: order.id }, { context })).status,
      ).toBe("pending_payment");

      fetch.mockResolvedValueOnce(verified("succeeded", true));
      fetch.mockResolvedValueOnce(verified("succeeded", true));
      await Promise.all([
        handleYooKassaNotification(api.db, notification),
        handleYooKassaNotification(api.db, notification),
      ]);
      fetch.mockResolvedValueOnce(verified("canceled", false));
      await handleYooKassaNotification(api.db, {
        ...notification,
        event: "payment.canceled",
        object: { id, status: "canceled" },
      });

      const found = await call(orderRouter.byId, { id: order.id }, { context });
      expect(found.status).toBe("paid");
      expect(found.events.map((event) => event.status)).toEqual([
        "pending_payment",
        "paid",
      ]);
    } finally {
      fetch.mockRestore();
      env.YOOKASSA_SHOP_ID = shop;
      env.YOOKASSA_SECRET_KEY = secret;
    }
  });
});

describe("admin.orders.setStatus", () => {
  it("is forbidden for regular users", async () => {
    const session = await createSession(api.db);
    await expect(
      call(
        adminOrdersRouter.setStatus,
        { id: crypto.randomUUID(), status: "paid" },
        { context: api.context(session) },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("moves the order through stages and records events", async () => {
    const session = await createSession(api.db);
    const admin = await createSession(api.db, { role: "admin" });
    const part = await createPart(session);
    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petgcf", quantity: 1 }),
      { context: api.context(session) },
    );

    await call(
      adminOrdersRouter.setStatus,
      { id: order.id, status: "paid" },
      { context: api.context(admin) },
    );
    await call(
      adminOrdersRouter.setStatus,
      {
        id: order.id,
        status: "shipped",
        carrier: "Ozon",
        trackingNumber: "10012345678",
      },
      { context: api.context(admin) },
    );

    const found = await call(
      orderRouter.byId,
      { id: order.id },
      { context: api.context(session) },
    );
    expect(found).toMatchObject({
      status: "shipped",
      carrier: "Ozon",
      trackingNumber: "10012345678",
    });
    expect(found.events.map((e) => e.status)).toEqual([
      "pending_payment",
      "paid",
      "shipped",
    ]);
  });
});

describe("review fixes", () => {
  it("signs the declared size and refuses oversized uploads", async () => {
    const session = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "a.stl", fileSize: 4096, previewSize: 512 },
      { context: api.context(session) },
    );
    expect(upload.file.url).toEndWith("?size=4096");
    expect(upload.preview?.url).toEndWith("?size=512");

    await expect(
      call(
        partRouter.requestUpload,
        { fileName: "a.stl", fileSize: 100 * 1024 * 1024 + 1 },
        { context: api.context(session) },
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      call(
        partRouter.requestUpload,
        { fileName: "a.stl", fileSize: 10, previewSize: 3 * 1024 * 1024 },
        { context: api.context(session) },
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("recalculates mass for another material from the model volume", async () => {
    const session = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "a.step", fileSize: 10 },
      { context: api.context(session) },
    );
    api.upload(upload.file.key, 10);
    // 100 см³: 64 г в PETG, 53 г в ABS/ASA.
    const part = await call(
      partRouter.create,
      {
        name: "Корпус",
        fileKey: upload.file.key,
        fileName: "a.step",
        fileSize: 10,
        volumeCm3: 100,
        massGrams: 64,
        materialId: "petg",
      },
      { context: api.context(session) },
    );
    expect(part.volumeCm3).toBe(100);

    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "abs", quantity: 2 }),
      { context: api.context(session) },
    );
    // 550 + 53 г × 21 ₽ × 1,9 прогрессивной серии = 2 664,7 → 2 660 ₽.
    expect(order.totalRub).toBe(2660);
    const found = await call(
      orderRouter.byId,
      { id: order.id },
      { context: api.context(session) },
    );
    expect(found.items[0]?.massGrams).toBe(53);
  });

  it("keeps a manually corrected mass for every material", async () => {
    const session = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "a.step", fileSize: 10 },
      { context: api.context(session) },
    );
    api.upload(upload.file.key, 10);
    const part = await call(
      partRouter.create,
      {
        name: "Корпус",
        fileKey: upload.file.key,
        fileName: "a.step",
        fileSize: 10,
        volumeCm3: 100,
        massGrams: 80,
        materialId: "petg",
      },
      { context: api.context(session) },
    );
    expect(part.volumeCm3).toBeNull();
  });

  it("keeps the verified STL bytes on the order after the upload is overwritten", async () => {
    const session = await createSession(api.db);
    const context = api.context(session);
    const bytes = new Uint8Array(binaryTetrahedron());
    const fileName = "tetra.stl";
    const upload = await call(
      partRouter.requestUpload,
      { fileName, fileSize: bytes.byteLength },
      { context },
    );
    api.upload(upload.file.key, bytes.byteLength, bytes);
    const part = await call(
      partRouter.create,
      {
        name: "Тетраэдр",
        fileKey: upload.file.key,
        fileName,
        fileSize: bytes.byteLength,
        massGrams: 50,
        materialId: "petg",
      },
      { context },
    );
    api.upload(
      upload.file.key,
      bytes.byteLength,
      new Uint8Array(bytes.byteLength),
    );

    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
      { context },
    );
    await call(partRouter.delete, { id: part.id }, { context });

    const [item] = await api.db
      .select()
      .from(OrderItem)
      .where(eq(OrderItem.orderId, order.id));
    expect(item).toMatchObject({
      partId: null,
      fileKey: part.fileKey,
      fileName,
      massGrams: 1,
    });
    expect(part.fileKey).not.toBe(upload.file.key);
    expect(
      await context.storage.downloadObject(part.fileKey, bytes.byteLength),
    ).toEqual(bytes);

    // Клиенту ключ S3 не отдаем.
    const found = await call(orderRouter.byId, { id: order.id }, { context });
    expect(found.items[0]).not.toHaveProperty("fileKey");
  });

  it("records no event when the order does not exist", async () => {
    const admin = await createSession(api.db, { role: "admin" });
    const id = crypto.randomUUID();
    await expect(
      call(
        adminOrdersRouter.setStatus,
        { id, status: "paid", note: "нет такого" },
        { context: api.context(admin) },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(
      await api.db.select().from(OrderEvent).where(eq(OrderEvent.orderId, id)),
    ).toEqual([]);
  });

  it("stores the note with the stage event", async () => {
    const session = await createSession(api.db);
    const admin = await createSession(api.db, { role: "admin" });
    const part = await createPart(session);
    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
      { context: api.context(session) },
    );
    const updated = await call(
      adminOrdersRouter.setStatus,
      { id: order.id, status: "printing", note: "Стол 2" },
      { context: api.context(admin) },
    );
    expect(updated).toMatchObject({ id: order.id, status: "printing" });

    const found = await call(
      orderRouter.byId,
      { id: order.id },
      { context: api.context(session) },
    );
    expect(found.events.at(-1)).toMatchObject({
      status: "printing",
      note: "Стол 2",
    });
  });
});

describe("second review round", () => {
  it("requires the model to be uploaded with the declared size", async () => {
    const session = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "b.step", fileSize: 10 },
      { context: api.context(session) },
    );
    const input = {
      name: "Без файла",
      fileKey: upload.file.key,
      fileName: "b.step",
      fileSize: 10,
      massGrams: 10,
      materialId: "petg" as const,
    };
    await expect(
      call(partRouter.create, input, { context: api.context(session) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    api.upload(upload.file.key, 11);
    await expect(
      call(partRouter.create, input, { context: api.context(session) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    api.upload(upload.file.key, 10);
    const part = await call(partRouter.create, input, {
      context: api.context(session),
    });
    expect(part.fileSize).toBe(10);
  });

  it("rejects a file name whose format differs from the uploaded key", async () => {
    const session = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "b.stl", fileSize: 10 },
      { context: api.context(session) },
    );
    api.upload(upload.file.key, 10);
    await expect(
      call(
        partRouter.create,
        {
          name: "Подмена",
          fileKey: upload.file.key,
          fileName: "b.step",
          fileSize: 10,
          massGrams: 10,
          materialId: "petg",
        },
        { context: api.context(session) },
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("drops a preview that was never uploaded", async () => {
    const session = await createSession(api.db);
    const upload = await call(
      partRouter.requestUpload,
      { fileName: "b.step", fileSize: 10, previewSize: 5 },
      { context: api.context(session) },
    );
    api.upload(upload.file.key, 10);
    const part = await call(
      partRouter.create,
      {
        name: "Без превью",
        fileKey: upload.file.key,
        fileName: "b.step",
        fileSize: 10,
        previewKey: upload.preview?.key ?? null,
        massGrams: 10,
        materialId: "petg",
      },
      { context: api.context(session) },
    );
    expect(part.previewKey).toBeNull();
  });

  it("paginates the order list", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);
    for (const quantity of [1, 2, 3]) {
      await call(
        orderRouter.create,
        checkout({ partId: part.id, materialId: "petg", quantity }),
        { context: api.context(session) },
      );
    }
    const page = await call(
      orderRouter.list,
      { limit: 2, offset: 0 },
      { context: api.context(session) },
    );
    const rest = await call(
      orderRouter.list,
      { limit: 2, offset: 2 },
      { context: api.context(session) },
    );
    expect(page).toHaveLength(2);
    expect(rest).toHaveLength(1);
    expect(page[0]?.items).toHaveLength(1);
  });

  it("accepts only https tracking links", async () => {
    const admin = await createSession(api.db, { role: "admin" });
    await expect(
      call(
        adminOrdersRouter.setStatus,
        {
          id: crypto.randomUUID(),
          status: "shipped",
          trackingUrl: "http://track.example/1",
        },
        { context: api.context(admin) },
      ),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("event order", () => {
  it("orders events by write sequence, not by timestamp", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);
    const order = await call(
      orderRouter.create,
      checkout({ partId: part.id, materialId: "petg", quantity: 1 }),
      { context: api.context(session) },
    );
    // Одинаковое и даже более раннее время не должно менять порядок.
    const past = new Date(0);
    await api.db
      .insert(OrderEvent)
      .values({ orderId: order.id, status: "paid", createdAt: past });
    await api.db
      .insert(OrderEvent)
      .values({ orderId: order.id, status: "printing", createdAt: past });

    const found = await call(
      orderRouter.byId,
      { id: order.id },
      { context: api.context(session) },
    );
    expect(found.events.map((e) => e.status)).toEqual([
      "pending_payment",
      "paid",
      "printing",
    ]);
  });
});

describe("order list search", () => {
  it("filters statuses and searches by number and part name", async () => {
    const session = await createSession(api.db);
    const part = await createPart(session);
    const orders = [];
    for (const quantity of [1, 2, 3]) {
      orders.push(
        await call(
          orderRouter.create,
          checkout({ partId: part.id, materialId: "petg", quantity }),
          { context: api.context(session) },
        ),
      );
    }
    const [printing, ready, cancelled] = orders;
    if (!printing || !ready || !cancelled) {
      throw new Error("orders were not created");
    }
    await api.db
      .update(Order)
      .set({ status: "printing" })
      .where(eq(Order.id, printing.id));
    await api.db
      .update(Order)
      .set({ status: "ready_for_pickup" })
      .where(eq(Order.id, ready.id));
    await api.db
      .update(Order)
      .set({ status: "cancelled" })
      .where(eq(Order.id, cancelled.id));

    const production = await call(
      orderRouter.list,
      { limit: 50, offset: 0, filter: "production", query: "" },
      { context: api.context(session) },
    );
    expect(production.map((order) => order.id)).toEqual([printing.id]);

    const action = await call(
      orderRouter.list,
      { limit: 50, offset: 0, filter: "action", query: "" },
      { context: api.context(session) },
    );
    expect(action.map((order) => order.id)).toEqual([ready.id]);

    const byPartName = await call(
      orderRouter.list,
      { limit: 50, offset: 0, filter: "all", query: "втул" },
      { context: api.context(session) },
    );
    expect(byPartName).toHaveLength(3);

    const byNumber = await call(
      orderRouter.list,
      {
        limit: 50,
        offset: 0,
        filter: "all",
        query: String(cancelled.number),
      },
      { context: api.context(session) },
    );
    expect(byNumber.map((order) => order.id)).toEqual([cancelled.id]);

    const missing = await call(
      orderRouter.list,
      { limit: 50, offset: 0, filter: "all", query: "несуществующая деталь" },
      { context: api.context(session) },
    );
    expect(missing).toEqual([]);
  });

  it("finds literal filename characters and displayed material codes", async () => {
    const session = await createSession(api.db);
    const context = api.context(session);
    const special = await createPart(session, "gear_1%\\v2.step");
    const plain = await createPart(session, "gearA1.step");
    const absOrder = await call(
      orderRouter.create,
      checkout({ partId: special.id, materialId: "abs", quantity: 1 }),
      { context },
    );
    const tpuOrder = await call(
      orderRouter.create,
      checkout({ partId: plain.id, materialId: "tpu", quantity: 1 }),
      { context },
    );

    for (const query of ["gear_1", "%", "\\v2", "asa"]) {
      const orders = await call(orderRouter.list, { query }, { context });
      expect(orders.map((order) => order.id)).toEqual([absOrder.id]);
    }
    const orders = await call(
      orderRouter.list,
      { query: "TPU 95A" },
      { context },
    );
    expect(orders.map((order) => order.id)).toEqual([tpuOrder.id]);
  });

  it("finds the latest order for each dashboard priority outside the recent page", async () => {
    const session = await createSession(api.db);
    const context = api.context(session);
    const part = await createPart(session);
    const priorities = [
      ["ready", "ready_for_pickup"],
      ["payment", "pending_payment"],
      ["production", "printing"],
    ] as const;
    const expected = new Map<string, string>();

    for (const [index, [filter, status]] of priorities.entries()) {
      const order = await call(
        orderRouter.create,
        checkout({ partId: part.id, materialId: "petg", quantity: index + 1 }),
        { context },
      );
      await api.db
        .update(Order)
        .set({ status, createdAt: new Date(2025, 0, index + 1) })
        .where(eq(Order.id, order.id));
      expected.set(filter, order.id);
    }
    for (let index = 0; index < 8; index++) {
      const order = await call(
        orderRouter.create,
        checkout({ partId: part.id, materialId: "petg", quantity: index + 4 }),
        { context },
      );
      await api.db
        .update(Order)
        .set({ status: "cancelled", createdAt: new Date(2025, 1, index + 1) })
        .where(eq(Order.id, order.id));
    }

    const recent = await call(orderRouter.list, { limit: 8 }, { context });
    expect(recent.map((order) => order.status)).toEqual(
      Array(8).fill("cancelled"),
    );
    for (const [filter] of priorities) {
      const orders = await call(
        orderRouter.list,
        { filter, limit: 1 },
        { context },
      );
      expect(orders.map((order) => order.id)).toEqual([expected.get(filter)]);
    }
  });
});

describe("order summary", () => {
  it("counts every order of the caller, not just the first page", async () => {
    const session = await createSession(api.db);
    const other = await createSession(api.db);
    const admin = await createSession(api.db, { role: "admin" });
    const part = await createPart(session);

    const orders = [];
    for (const quantity of [1, 2, 3]) {
      orders.push(
        await call(
          orderRouter.create,
          checkout({ partId: part.id, materialId: "petg", quantity }),
          { context: api.context(session) },
        ),
      );
    }
    const [first, second] = orders;
    if (!first || !second) throw new Error("orders were not created");
    await call(
      adminOrdersRouter.setStatus,
      { id: first.id, status: "printing" },
      { context: api.context(admin) },
    );
    await api.db
      .update(Order)
      .set({ status: "ready_for_pickup" })
      .where(eq(Order.id, second.id));

    expect(
      await call(orderRouter.summary, undefined, {
        context: api.context(session),
      }),
    ).toEqual({
      total: 3,
      active: 1,
      pendingPayment: 1,
      readyForPickup: 1,
      cancelled: 0,
      spentRub: first.payableRub + second.payableRub,
    });

    // Чужие заказы в счётчики не попадают.
    expect(
      await call(orderRouter.summary, undefined, {
        context: api.context(other),
      }),
    ).toEqual({
      total: 0,
      active: 0,
      pendingPayment: 0,
      readyForPickup: 0,
      cancelled: 0,
      spentRub: 0,
    });
  });
});
