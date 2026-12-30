"use client";
import { Play, Square, Volume2, VolumeX } from "lucide-react";
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { litres, type Reading, reading } from "./funnel-meter";
import type { createViewer } from "./funnel-scene";

type Viewer = Awaited<ReturnType<typeof createViewer>>;
function signal(
  context: AudioContext | null,
  frequency: number,
  count: number,
) {
  if (context?.state !== "running") return;
  for (let i = 0; i < count; i++) {
    const tone = context.createOscillator(),
      gain = context.createGain();
    const t = context.currentTime + 0.19 * i;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.08, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.155);
    tone.connect(gain).connect(context.destination);
    tone.start(t);
    tone.stop(t + 0.16);
  }
}
export function FunnelControl({
  viewer,
  setRunning,
  canvas,
  module,
}: {
  module?: { target?: number; rate?: number } | undefined;
  viewer: RefObject<Viewer | null>;
  setRunning: (value: boolean) => void;
  canvas: RefObject<HTMLCanvasElement | null>;
}) {
  const [target, setTarget] = useState(module?.target ?? 3300);
  const [rate, setRate] = useState(module?.rate ?? 400);
  const [state, setState] = useState<Reading | null>(null);
  const [sound, setSound] = useState(false);
  const [automatic, setAutomatic] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const enabled = useRef(false);
  const frame = useRef(0);
  const cut = useRef(0);
  const startTime = useRef(0);
  const active = state !== null && !state.done;
  useEffect(() => {
    viewer.current?.pour(null, module?.target ?? 3300);
  }, [viewer, module]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      void audio.current?.close();
    },
    [],
  );
  function begin() {
    if (!viewer.current) return;
    if (window.innerWidth < 1024)
      canvas.current?.scrollIntoView({ block: "start", behavior: "instant" });
    const started = performance.now();
    startTime.current = started;
    cut.current = (target + (automatic ? 0 : 600)) / rate;
    let warned = false,
      over = false;
    setRunning(true);
    function tick() {
      const time = (performance.now() - started) / 1000;
      const data = reading(time, cut.current, rate, target);
      if (data.warning && !warned) {
        warned = true;
        if (enabled.current) signal(audio.current, 900, 2);
      }
      if (data.excess && !over) {
        over = true;
        if (enabled.current) signal(audio.current, 430, 3);
      }
      viewer.current?.pour(data, target);
      setState(data);
      if (data.done) {
        if (enabled.current && !over) signal(audio.current, 1250, 1);
        setRunning(false);
        return;
      }
      frame.current = requestAnimationFrame(tick);
    }
    tick();
  }
  const disabled = active && state.time >= state.until;
  const color = state?.color ?? "#89ecff";
  const chip =
    "rounded-lg border border-white/15 px-2 py-2 text-sm aria-pressed:border-cyan-300 aria-pressed:text-cyan-200 cursor-pointer disabled:cursor-default";
  return (
    <div
      className="space-y-3"
      style={{ "--pour-color": color } as CSSProperties}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p
            role="status"
            className="text-sm font-semibold text-(--pour-color)"
          >
            {state?.status ?? "Демонстрация заливки"}
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono">
            <strong className="text-3xl">{litres(state?.volume ?? 0)} л</strong>
            <span className="text-sm text-slate-300">
              {((state?.out ?? 0) * 0.06).toFixed(1).replace(".", ",")} л/мин
            </span>
          </div>
        </div>
        <button
          type="button"
          className={chip}
          aria-pressed={sound}
          aria-label="Звук 3D-модели"
          onClick={() => {
            if (!sound) {
              audio.current ??= new AudioContext();
              void audio.current
                .resume()
                .then(() => signal(audio.current, 880, 1));
            }
            enabled.current = !sound;
            setSound(!sound);
          }}
        >
          {sound ? <Volume2 size={21} /> : <VolumeX size={21} />}
        </button>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full w-(--pour-progress) bg-(--pour-color)"
          style={
            {
              "--pour-progress": `${Math.min(100, ((state?.volume ?? 0) / target) * 100)}%`,
            } as CSSProperties
          }
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (active) {
              cut.current = Math.min(
                cut.current,
                (performance.now() - startTime.current) / 1000,
              );
            } else begin();
          }}
          className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-action px-3 py-3 font-semibold text-brand-action-foreground transition-colors hover:bg-brand-action-hover disabled:opacity-70"
        >
          {active ? (
            <Square size={16} fill="currentColor" />
          ) : (
            <Play size={16} fill="currentColor" />
          )}
          {disabled ? "Стекание…" : active ? "Остановить" : "Залить в 3D"}
        </button>
        <button
          className={chip}
          type="button"
          onClick={() => {
            cancelAnimationFrame(frame.current);
            setRunning(false);
            setState(null);
            viewer.current?.pour(null, target);
          }}
        >
          Сброс
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {[
          ["all", "Общий вид"],
          ["meter", "Расходомер"],
          ["screen", "Экран"],
        ].map(([mode, label]) => (
          <button
            type="button"
            className={chip}
            key={mode}
            onClick={() => viewer.current?.view(mode ?? "all")}
          >
            {label}
          </button>
        ))}
      </div>
      <fieldset disabled={active} className="grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-300">
          Цель
          <select
            className="mt-1 block w-full rounded-lg bg-slate-800 px-2 py-2 text-sm text-white"
            value={target}
            onChange={(e) => {
              const value = Number(e.target.value);
              setTarget(value);
              setState(null);
              viewer.current?.pour(null, value);
            }}
          >
            {[1000, 2000, 3300, 4000, 5000].map((v) => (
              <option key={v} value={v}>
                {litres(v)} л
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-300">
          Темп
          <select
            className="mt-1 block w-full rounded-lg bg-slate-800 px-2 py-2 text-sm text-white"
            value={rate}
            onChange={(e) => {
              setRate(Number(e.target.value));
              setState(null);
              viewer.current?.pour(null, target);
            }}
          >
            <option value="150">Медленно</option>
            <option value="400">Спокойно</option>
            <option value="600">Быстро</option>
          </select>
        </label>
        <label className="col-span-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-brand"
            checked={automatic}
            onChange={(e) => {
              setAutomatic(e.target.checked);
              setState(null);
              viewer.current?.pour(null, target);
            }}
          />
          Автопоказ до цели
        </label>
      </fieldset>
      <p className="text-xs leading-relaxed text-slate-300">
        {automatic
          ? "Автопоказ учитывает остаток в чаше. В реальности подачу останавливает человек."
          : "На жёлтом сигнале нажмите «Остановить». Остаток из чаши продолжит поступать в расходомер."}
      </p>
    </div>
  );
}
