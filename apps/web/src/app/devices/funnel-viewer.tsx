"use client";
import { cn } from "@paramlab/ui";
import {
  Box,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { FunnelControl } from "./funnel-control";
import { cartridges, steps } from "./funnel-parts";
import type { createViewer } from "./funnel-scene";

const tools =
  "flex cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/30 p-2.5 hover:bg-white/15 disabled:opacity-40";
const button =
  "rounded-xl border border-white/20 px-3 py-2.5 text-sm font-medium cursor-pointer hover:bg-white/10 disabled:opacity-45 disabled:cursor-default";
export function FunnelViewer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<Awaited<ReturnType<typeof createViewer>> | null>(null);
  const [load, setLoad] = useState("wait");
  const [step, setStep] = useState(0);
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const controller = new AbortController();
    const loadViewer = () => {
      import("./funnel-scene")
        .then(({ createViewer }) => createViewer(el, controller.signal))
        .then((api) => {
          if (controller.signal.aborted) return;
          viewer.current = api;
          setLoad("ready");
        })
        .catch(() => {
          if (!controller.signal.aborted) setLoad("error");
        });
    };
    let observer: IntersectionObserver | undefined;
    if (attempt === 0) {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer?.disconnect();
          loadViewer();
        },
        { rootMargin: "450px" },
      );
      observer.observe(el);
    } else {
      loadViewer();
    }
    return () => {
      observer?.disconnect();
      controller.abort();
      viewer.current = null;
    };
  }, [attempt]);
  const locked = busy || running || load !== "ready";
  function go(to: number, cartridge = index) {
    if (locked || !viewer.current) return;
    if (window.innerWidth < 1024)
      canvas.current?.scrollIntoView({ block: "start", behavior: "instant" });
    setBusy(true);
    viewer.current.move(to, cartridge, setStep, () => {
      setStep(to);
      setIndex(cartridge);
      setBusy(false);
    });
  }
  const stage = steps[step] ?? steps[0];
  const selected = cartridges[index];
  return (
    <section
      id="model"
      aria-label="Интерактивная 3D-модель"
      className="mt-14 scroll-mt-5 border-t border-lab-border pt-10"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Заливка и разборка в 3D
        </h2>
        <span className="font-mono text-xs tracking-widest text-lab-cyan">
          DF24F / GRAVITY
        </span>
      </div>
      <div className="grid overflow-clip rounded-3xl bg-[#0b1117] text-white lg:grid-cols-[1.4fr_1fr]">
        <div className="relative min-h-[312px] bg-[radial-gradient(ellipse_at_48%_44%,#4a5861,#121c25_74%)] max-lg:h-[min(88vw,48svh)] lg:sticky lg:top-4 lg:h-[min(78vh,730px)] lg:min-h-[550px]">
          <canvas
            key={attempt}
            data-attempt={attempt}
            ref={canvas}
            aria-label="Модель DF24F. Вращайте мышью или пальцем, масштабируйте колёсиком или двумя пальцами."
            className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
          />
          <span className="pointer-events-none absolute top-4 right-5 flex items-center gap-2 font-mono text-xs text-white/80">
            <Box size={16} />
            360° · {selected?.id}
          </span>
          {load === "ready" ? (
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
              <button
                className={tools}
                type="button"
                aria-label="Вращать влево"
                onClick={() => viewer.current?.rotate(-Math.PI / 6)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                className={tools}
                type="button"
                aria-label="Отдалить"
                onClick={() => viewer.current?.zoom(0.8)}
              >
                <ZoomOut size={18} />
              </button>
              <button
                className={tools}
                type="button"
                aria-label="Исходный ракурс"
                onClick={() => viewer.current?.reset()}
              >
                <RotateCcw size={18} />
              </button>
              <button
                className={tools}
                type="button"
                aria-label="Приблизить"
                onClick={() => viewer.current?.zoom(1.25)}
              >
                <ZoomIn size={18} />
              </button>
              <button
                className={tools}
                type="button"
                aria-label="Вращать вправо"
                onClick={() => viewer.current?.rotate(Math.PI / 6)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : (
            <div
              role="status"
              className="absolute inset-0 grid place-items-center p-8 text-center"
            >
              {load === "wait" ? (
                "Загружаем 3D-модель…"
              ) : (
                <div>
                  Для просмотра нужен WebGL 2. Схема разборки доступна в
                  дневнике ниже.
                  <br />
                  <button
                    type="button"
                    className={button}
                    onClick={() => {
                      setLoad("wait");
                      setAttempt(attempt + 1);
                    }}
                  >
                    Повторить
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-4 p-4 sm:p-6">
          {step === 0 && !busy && load === "ready" && (
            <FunnelControl
              module={selected}
              viewer={viewer}
              canvas={canvas}
              setRunning={setRunning}
            />
          )}
          <div className="flex flex-col gap-3 border-t border-white/15 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs tracking-widest text-cyan-300">
                ЭТАП {step + 1} / {steps.length}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={tools}
                  aria-label="Предыдущий этап"
                  disabled={locked || step === 0}
                  onClick={() => go(step - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  type="button"
                  className={tools}
                  aria-label="Следующий этап"
                  disabled={locked || step === 8}
                  onClick={() => go(step + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
            {step !== 0 && (
              <div aria-live="polite" className="min-h-36">
                <h3 className="mb-2 text-2xl font-semibold">{stage[0]}</h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  {stage[1]}
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["Снять ручку", 2],
                  ["Разобрать", 7],
                  ["Очистка", 8],
                  ["Собрать", 0],
                ] as const
              ).map(([label, num]) => (
                <button
                  type="button"
                  className={button}
                  key={label}
                  disabled={locked || step === num}
                  onClick={() => go(num)}
                >
                  {label}
                </button>
              ))}
            </div>
            {busy && (
              <button
                type="button"
                className="cursor-pointer text-sm text-cyan-200 underline"
                onClick={() => viewer.current?.skip()}
              >
                Завершить движение
              </button>
            )}
            <fieldset
              className="border-t border-white/15 pt-3"
              disabled={locked}
            >
              <legend className="pr-3 text-sm text-slate-300">
                Модули и сценарии
              </legend>
              <div className="flex flex-wrap gap-2">
                {cartridges.map((c, i) => (
                  <button
                    type="button"
                    key={c.id}
                    aria-pressed={i === index}
                    className={cn(
                      button,
                      i === index && "border-(--cartridge-color)",
                    )}
                    style={{ "--cartridge-color": c.color } as CSSProperties}
                    onClick={() => {
                      if (index !== i) go(0, i);
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="text-(--cartridge-color)"
                    >
                      ●{" "}
                    </span>
                    {c.name}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm text-slate-300">
                {selected?.id} · {selected?.target ? "Концепт · " : ""}
                {selected?.note}
              </p>
            </fieldset>
          </div>
        </div>
      </div>
      <aside className="mt-5 grid gap-3 sm:grid-cols-3">
        {cartridges
          .filter((c) => c.target)
          .map((c, i) => (
            <button
              type="button"
              className="cursor-pointer rounded-2xl border border-lab-border bg-lab-surface p-5 text-left hover:border-lab-cyan disabled:cursor-default"
              key={c.id}
              disabled={locked}
              onClick={() => {
                canvas.current?.scrollIntoView({ block: "start" });
                go(0, cartridges.indexOf(c));
              }}
            >
              <span className="block font-mono text-xs text-lab-cyan">
                КОНЦЕПТ · {c.id}
              </span>
              <strong className="mt-2 block text-lg">
                {
                  [
                    "Сад и дача",
                    "Обслуживание станков",
                    "Хозяйственные работы",
                  ][i]
                }
              </strong>
              <span className="my-2 block text-sm text-lab-muted">
                {c.note}
              </span>
              <span className="text-sm font-semibold text-lab-cyan">
                Показать в 3D ↑
              </span>
            </button>
          ))}
      </aside>
      <p className="mt-4 rounded-xl border border-lab-border p-4 text-sm">
        <strong>Ограничения прототипа.</strong> Модули для новых задач требуют
        проверки материалов и калибровки. Примерные объёмы в демонстрации не
        являются нормами заправки. Воронка не предназначена для топлива, работы
        на АЗС, питьевой воды или пищевых продуктов.
      </p>
      <p className="mt-3 text-sm text-lab-muted">
        Вращайте модель пальцем или мышью. В режиме «Расходомер» ручка и прижим
        скрыты, чтобы открыть обзор шестерён. При смене жидкости меняется весь
        тракт, ручка остаётся. Поток ускорен, обороты замедлены для наглядности.
        Цвета и показания условные.
      </p>
    </section>
  );
}
