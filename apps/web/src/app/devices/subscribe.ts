"use server";
import { db } from "@paramlab/db/client";
import { deviceAlerts } from "@paramlab/db/schema";
import { z } from "zod";
import { devices } from "./catalog";

const address = z.string().trim().max(254).toLowerCase().pipe(z.email());

export async function subscribe(
  slug: string,
  _previous: string,
  data: FormData,
) {
  const device = devices.find((item) => item.slug === slug);
  if (!device || device.purchaseUrl)
    return "Обновите страницу, чтобы проверить доступность устройства.";
  if (data.get("website")) return "ok";
  const email = address.safeParse(data.get("email"));
  if (!email.success) return "Проверьте адрес электронной почты.";
  if (data.get("consent") !== "on")
    return "Подтвердите согласие на получение письма.";
  try {
    await db
      .insert(deviceAlerts)
      .values({ device: device.slug, email: email.data })
      .onConflictDoNothing();
    return "ok";
  } catch {
    return "Не удалось сохранить заявку. Повторите попытку через минуту.";
  }
}
