"use client";

import { cn } from "@paramlab/ui";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  Grid3X3,
  Layers,
  Minus,
  Plus,
  Scale,
  Settings2,
  Sparkles,
  Tag,
} from "lucide-react";
import { useRef, useState } from "react";
import { CadViewport3D } from "~/components/landing/cad-viewport";
import { useCalculator } from "~/components/landing/calculator-context";
import {
  type DimensionKey,
  MATERIALS,
  PART_CATEGORIES,
  PART_TYPES,
  type PartCategoryId,
  type PartTypeId,
} from "~/components/landing/data";
import { SpringNumber } from "~/components/landing/layer-reveal";
import { ModelCatalogModal } from "~/components/landing/model-catalog-modal";
import { OrderSpecModal } from "~/components/landing/order-modal";
import {
  calcPrice,
  clampBore,
  estimateMass,
  isConcentricBorePart,
  SERIES_QUANTITY,
} from "~/components/landing/pricing";

const DIMENSION_KEYS: readonly DimensionKey[] = ["d1", "d2", "h"];

const TEMPLATE_ICONS: Record<PartTypeId, typeof Settings2> = {
  bushing: Layers,
  "spacer-ring": Layers,
  "din-box": Cpu,
  "junction-box": Cpu,
  gear: Settings2,
  "belt-pulley": Settings2,
  adapter: Layers,
  "flange-nozzle": Layers,
  "end-cap": Cpu,
  bracket: Settings2,
  "pipe-clamp": Settings2,
  organizer: Layers,
  "plant-tag": Tag,
};

const numberFmt = new Intl.NumberFormat("ru-RU");

function formatPrintTime(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} мин`;
  if (m === 0) return `${h} ч`;
  return `${h} ч ${m} мин`;
}

export function Hero() {
  const {
    partType,
    setPartType,
    materialId,
    setMaterialId,
    dimensions,
    setDimension,
    setDimensions,
    labelText,
    setLabelText,
    setActiveDimension,
    quantity,
    setQuantity,
    setOrderModalOpen,
    setCatalogModalOpen,
  } = useCalculator();

  const [cursorPos, setCursorPos] = useState({ x: 520, y: 320 });
  const [activeCategory, setActiveCategory] = useState<"all" | PartCategoryId>(
    "all",
  );
  const [editingDimText, setEditingDimText] = useState<
    Partial<Record<DimensionKey, string>>
  >({});

  function commitDimensionText(
    key: DimensionKey,
    rawText: string,
    min: number,
    max: number,
  ) {
    const trimmed = rawText.trim();
    setEditingDimText((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(min, Math.min(max, Math.round(parsed)));
    setDimension(key, clamped);
  }

  const part = PART_TYPES.find((p) => p.id === partType) ?? PART_TYPES[0];
  const material = MATERIALS.find((m) => m.id === materialId) ?? MATERIALS[0];

  const massGrams = estimateMass(partType, dimensions, material.density);
  const price = calcPrice({
    massGrams,
    rate: material.rate,
    quantity,
    extras: 0,
    maxDimensionMm:
      partType === "adapter"
        ? Math.max(dimensions.d1, dimensions.d2, dimensions.h)
        : Math.max(dimensions.d1, dimensions.h),
  });

  // Инженерная валидация параметров (контроль толщины стенки и посадки)
  const isConcentric = isConcentricBorePart(partType);
  const effectiveBore = isConcentric
    ? clampBore(dimensions.d1, dimensions.d2)
    : dimensions.d2;

  const rawWall = isConcentric
    ? (dimensions.d1 - effectiveBore) / 2
    : partType === "adapter" || partType === "flange-nozzle"
      ? 2.8
      : Math.min(dimensions.d1, dimensions.d2) * 0.08;

  const isWallClamped = isConcentric && effectiveBore < dimensions.d2;

  const isThinWallWarning =
    isWallClamped ||
    ((isConcentric || partType === "adapter" || partType === "flange-nozzle") &&
      rawWall < 3.5);

  const visibleTemplates =
    activeCategory === "all"
      ? PART_TYPES
      : PART_TYPES.filter((item) => item.categoryId === activeCategory);

  const templateTabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleTemplateKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const currentIndex = visibleTemplates.findIndex((t) => t.id === partType);
    const baseIndex = currentIndex === -1 ? 0 : currentIndex;
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex =
      (baseIndex + direction + visibleTemplates.length) %
      visibleTemplates.length;
    const nextId = visibleTemplates[nextIndex]?.id;
    if (nextId) {
      setPartType(nextId);
      templateTabRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <section
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setCursorPos({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
      }}
      className="relative overflow-hidden border-b border-lab-border bg-lab-bg text-lab-text"
    >
      {/* Базовая чертежная миллиметровка (opacity: 0.06) */}
      <div
        aria-hidden="true"
        className="bg-blueprint pointer-events-none absolute inset-0 opacity-[0.06]"
      />

      {/* Эффект светового стола: радиальная подсветка миллиметровки за курсором */}
      <div
        aria-hidden="true"
        style={{
          maskImage: `radial-gradient(480px circle at ${cursorPos.x}px ${cursorPos.y}px, black 0%, transparent 100%)`,
          WebkitMaskImage: `radial-gradient(480px circle at ${cursorPos.x}px ${cursorPos.y}px, black 0%, transparent 100%)`,
        }}
        className="bg-blueprint pointer-events-none absolute inset-0 opacity-[0.18] transition-opacity duration-300"
      />
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(560px circle at ${cursorPos.x}px ${cursorPos.y}px, color-mix(in srgb, var(--lab-cyan) 8%, transparent), color-mix(in srgb, var(--brand) 3%, transparent) 45%, transparent 80%)`,
        }}
        className="pointer-events-none absolute inset-0"
      />

      <section
        id="calculator"
        tabIndex={-1}
        aria-label="Параметрический 3D-конфигуратор"
        className="relative mx-auto max-w-7xl scroll-mt-16 px-4 pt-8 pb-16 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan sm:px-6 lg:px-8 lg:pt-12 lg:pb-20"
      >
        {/* Верхняя техническая строка состояния лаборатории */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-lab-border bg-lab-surface px-3 py-1 font-mono text-xs text-lab-muted">
            <span className="size-2 rounded-full bg-lab-ready shadow-[0_0_8px_var(--lab-ready)]" />
            <span>PARAMETRIC CAD ENGINE v4.2</span>
            <span className="text-lab-border">·</span>
            <span className="text-lab-cyan">ДОПУСК ±0.1 ММ</span>
          </div>
          <div className="hidden items-center gap-4 font-mono text-xs text-lab-muted sm:flex">
            <span>КАМЕРА: 320×320×300 ММ</span>
            <span className="text-lab-border">/</span>
            <span>ОТГРУЗКА: OZON</span>
          </div>
        </div>

        {/* 12-колоночная сетка: Левая колонка (Конфигуратор) + Правая колонка (3D CAD-вьюпорт) */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* ЛЕВАЯ КОЛОНКА (6 колонок) */}
          <div className="flex flex-col gap-6 lg:col-span-6">
            <div className="flex flex-col gap-3">
              <h1 className="text-3xl leading-[1.08] font-bold tracking-tight text-balance text-lab-text sm:text-4xl xl:text-[44px]">
                Готовые CAD-модели.{" "}
                <span className="text-lab-muted">
                  Без индивидуального проектирования
                </span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-lab-muted">
                Выберите изделие из библиотеки ParamLab и подберите типоразмер в
                допустимых пределах — CAD-ядро проверит геометрию и зафиксирует
                цену печати с точностью до{" "}
                <span className="font-mono text-lab-cyan">0.1 мм</span>. Новые
                модели по фото или описанию мы не создаем.
              </p>
            </div>

            {/* Панель управления параметрами */}
            <div className="flex flex-col gap-5 rounded-[24px] border border-lab-border bg-lab-surface p-5 sm:p-6">
              {/* 1. Навигация по большому каталогу CAD-шаблонов + категории + быстрые типоразмеры */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-medium tracking-wider text-lab-muted uppercase">
                      01 · Готовая модель ParamLab
                    </span>
                    <span className="rounded border border-lab-border bg-lab-bg px-1.5 py-0.5 font-mono text-[10px] text-lab-cyan tabular-nums">
                      {part.code}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCatalogModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-lab-cyan/45 bg-lab-cyan/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-lab-cyan transition-colors hover:border-lab-cyan hover:bg-lab-cyan/20 focus-visible:ring-2 focus-visible:ring-lab-cyan focus-visible:outline-none"
                  >
                    <Grid3X3 className="size-3.5" />
                    <span>Каталог моделей ({PART_TYPES.length})</span>
                  </button>
                </div>

                {/* Фильтр по инженерным рубрикам */}
                <fieldset
                  aria-label="Категории готовых моделей"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <button
                    type="button"
                    aria-pressed={activeCategory === "all"}
                    onClick={() => setActiveCategory("all")}
                    className={cn(
                      "rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                      activeCategory === "all"
                        ? "border-lab-cyan/60 bg-lab-cyan/15 font-semibold text-lab-cyan"
                        : "border-lab-border bg-lab-bg/70 text-lab-muted hover:border-lab-muted/40 hover:text-lab-text",
                    )}
                  >
                    Все ({PART_TYPES.length})
                  </button>
                  {PART_CATEGORIES.map((cat) => {
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setActiveCategory(cat.id)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                          active
                            ? "border-lab-cyan/60 bg-lab-cyan/15 font-semibold text-lab-cyan"
                            : "border-lab-border bg-lab-bg/70 text-lab-muted hover:border-lab-muted/40 hover:text-lab-text",
                        )}
                      >
                        {cat.shortLabel}
                      </button>
                    );
                  })}
                </fieldset>

                {/* Список моделей выбранной категории (сетка без вложенного скролла) */}
                <div
                  role="tablist"
                  aria-label="Выбор базового шаблона детали"
                  onKeyDown={handleTemplateKeyDown}
                  className="grid grid-cols-2 gap-1.5 sm:grid-cols-3"
                >
                  {visibleTemplates.map((item, idx) => {
                    const Icon = TEMPLATE_ICONS[item.id];
                    const selected = partType === item.id;
                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          templateTabRefs.current[idx] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setPartType(item.id)}
                        className={cn(
                          "flex items-center gap-2 rounded-[10px] border px-2.5 py-2 text-left text-xs font-medium transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                          selected
                            ? "border-brand bg-brand/15 text-lab-text shadow-[0_0_16px_var(--brand-glow)]"
                            : "border-lab-border bg-lab-bg/70 text-lab-muted hover:border-lab-muted/50 hover:text-lab-text",
                        )}
                      >
                        <Icon
                          className={cn(
                            "size-3.5 shrink-0",
                            selected ? "text-brand" : "text-lab-muted",
                          )}
                        />
                        <span className="truncate">{item.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Паспорт активной модели + быстрые типоразмеры */}
                <div className="flex flex-col gap-2 rounded-[12px] border border-lab-border bg-lab-bg/80 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-lab-text">
                        {part.label}
                      </p>
                      <p className="font-mono text-[11px] text-lab-muted">
                        {part.category} · {part.tolerance}
                      </p>
                    </div>
                  </div>

                  {part.presets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-lab-border/80 pt-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-lab-muted uppercase">
                        <Sparkles className="size-3 text-lab-cyan" />
                        Типоразмеры:
                      </span>
                      {part.presets.map((preset) => {
                        const presetLabelText =
                          "labelText" in preset ? preset.labelText : undefined;
                        const isCurrentPreset =
                          dimensions.d1 === preset.dimensions.d1 &&
                          dimensions.d2 === preset.dimensions.d2 &&
                          dimensions.h === preset.dimensions.h &&
                          (!presetLabelText ||
                            labelText.trim().toUpperCase() === presetLabelText);

                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setDimensions(preset.dimensions);
                              if (presetLabelText) {
                                setLabelText(presetLabelText);
                              }
                            }}
                            className={cn(
                              "rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors",
                              isCurrentPreset
                                ? "border-lab-cyan bg-lab-cyan/15 font-semibold text-lab-cyan"
                                : "border-lab-border bg-lab-surface text-lab-muted hover:border-lab-cyan/45 hover:text-lab-text",
                            )}
                          >
                            {preset.title}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Выбор материала: PETG, ABS, PA12 Nylon, PETG-CF */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-medium tracking-wider text-lab-muted uppercase">
                    02 · Инженерный полимер
                  </span>
                  <span className="font-mono text-[11px] text-lab-muted tabular-nums">
                    ρ = {material.density} г/см³ · {material.temp}
                  </span>
                </div>
                <fieldset
                  aria-label="Выбор материала печати"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {MATERIALS.map((item) => {
                    const selected = materialId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setMaterialId(item.id)}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-[12px] border p-2.5 text-left transition-all duration-240 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                          selected
                            ? "border-lab-cyan bg-lab-cyan/10 text-lab-text"
                            : "border-lab-border bg-lab-bg/60 text-lab-muted hover:border-lab-muted/40 hover:text-lab-text",
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="font-mono text-xs font-semibold text-lab-text">
                            {item.code}
                          </span>
                          <span
                            aria-hidden="true"
                            className="size-2.5 rounded-full border border-lab-text/30"
                            style={{ backgroundColor: item.color }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-lab-muted tabular-nums">
                          {item.rate} ₽/г · {item.temp}
                        </span>
                      </button>
                    );
                  })}
                </fieldset>
              </div>

              {/* 3. Три тактильных слайдера параметров (D, T, H) + опциональная надпись */}
              <div className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-medium tracking-wider text-lab-muted uppercase">
                    03 · Геометрия детали (шаг 1.0 мм)
                  </span>
                  <span className="font-mono text-[11px] text-lab-ready">
                    Сетка замкнута
                  </span>
                </div>

                {"textParam" in part && part.textParam && (
                  <div className="flex flex-col gap-2 rounded-[12px] border border-lab-cyan/40 bg-lab-bg/85 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="param-text-input"
                        className="flex items-center gap-2 text-xs font-medium text-lab-text sm:text-sm"
                      >
                        <span className="inline-flex h-5 items-center justify-center rounded border border-brand/50 bg-brand/15 px-1.5 font-mono text-[10px] font-bold text-brand">
                          {part.textParam.code}
                        </span>
                        <span>{part.textParam.label}</span>
                      </label>
                      <span className="font-mono text-[11px] text-lab-muted tabular-nums">
                        {labelText.trim().length} / {part.textParam.maxLength}{" "}
                        симв.
                      </span>
                    </div>

                    <input
                      id="param-text-input"
                      type="text"
                      maxLength={part.textParam.maxLength}
                      value={labelText}
                      onChange={(e) =>
                        setLabelText(e.target.value.toUpperCase())
                      }
                      placeholder={part.textParam.placeholder}
                      className="h-10 w-full rounded-lg border border-lab-border bg-lab-surface px-3 font-mono text-sm font-bold tracking-wider text-lab-text uppercase placeholder:text-lab-muted/50 focus:border-lab-cyan focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="font-mono text-[10px] text-lab-muted">
                        Быстрый выбор:
                      </span>
                      {part.textParam.presets.map((presetWord) => {
                        const active =
                          labelText.trim().toUpperCase() === presetWord;
                        return (
                          <button
                            key={presetWord}
                            type="button"
                            onClick={() => setLabelText(presetWord)}
                            className={cn(
                              "rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors",
                              active
                                ? "border-brand bg-brand/20 text-brand"
                                : "border-lab-border bg-lab-surface text-lab-muted hover:border-lab-cyan/50 hover:text-lab-text",
                            )}
                          >
                            {presetWord}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {DIMENSION_KEYS.map((key) => {
                  const meta = part.dimensions[key];
                  const val = dimensions[key];
                  const percent = Math.round(
                    ((val - meta.min) / (meta.max - meta.min)) * 100,
                  );

                  return (
                    <div
                      key={key}
                      className="flex flex-col gap-1.5 rounded-[12px] border border-lab-border bg-lab-bg/75 px-3.5 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`param-slider-${key}`}
                          className="flex items-center gap-2 text-xs font-medium text-lab-text sm:text-sm"
                        >
                          <span className="inline-flex size-5 items-center justify-center rounded border border-lab-cyan/40 bg-lab-cyan/10 font-mono text-[11px] font-bold text-lab-cyan">
                            {meta.code}
                          </span>
                          <span>{meta.label}</span>
                        </label>
                        <div className="flex items-center gap-1 rounded-md border border-lab-border bg-lab-surface px-2 py-0.5 font-mono text-xs font-semibold text-lab-text tabular-nums focus-within:border-lab-cyan">
                          <input
                            type="number"
                            aria-label={`${meta.label}, ${meta.unit}`}
                            min={meta.min}
                            max={meta.max}
                            step={meta.step}
                            value={editingDimText[key] ?? String(val)}
                            onFocus={() => {
                              setActiveDimension(key);
                              setEditingDimText((prev) => ({
                                ...prev,
                                [key]: String(val),
                              }));
                            }}
                            onBlur={(e) => {
                              setActiveDimension(null);
                              commitDimensionText(
                                key,
                                e.currentTarget.value,
                                meta.min,
                                meta.max,
                              );
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitDimensionText(
                                  key,
                                  e.currentTarget.value,
                                  meta.min,
                                  meta.max,
                                );
                                e.currentTarget.blur();
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                setEditingDimText((prev) => {
                                  const next = { ...prev };
                                  delete next[key];
                                  return next;
                                });
                                e.currentTarget.blur();
                              }
                            }}
                            onChange={(e) => {
                              const nextText = e.target.value;
                              setEditingDimText((prev) => ({
                                ...prev,
                                [key]: nextText,
                              }));
                            }}
                            className="w-12 bg-transparent text-right font-mono text-xs font-semibold text-lab-text focus:outline-none"
                          />
                          <span className="text-[11px] text-lab-muted">
                            {meta.unit}
                          </span>
                        </div>
                      </div>

                      <input
                        id={`param-slider-${key}`}
                        type="range"
                        min={meta.min}
                        max={meta.max}
                        step={meta.step}
                        value={val}
                        onChange={(e) =>
                          setDimension(key, Number(e.target.value))
                        }
                        onPointerEnter={() => setActiveDimension(key)}
                        onPointerLeave={() => setActiveDimension(null)}
                        onFocus={() => setActiveDimension(key)}
                        onBlur={() => setActiveDimension(null)}
                        style={{
                          background: `linear-gradient(to right, var(--brand) 0%, var(--brand) ${percent}%, var(--lab-border) ${percent}%, var(--lab-border) 100%)`,
                        }}
                        className="lab-slider my-1 h-1.5 w-full rounded-full"
                      />

                      <div className="flex justify-between font-mono text-[10px] text-lab-muted tabular-nums">
                        <span>min {meta.min} мм</span>
                        <span>max {meta.max} мм</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 4. Валидация параметров в реальном времени */}
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "flex items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5 text-xs transition-colors duration-240",
                  isThinWallWarning
                    ? "border-brand/50 bg-brand/10 text-lab-text"
                    : "border-lab-ready/30 bg-lab-ready/10 text-lab-text",
                )}
              >
                {isThinWallWarning ? (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-brand" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-lab-ready" />
                )}
                <div className="font-mono text-xs leading-relaxed tabular-nums">
                  {isWallClamped ? (
                    <span>
                      <strong className="text-brand">
                        Контроль тонкой стенки:
                      </strong>{" "}
                      внутренний канал автоматически ограничен до{" "}
                      {clampBore(dimensions.d1, dimensions.d2)} мм (минимальная
                      стенка 2.0 мм).
                    </span>
                  ) : isThinWallWarning ? (
                    <span>
                      <strong className="text-brand">
                        Предупреждение CAD:
                      </strong>{" "}
                      расчетная стенка {rawWall.toFixed(1)} мм тоньше
                      рекомендуемых 3.5 мм для силовых узлов. Рекомендуем
                      полимер PA12 или PETG-CF.
                    </span>
                  ) : (
                    <span>
                      <strong className="text-lab-ready">
                        Геометрия валидна:
                      </strong>{" "}
                      толщина стенки {rawWall.toFixed(1)} мм гарантирует
                      монолитное спекание периметров без деформации.
                    </span>
                  )}
                </div>
              </div>

              {/* 5. Блок расчета в реальном времени + CTA */}
              <div className="flex flex-col gap-4 rounded-[16px] border border-lab-border bg-lab-bg p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="font-mono text-[11px] tracking-wider text-lab-muted uppercase">
                      Финальная стоимость
                    </span>
                    <div
                      aria-live="polite"
                      className="mt-0.5 flex items-baseline gap-2"
                    >
                      <SpringNumber
                        value={price.total}
                        suffix=" ₽"
                        className="text-3xl font-bold tracking-tight text-lab-text sm:text-4xl"
                      />
                      {price.series && (
                        <span className="rounded border border-lab-ready/40 bg-lab-ready/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-lab-ready">
                          −20% серия
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Счетчик тиража */}
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-mono text-[10px] text-lab-muted uppercase">
                      Партия (от {SERIES_QUANTITY} шт. −20%)
                    </span>
                    <div className="flex h-9 items-center rounded-lg border border-lab-border bg-lab-surface">
                      <button
                        type="button"
                        aria-label="Уменьшить количество"
                        disabled={quantity <= 1}
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        className="flex size-9 items-center justify-center text-lab-muted transition-colors hover:text-lab-text disabled:opacity-40"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-10 text-center font-mono text-xs font-semibold text-lab-text tabular-nums">
                        {quantity} шт
                      </span>
                      <button
                        type="button"
                        aria-label="Увеличить количество"
                        onClick={() => setQuantity(Math.min(200, quantity + 1))}
                        className="flex size-9 items-center justify-center text-lab-muted transition-colors hover:text-lab-text"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Метрики массы и времени печати */}
                <div className="grid grid-cols-2 gap-2.5 border-t border-lab-border pt-3 font-mono text-xs tabular-nums">
                  <div className="flex items-center gap-2 rounded-lg border border-lab-border/70 bg-lab-surface/60 px-3 py-2">
                    <Scale className="size-4 shrink-0 text-lab-cyan" />
                    <div>
                      <p className="text-[10px] text-lab-muted">
                        Расчетная масса
                      </p>
                      <p className="font-semibold text-lab-text">
                        {numberFmt.format(price.totalMass)} г ({material.code})
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-lab-border/70 bg-lab-surface/60 px-3 py-2">
                    <Clock className="size-4 shrink-0 text-brand" />
                    <div>
                      <p className="text-[10px] text-lab-muted">Время печати</p>
                      <p className="font-semibold text-lab-text">
                        ~{formatPrintTime(price.printHours)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Главная CTA-кнопка с border-beam */}
                <button
                  type="button"
                  onClick={() => setOrderModalOpen(true)}
                  className="cta-border-beam flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-brand px-6 text-base font-bold text-brand-foreground shadow-[0_0_25px_var(--brand-glow-strong)] transition-transform duration-240 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan active:scale-[0.99]"
                >
                  <span>Заказать печать</span>
                  <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          </div>

          {/* ПРАВАЯ КОЛОНКА: Интерактивный 3D CAD-вьюпорт (6 колонок) */}
          <div className="min-w-0 lg:sticky lg:top-20 lg:col-span-6">
            <CadViewport3D />
          </div>
        </div>
      </section>

      {/* Модальное окно каталога параметрических CAD-моделей */}
      <ModelCatalogModal />

      {/* Модальное окно спецификации и доставки (Ozon) */}
      <OrderSpecModal />
    </section>
  );
}
