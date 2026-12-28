"use server";
import { db } from "@paramlab/db/client";
import { funnelRequests } from "@paramlab/db/schema";
import { cookies } from "next/headers";
import { z } from "zod";

const segment = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[\p{L}\p{N} .()+/-]+$/u);
const request = z.discriminatedUnion("topic", [
  z.object({
    topic: z.literal("adapter"),
    car: z.tuple([segment, segment, segment]),
  }),
  z.object({ topic: z.enum(["case", "export", "profiles", "dock"]) }),
]);

export async function savePreference(input: unknown) {
  const parsed = request.safeParse(input);
  if (!parsed.success)
    return {
      error:
        "Проверьте поля. Используйте буквы, цифры и обычные обозначения двигателя.",
    };
  const { data } = parsed;
  const jar = await cookies();
  const token = z.uuid().safeParse(jar.get("funnelVisitor")?.value);
  const visitor = token.success ? token.data : crypto.randomUUID();
  const vehicle =
    data.topic === "adapter"
      ? data.car.map((s) => s.toUpperCase()).join(" · ")
      : null;
  try {
    await db
      .insert(funnelRequests)
      .values({ visitor, topic: data.topic, vehicle })
      .onConflictDoUpdate({
        target: [funnelRequests.visitor, funnelRequests.topic],
        set: { vehicle },
      });
    if (!token.success)
      jar.set("funnelVisitor", visitor, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/devices",
        maxAge: 60 * 60 * 24 * 180,
      });
    return { ok: true };
  } catch {
    return { error: "Заявку не удалось сохранить. Попробуйте позже." };
  }
}
