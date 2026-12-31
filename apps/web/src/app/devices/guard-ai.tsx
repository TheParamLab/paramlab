"use client";

import { ArrowUp, Check, Download, ScanLine, Sparkles } from "lucide-react";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { GuardChat } from "./guard-chat";
import { GuardLog } from "./guard-log";
import { metrics, readings, type Trip, trips } from "./guard-trips";

const stages = [
  "Читаем запись поездки",
  "Сопоставляем три графика",
  "Выделяем ключевые моменты",
  "Готовим рекомендации",
];
const format = (v: number, d: number) => v.toFixed(d).replace(".", ",");
const stamp = (m: number) => `${String(m).padStart(2, "0")}:00`;

function Plot({
  scanning,
  row,
  index,
  minute,
}: {
  scanning: boolean;
  row: number[];
  index: number;
  minute: number;
}) {
  const id = useId();
  const metric = metrics[index];
  if (!metric) return null;
  const { color, label, unit, digits } = metric;
  const min = Math.min(...row);
  const max = Math.max(...row);
  const spread = Math.max(max - min, [10, 1, 30][index] ?? 1);
  const y = (v: number) => 50 - ((v - (min + max) / 2) * 78) / spread;
  const x = (i: number) => (600 * i) / (row.length - 1);
  const line = row.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join(" ");
  const current = row[minute] ?? 0;
  return (
    <div
      className="grid items-center gap-2 border-b border-white/10 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6"
      style={
        {
          "--metric-color": color,
          "--metric-x": `${x(minute) / 6}%`,
          "--metric-y": `${y(current)}%`,
        } as CSSProperties
      }
    >
      <div className="flex items-center justify-between sm:block">
        <div className="text-sm text-zinc-300">{label}</div>
        <div className="text-2xl font-semibold text-(--metric-color) tabular-nums sm:my-1 sm:text-3xl">
          {format(current, digits)} <span className="text-base">{unit}</span>
        </div>
        <div className="hidden font-mono text-xs text-zinc-400 sm:block">
          {format(min, digits)} — {format(max, digits)} {unit}
        </div>
      </div>
      <div className="relative">
        <svg
          viewBox="0 0 600 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="h-20 w-full overflow-visible sm:h-24"
        >
          <defs>
            <linearGradient id={id} x2="0" y2="1">
              <stop stopColor={color} stopOpacity=".32" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 10H600 M0 50H600 M0 90H600 M150 0V100 M300 0V100 M450 0V100"
            stroke="#30363d"
            strokeDasharray="3 5"
          />
          <path d={`${line} V100 H0 Z`} fill={`url(#${id})`} />
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeLinejoin="round"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M${x(minute)} 0v100`}
            stroke="#fff"
            strokeOpacity=".65"
            vectorEffect="non-scaling-stroke"
          />
          {scanning && (
            <svg
              width="600"
              height="100"
              overflow="hidden"
              className="motion-reduce:hidden"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={`${id}-scan`}>
                  <stop stopColor={color} stopOpacity="0" />
                  <stop offset="1" stopColor={color} stopOpacity=".35" />
                </linearGradient>
              </defs>
              <g>
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  from="-90 0"
                  to="600 0"
                  dur="1.7s"
                  repeatCount="2"
                />
                <rect width="90" height="100" fill={`url(#${id}-scan)`} />
                <path d="M90 0V100" stroke={color} strokeWidth="2" />
              </g>
            </svg>
          )}
        </svg>
        <span className="absolute top-(--metric-y) left-(--metric-x) size-3 -translate-1/2 rounded-full border-2 border-white bg-(--metric-color)" />
      </div>
    </div>
  );
}

function Analysis({ trip }: { trip: Trip }) {
  const rows = readings(trip);
  const duration = (rows[0]?.length ?? 1) - 1;
  const [minute, seek] = useState(trip.focus);
  const [step, setStep] = useState(-1);
  const running = step >= 0 && step < stages.length;
  const done = step === stages.length;
  const chart = useRef<HTMLDivElement>(null);
  const report = useRef<HTMLDivElement>(null);
  const result = [
    trip.name,
    trip.summary,
    ...trip.findings.map(
      (f) => `${stamp(f.minute)} · ${f.title}\n${f.observation}`,
    ),
    "Рекомендации",
    ...trip.advice,
    trip.limitation,
  ];
  const text = [
    "ParamLab Guard AI · Демонстрация на условных данных",
    ...result,
  ].join("\n\n");
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(
      () => setStep((s) => Math.min(stages.length, s + 1)),
      850,
    );
    return () => window.clearInterval(timer);
  }, [running]);
  function showMinute(m: number) {
    seek(m);
    chart.current?.scrollIntoView({ block: "center" });
  }
  return (
    <>
      <div className="rounded-3xl bg-[#101418] p-5 text-white sm:p-8">
        <div ref={chart} className="scroll-mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xl font-semibold">{trip.name}</h3>
            <span className="rounded-lg bg-white/10 px-3 py-1 font-mono text-sm tabular-nums">
              {stamp(minute)} / {stamp(duration)}
            </span>
          </div>
          {rows.map((row, i) => (
            <Plot
              key={metrics[i]?.label}
              row={row}
              index={i}
              minute={minute}
              scanning={running}
            />
          ))}
          <div className="mt-4 grid items-center gap-1 sm:grid-cols-[10rem_1fr] sm:gap-6">
            <label htmlFor="trip-time" className="text-sm text-zinc-300">
              Минута поездки
            </label>
            <div>
              <input
                id="trip-time"
                type="range"
                min={0}
                max={duration}
                value={minute}
                aria-valuetext={`${minute} мин`}
                onChange={(e) => seek(e.currentTarget.valueAsNumber)}
                className="h-6 w-full cursor-pointer accent-orange-400"
              />
              <div className="flex justify-between font-mono text-xs text-zinc-400">
                <span>00:00</span>
                <span>{stamp(duration)}</span>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-6 flex min-h-14 items-center justify-center">
          {running ? (
            <div className="w-full" role="status">
              <div className="mb-3 flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2">
                  <ScanLine className="size-5 shrink-0 text-orange-400 motion-safe:animate-pulse" />
                  {stages[step]}
                </span>
                <span className="font-mono">{step + 1}/4</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full w-(--analysis-progress) rounded-full bg-orange-400 motion-safe:transition-[width] motion-safe:duration-700"
                  style={
                    {
                      "--analysis-progress": `${((step + 1) * 100) / stages.length}%`,
                    } as CSSProperties
                  }
                />
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-orange-400 px-3 py-4 font-semibold text-zinc-950 hover:bg-orange-300"
              onClick={() => {
                if (done) report.current?.scrollIntoView({ block: "start" });
                else setStep(0);
              }}
            >
              {done ? <Check size={20} /> : <Sparkles size={20} />}
              {done ? "Открыть отчёт" : "Провести AI-диагностику"}
            </button>
          )}
        </div>
      </div>
      <div role="status" className="sr-only">
        {done ? trip.summary : ""}
      </div>
      {done && (
        <div
          ref={report}
          className="mt-6 scroll-mt-6 rounded-3xl border border-lab-border p-5 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="font-mono text-xs tracking-wider text-lab-cyan uppercase">
              Демоотчёт · {trip.name}
            </p>
            <a
              href="#guard-chat"
              className="text-sm font-semibold text-lab-cyan hover:underline"
            >
              Задать вопрос по отчёту ↓
            </a>
            <a
              className="inline-flex items-center gap-2 text-sm font-medium hover:text-lab-cyan"
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
              download={`ParamLab-Guard-${trip.time.replace(":", "")}.txt`}
            >
              <Download size={16} />
              Скачать отчёт
            </a>
          </div>
          <h3 className="mt-4 max-w-3xl text-2xl font-semibold tracking-tight sm:text-3xl">
            {trip.summary}
          </h3>
          <div className="my-7 grid gap-3 md:grid-cols-3">
            {trip.findings.map((f) => (
              <button
                type="button"
                key={f.title}
                onClick={() => showMinute(f.minute)}
                className="flex cursor-pointer flex-col gap-3 rounded-2xl border border-lab-border p-5 text-left hover:border-lab-cyan"
              >
                <span className="flex w-full items-center justify-between font-mono text-xs text-lab-cyan">
                  {stamp(f.minute)} · На графике <ArrowUp size={16} />
                </span>
                <strong>{f.title}</strong>
                <span className="text-sm leading-relaxed text-lab-muted">
                  {f.observation}
                </span>
              </button>
            ))}
          </div>
          <h4 className="text-xl font-semibold">Рекомендации</h4>
          <ol className="my-4 list-decimal space-y-3 pl-5 leading-relaxed marker:text-lab-cyan">
            {trip.advice.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ol>
          <p className="border-t border-lab-border pt-4 text-sm leading-relaxed text-lab-muted">
            {trip.limitation}
          </p>
          <button
            type="button"
            className="mt-5 cursor-pointer font-medium text-lab-cyan"
            onClick={() => {
              setStep(0);
              chart.current?.scrollIntoView({ block: "center" });
            }}
          >
            Повторить анализ
          </button>
          <GuardChat trip={trip} minute={minute} showMinute={showMinute} />
        </div>
      )}
    </>
  );
}

export function GuardAI() {
  const [trip, choose] = useState<Trip>(trips[0]);
  return (
    <section
      id="guard-ai"
      className="mt-14 scroll-mt-6 border-t border-lab-border pt-12"
      aria-label="Guard AI"
    >
      <p className="mb-3 flex items-center gap-2 font-mono text-sm text-lab-cyan">
        <Sparkles size={17} /> GUARD AI · ДЕМО
      </p>
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Что произошло за поездку?
      </h2>
      <p className="mt-3 max-w-3xl leading-relaxed text-lab-muted">
        Выберите поездку, передвиньте ползунок и запустите разбор. В демо
        используются вымышленные показания и заранее подготовленные отчёты.
        Данные не отправляются в облако.
      </p>
      <GuardLog />
      <div className="my-6 grid gap-3 sm:grid-cols-3">
        {trips.map((t) => (
          <button
            key={t.name}
            type="button"
            aria-pressed={trip === t}
            onClick={() => choose(t)}
            className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-2xl border border-lab-border p-4 text-left hover:border-lab-cyan aria-pressed:border-lab-cyan aria-pressed:bg-lab-cyan/10 sm:flex-col sm:items-start"
          >
            <span className="font-semibold">{t.name}</span>
            <span className="font-mono text-xs text-lab-muted">
              {t.time} · {t.samples.at(-1)?.[0]} мин
            </span>
          </button>
        ))}
      </div>
      <Analysis key={trip.name} trip={trip} />
    </section>
  );
}
