"use client";

import { Button, cn, Input, Label } from "@paramlab/ui";
import {
  COLOR_CHANGE_PRICE_RUB,
  FILAMENT_COLORS,
  type FilamentColorId,
  getFilamentColor,
  MAX_LAYER_COLOR_CHANGES,
  PRINT_LAYER_HEIGHT_MM,
  type PrintColorConfig,
  sortedLayerChanges,
} from "@paramlab/validators";
import { Plus, X } from "lucide-react";
import type { CSSProperties } from "react";

export function PrintColorEditor({
  value,
  onChange,
  heightMm,
}: {
  value: PrintColorConfig;
  onChange: (value: PrintColorConfig) => void;
  heightMm: number | null;
}) {
  const maxLayer =
    heightMm != null
      ? Math.max(1, Math.ceil(heightMm / PRINT_LAYER_HEIGHT_MM))
      : 1000;
  const changes = sortedLayerChanges(value);
  const uniqueLayers = new Set(changes.map((change) => change.layer));
  const valid =
    uniqueLayers.size === changes.length &&
    changes.every((change) => change.layer <= maxLayer);

  function update(next: Partial<PrintColorConfig>) {
    onChange({
      baseColor: next.baseColor ?? value.baseColor,
      layerChanges: sortedLayerChanges({
        baseColor: value.baseColor,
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

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Label>Цвета печати</Label>
        <span className="text-xs text-muted-foreground">
          слой {PRINT_LAYER_HEIGHT_MM} мм
        </span>
      </div>

      <div className="rounded-xl border p-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">Основной цвет</span>
          <span className="text-sm font-medium">
            {getFilamentColor(value.baseColor).name}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {FILAMENT_COLORS.map((color) => {
            const active = color.id === value.baseColor;
            return (
              <button
                key={color.id}
                type="button"
                title={color.name}
                aria-label={`Основной цвет: ${color.name}`}
                aria-pressed={active}
                onClick={() => update({ baseColor: color.id })}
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
      </div>

      <div className="rounded-xl border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">Смена цвета по слоям</p>
            <p className="text-xs text-muted-foreground">
              Новый цвет начинается с указанного слоя и идёт до следующей смены.
              Каждый переход: +{COLOR_CHANGE_PRICE_RUB} ₽.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={changes.length >= MAX_LAYER_COLOR_CHANGES || maxLayer < 2}
            onClick={addChange}
          >
            <Plus data-icon="inline-start" />
            Добавить
          </Button>
        </div>

        {changes.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {changes.map((change, index) => {
              const height = (change.layer - 1) * PRINT_LAYER_HEIGHT_MM;
              const sourceIndex = value.layerChanges.indexOf(change);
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
                      ≈ {height.toFixed(1)} мм
                    </p>
                  </div>
                  <div className="space-y-1">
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
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Удалить смену цвета со слоя ${change.layer}`}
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
