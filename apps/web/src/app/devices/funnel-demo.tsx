"use client";
import { Play, RotateCcw, Square, Volume2, VolumeX } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { FlowView } from "./flow-view";

const format = (ml: number) => (ml / 1000).toFixed(2).replace(".", ",");
const reaction = 0.55;
const drain = 0.5;
type Phase = "ready" | "pour" | "drain" | "done";

function beep(audio: AudioContext | null) {
  if (audio?.state !== "running") return;
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  tone.frequency.value = 880;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.08, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  tone.connect(gain).connect(audio.destination);
  tone.start();
  tone.stop(now + 0.25);
}

export function FunnelDemo() {
  const [history, setHistory] = useState<
    { target: number; rate: number; actual: number; id: number }[]
  >([]);
  const [target, setTarget] = useState(3300);
  const [rate, setRate] = useState(400);
  const [phase, setPhase] = useState<Phase>("ready");
  const [volume, setVolume] = useState(0);
  const [sound, setSound] = useState(false);
  const [auto, setAuto] = useState(false);
  const drainStart = useRef(0);
  const clock = useRef(0);
  const audio = useRef<AudioContext | null>(null);
  const signaled = useRef(false);
  const active = phase === "pour" || phase === "drain";
  const threshold = target - rate * (reaction + drain / 2);
  const warning = volume >= threshold;
  const diff = volume - target;
  const color =
    diff > 0
      ? "#ff887b"
      : phase === "done" && diff === 0
        ? "#79efae"
        : warning
          ? "#ffcb56"
          : "#6be5ff";
  const status =
    phase === "ready"
      ? "Готово к заливке"
      : phase === "drain"
        ? "Остаток стекает…"
        : phase === "done"
          ? diff === 0
            ? "Точно в цель"
            : diff > 0
              ? `Перелив на ${diff} мл`
              : `Не хватило ${-diff} мл`
          : diff > 0
            ? "Перелив! Остановите поток"
            : warning
              ? "Пора остановиться!"
              : auto
                ? "Автопоказ"
                : "Идёт заливка";
  function reset() {
    setPhase("ready");
    setVolume(0);
    setAuto(false);
  }
  function start(demo: boolean) {
    signaled.current = false;
    clock.current = performance.now();
    setVolume(0);
    setAuto(demo);
    setPhase("pour");
  }
  function stop() {
    const elapsed = (performance.now() - clock.current) / 1000;
    drainStart.current = Math.min(target + 500, Math.round(elapsed * rate));
    setVolume(drainStart.current);
    clock.current = performance.now();
    setPhase("drain");
  }
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );
  useEffect(() => {
    if (!active) return;
    // При равномерном замедлении средний расход за время стекания равен половине начального.
    const base = drainStart.current;
    let frame: number;
    function tick() {
      const now = performance.now();
      const t = (now - clock.current) / 1000;
      if (phase === "drain") {
        const dt = Math.min(drain, t);
        setVolume(Math.round(base + rate * dt * (1 - dt / (2 * drain))));
        if (t >= drain) {
          if (!auto) {
            const entry = {
              target,
              rate,
              actual: Math.round(base + (rate * drain) / 2),
              id: now,
            };
            setHistory((items) => [entry, ...items].slice(0, 3));
          }
          setPhase("done");
          return;
        }
      } else {
        const poured = Math.round(t * rate);
        if (poured >= threshold && !signaled.current) {
          signaled.current = true;
          if (sound) beep(audio.current);
        }
        const limit = auto ? target - (rate * drain) / 2 : target + 500;
        if (poured >= limit) {
          drainStart.current = limit;
          setVolume(limit);
          clock.current = now;
          setPhase("drain");
          return;
        }
        setVolume(poured);
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, phase, rate, auto, threshold, target, sound]);
  const action =
    phase === "pour" && !auto
      ? "Остановить"
      : phase === "drain"
        ? "Стекание…"
        : auto
          ? "Попробовать самому"
          : phase === "done"
            ? "Ещё раз"
            : "Начать заливку";
  return (
    <section
      id="pour"
      aria-label="Демонстрация воронки"
      className="mt-14 scroll-mt-5 border-t border-lab-border pt-10"
    >
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Успеете остановиться по сигналу?
      </h2>
      <p className="mt-3 mb-6 max-w-3xl text-lab-muted">
        Выберите объём и темп. Когда шкала станет жёлтой, нажмите «Остановить».
        Часть масла ещё успеет стечь из чаши.
      </p>
      <div className="grid overflow-hidden rounded-3xl bg-[#0b1117] text-white md:grid-cols-2">
        <div className="relative grid items-center bg-[radial-gradient(ellipse_at_42%_48%,#33424a_0,#12202a_48%,#0b1117_82%)]">
          <FlowView
            color={color}
            inlet={phase === "pour"}
            flow={active ? (rate === 400 ? 9 : 15) : 0}
            volume={format(volume)}
          />
          <span className="absolute top-4 right-5 font-mono text-xs tracking-widest text-slate-400">
            ДЕМО
          </span>
        </div>
        <div
          className="flex flex-col justify-center gap-5 p-5 lg:p-10"
          style={{ "--status-color": color } as CSSProperties}
        >
          <div className="flex items-center justify-between">
            <span role="status" className="font-semibold text-(--status-color)">
              {status}
            </span>
            <button
              type="button"
              className="cursor-pointer rounded-full border border-white/20 p-2.5 hover:bg-white/10"
              aria-label="Звуковой сигнал"
              aria-pressed={sound}
              onClick={() => {
                if (!sound) {
                  audio.current ??= new AudioContext();
                  void audio.current.resume().then(() => beep(audio.current));
                }
                setSound(!sound);
              }}
            >
              {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
          </div>
          <div>
            <div className="flex items-baseline gap-2 font-mono">
              <span className="text-5xl tracking-tight text-(--status-color) sm:text-6xl">
                {format(volume)}
              </span>
              <span className="text-lg text-slate-300">
                / {format(target)} л
              </span>
            </div>
            <div className="relative my-4 h-3 rounded-full bg-white/10">
              <div
                className="h-full w-(--pour-progress) rounded-full bg-(--status-color)"
                style={
                  {
                    "--pour-progress": `${Math.min(100, (100 * volume) / target)}%`,
                  } as CSSProperties
                }
              />
              <div
                className="absolute -top-1 left-(--pour-threshold) h-5 w-0.5 bg-amber-300"
                style={
                  {
                    "--pour-threshold": `${(100 * threshold) / target}%`,
                  } as CSSProperties
                }
              />
            </div>
            <p className="text-sm text-slate-300">
              Сигнал на {format(threshold)} л · запас {target - threshold} мл
            </p>
          </div>
          {[
            [3300, 4000, 5000],
            [400, 600],
          ].map((values, index) => (
            <fieldset key={values[0]} disabled={active}>
              <legend className="mb-2 text-sm text-slate-300">
                {index ? "Темп заливки" : "Целевой объём"}
              </legend>
              <div className="flex gap-2">
                {values.map((value) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={(index ? rate : target) === value}
                    className="min-h-11 flex-1 cursor-pointer rounded-xl border border-white/15 text-sm font-medium hover:bg-white/10 aria-pressed:border-cyan-300 aria-pressed:bg-cyan-300/10 aria-pressed:text-cyan-200 disabled:cursor-default"
                    onClick={() => {
                      reset();
                      if (index) setRate(value);
                      else setTarget(value);
                    }}
                  >
                    {index
                      ? value === 400
                        ? "Спокойно"
                        : "Быстро"
                      : `${format(value)} л`}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="flex gap-2">
            <button
              className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-action font-semibold text-brand-action-foreground transition-colors hover:bg-brand-action-hover disabled:opacity-70"
              type="button"
              disabled={phase === "drain"}
              onClick={() =>
                phase === "pour" && !auto ? stop() : start(false)
              }
            >
              {phase === "pour" && !auto ? (
                <Square size={16} fill="currentColor" />
              ) : (
                <Play size={16} fill="currentColor" />
              )}
              {action}
            </button>
            <button
              type="button"
              aria-label="Сбросить"
              className="cursor-pointer rounded-xl border border-white/20 px-4 hover:bg-white/10"
              onClick={reset}
            >
              <RotateCcw size={19} />
            </button>
          </div>
          <button
            type="button"
            disabled={active}
            onClick={() => start(true)}
            className="cursor-pointer text-sm text-cyan-200 underline-offset-4 hover:underline disabled:cursor-default disabled:text-slate-400"
          >
            {active
              ? "Следите за отметкой на шкале"
              : "Посмотреть пример заливки"}
          </button>
        </div>
      </div>
      <p className="mt-3 text-sm text-lab-muted">
        Ускоренная симуляция. Объёмы и время реакции условные. В реальной
        воронке подачу останавливает человек.
      </p>
      {history.length > 0 && (
        <div className="mt-6 rounded-2xl border border-lab-border p-5">
          <h3 className="font-semibold">Последние попытки</h3>
          <ul>
            {history.map((row) => (
              <li
                className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-lab-border pt-3 text-sm"
                key={row.id}
              >
                <span>
                  {format(row.target)} л ·{" "}
                  {row.rate === 400 ? "Спокойно" : "Быстро"}
                </span>
                <span className="font-mono">
                  {row.actual === row.target
                    ? "Точно в цель"
                    : `${row.actual > row.target ? "+" : "−"}${Math.abs(row.actual - row.target)} мл`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
