"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { isDefinedError } from "@orpc/client";
import { Button, Input, Label, Textarea, toast } from "@paramlab/ui";
import {
  type ProfileFormValues,
  profileFormSchema,
} from "@paramlab/validators";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { orpc } from "~/orpc/react";

export function ProfileForm({
  initialData,
}: {
  initialData?: ProfileFormValues;
}) {
  const queryClient = useQueryClient();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: initialData || {
      username: "",
      email: "",
      bio: "",
    },
    mode: "onChange",
  });
  const { errors } = form.formState;

  const updateProfile = useMutation({
    ...orpc.user.updateProfile.mutationOptions(),
    onSuccess: async () => {
      toast.success("Профиль успешно обновлён");
      await queryClient.invalidateQueries({
        queryKey: orpc.user.key(),
      });
    },
    onError: (error) => {
      // Defined errors (`.errors()` on the procedure) are typed: code + data.
      if (isDefinedError(error) && error.code === "CONFLICT") {
        form.setError(error.data.field, { message: error.message });
        return;
      }
      toast.error(error.message || "Не удалось обновить профиль");
    },
  });

  function onSubmit(data: ProfileFormValues) {
    updateProfile.mutate(data);
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
      {/* Username */}
      <div className="space-y-2">
        <Label htmlFor="username">Подпись в заказах</Label>
        <Input
          id="username"
          placeholder="Иван / ООО «Пример»"
          aria-invalid={!!errors.username}
          aria-describedby={errors.username ? "username-error" : undefined}
          {...form.register("username")}
        />
        {errors.username && (
          <p
            id="username-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {errors.username.message}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Короткая подпись для производства: имя, компания или внутренний
          идентификатор заказчика.
        </p>
      </div>

      {/* Email */}
      <div className="space-y-2">
        <Label htmlFor="email">Почта для заказов и документов</Label>
        <Input
          id="email"
          type="email"
          placeholder="email@example.com"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...form.register("email")}
        />
        {errors.email && (
          <p id="email-error" role="alert" className="text-sm text-destructive">
            {errors.email.message}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          На этот адрес приходят уведомления об оплате, фотоконтроле и
          отправлении заказа.
        </p>
      </div>

      {/* Bio */}
      <div className="space-y-2">
        <Label htmlFor="bio">Комментарий для производства</Label>
        <Textarea
          id="bio"
          placeholder="Например: компания, город или пожелания по упаковке"
          className="resize-none"
          aria-invalid={!!errors.bio}
          aria-describedby={errors.bio ? "bio-error" : undefined}
          {...form.register("bio")}
        />
        {errors.bio && (
          <p id="bio-error" role="alert" className="text-sm text-destructive">
            {errors.bio.message}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Необязательное поле до 160 символов. Оно помогает менеджеру быстрее
          понимать контекст повторных заказов.
        </p>
      </div>

      <Button type="submit" disabled={updateProfile.isPending}>
        {updateProfile.isPending ? "Обновление…" : "Обновить профиль"}
      </Button>
    </form>
  );
}
