import { and, eq, Part } from "@paramlab/db";
import { PRINT_LAYER_HEIGHT_MM, updatePartSchema } from "@paramlab/validators";

import { protectedProcedure } from "../../orpc";

/**
 * Задать детали цвета печати по умолчанию: они подставляются в оформление
 * нового заказа до параметров последнего заказа. Смены цвета проверяются
 * по высоте модели, как и при оформлении.
 *
 * @example client.part.update({ id, colorConfig: { baseColor: "black", layerChanges: [] } })
 */
export const update = protectedProcedure
  .errors({
    NOT_FOUND: { message: "Деталь не найдена" },
    INVALID_COLOR_CONFIG: {
      message: "Смена цвета выходит за высоту модели",
    },
  })
  .input(updatePartSchema)
  .handler(async ({ context, input, errors }) => {
    const [part] = await context.db
      .select()
      .from(Part)
      .where(
        and(eq(Part.id, input.id), eq(Part.userId, context.session.user.id)),
      );
    if (!part) throw errors.NOT_FOUND();

    if (part.sizeZ != null && input.colorConfig) {
      const maxLayer = Math.max(
        1,
        Math.ceil(part.sizeZ / PRINT_LAYER_HEIGHT_MM),
      );
      if (
        input.colorConfig.layerChanges.some((change) => change.layer > maxLayer)
      ) {
        throw errors.INVALID_COLOR_CONFIG();
      }
    }

    const [updated] = await context.db
      .update(Part)
      .set({ colorConfig: input.colorConfig })
      .where(eq(Part.id, part.id))
      .returning();
    if (!updated) throw errors.NOT_FOUND();
    return updated;
  });
