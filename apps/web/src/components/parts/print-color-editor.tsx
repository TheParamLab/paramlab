"use client";

import { Button, cn, Input, Label } from "@paramlab/ui";
import {
  COLOR_CHANGE_PRICE_RUB,
  FILAMENT_COLORS,
  type FilamentColorId,
  getFilamentColor,
  MAX_LAYER_COLOR_CHANGES,
  maxPrintLayer,
  type PrintColorConfig,
  printColorLayerStartHeight,
  printFirstLayerHeightMm,
  printLayerHeightMm,
  sortedLayerChanges,
} from "@paramlab/validators";
import { MessageSquareText, Pipette, Plus, Sparkles, X } from "lucide-react";
import { type CSSProperties, useId, useState } from "react";

import {
  ensureProjectPauseColorChange,
  type PrintProjectAnalysis,
} from "~/lib/3mf-project";
import type { ReliefColorAssistant } from "./use-relief-color-assistant";

function FilamentColorSwatches({
  value,
  onSelect,
  ariaPrefix,
}: {
  value: FilamentColorId;
  onSelect: (color: FilamentColorId) => void;
  ariaPrefix: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {FILAMENT_COLORS.map((color) => {
        const active = color.id === value;
        return (
          <button
            key={color.id}
            type="button"
            title={color.name}
            aria-label={`${ariaPrefix}: ${color.name}`}
            aria-pressed={active}
            onClick={() => onSelect(color.id)}
            className={cn(
              "size-8 rounded-full border bg-(--filament-color) shadow-inner transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active
                ? "scale-110 border-primary ring-2 ring-primary/35"
                : "border-black/15 hover:scale-105",
            )}
            style={{ "--filament-color": color.hex } as CSSProperties}
          />
        );
      })}
    </div>
  );
}

export function PrintColorEditor({
  value,
  onChange,
  heightMm,
  project = null,
  assistant = null,
}: {
  value: PrintColorConfig;
  onChange: (value: PrintColorConfig) => void;
  heightMm: number | null;
  /** Метаданные print-ready 3MF: пауза и реальные высоты слоёв из slicer'а. */
  project?: PrintProjectAnalysis | null;
  assistant?: ReliefColorAssistant | null;
}) {
  const maxLayer = heightMm != null ? maxPrintLayer(heightMm, value) : 1000;
  const changes = sortedLayerChanges(value);
  const uniqueLayers = new Set(changes.map((change) => change.layer));
  const valid =
    uniqueLayers.size === changes.length &&
    changes.every((change) => change.layer <= maxLayer);
  const pause = project?.pause ?? null;
  const pauseChange = pause
    ? changes.find((change) => change.layer === pause.layer)
    : null;
  const colorBeforePause =
    (pauseChange && changes[changes.indexOf(pauseChange) - 1]?.color) ??
    value.baseColor;
  const atChangeLimit = changes.length >= MAX_LAYER_COLOR_CHANGES;
  const layerHeight = printLayerHeightMm(value);
  const firstLayerHeight = printFirstLayerHeightMm(value);
  const instructionId = useId();
  const [instruction, setInstruction] = useState("");
  const [instructionMessage, setInstructionMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  function update(next: Partial<PrintColorConfig>) {
    onChange({
      ...value,
      baseColor: next.baseColor ?? value.baseColor,
      layerChanges: sortedLayerChanges({
        ...value,
        layerChanges: next.layerChanges ?? value.layerChanges,
      }),
    });
  }

  function addChange() {
    const used = new Set(value.layerChanges.map((change) => change.layer));
    let layer = Math.min(maxLayer, Math.max(2, Math.ceil(maxLayer / 2)));
    if (used.has(layer)) {
      layer = -1;
      for (let candidate = 2; candidate <= maxLayer; candidate++) {
        if (!used.has(candidate)) {
          layer = candidate;
          break;
        }
      }
    }
    if (layer < 0) return;
    const color = value.baseColor === "black" ? "white" : "black";
    update({
      layerChanges: [...value.layerChanges, { layer, color }],
    });
  }

  function applyProjectPause() {
    onChange(ensureProjectPauseColorChange(value, project));
  }

  function applyInstruction() {
    if (!assistant || !instruction.trim()) return;
    const result = assistant.applyInstruction(instruction);
    if (result.ok) {
      const parts: string[] = [];
      if (result.baseColor) {
        parts.push(`основа — ${getFilamentColor(result.baseColor).name}`);
      }
      if (result.reliefColor) {
        parts.push(`рельеф — ${getFilamentColor(result.reliefColor).name}`);
      }
      if (result.layer != null) parts.push(`переход со слоя ${result.layer}`);
      setInstructionMessage({
        tone: "success",
        text: `Настроено: ${parts.join(", ")}.`,
      });
      setInstruction("");
      return;
    }
    setInstructionMessage({
      tone: "error",
      text:
        result.reason === "no-relief-boundary"
          ? assistant.pickAvailable
            ? "Цвета понял, но границу рельефа не удалось определить. Нажмите «Указать на модели» и кликните по рельефу."
            : "Цвета понял, но границу рельефа не удалось определить по модели. Укажите номер слоя вручную ниже."
          : "Не нашёл понятную пару «основа/рельеф → цвет». Например: «основа красная, рельеф белый».",
    });
  }

  function applyInferredBoundary() {
    const applied = assistant?.applyInferredBoundary();
    if (!applied) return;
    setInstructionMessage({
      tone: "success",
      text: `Граница рельефа: слой ${applied.layer}, примерно с ${applied.startHeightMm.toFixed(2)} мм.`,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Label>Цвета печати</Label>
        <span className="text-xs text-muted-foreground">
          слой {layerHeight} мм
          {firstLayerHeight !== layerHeight &&
            ` · первый ${firstLayerHeight} мм`}
        </span>
      </div>

      {project?.unsupportedLayerHeights && (
        <p role="status" className="text-xs text-muted-foreground">
          Высоты слоёв из 3MF не поддерживаются. Переходы можно настроить
          вручную с указанной выше высотой слоя или загрузить 3MF с другим
          профилем.
        </p>
      )}

      {project && project.pauseCount > 1 && (
        <p role="status" className="text-xs text-muted-foreground">
          В 3MF несколько пауз или смен филамента.
          {pause
            ? " Автоматически привязан только первый подходящий переход. Остальные можно задать вручную."
            : " Ни один переход не удалось привязать к слою. Переходы можно задать вручную."}
        </p>
      )}

      {pause && (
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm">
          <p className="font-medium">
            {pause.kind === "pause"
              ? "В 3MF найдена пауза для смены цвета"
              : "В 3MF найдена автоматическая смена филамента"}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Основа печатается до {pause.colorStartZ.toFixed(2)} мм. На слое{" "}
            {pause.layer} (верх {pause.topZ.toFixed(2)} мм){" "}
            {pause.kind === "pause"
              ? "принтер остановится"
              : "сработает смена филамента"}
            , затем рельеф продолжится выбранным цветом. Высоту перехода менять
            нельзя — она уже зашита в проект.
          </p>
          {!pauseChange && atChangeLimit && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              Достигнут лимит смен цвета. Удалите один из переходов, затем
              привяжите цвет к переходу из 3MF.
            </p>
          )}
          {!pauseChange && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={atChangeLimit}
              onClick={applyProjectPause}
            >
              {pause.kind === "pause"
                ? "Привязать цвет рельефа к паузе"
                : "Привязать цвет рельефа к переходу"}
            </Button>
          )}
        </div>
      )}

      <div className="rounded-xl border p-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">
            {pause ? "Цвет основы (нижний слой)" : "Основной цвет"}
          </span>
          <span className="text-sm font-medium">
            {getFilamentColor(value.baseColor).name}
          </span>
        </div>
        <FilamentColorSwatches
          value={value.baseColor}
          ariaPrefix="Основной цвет"
          onSelect={(color) => update({ baseColor: color })}
        />
      </div>

      <div className="rounded-xl border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">
              {pause
                ? "Цвет рельефа и дополнительные переходы"
                : "Смена цвета по слоям"}
            </p>
            <p className="text-xs text-muted-foreground">
              Новый цвет начинается с указанного слоя и идёт до следующей смены.
              Каждый переход: +{COLOR_CHANGE_PRICE_RUB} ₽.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={atChangeLimit || maxLayer < 2}
            onClick={addChange}
          >
            <Plus data-icon="inline-start" />
            Добавить
          </Button>
        </div>

        {assistant?.instructionAvailable && (
          <div className="mt-3 rounded-lg border border-dashed bg-background/70 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <MessageSquareText className="size-4 text-brand-soft" />
              Быстрый выбор цвета
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Напишите, например, «основа красная, рельеф белый» — для
              ступенчатого рельефа слой границы подставим по геометрии модели.
            </p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Input
                id={instructionId}
                value={instruction}
                aria-label="Описание цветов печати"
                placeholder="Основа красная, рельеф белый"
                onChange={(event) => setInstruction(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  applyInstruction();
                }}
              />
              <Button
                type="button"
                variant="outline"
                disabled={!instruction.trim()}
                onClick={applyInstruction}
              >
                Применить
              </Button>
            </div>
            {(assistant.pickAvailable ||
              assistant.inferredHeightMm != null) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {assistant.pickAvailable && (
                  <Button
                    type="button"
                    variant={assistant.pickActive ? "default" : "outline"}
                    size="sm"
                    aria-pressed={assistant.pickActive}
                    onClick={assistant.togglePicking}
                  >
                    <Pipette data-icon="inline-start" />
                    {assistant.pickActive
                      ? "Отменить выбор"
                      : "Указать рельеф на модели"}
                  </Button>
                )}
                {assistant.inferredHeightMm != null && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyInferredBoundary}
                  >
                    <Sparkles data-icon="inline-start" />
                    Автограница ≈{assistant.inferredHeightMm.toFixed(2)} мм
                  </Button>
                )}
              </div>
            )}
            {assistant.pickActive && (
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                Режим пипетки включён: кликните по выступающему рельефу на
                3D-модели выше.
              </p>
            )}
            {instructionMessage && (
              <p
                role={instructionMessage.tone === "error" ? "alert" : "status"}
                className={cn(
                  "mt-2 text-xs",
                  instructionMessage.tone === "error"
                    ? "text-destructive"
                    : "text-muted-foreground",
                )}
              >
                {instructionMessage.text}
              </p>
            )}
          </div>
        )}

        {pauseChange?.color === colorBeforePause && (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            Цвет после перехода совпадает с цветом предыдущего слоя — переход не
            будет виден.
          </p>
        )}

        {changes.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {changes.map((change, index) => {
              const height = printColorLayerStartHeight(value, change.layer);
              const sourceIndex = value.layerChanges.indexOf(change);
              const lockedByProject = pause?.layer === change.layer;
              return (
                <div
                  key={change.layer}
                  className="grid gap-2 rounded-lg bg-muted/45 p-2 sm:grid-cols-[7rem_1fr_2rem] sm:items-end"
                >
                  <div className="space-y-1">
                    <Label htmlFor={`layer-change-${index}`}>Со слоя</Label>
                    <Input
                      id={`layer-change-${index}`}
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={maxLayer}
                      value={change.layer}
                      disabled={lockedByProject}
                      onChange={(event) => {
                        const layer = Math.max(
                          2,
                          Math.min(
                            maxLayer,
                            Math.round(Number(event.target.value)) || 2,
                          ),
                        );
                        if (
                          value.layerChanges.some(
                            (item, i) =>
                              i !== sourceIndex && item.layer === layer,
                          )
                        ) {
                          return;
                        }
                        update({
                          layerChanges: value.layerChanges.map((item, i) =>
                            i === sourceIndex ? { ...item, layer } : item,
                          ),
                        });
                      }}
                    />
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {lockedByProject
                        ? `граница ${height.toFixed(2)} мм · из 3MF`
                        : `≈ с ${height.toFixed(2)} мм`}
                    </p>
                  </div>
                  <div className="space-y-1">
                    {lockedByProject ? (
                      <>
                        <span className="block text-sm leading-none font-medium">
                          Цвет рельефа
                        </span>
                        <FilamentColorSwatches
                          value={change.color}
                          ariaPrefix="Цвет рельефа"
                          onSelect={(color) =>
                            update({
                              layerChanges: value.layerChanges.map((item, i) =>
                                i === sourceIndex ? { ...item, color } : item,
                              ),
                            })
                          }
                        />
                      </>
                    ) : (
                      <>
                        <Label htmlFor={`layer-color-${index}`}>Цвет</Label>
                        <select
                          id={`layer-color-${index}`}
                          value={change.color}
                          onChange={(event) => {
                            const color = event.target.value as FilamentColorId;
                            update({
                              layerChanges: value.layerChanges.map((item, i) =>
                                i === sourceIndex ? { ...item, color } : item,
                              ),
                            });
                          }}
                          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                        >
                          {FILAMENT_COLORS.map((color) => (
                            <option key={color.id} value={color.id}>
                              {color.name}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Удалить смену цвета со слоя ${change.layer}`}
                    disabled={lockedByProject}
                    title={
                      lockedByProject
                        ? "Переход уже зашит в 3MF, поэтому его нельзя удалить"
                        : undefined
                    }
                    onClick={() =>
                      update({
                        layerChanges: value.layerChanges.filter(
                          (_, i) => i !== sourceIndex,
                        ),
                      })
                    }
                  >
                    <X />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        {!valid && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            Слои не должны повторяться и выходить за высоту модели.
          </p>
        )}
      </div>
    </div>
  );
}
