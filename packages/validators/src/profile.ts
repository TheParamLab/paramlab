import { z } from "zod";

export const profileFormSchema = z.object({
  username: z.string().max(30, "Подпись не должна быть длиннее 30 символов"),
  email: z.string().email("Некорректный адрес электронной почты"),
  bio: z.string().max(160, "Комментарий: не более 160 символов").optional(),
});

export type ProfileFormValues = z.infer<typeof profileFormSchema>;
