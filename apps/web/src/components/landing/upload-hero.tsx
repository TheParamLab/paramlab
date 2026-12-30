"use client";

import { paths } from "@paramlab/config";
import { cn } from "@paramlab/ui";
import {
  calcPartPrice,
  DELIVERY_MIN_RUB,
  estimateMassFromVolume,
  MIN_ORDER_RUB,
} from "@paramlab/validators";
import { ArrowDownRight, PackageOpen, Truck, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { PartModelViewer } from "~/components/parts/part-model-viewer";
import type { ModelMesh } from "~/lib/model-mesh";
import { parseStl, STL_PARSE_MAX_BYTES } from "~/lib/stl";

const DELIVERY_RUB = DELIVERY_MIN_RUB;

const rubFmt = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});
const numFmt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

interface Estimate {
  mesh: ModelMesh;
  fileName: string;
  size: [number, number, number];
  massGrams: number;
  printRub: number;
  smallPart: boolean;
}

/**
 * Первый экран лендинга: загрузка своей STL — мгновенная цена в браузере
 * по тем же тарифам, что считает сервер (пакет @paramlab/validators).
 * Файл никуда не уходит до регистрации: разбор локальный.
 */
export function UploadHero() {
  const attemptRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  async function analyze(file: File) {
    const attempt = ++attemptRef.current;
    setError(null);
    setEstimate(null);
    if (!file.name.toLowerCase().endsWith(".stl")) {
      setError(
        "Пока считаем цену только по STL — остальные форматы принимаем в кабинете.",
      );
      return;
    }
    if (file.size > STL_PARSE_MAX_BYTES) {
      setError(
        "Файл крупнее 25 МБ — загрузите его в кабинете, там посчитаем вручную.",
      );
      return;
    }
    const buffer = await file.arrayBuffer().catch(() => null);
    if (attempt !== attemptRef.current) return;
    const mesh = buffer && parseStl(buffer);
    if (!mesh) {
      setError(
        "Не удалось прочитать STL — файл повреждён или имеет нестандартный формат. Загрузите его в кабинете.",
      );
      return;
    }
    const massGrams = estimateMassFromVolume(mesh.volumeCm3, "petg");
    const price = calcPartPrice({
      massGrams,
      materialId: "petg",
      quantity: 1,
      channel: "custom",
    });
    setEstimate({
      mesh: { ...mesh, colors: null },
      fileName: file.name,
      size: mesh.size,
      massGrams,
      printRub: price.total,
      smallPart: price.smallPart,
    });
  }

  const total = estimate ? estimate.printRub + DELIVERY_RUB : null;

  return (
    <section
      id="top"
      aria-labelledby="upload-hero-title"
      className={cn(
        "mx-auto grid max-w-360 scroll-mt-20 items-center gap-6 px-5 py-12 sm:px-8 lg:grid-cols-[49fr_51fr] lg:px-12 lg:py-16 xl:py-20",
        dragOver &&
          "rounded-2xl outline-2 -outline-offset-4 outline-dashed outline-brand",
      )}
      onDragOver={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(event) => {
        if (
          !(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )
        )
          setDragOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        const file = event.dataTransfer.files[0];
        if (file) void analyze(file);
      }}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-3 font-mono text-xs font-medium tracking-widest uppercase text-lab-muted">
          <span className="h-0.5 w-8 bg-brand" />
          3D-печать на заказ
        </p>
        <h1
          id="upload-hero-title"
          className="mt-6 text-[clamp(1.9rem,10.1vw,4.6rem)] leading-[1.04] font-semibold tracking-[-0.055em] lg:text-[clamp(3rem,5.05vw,4.6rem)]"
        >
          Ваша модель.
          <br />
          Реальная деталь<span className="text-brand">.</span>
        </h1>
        {!estimate && (
          <p className="mt-6 max-w-md text-lg leading-relaxed text-lab-muted">
            Узнайте стоимость печати по готовой 3D-модели. Напечатаем деталь и
            доставим в пункт выдачи Ozon.
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-2 sm:mt-8 sm:gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-13 items-center justify-center gap-2 rounded-lg bg-brand-action px-3 text-sm font-semibold text-brand-action-foreground transition-colors hover:bg-brand-action-hover sm:px-6 sm:text-base"
          >
            <Upload size={19} />
            {estimate ? "Заменить STL" : "Загрузить STL"}
          </button>
          <a
            href="#templates"
            className="inline-flex h-13 items-center justify-center gap-2 rounded-lg border border-lab-border-strong px-3 text-sm font-medium transition-colors hover:bg-lab-surface sm:px-5 sm:text-base"
          >
            Готовые изделия
            <ArrowDownRight size={18} />
          </a>
        </div>
        <input
          ref={inputRef}
          aria-label="Выбрать STL"
          type="file"
          accept=".stl"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void analyze(file);
            event.target.value = "";
          }}
        />
        {!estimate && (
          <>
            <p className="mt-5 text-sm font-medium">
              От {MIN_ORDER_RUB.custom} ₽ · Расчёт без регистрации
            </p>
            <p className="mt-2 max-w-md text-sm text-lab-muted">
              Перетащите STL до 25 МБ сюда — расчёт идёт в браузере. STEP и 3MF
              принимаем в{" "}
              <Link
                className="underline underline-offset-4"
                href={paths.parts.root}
              >
                кабинете
              </Link>
              . По фото и эскизам не моделируем.
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}

        {estimate && total != null && (
          <div
            aria-live="polite"
            className="mt-5 flex w-full min-w-0 flex-col gap-4 rounded-2xl border border-lab-border-strong bg-lab-surface p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p
                className="max-w-full truncate font-medium"
                title={estimate.fileName}
              >
                {estimate.fileName}
              </p>
              <p className="font-mono text-sm text-lab-muted">
                {estimate.size.map((v) => numFmt.format(v)).join(" × ")} мм ·{" "}
                {numFmt.format(estimate.massGrams)} г PETG
              </p>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-lab-muted">
                  Печать{estimate.smallPart ? " · входной тариф" : ""}
                </span>
                <span className="font-mono">
                  {rubFmt.format(estimate.printRub)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="flex items-center gap-1.5 text-lab-muted">
                  <Truck className="size-4" aria-hidden /> Доставка до ПВЗ Ozon
                </span>
                <span className="font-mono">
                  от {rubFmt.format(DELIVERY_RUB)}
                </span>
              </div>
              <div className="flex justify-between border-t border-lab-border-strong pt-2 text-base font-medium">
                <span>Итого под ключ, от</span>
                <span className="font-mono text-xl text-lab-cyan">
                  {rubFmt.format(total)}
                </span>
              </div>
            </div>
            <Link
              href={paths.parts.root}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-action px-6 font-medium text-brand-action-foreground transition-colors duration-240 hover:bg-brand-action-hover"
            >
              <PackageOpen className="size-5" aria-hidden />
              Заказать печать этой детали
            </Link>
            <p className="text-center text-xs text-lab-muted">
              Предварительная оценка по объему модели. Понадобится бесплатная
              регистрация — файл вы загрузите ещё раз в личном кабинете, оплата
              картой через YooKassa.
            </p>
          </div>
        )}
      </div>
      {estimate ? (
        <PartModelViewer
          reveal
          className="w-full rounded-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500"
          mesh={estimate.mesh}
          label={estimate.fileName}
        />
      ) : (
        <StudioPart />
      )}
    </section>
  );
}

function StudioPart() {
  return (
    <figure
      className="relative mx-auto aspect-6/5 w-full max-w-2xl select-none"
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty(
          "--tilt",
          `${((event.clientX - box.left) / box.width - 0.5) * 8}deg`,
        );
      }}
      onPointerLeave={(event) =>
        event.currentTarget.style.removeProperty("--tilt")
      }
    >
      <div className="absolute inset-0 rounded-full bg-[radial-gradient(ellipse,var(--lab-border),transparent_70%)] dark:bg-[radial-gradient(ellipse,#454a52,transparent_70%)]" />
      <div className="absolute inset-x-[18%] bottom-[8%] h-[12%] rounded-[50%] bg-black/25 blur-xl" />
      <Image
        priority
        unoptimized
        src="/precision/drive.webp"
        width={1440}
        height={1240}
        alt="Графитовая шестерня с оранжевой вставкой"
        className="motion-safe:studio-part absolute inset-0 size-full object-contain"
      />
      <svg
        viewBox="0 0 600 500"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full fill-none stroke-lab-muted/60"
      >
        <path d="M24 24h16m-8-8v16M560 24h16m-8-8v16M24 470h16m-8-8v16M560 470h16m-8-8v16" />
        <path
          d="M46 293v103m508-103v103M46 385h54m400 0h54"
          strokeDasharray="3 5"
        />
        <path
          d="M40 391l12-12m496 12 12-12M347 145l138-74h73"
          className="stroke-brand"
          strokeWidth="1.5"
        />
        <circle cx="347" cy="145" r="4" className="fill-brand stroke-white" />
        <text
          x="554"
          y="61"
          textAnchor="end"
          className="fill-lab-text stroke-none font-mono text-sm"
        >
          PA12
        </text>
      </svg>
      <figcaption className="absolute inset-x-[10%] bottom-[4%] flex justify-between font-mono text-[10px] text-lab-muted sm:text-xs">
        <span>PL–01 / Шестерня</span>
        <span>Ø 76 мм</span>
      </figcaption>
    </figure>
  );
}
