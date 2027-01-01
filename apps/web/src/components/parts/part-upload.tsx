"use client";

import { Button, cn, Input, Label, toast } from "@paramlab/ui";
import {
  defaultPrintColorConfig,
  estimateMassFromVolume,
  type InstantMaterialId,
  MATERIALS,
  PART_FILE_MAX_BYTES,
  PART_MASS,
  type PrintColorConfig,
  partFormatFromFileName,
  STL_PARSE_MAX_BYTES,
  toInstantMaterialId,
} from "@paramlab/validators";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileBox, Upload, X } from "lucide-react";
import { useRef, useState } from "react";

import type { PrintProjectAnalysis } from "~/lib/3mf-project";
import { formatFileSize } from "~/lib/format";
import type { ModelMesh } from "~/lib/model-mesh";
import { renderStlPreview } from "~/lib/stl";
import { client, orpc } from "~/orpc/react";
import { MaterialSelect } from "./material-select";
import { PartModelViewer } from "./part-model-viewer";
import { PrintColorEditor } from "./print-color-editor";
import { useReliefColorAssistant } from "./use-relief-color-assistant";

interface Draft {
  file: File;
  mesh: ModelMesh | null;
  project: PrintProjectAnalysis | null;
  size: [number, number, number] | null;
  volumeCm3: number | null;
  preview: Blob | null;
  previewUrl: string | null;
}

async function putObject(url: string, body: Blob) {
  const response = await fetch(url, {
    method: "PUT",
    body,
    headers: { "Content-Type": "application/octet-stream" },
  });
  if (!response.ok) throw new Error("Не удалось загрузить файл в хранилище");
}

/** Загрузка STL / STEP / 3MF в библиотеку: файл → параметры → сохранение. */
export function PartUpload() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [name, setName] = useState("");
  const [materialId, setMaterialId] = useState<InstantMaterialId>("petg");
  const [mass, setMass] = useState("");
  const [colorConfig, setColorConfig] = useState<PrintColorConfig>(() =>
    defaultPrintColorConfig(),
  );
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  /** Номер последнего выбора файла: разбор старого не должен его затереть. */
  const selection = useRef(0);

  function reset() {
    selection.current += 1;
    if (draft?.previewUrl) URL.revokeObjectURL(draft.previewUrl);
    setDraft(null);
    setName("");
    setMass("");
    setColorConfig(defaultPrintColorConfig());
    setFileError(null);
  }

  async function handleFile(file: File) {
    const format = partFormatFromFileName(file.name);
    if (!format) {
      setFileError("Поддерживаются файлы STL, STEP и 3MF.");
      return;
    }
    if (file.size > PART_FILE_MAX_BYTES) {
      setFileError("Файл больше 100 МБ. Упростите модель или напишите нам.");
      return;
    }
    setFileError(null);

    selection.current += 1;
    const current = selection.current;
    const buffer =
      format === "step" || file.size > STL_PARSE_MAX_BYTES
        ? null
        : await file.arrayBuffer();
    const modules = buffer
      ? await Promise.all([
          import("~/lib/model-mesh"),
          import("~/lib/3mf-project"),
        ])
      : null;
    const mesh =
      buffer && modules ? await modules[0].parseModelFile(file, buffer) : null;
    const project =
      buffer && modules && format === "3mf"
        ? modules[1].analyze3mfProject(buffer)
        : null;
    const preview = mesh ? await renderStlPreview(mesh) : null;
    // Пока шёл разбор, пользователь выбрал другой файл или убрал этот.
    if (current !== selection.current) return;
    if (draft?.previewUrl) URL.revokeObjectURL(draft.previewUrl);

    const volumeCm3 = mesh && mesh.volumeCm3 > 0 ? mesh.volumeCm3 : null;
    const projectMaterialId = toInstantMaterialId(
      project?.filamentType,
      materialId,
    );
    setDraft({
      file,
      mesh,
      project,
      size: mesh?.size.every((dimension) => dimension > 0) ? mesh.size : null,
      // У модели без толщины объём нулевой — вес тогда вводится вручную.
      volumeCm3: volumeCm3,
      preview,
      previewUrl: preview ? URL.createObjectURL(preview) : null,
    });
    setName(file.name.replace(/\.[^.]+$/, "").slice(0, 120));
    setMaterialId(projectMaterialId);
    setMass(
      volumeCm3 != null
        ? String(estimateMassFromVolume(volumeCm3, projectMaterialId))
        : "",
    );
    setColorConfig(
      modules?.[1].printColorConfigForProject(project) ??
        defaultPrintColorConfig(),
    );
  }

  function changeMaterial(next: InstantMaterialId) {
    setMaterialId(next);
    // Масса зависит от плотности пластика — пересчитываем по объему модели.
    if (draft?.volumeCm3 != null) {
      setMass(String(estimateMassFromVolume(draft.volumeCm3, next)));
    }
  }

  const massGrams = Math.round(Number(mass));
  const massValid =
    mass !== "" && massGrams >= PART_MASS.min && massGrams <= PART_MASS.max;

  const reliefAssistant = useReliefColorAssistant({
    mesh: draft?.mesh ?? null,
    value: colorConfig,
    onChange: setColorConfig,
    heightMm: draft?.size?.[2] ?? null,
    pauseLayer: draft?.project?.pause?.layer ?? null,
  });

  const save = useMutation({
    mutationFn: async (current: Draft) => {
      const upload = await client.part.requestUpload({
        fileName: current.file.name,
        fileSize: current.file.size,
        previewSize: current.preview?.size,
      });
      await putObject(upload.file.url, current.file);
      if (upload.preview && current.preview) {
        await putObject(upload.preview.url, current.preview);
      }
      return client.part.create({
        name: name.trim(),
        fileKey: upload.file.key,
        fileName: current.file.name,
        fileSize: current.file.size,
        previewKey: upload.preview?.key ?? null,
        size: current.size,
        volumeCm3: current.volumeCm3,
        massGrams,
        materialId,
        colorConfig,
      });
    },
    onSuccess: async () => {
      toast.success("Деталь сохранена в библиотеке");
      reset();
      await queryClient.invalidateQueries({ queryKey: orpc.part.key() });
    },
    onError: (error) => {
      toast.error(error.message || "Не удалось сохранить деталь");
    },
  });

  if (!draft) {
    return (
      <div>
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file) void handleFile(file);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed bg-card px-4 py-10 text-center shadow-xs transition-colors has-focus-visible:border-ring",
            dragging
              ? "border-primary bg-primary/5"
              : "hover:border-foreground/40 hover:bg-muted/50",
          )}
        >
          <Upload className="size-7 text-brand-soft" />
          <span className="text-sm font-medium">
            Перетащите 3D-модель или нажмите, чтобы выбрать файл
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            .stl · .step · .3mf · до 100 МБ
          </span>
          <span className="max-w-sm text-xs text-muted-foreground">
            Цвета можно описать словами или указать рельеф прямо на 3D-превью —
            слой перехода подставим автоматически.
          </span>
          <input
            type="file"
            accept=".stl,.step,.stp,.3mf"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleFile(file);
              event.target.value = "";
            }}
          />
        </label>
        {fileError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {fileError}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="grid gap-4 rounded-2xl border bg-card p-4 shadow-xs sm:grid-cols-[14rem_1fr]"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() && massValid) save.mutate(draft);
      }}
    >
      <div className="flex aspect-square items-center justify-center rounded-lg bg-muted">
        {draft.mesh ? (
          <PartModelViewer
            mesh={draft.mesh}
            colorConfig={colorConfig}
            label={`3D-модель ${draft.file.name}`}
            className="aspect-square"
            printHeightPickActive={reliefAssistant.pickActive}
            onPrintHeightPick={reliefAssistant.handleModelPick}
          />
        ) : (
          <FileBox className="size-10 text-muted-foreground" />
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{draft.file.name}</p>
            <p className="font-mono text-xs text-muted-foreground">
              {formatFileSize(draft.file.size)}
              {draft.size
                ? ` · ${draft.size.map((v) => Math.round(v)).join(" × ")} мм`
                : " · габариты уточним после проверки файла"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Убрать файл"
            onClick={reset}
            disabled={save.isPending}
          >
            <X />
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="part-name">Название детали</Label>
            <Input
              id="part-name"
              value={name}
              maxLength={120}
              required
              placeholder="Например, «Втулка рулевой рейки»"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="part-material">Материал</Label>
            <MaterialSelect
              id="part-material"
              value={materialId}
              onChange={changeMaterial}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="part-mass">Расчётный вес, г</Label>
            <Input
              id="part-mass"
              type="number"
              inputMode="numeric"
              min={PART_MASS.min}
              max={PART_MASS.max}
              required
              value={mass}
              aria-describedby="part-mass-hint"
              onChange={(event) => setMass(event.target.value)}
            />
            <p id="part-mass-hint" className="text-xs text-muted-foreground">
              {draft.volumeCm3 != null
                ? `Посчитан по объёму модели для ${MATERIALS.find((m) => m.id === materialId)?.code}.`
                : "Для этого формата вес не считается автоматически — укажите примерный."}
            </p>
          </div>
        </div>

        <PrintColorEditor
          value={colorConfig}
          onChange={setColorConfig}
          heightMm={draft.size?.[2] ?? null}
          project={draft.project}
          assistant={reliefAssistant}
        />

        <Button
          type="submit"
          className="w-fit"
          disabled={save.isPending || !name.trim() || !massValid}
        >
          {save.isPending ? "Сохраняем…" : "Сохранить в библиотеку"}
        </Button>
      </div>
    </form>
  );
}
