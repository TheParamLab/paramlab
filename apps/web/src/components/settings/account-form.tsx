"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  toast,
} from "@paramlab/ui";
import {
  type AccountFormValues,
  accountFormSchema,
} from "@paramlab/validators";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { orpc } from "~/orpc/react";

export function AccountForm({
  initialData,
}: {
  initialData?: Partial<AccountFormValues>;
}) {
  const queryClient = useQueryClient();

  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: initialData || {
      name: "",
    },
  });

  const updateAccount = useMutation({
    ...orpc.user.updateAccount.mutationOptions(),
    onSuccess: async () => {
      toast.success("Аккаунт успешно обновлён");
      await queryClient.invalidateQueries({
        queryKey: orpc.user.key(),
      });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Не удалось обновить аккаунт");
    },
  });

  function onSubmit(data: AccountFormValues) {
    updateAccount.mutate(data);
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Name Field */}
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-foreground font-medium">Имя</FormLabel>
              <Input placeholder="Ваше имя" {...field} />
              <p className="text-sm text-muted-foreground">
                Это имя будет отображаться в вашем профиле и в письмах.
              </p>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" disabled={updateAccount.isPending}>
          {updateAccount.isPending ? "Обновление…" : "Обновить аккаунт"}
        </Button>
      </form>
    </Form>
  );
}
