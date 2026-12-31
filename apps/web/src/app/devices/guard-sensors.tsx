"use client";
import { Download, Radio, RotateCcw, Sparkles } from "lucide-react";
import Image from "next/image";
import { type CSSProperties, useEffect, useState } from "react";
import bay from "./guard-bay.webp";
import { AlarmSound } from "./guard-demo";
import {
  channels,
  kits,
  type Mode,
  modes,
  type Port,
  simulate,
} from "./guard-hub";

export function GuardSensors() {
  const [ports, setPorts] = useState<Port[]>([
    "A1",
    "T1",
    "T2",
    "D1",
    "D3",
    "D4",
  ]);
  const [mode, setMode] = useState<Mode>(modes[0]);
  const [link, setLink] = useState("RS-485");
  const [seconds, setSeconds] = useState(0);
  const [run, setRun] = useState(0);
  const [ack, setAck] = useState(false);
  const result = simulate(mode, seconds, ports);
  const playing = mode !== modes[0] && seconds < 12;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!document.hidden) setSeconds((s) => Math.min(s + 0.5, 12));
    }, 500);
    return () => clearInterval(timer);
  }, [playing]);
  function start(next: Mode) {
    setMode(next);
    setRun((n) => n + 1);
    setSeconds(0);
    setAck(false);
  }
  function change(next: Port[]) {
    setPorts(next);
    setAck(false);
    setRun((n) => n + 1);
  }
  function toggle(id: Port) {
    change(ports.includes(id) ? ports.filter((p) => p !== id) : [...ports, id]);
  }
  const config = JSON.stringify(
    {
      product: "ParamLab Guard Sensor Hub",
      version: 1,
      demo: true,
      link,
      channels: channels
        .filter(([id]) => ports.includes(id))
        .map(([port, name]) => ({ port, name })),
    },
    null,
    2,
  );
  return (
    <section
      id="sensor-hub"
      aria-label="Guard Sensor Hub"
      className="mt-14 scroll-mt-6 border-t border-lab-border pt-12"
    >
      <p className="mb-3 flex items-center gap-2 font-mono text-sm text-lab-cyan">
        <Radio size={18} /> SENSOR HUB · ДЕМО
      </p>
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Что происходит под капотом?
      </h2>
      <p className="my-4 max-w-3xl leading-relaxed text-lab-muted">
        Подключите виртуальные датчики к блоку расширения. Запустите сценарий и
        отключите один из каналов, чтобы увидеть, как изменится вывод Guard AI.
        Блок в разработке.
      </p>
      <div className="mb-5 flex flex-wrap gap-2">
        {kits.map((k) => (
          <button
            type="button"
            className="cursor-pointer rounded-xl border border-lab-border px-3 py-2 text-sm hover:border-lab-cyan aria-pressed:border-lab-cyan aria-pressed:text-lab-cyan"
            key={k.label}
            aria-pressed={
              ports.length === k.ports.length &&
              k.ports.every((p) => ports.includes(p))
            }
            onClick={() => change(k.ports)}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0">
          <div className="relative overflow-hidden rounded-3xl bg-zinc-950">
            <Image
              className="w-full"
              src={bay}
              alt="Условное расположение каналов в моторном отсеке"
              sizes="(min-width:1024px) 660px,100vw"
            />
            {channels.map(([id, name, x, y]) => (
              <button
                type="button"
                key={id}
                style={{ "--px": `${x}%`, "--py": `${y}%` } as CSSProperties}
                aria-label={`${id} · ${name}`}
                title={name}
                onClick={() => toggle(id)}
                aria-pressed={ports.includes(id)}
                className="absolute top-(--py) left-(--px) size-7 -translate-1/2 cursor-pointer rounded-full border border-white/70 bg-black/85 font-mono text-xs font-bold text-white shadow-lg transition hover:scale-110 aria-pressed:border-teal-100 aria-pressed:bg-teal-300 aria-pressed:text-zinc-950 sm:size-10 sm:text-sm"
              >
                {id}
              </button>
            ))}
          </div>
          <p className="my-3 text-xs text-lab-muted">
            Схема условная. Выберите точку на изображении или канал в списке.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {["RS-485", "ESP-NOW"].map((n) => (
                <button
                  type="button"
                  aria-pressed={link === n}
                  onClick={() => {
                    setLink(n);
                    start(modes[0]);
                  }}
                  className="cursor-pointer rounded-xl border border-lab-border px-3 py-2 text-sm aria-pressed:border-lab-cyan aria-pressed:text-lab-cyan"
                  key={n}
                >
                  {n}
                </button>
              ))}
            </div>
            <a
              href={`data:application/json;charset=utf-8,${encodeURIComponent(config)}`}
              download="Guard-Sensor-Hub.json"
              className="inline-flex items-center gap-2 text-sm font-medium hover:text-lab-cyan"
            >
              <Download size={15} />
              Скачать конфигурацию
            </a>
          </div>
          <p className="mt-3 text-sm text-lab-muted">
            {link === "RS-485"
              ? "Выделенная витая пара к разъёму J5 в проекте Core Rev C."
              : "Беспроводной канал до Core. Для связи не нужен интернет."}{" "}
            Питание Hub подключается отдельно.
          </p>
        </div>
        <div className="rounded-3xl border border-lab-border p-3 sm:p-5">
          <div className="mb-3 flex items-center justify-between px-2 font-semibold">
            Каналы Hub{" "}
            <span className="font-mono text-lab-cyan">{ports.length} / 12</span>
          </div>
          {channels.map(([id, name]) => (
            <button
              type="button"
              key={id}
              aria-pressed={ports.includes(id)}
              onClick={() => toggle(id)}
              className="group flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-lab-cyan/5"
            >
              <span className="rounded-md bg-lab-muted/10 px-2 py-1 font-mono text-xs group-aria-pressed:bg-teal-300 group-aria-pressed:text-zinc-950">
                {id}
              </span>
              <span>{name}</span>
              <span className="ml-auto shrink-0 font-mono text-xs tabular-nums sm:text-sm">
                {result.values.get(id) ??
                  (ports.includes(id) ? "Нет связи" : "＋")}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 rounded-3xl bg-[#101418] p-5 text-white sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-semibold">Испытание датчиков</h3>
          <AlarmSound run={run} level={ack ? "silent" : result.level} />
        </div>
        <div className="my-5 flex flex-wrap gap-2">
          {modes.map((m) => (
            <button
              type="button"
              key={m}
              aria-pressed={mode === m}
              onClick={() => start(m)}
              className="cursor-pointer rounded-xl border border-white/20 px-3 py-2 text-sm hover:border-white aria-pressed:border-orange-400 aria-pressed:bg-orange-400 aria-pressed:text-black"
            >
              {m}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-sm text-zinc-300">
          <span>
            OBD-II · {result.obd} °C · {mode === modes[2] ? "2400" : "840"}{" "}
            об/мин
          </span>
          <span>
            {link} ·{" "}
            {result.lost ? "Нет связи" : `${result.values.size} каналов`}
          </span>
        </div>
        {mode !== modes[0] && (
          <div className="mt-4 flex items-center gap-4">
            <progress
              aria-label="Ход сценария"
              className="h-1 w-full accent-orange-400"
              max={12}
              value={seconds}
            />
            <button
              type="button"
              onClick={() => start(mode)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm"
            >
              <RotateCcw size={14} />
              Сначала
            </button>
          </div>
        )}
        <div className="mt-5 grid gap-5 border-t border-white/15 pt-5 md:grid-cols-[1fr_1.4fr]">
          <div>
            <p
              role="status"
              className={
                result.level === "critical"
                  ? "text-red-400"
                  : result.level === "warning"
                    ? "text-amber-300"
                    : "text-teal-300"
              }
            >
              {result.level === "critical"
                ? "ТРЕВОГА"
                : result.level === "warning"
                  ? "ВНИМАНИЕ"
                  : "МОНИТОРИНГ"}
            </p>
            <h4 className="mt-1 text-2xl font-semibold">{result.title}</h4>
            {result.level === "critical" &&
              (ack ? (
                <p className="mt-2 text-sm">Тревога подтверждена</p>
              ) : (
                <button
                  type="button"
                  className="mt-3 cursor-pointer rounded-xl bg-red-400 px-4 py-3 font-semibold text-black"
                  onClick={() => setAck(true)}
                >
                  Подтвердить тревогу
                </button>
              ))}
          </div>
          <div>
            <div className="flex items-center gap-2 font-mono text-sm text-orange-300">
              <Sparkles size={16} />
              GUARD AI · ДЕМО
            </div>
            <p className="mt-2 leading-relaxed text-zinc-200">
              {result.detail}
            </p>
          </div>
        </div>
      </div>
      <p className="mt-4 text-sm text-lab-muted">
        Сценарии ускорены. Выводы формируются по правилам на этом устройстве.
        Показания и пороги условные. Конфигурация сохраняется как список
        выбранных каналов для проекта.
      </p>
    </section>
  );
}
