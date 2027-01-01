"use client";

import type { RouterOutputs } from "@paramlab/api";
import { Button, toast } from "@paramlab/ui";
import {
  defaultPrintColorConfig,
  type PrintColorConfig,
  printColorConfigSchema,
} from "@paramlab/validators";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import {
  ensureProjectPauseColorChange,
  hasMissingProjectPause,
  isUntouchedDefaultColorConfig,
  printColorConfigForProject,
} from "~/lib/3mf-project";
import { orpc } from "~/orpc/react";
import { PartFileModelViewer } from "./part-file-model-viewer";
import { PrintColorEditor } from "./print-color-editor";
import { usePartModel } from "./use-part-model";
import { useReliefColorAssistant } from "./use-relief-color-assistant";

type Part = RouterOutputs["part"]["list"][number];

/**
 * Цвета печати по умолчанию для детали из библиотеки с живым предпросмотром.
 * Для print-ready 3MF пауза и высоты слоёв читаются из самого проекта:
 * клиент выбирает только понятные ему цвета основы и рельефа.
 */
export function PartColorSettings({ part }: { part: Part }) {
  const queryClient = useQueryClient();
  const [colorConfig, setColorConfig] = useState<PrintColorConfig>(
    () =>
      part.colorConfig ??
      part.lastOrder?.colorConfig ??
      defaultPrintColorConfig(),
  );
  const model = usePartModel(part);
  const reliefAssistant = useReliefColorAssistant({
    mesh: model.mesh,
    value: colorConfig,
    onChange: setColorConfig,
    heightMm: model.mesh?.size[2] ?? part.sizeZ ?? null,
    pauseLayer: model.project?.pause?.layer ?? null,
  });
  const projectColorsApplied = useRef(false);

  useEffect(() => {
    const project = model.project;
    if (projectColorsApplied.current || !project) return;
    projectColorsApplied.current = true;
    const generated = printColorConfigForProject(project);
    const hasSavedConfig = Boolean(
      part.colorConfig ?? part.lastOrder?.colorConfig,
    );
    setColorConfig((current) =>
      ensureProjectPauseColorChange(
        hasSavedConfig || !generated || !isUntouchedDefaultColorConfig(current)
          ? current
          : generated,
        project,
      ),
    );
  }, [model.project, part.colorConfig, part.lastOrder?.colorConfig]);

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
          ensureProjectPauseColorChange(
            part.lastOrder?.colorConfig ??
              printColorConfigForProject(model.project) ??
              defaultPrintColorConfig(),
            model.project,
          ),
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
        model={model}
        colorConfig={colorConfig}
        label={`3D-модель детали «${part.name}»`}
        className="border"
        printHeightPickActive={reliefAssistant.pickActive}
        onPrintHeightPick={reliefAssistant.handleModelPick}
      />
      <PrintColorEditor
        value={colorConfig}
        onChange={setColorConfig}
        heightMm={part.sizeZ ?? null}
        project={model.project}
        assistant={reliefAssistant}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={
            save.isPending ||
            hasMissingProjectPause(colorConfig, model.project) ||
            !printColorConfigSchema.safeParse(colorConfig).success
          }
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
