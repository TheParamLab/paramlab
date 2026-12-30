"use client";

import { cn } from "@paramlab/ui";
import { CheckCircle2, PackageCheck, SlidersHorizontal } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useState } from "react";
import { PRODUCTION_CYCLE } from "~/components/landing/data";
import { LayerReveal } from "~/components/landing/layer-reveal";

const STEP_ICONS = [SlidersHorizontal, CheckCircle2, PackageCheck];

export function ProductionCycle() {
  const [activeIndex, setActiveIndex] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  const progressPercent =
    activeIndex === 0 ? 33.33 : activeIndex === 1 ? 66.66 : 100;

  return (
    <section
      id="workflow"
      className="scroll-mt-16 border-b border-lab-border bg-lab-bg py-16 text-lab-text lg:py-28"
    >
      <div className="mx-auto max-w-360 px-5 sm:px-8 lg:px-12">
        <div className="grid items-center gap-6 md:grid-cols-2">
          <div>
            <h2 className="section-title">От модели до выдачи</h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-lab-muted">
              Принтер формирует деталь слой за слоем. После печати проверяем
              размеры, упаковываем изделие и передаём его в доставку.
            </p>
          </div>
          <figure className="relative overflow-hidden rounded-2xl bg-lab-elevated">
            <div className="relative mx-auto aspect-7/5 max-w-sm">
              <Image
                src="/precision/bushing1.webp"
                alt=""
                unoptimized
                fill
                className="object-contain opacity-20 grayscale"
              />
              <Image
                src="/precision/bushing1.webp"
                alt="Втулка с опорным фланцем"
                unoptimized
                fill
                className="motion-safe:supports-[animation-timeline:view()]:print-sample object-contain"
              />
            </div>
            <figcaption className="px-5 pb-4 font-mono text-xs text-lab-muted">
              Визуализация послойной печати · Втулка
            </figcaption>
          </figure>
        </div>

        {/* Горизонтальная линия прогресса */}
        <div className="mt-10">
          <div className="mb-6 flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-xs text-lab-muted tabular-nums">
              <span>Этапы заказа</span>
              <span className="text-lab-cyan">
                ЭТАП {activeIndex + 1} ИЗ {PRODUCTION_CYCLE.length}
              </span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-lab-border">
              <motion.div
                initial={false}
                animate={{ width: `${progressPercent}%` }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.36, ease: [0.22, 1, 0.36, 1] }
                }
                className="h-full rounded-full bg-brand"
              />
            </div>
          </div>

          <ol className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {PRODUCTION_CYCLE.map((item, idx) => {
              const Icon = STEP_ICONS[idx] ?? SlidersHorizontal;
              const isActive = idx <= activeIndex;
              return (
                <LayerReveal
                  as="li"
                  key={item.step}
                  delay={idx * 0.08}
                  onPointerEnter={() => setActiveIndex(idx)}
                  className={cn(
                    "flex h-full flex-col justify-between gap-5 rounded-2xl border p-5 transition-all duration-360 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    idx === activeIndex
                      ? "border-brand bg-lab-surface"
                      : "border-lab-border bg-lab-surface hover:border-lab-muted/50",
                  )}
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          aria-current={
                            idx === activeIndex ? "step" : undefined
                          }
                          onClick={() => setActiveIndex(idx)}
                          className={cn(
                            "flex size-9 items-center justify-center rounded-lg border font-mono text-sm font-bold tabular-nums transition-colors duration-240",
                            isActive
                              ? "border-brand-action bg-brand-action text-brand-action-foreground"
                              : "border-lab-border bg-lab-surface text-lab-muted",
                          )}
                        >
                          {item.step}
                        </button>
                        <Icon
                          className={cn(
                            "size-5",
                            idx === activeIndex
                              ? "text-brand-soft"
                              : "text-lab-cyan",
                          )}
                        />
                      </div>
                      <span className="rounded-md border border-lab-border bg-lab-surface px-2.5 py-1 font-mono text-xs font-semibold text-lab-cyan tabular-nums">
                        {item.metric}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2">
                      <h3 className="text-lg font-bold tracking-tight text-lab-text">
                        {item.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-lab-muted">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </LayerReveal>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
