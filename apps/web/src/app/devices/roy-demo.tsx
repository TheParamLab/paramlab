"use client";

import { cn } from "@paramlab/ui";
import {
  Activity,
  BatteryWarning,
  CarFront,
  Radio,
  RotateCcw,
  Send,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import Image from "next/image";
import { type CSSProperties, useState } from "react";
import car from "./roy-car.webp";

const events = [
  {
    label: "Удар",
    icon: Activity,
    color: "#ff7869",
    x: 15,
    y: 53,
    title: "Удар по кузову",
    sensor: "Пик ускорения",
    value: "2,8 g",
    trace:
      "0,43 32,43 36,40 42,44 60,43 75,43 81,54 86,6 92,73 99,20 106,58 114,33 123,49 133,39 142,45 158,42 173,43 210,43 215,42 220,44 250,43 300,43",
    start: "−1 с",
    end: "+2 с",
    message:
      "Датчик зафиксировал резкий удар на парковке. Проверьте автомобиль и запись регистратора, если он установлен.",
  },
  {
    label: "Открытие капота",
    icon: CarFront,
    color: "#ffa459",
    x: 82,
    y: 50,
    title: "Капот открыт",
    sensor: "Датчик капота",
    value: "Открыт",
    trace: "0,65 105,65 105,13 300,13",
    start: "Закрыт",
    end: "Открыт",
    message:
      "Капот открыли при включённой охране. Подкапотный модуль записал время открытия в журнал.",
  },
  {
    label: "Разряд АКБ",
    icon: BatteryWarning,
    color: "#ffd462",
    x: 71,
    y: 37,
    title: "Низкое напряжение АКБ",
    sensor: "Напряжение в покое",
    value: "11,8 В",
    trace:
      "0,9 24,12 48,12 70,19 94,21 120,29 140,32 164,42 180,43 200,50 216,51 238,58 248,58 274,64 300,71",
    start: "12,6 В · вчера",
    end: "11,8 В · сейчас",
    message:
      "За сутки на стоянке напряжение упало с 12,6 до 11,8 В. Проверьте заряд аккумулятора перед поездкой.",
  },
];
const standby = {
  color: "#5fe3db",
  icon: ShieldCheck,
  title: "Автомобиль под охраной",
  sensor: "Напряжение в покое",
  value: "12,6 В",
  trace: "0,41 60,41 82,40 119,42 162,41 184,41 209,40 241,41 300,41",
  start: "−1 мин",
  end: "Сейчас",
  message:
    "Капот закрыт, ударов нет. Выберите событие, чтобы увидеть реакцию системы.",
};

export function RoyDemo() {
  const [selected, select] = useState<number | null>(null);
  const [online, setOnline] = useState(true);
  const [run, replay] = useState(0);
  const event = selected === null ? null : events[selected];
  const current = event ?? standby;
  const Icon = current.icon;
  return (
    <section
      aria-label="Демонстрация Роя"
      className="mt-14 border-t border-lab-border pt-10"
    >
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Попробуйте «Рой» на парковке
      </h2>
      <p className="mt-3 mb-6 text-lab-muted">
        Выберите событие или отключите связь в демо. Все показания условные,
        сообщения никуда не отправляются.
      </p>
      <div
        className="overflow-hidden rounded-3xl border border-white/10 bg-[#0e1318] text-white"
        style={{ "--roy-color": current.color } as CSSProperties}
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3 sm:p-5">
          {events.map(({ label, icon: ButtonIcon, color }, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={selected === i}
              onClick={() => {
                select(i);
                replay((n) => n + 1);
              }}
              style={{ "--event-color": color } as CSSProperties}
              className={cn(
                "flex min-h-11 grow cursor-pointer items-center justify-center gap-2 rounded-xl bg-white/10 px-3 text-sm font-medium hover:bg-white/20 sm:grow-0 sm:px-5 sm:text-base",
                selected === i && "bg-(--event-color) text-[#101316]",
              )}
            >
              <ButtonIcon size={18} />
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              select(null);
              setOnline(true);
            }}
            className="flex min-h-11 grow cursor-pointer items-center justify-center gap-2 px-2 text-sm text-zinc-300 hover:text-white sm:ml-auto sm:grow-0"
          >
            <RotateCcw size={16} />
            Сбросить
          </button>
        </div>
        <div className="grid items-center lg:grid-cols-[1.45fr_1fr]">
          <div className="relative bg-black">
            <Image
              src={car}
              alt="Автомобиль на парковке, вид сверху"
              sizes="(min-width:1024px) 700px,100vw"
              className="w-full"
            />
            <span className="absolute top-4 left-4 flex items-center gap-2 text-xs font-medium text-(--roy-color) sm:top-6 sm:left-6 sm:text-base">
              <Icon size={18} />
              {event ? event.label : "Под охраной"}
            </span>
            <button
              type="button"
              aria-label="Связь с автомобилем"
              aria-pressed={online}
              onClick={() => setOnline((v) => !v)}
              className="absolute top-2 right-3 flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-zinc-900/90 px-3 text-xs hover:bg-zinc-800 sm:top-4 sm:right-6 sm:text-sm"
            >
              {online ? (
                <>
                  <Radio size={16} className="text-teal-300" />В сети
                </>
              ) : (
                <>
                  <WifiOff size={16} className="text-amber-300" />
                  Нет сети
                </>
              )}
            </button>
            {event && (
              <span
                key={run}
                className="absolute top-(--marker-y) left-(--marker-x) grid size-10 -translate-1/2 place-items-center rounded-full border-2 border-current bg-[#101316] text-(--roy-color) shadow-[0_0_32px_currentColor] before:absolute before:inset-0 before:rounded-full before:border-2 before:border-current after:absolute after:inset-0 after:rounded-full after:border-2 after:border-current motion-safe:before:animate-roy-ripple motion-safe:before:content-[''] motion-safe:after:animate-roy-ripple motion-safe:after:content-[''] motion-safe:after:[animation-delay:.4s]"
                style={
                  {
                    "--marker-x": `${event.x}%`,
                    "--marker-y": `${event.y}%`,
                  } as CSSProperties
                }
              >
                <Icon size={20} />
              </span>
            )}
            <p className="absolute inset-x-0 bottom-3 text-center font-mono text-xs text-zinc-300 sm:bottom-6 sm:text-sm">
              {event
                ? "Событие записано в журнал"
                : "Салон и капот под контролем"}
            </p>
          </div>
          <div
            aria-live="polite"
            aria-atomic="true"
            className="px-5 py-6 sm:px-8"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-zinc-300">{current.sensor}</span>
              <strong className="text-2xl text-(--roy-color) tabular-nums">
                {current.value}
              </strong>
            </div>
            <svg
              aria-hidden="true"
              viewBox="0 0 300 80"
              preserveAspectRatio="none"
              className="mt-2 h-20 w-full"
            >
              <path
                d="M0 10H300M0 40H300M0 70H300"
                stroke="#ffffff22"
                strokeDasharray="3 4"
              />
              <polyline
                key={`${run}-${selected}`}
                className="motion-safe:animate-roy-draw motion-safe:[stroke-dasharray:1]"
                points={current.trace}
                fill="none"
                pathLength="1"
                stroke="var(--roy-color)"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
            <div className="flex justify-between font-mono text-xs text-zinc-400">
              <span>{current.start}</span>
              {current.end}
            </div>
            <div
              key={`${run}-${online}-${selected}`}
              className="mt-5 min-h-[170px] rounded-2xl bg-[#1c232b] p-[18px] motion-safe:animate-roy-reveal"
            >
              <p className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                <Send size={14} />
                {!online
                  ? "Без сети · уведомления отложены"
                  : event
                    ? "Пример уведомления в Telegram"
                    : "ParamLab Рой"}
              </p>
              <h3 className="mt-2 text-lg font-semibold">{current.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-zinc-300">
                {event && !online
                  ? "Запись сохранена в машине. Включите связь в демо, чтобы получить уведомление."
                  : current.message}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
