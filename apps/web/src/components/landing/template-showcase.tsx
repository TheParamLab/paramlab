"use client";

import { cn } from "@paramlab/ui";
import { ArrowUpRight, Search, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { CalculatorTrigger } from "~/components/landing/calculator-context";
import {
  MATERIALS,
  PART_TYPES,
  type ParametricTemplateCard,
  TEMPLATE_SHOWCASE,
} from "~/components/landing/data";
import { LayerReveal } from "~/components/landing/layer-reveal";
import { calcPrice, estimateMass } from "~/components/landing/pricing";

const priceFmt = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});

function showcasePriceRub(item: ParametricTemplateCard) {
  const material =
    MATERIALS.find((entry) => entry.code === item.materialCode) ?? MATERIALS[0];
  const massGrams = estimateMass(
    item.partType,
    item.presetDimensions,
    material.density,
  );
  return calcPrice({
    massGrams,
    rate: material.rate,
    quantity: 1,
    extras: 0,
    maxDimensionMm: Math.max(
      item.presetDimensions.d1,
      item.presetDimensions.d2,
      item.presetDimensions.h,
    ),
  }).total;
}

function fixedSpecs(item: ParametricTemplateCard) {
  const part =
    PART_TYPES.find((entry) => entry.id === item.partType) ?? PART_TYPES[0];
  return [
    {
      code: part.dimensions.d1.code,
      value: `${item.presetDimensions.d1} мм`,
    },
    {
      code: part.dimensions.d2.code,
      value: `${item.presetDimensions.d2} мм`,
    },
    { code: part.dimensions.h.code, value: `${item.presetDimensions.h} мм` },
  ];
}

export function TemplateShowcase() {
  const [expanded, setExpanded] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const categories = Array.from(
    new Set(TEMPLATE_SHOWCASE.map((item) => item.category)),
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTemplates = TEMPLATE_SHOWCASE.filter((item) => {
    if (selectedCategory !== "all" && item.category !== selectedCategory) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.description.toLowerCase().includes(normalizedQuery) ||
      item.code.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      item.materialCode.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <section
      id="templates"
      className="scroll-mt-16 border-b border-lab-border bg-lab-surface py-16 text-lab-text lg:py-28"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <h2 className="section-title">Готовые изделия</h2>
          <p className="max-w-md text-lab-muted">
            Выберите модель, чтобы изменить размеры и материал. На карточках —
            визуализации деталей.
          </p>
        </div>
        <div className="mt-8 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <select
            aria-label="Категория изделий"
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
            className="h-11 w-full rounded-lg border bg-lab-bg px-3 text-sm sm:hidden"
          >
            <option value="all">
              Все изделия ({TEMPLATE_SHOWCASE.length})
            </option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
            <button
              type="button"
              aria-pressed={selectedCategory === "all"}
              onClick={() => setSelectedCategory("all")}
              className={cn(
                "rounded-lg border px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                selectedCategory === "all"
                  ? "border-lab-text bg-lab-text text-lab-bg"
                  : "border-lab-border bg-lab-bg text-lab-muted hover:border-lab-muted/50 hover:text-lab-text",
              )}
            >
              Все изделия ({TEMPLATE_SHOWCASE.length})
            </button>
            {categories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(category)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                    active
                      ? "border-lab-text bg-lab-text text-lab-bg"
                      : "border-lab-border bg-lab-bg text-lab-muted hover:border-lab-muted/50 hover:text-lab-text",
                  )}
                >
                  {category}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-lab-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по изделиям"
              aria-label="Поиск готового изделия"
              className="h-11 w-full rounded-lg border border-lab-border bg-lab-bg pr-8 pl-9 text-sm text-lab-text placeholder:text-lab-muted focus:border-lab-cyan focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Очистить поиск"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-lab-muted hover:text-lab-text"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredTemplates
            .slice(
              0,
              expanded || normalizedQuery || selectedCategory !== "all"
                ? undefined
                : 3,
            )
            .map((item, idx) => (
              <LayerReveal key={item.id} delay={(idx % 3) * 0.06}>
                <article className="group relative flex h-full flex-col">
                  <div className="relative aspect-7/5 overflow-hidden rounded-2xl bg-lab-inset dark:bg-lab-elevated">
                    <div className="absolute bottom-[12%] left-1/4 h-[12%] w-1/2 rounded-[50%] bg-black/25 blur-md" />
                    {[0, 1].map((view) => (
                      <Image
                        key={view}
                        src={`/precision/${item.partType}${view}.webp`}
                        width={700}
                        height={500}
                        unoptimized
                        alt=""
                        className={cn(
                          "absolute inset-0 size-full object-contain p-4 transition-opacity duration-500",
                          view === 0
                            ? "group-focus-within:opacity-0 group-hover:opacity-0"
                            : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100",
                        )}
                      />
                    ))}
                    <span className="absolute top-4 left-4 font-mono text-xs text-lab-muted">
                      {item.code}
                    </span>
                  </div>
                  <h3 className="mt-5 text-xl leading-tight font-semibold tracking-tight">
                    {item.title}
                  </h3>
                  <p className="mt-2 mb-4 font-mono text-xs text-lab-muted">
                    {item.materialCode} ·{" "}
                    {fixedSpecs(item)
                      .map((spec) => `${spec.code} ${spec.value}`)
                      .join(" · ")}
                  </p>
                  <CalculatorTrigger
                    tab="generator"
                    partType={item.partType}
                    presetDimensions={item.presetDimensions}
                    materialCode={item.materialCode}
                    presetLabelText={item.presetLabelText}
                    className="mt-auto flex w-full items-center justify-between border-t py-3 font-medium after:absolute after:inset-0 hover:text-brand-soft"
                  >
                    <span className="sr-only">Настроить {item.title} — </span>
                    {priceFmt.format(showcasePriceRub(item))}
                    <ArrowUpRight className="size-5 text-brand-soft" />
                  </CalculatorTrigger>
                </article>
              </LayerReveal>
            ))}
        </div>
        {!filteredTemplates.length && (
          <p role="status" className="text-lab-muted">
            Нет подходящих изделий. Измените запрос или категорию.
          </p>
        )}
        {!expanded && !normalizedQuery && selectedCategory === "all" && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="mx-auto mt-8 block rounded-lg border border-lab-border-strong px-6 py-3 font-medium hover:bg-lab-inset"
          >
            Показать все изделия ({TEMPLATE_SHOWCASE.length})
          </button>
        )}
      </div>
    </section>
  );
}
