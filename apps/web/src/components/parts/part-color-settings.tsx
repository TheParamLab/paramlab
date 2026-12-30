"use client";

import type { RouterOutputs } from "@paramlab/api";
import { Button, toast } from "@paramlab/ui";
import {
  defaultPrintColorConfig,
  type PrintColorConfig,
} from "@paramlab/validators";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { orpc } from "~/orpc/react";
import { PartFileModelViewer } from "./part-file-model-viewer";
import { PrintColorEditor } from "./print-color-editor";

type Part = RouterOutputs["part"]["list"][number];

/**
 * Цвета печати по умолчанию для детали из библиотеки с живым предпросмотром.
 * Монтируется при открытии панели: начальное состояние — сохраненные цвета
 * детали, иначе цвета последнего заказа.
 */
export function PartColorSettings({ part }: { part: Part }) {
  const queryClient = useQueryClient();
  const [colorConfig, setColorConfig] = useState<PrintColorConfig>(
    () =>
      part.colorConfig ??
      part.lastOrder?.colorConfig ??
      defaultPrintColorConfig(),
  );

  const save = useMutation({
    ...orpc.part.update.mutationOptions(),
    onSuccess: async (_part, variables) => {
      toast.success(
        variables.colorConfig
          ? "Цвета печати сохранены"
          : "Цвета сброшены — выбор будет при оформлении",
      );
      if (!variables.colorConfig) {
        setColorConfig(
          part.lastOrder?.colorConfig ?? defaultPrintColorConfig(),
        );
      }
      await queryClient.invalidateQueries({ queryKey: orpc.part.key() });
    },
    onError: (error) => {
      toast.error(error.message || "Не удалось сохранить цвета");
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <PartFileModelViewer
        part={part}
        colorConfig={colorConfig}
        label={`3D-модель детали «${part.name}»`}
        className="border"
      />
      <PrintColorEditor
        value={colorConfig}
        onChange={setColorConfig}
        heightMm={part.sizeZ ?? null}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={save.isPending}
          onClick={() => save.mutate({ id: part.id, colorConfig })}
        >
          {save.isPending ? "Сохраняем…" : "Сохранить цвета"}
        </Button>
        {part.colorConfig && (
          <Button
            variant="outline"
            disabled={save.isPending}
            onClick={() => save.mutate({ id: part.id, colorConfig: null })}
          >
            Сбросить
          </Button>
        )}
        <p className="flex-1 text-xs text-muted-foreground">
          Подставятся в оформление нового заказа — там их можно изменить.
        </p>
      </div>
    </div>
  );
}
