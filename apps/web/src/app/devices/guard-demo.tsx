"use client";

import {
  BatteryWarning,
  CircleCheck,
  Droplet,
  Pause,
  Play,
  RotateCcw,
  Thermometer,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";

function drift(baseline: (t: number) => number, end: number) {
  return (t: number) => {
    const elapsed = t - 2;
    if (elapsed < 0) return baseline(elapsed);
    if (elapsed >= 12) return end + 0.1 * Math.sin(elapsed - 12);
    const start = baseline(0);
    return start + ((end - start) * elapsed) / 12;
  };
}
const normalTemperature = (t: number) =>
  92 + 1.4 * Math.sin(t / 4) + 0.4 * Math.sin(t);
const charging = (t: number) => 14.2 + 0.12 * Math.sin(t * 1.6);
const scenarios = [
  {
    label: "Всё в норме",
    icon: CircleCheck,
    title: "Всё в норме",
    metric: "Температура ОЖ",
    unit: "°C",
    range: [87, 97],
    sample: normalTemperature,
    note: "Двигатель прогрет и работает на холостом ходу. Выберите «Перегрев», чтобы увидеть, как Guard реагирует на рост температуры.",
    action: "Параметры в рабочем диапазоне.",
    thresholds: null,
  },
  {
    label: "Перегрев",
    icon: Thermometer,
    title: "Перегрев двигателя",
    metric: "Температура ОЖ",
    unit: "°C",
    range: [88, 115],
    sample: (t: number) =>
      t < 0 ? normalTemperature(t) : t <= 20 ? 92 + t : 112 + Math.sin(t - 20),
    note: "В демонстрации температура растёт на 1 °C в секунду.",
    action: "Остановитесь в безопасном месте.",
    thresholds: { warning: 99, critical: 103, title: "Температура растёт" },
  },
  {
    label: "Давление масла",
    icon: Droplet,
    title: "Низкое давление масла",
    metric: "Давление масла",
    unit: "бар",
    range: [0, 3.5],
    sample: drift((t) => 2.8 + 0.1 * Math.sin(t), 0.4),
    note: "Для этого режима планируется отдельный подкапотный датчик. Утечка масла возможна, но по одному давлению установить причину нельзя.",
    action: "Безопасно остановитесь и заглушите двигатель.",
    thresholds: { warning: 1.6, critical: 0.8, title: "Давление масла падает" },
  },
  {
    label: "Нет зарядки",
    icon: BatteryWarning,
    title: "Низкое напряжение",
    metric: "Бортовая сеть",
    unit: "В",
    range: [10.8, 15],
    sample: drift(charging, 11.2),
    note: "При работающем двигателе напряжение постепенно снижается с 14,2 до 11,2 В. Так может проявляться потеря зарядки.",
    action: "Проверьте систему зарядки.",
    thresholds: { warning: 12.4, critical: 11.8, title: "Напряжение падает" },
  },
  {
    label: "Перезаряд",
    icon: Zap,
    title: "Высокое напряжение",
    metric: "Бортовая сеть",
    unit: "В",
    range: [13.5, 17],
    sample: drift(charging, 16.2),
    note: "Напряжение в сети 12 В постепенно растёт с 14,2 до 16,2 В и остаётся высоким.",
    action: "Проверьте регулятор напряжения.",
    thresholds: { warning: 15, critical: 16, title: "Напряжение растёт" },
  },
] as const;

export function AlarmSound({
  run,
  level,
}: {
  run: number;
  level: "silent" | "warning" | "critical";
}) {
  const warnedRun = useRef<number | null>(null);
  const [audio, setAudio] = useState<AudioContext | null>(null);
  const [error, setError] = useState(false);
  const active = useRef<AudioContext | null>(null);

  useEffect(
    () => () => {
      void active.current?.close();
      active.current = null;
    },
    [],
  );

  async function toggle() {
    setError(false);
    if (active.current) {
      void active.current.close();
      active.current = null;
      setAudio(null);
      return;
    }
    try {
      const context = new AudioContext();
      active.current = context;
      await context.resume();
      if (active.current === context) setAudio(context);
    } catch {
      if (active.current?.state === "closed") return;
      void active.current?.close();
      active.current = null;
      setAudio(null);
      setError(true);
    }
  }

  useEffect(() => {
    if (!audio || level === "silent") return;
    const critical = level === "critical";
    let timer: number | undefined;
    let current: GainNode | undefined;

    function play(context: AudioContext) {
      if (!critical && warnedRun.current === run) return;
      if (!critical) warnedRun.current = run;
      const gain = context.createGain();
      current = gain;
      const tone = context.createOscillator();
      tone.frequency.value = critical ? 980 : 720;
      tone.connect(gain).connect(context.destination);
      const start = context.currentTime;
      for (const delay of critical ? [0, 0.24, 0.48] : [0]) {
        const t = start + delay;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.01);
        gain.gain.setValueAtTime(0.13, t + 0.13);
        gain.gain.linearRampToValueAtTime(0, t + 0.16);
      }
      tone.onended = () => gain.disconnect();
      tone.start(start);
      tone.stop(start + (critical ? 0.65 : 0.17));
    }

    const silence = () => {
      window.clearInterval(timer);
      current?.disconnect();
    };
    const sync = () => {
      silence();
      if (document.hidden) return;
      play(audio);
      if (critical) timer = window.setInterval(() => play(audio), 1800);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      silence();
    };
  }, [audio, level, run]);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Звук тревоги"
      aria-pressed={!!audio}
      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/20 px-3 py-2 text-zinc-300 hover:border-white/50 aria-pressed:border-teal-400/50 aria-pressed:text-teal-300"
    >
      {audio ? <Volume2 size={16} /> : <VolumeX size={16} />}
      {error ? "Звук недоступен" : audio ? "Звук вкл." : "Звук выкл."}
    </button>
  );
}

export function GuardDemo() {
  const [scenario, select] = useState<(typeof scenarios)[number]>(scenarios[0]);
  const [run, setRun] = useState(0);
  const [acknowledged, setAcknowledged] = useState(false);
  const [time, setTime] = useState(0);
  const [paused, setPaused] = useState(false);
  const id = useId();
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setTime((t) => t + 0.5);
    }, 500);
    return () => window.clearInterval(timer);
  }, [paused]);

  function restart(next: typeof scenario) {
    setRun((n) => n + 1);
    setAcknowledged(false);
    select(next);
    setTime(0);
    setPaused(false);
  }
  const value = Number(scenario.sample(time).toFixed(1));
  const { thresholds } = scenario;
  const reached = (limit: number) =>
    thresholds && thresholds.critical < thresholds.warning
      ? value <= limit
      : value >= limit;
  const normal = !thresholds || !reached(thresholds.warning);
  const critical = thresholds !== null && reached(thresholds.critical);
  const item = {
    ...scenario,
    critical,
    icon: normal ? CircleCheck : scenario.icon,
    title: normal
      ? "Всё в норме"
      : critical
        ? scenario.title
        : thresholds.title,
    action: normal
      ? scenarios[0].action
      : critical
        ? scenario.action
        : "Показания приближаются к порогу тревоги.",
  };
  const Icon = item.icon;
  const color = normal ? "#48e4bb" : item.critical ? "#ff6559" : "#ffbf46";
  const [min, max] = scenario.range;
  const y = (v: number) => 94 - (88 * (v - min)) / (max - min);
  const path = Array.from(
    { length: 121 },
    (_, i) =>
      `${i === 0 ? "M" : "L"}${i * 2.5} ${y(scenario.sample(time - 60 + i / 2)).toFixed(2)}`,
  ).join(" ");
  const format = (n: number) => n.toFixed(1).replace(".", ",");
  const rpm = Math.round(
    840 + 16 * Math.sin(time * 1.3) + 8 * Math.sin(time * 3),
  );
  const voltage = scenario.unit === "В" ? value : charging(time);
  return (
    <section
      className="mt-14 border-t border-lab-border pt-12"
      aria-label="Примеры предупреждений Guard"
    >
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Что увидит водитель
      </h2>
      <p className="mt-3 text-lab-muted">
        Включите звук и выберите ситуацию. При предупреждении прозвучит один
        короткий сигнал. При критической тревоге сигнал будет повторяться до
        подтверждения.
      </p>
      <div className="mt-7 grid items-center gap-8 lg:grid-cols-[1fr_1.7fr]">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {scenarios.map((option) => (
            <button
              type="button"
              key={option.label}
              aria-pressed={option === scenario}
              onClick={() => restart(option)}
              className="first:col-span-full flex cursor-pointer items-center gap-2 rounded-2xl border border-lab-border p-3 text-left text-sm font-medium hover:border-lab-cyan aria-pressed:border-lab-cyan aria-pressed:bg-lab-cyan/10 sm:gap-4 sm:p-5 sm:text-lg"
            >
              <option.icon className="size-5 shrink-0" aria-hidden="true" />
              {option.label}
            </button>
          ))}
        </div>
        <div className="min-w-0">
          <div className="rounded-[1.6rem] border border-zinc-600 bg-zinc-950 p-2 text-white shadow-xl sm:p-4">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#071015]">
              <div className="flex items-center justify-between px-4 py-3 font-mono text-xs sm:px-7 sm:text-sm">
                <span>
                  ParamLab <b className="text-amber-400">Guard</b>
                </span>
                <AlarmSound
                  run={run}
                  level={
                    normal || acknowledged
                      ? "silent"
                      : item.critical
                        ? "critical"
                        : "warning"
                  }
                />
              </div>
              <div
                role="status"
                aria-atomic="true"
                style={
                  {
                    "--alert-color": color,
                    "--alert-background": `${color}18`,
                  } as CSSProperties
                }
                className="flex items-center gap-3 bg-(--alert-background) px-4 py-4 text-(--alert-color) motion-safe:transition-colors sm:px-7"
              >
                <Icon
                  className="size-7 shrink-0 sm:size-10"
                  aria-hidden="true"
                />
                <div>
                  <span className="font-mono text-xs tracking-widest">
                    {normal
                      ? "МОНИТОРИНГ"
                      : item.critical
                        ? "ТРЕВОГА"
                        : "ВНИМАНИЕ"}
                  </span>
                  <h3 className="text-xl font-semibold sm:text-3xl">
                    {item.title}
                  </h3>
                </div>
              </div>
              <div className="grid grid-cols-2 items-center gap-3 px-4 py-6 sm:px-7 sm:py-9">
                <div>
                  <div className="text-xs text-zinc-300 sm:text-base">
                    {item.metric}
                  </div>
                  <div className="mt-2 whitespace-nowrap text-3xl font-semibold tracking-tight tabular-nums sm:text-5xl">
                    {format(value)}{" "}
                    <span className="text-lg sm:text-3xl">{item.unit}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <svg
                    viewBox="0 0 300 100"
                    className="w-full overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id={id} x2="0" y2="1">
                        <stop stopColor={color} stopOpacity=".4" />
                        <stop offset="1" stopColor={color} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 10H300 M0 50H300 M0 90H300"
                      stroke="#33444b"
                      strokeDasharray="4 5"
                    />
                    <path d={`${path} V100 H0 Z`} fill={`url(#${id})`} />
                    <path
                      d={path}
                      fill="none"
                      stroke={color}
                      strokeLinejoin="round"
                      strokeWidth="4"
                    />
                    {thresholds &&
                      [thresholds.warning, thresholds.critical].map((limit) => (
                        <line
                          key={limit}
                          x1="0"
                          x2="300"
                          y1={y(limit)}
                          y2={y(limit)}
                          stroke={
                            limit === thresholds.critical
                              ? "#ff6559"
                              : "#ffbf46"
                          }
                          strokeWidth="2"
                          strokeDasharray="7 6"
                        />
                      ))}
                    <circle cx="300" cy={y(value)} r="5" fill={color} />
                  </svg>
                  <div className="mt-2 flex justify-between font-mono text-xs text-zinc-400">
                    <span>−60 с</span>
                    <span>сейчас</span>
                  </div>
                </div>
              </div>
              <div className="flex justify-between gap-2 border-t border-white/10 px-4 py-3 font-mono text-sm tabular-nums sm:px-7 sm:text-base">
                <span>{rpm} об/мин</span>
                <span>
                  {scenario.unit === "В"
                    ? `${format(normalTemperature(time))} °C`
                    : `${format(voltage)} В`}
                </span>
                <span className="text-zinc-400">0 км/ч</span>
              </div>
              <p className="border-t border-white/10 px-4 py-4 font-medium sm:px-7 sm:text-xl">
                {item.action}
              </p>
              {item.critical && (
                <div className="px-4 pb-5 sm:px-7">
                  {acknowledged ? (
                    <p
                      role="status"
                      className="flex items-center gap-2 py-3 text-sm text-zinc-300"
                    >
                      <CircleCheck size={18} aria-hidden="true" />
                      Тревога подтверждена. Сигнал отключён.
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAcknowledged(true)}
                      className="w-full cursor-pointer rounded-xl bg-[#ff6559] px-4 py-3 font-semibold text-zinc-950 hover:brightness-110"
                    >
                      Подтвердить тревогу
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 flex justify-between text-sm font-medium">
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-2 py-2 hover:text-lab-cyan"
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}{" "}
              {paused ? "Продолжить" : "Пауза"}
            </button>
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-2 py-2 hover:text-lab-cyan"
              onClick={() => restart(scenario)}
            >
              <RotateCcw size={16} /> Сначала
            </button>
          </div>
          <p className="mt-2 min-h-20 leading-relaxed text-lab-muted">
            {scenario.note}
            {thresholds && (
              <span className="mt-2 block text-sm">
                В демо предупреждение при {format(thresholds.warning)}{" "}
                {scenario.unit}, тревога при {format(thresholds.critical)}{" "}
                {scenario.unit}.
              </span>
            )}
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm text-lab-muted">
        Демонстрация с условными показаниями. Пороги предупреждений зависят от
        автомобиля. При неисправности следуйте руководству по эксплуатации.
      </p>
    </section>
  );
}
