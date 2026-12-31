import { eq, user } from "@paramlab/db";
import { accountFormSchema } from "@paramlab/validators";

import { protectedProcedure } from "../../orpc";

/**
 * Update account settings: display name, preferred language.
 */
export const updateAccount = protectedProcedure
  .input(accountFormSchema)
  .handler(async ({ context, input }) => {
    await context.db
      .update(user)
      .set({
        name: input.name,
        ...(input.language === undefined ? {} : { language: input.language }),
        updatedAt: new Date(),
      })
      .where(eq(user.id, context.session.user.id));

    return { success: true };
  });
