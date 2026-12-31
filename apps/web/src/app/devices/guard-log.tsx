"use client";
import { useState } from "react";
import { channels } from "./guard-hub";

type Runs = Map<number, number[][]>;
const errors = [
  "",
  "отключён",
  "ошибка питания",
  "ниже диапазона",
  "выше диапазона",
  "проверить цепь и оконечник",
  "нестабильный сигнал",
  "ожидание",
  "нет импульсов",
];
function parseLog(text: string) {
  const runs: Runs = new Map();
  let serial = -1;
  for (const line of text.trim().split(/\r?\n/)) {
    const fields = line.split(",");
    if (
      fields.shift() !== "G2" ||
      fields.length !== 44 ||
      fields.some((f) => !/^[-]?\d{1,10}$/.test(f))
    )
      throw Error();
    const a = fields.map(Number);
    const id = a[1] ?? -1;
    if (
      (a[0] ?? -1) <= serial ||
      id < 0 ||
      (a[3] ?? -1) < 0 ||
      (a[3] ?? 3) > 2 ||
      (a[2] ?? -1) < 0
    )
      throw Error();
    serial = a[0] ?? 0;
    for (let i = 0; i < 12; i++) {
      const s = a[8 + 3 * i] ?? -1;
      if (
        a[3]
          ? s < 0 ||
            s > 8 ||
            Boolean((a[7] ?? 0) & (1 << i)) !== (s === 0 || s === 8)
          : s !== 255
      )
        throw Error();
    }
    if (!runs.has(id)) runs.set(id, []);
    runs.get(id)?.push(a);
  }
  return runs;
}
export function GuardLog() {
  const [runs, setRuns] = useState<Runs>(new Map());
  const [id, select] = useState(0),
    [port, setPort] = useState(0),
    [issue, setIssue] = useState(false);
  const rows = runs.get(id) ?? [],
    j = 8 + port * 3;
  const ok = (a: number[]) => !!(a[3] && (a[7] ?? 0) & (1 << port));
  const val = (a: number[]) => (a[j + 2] ?? 0) / (port === 11 ? 10 : 1);
  const unit = port < 4 ? "мВ" : port < 8 ? "Ом" : port === 11 ? "Гц" : "";
  const vals = rows.filter(ok).map(val);
  const low = vals.length ? Math.min(...vals) : 0,
    high = vals.length ? Math.max(...vals) : 0;
  const t0 = rows[0]?.[2] ?? 0,
    dt = (rows.at(-1)?.[2] ?? 0) - t0;
  let path = "",
    prev = -1;
  const counts = new Map<number, number>();
  for (const a of rows) {
    const t = a[2] ?? 0;
    if (!ok(a)) {
      prev = -1;
    } else {
      const x = 8 + (884 * (t - t0)) / Math.max(1, dt),
        y = 125 - (104 * (val(a) - low)) / Math.max(1, high - low);
      path +=
        (prev < 0 || t - prev > 2000 ? "M" : "L") +
        x.toFixed(1) +
        " " +
        y.toFixed(1) +
        "h0.3";
      prev = t;
    }
    const status = a[j] ?? 255;
    if (status) counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const onWire = rows.filter((a) => a[3] === 1).length,
    onAir = rows.filter((a) => a[3] === 2).length;
  return (
    <div className="mt-5 rounded-2xl border border-lab-border p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">Журнал вашего Guard Core</h3>
          <p className="mt-1 text-sm text-lab-muted">
            CSV формата G2 · Обработка только в браузере
          </p>
        </div>
        <label className="relative cursor-pointer rounded-xl border border-lab-cyan px-4 py-2 text-lab-cyan">
          Открыть журнал
          <input
            aria-label="Открыть журнал Guard Core"
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            type="file"
            accept=".csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 16000000) throw Error();
                const next = parseLog(await file.text());
                setRuns(next);
                select(Array.from(next.keys()).at(-1) ?? 0);
                setIssue(false);
              } catch {
                setRuns(new Map());
                setIssue(true);
              }
            }}
          />
        </label>
      </div>
      {issue && (
        <p role="alert" className="mt-3 text-amber-400">
          Не удалось прочитать файл. Выберите экспорт G2 до 16 МБ.
        </p>
      )}
      {rows.length > 0 && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Сеанс"
              className="max-w-full rounded-lg bg-slate-900 p-2 text-white"
              value={id}
              onChange={(e) => select(Number(e.target.value))}
            >
              {Array.from(runs.keys()).map((k, i) => (
                <option key={k} value={k}>
                  Сеанс {i + 1} · {runs.get(k)?.length} зап.
                </option>
              ))}
            </select>
            <select
              aria-label="Датчик"
              className="max-w-full rounded-lg bg-slate-900 p-2 text-white"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
            >
              {channels.map(([k, n], i) => (
                <option key={k} value={i}>
                  {k} · {n}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="text-sm text-lab-muted underline"
              onClick={() => setRuns(new Map())}
            >
              Закрыть журнал
            </button>
          </div>
          <p className="text-sm text-lab-muted">
            {(dt / 1000).toFixed(1)} с · Записей по RS-485 — {onWire}, по
            ESP-NOW — {onAir}, без связи — {rows.length - onWire - onAir}
          </p>
          {vals.length ? (
            <>
              <p className="text-lg font-semibold">
                Мин. {low} {unit} · Макс. {high} {unit}
              </p>
              <svg
                role="img"
                aria-label="Показания за сеанс"
                className="w-full text-lab-cyan"
                viewBox="0 0 900 145"
              >
                {[21, 73, 125].map((y) => (
                  <path
                    key={y}
                    d={"M8 " + y + "H892"}
                    stroke="currentColor"
                    opacity=".16"
                  />
                ))}
                <path
                  d={path}
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
            </>
          ) : (
            <p>Нет достоверных показаний этого канала.</p>
          )}
          {port >= 8 && port < 11 && <p>0 — контакт разомкнут, 1 — замкнут.</p>}
          {Array.from(counts).map(([s, n]) => (
            <p className="text-sm text-amber-400" key={s}>
              {s === 255 ? "Нет связи с Hub" : errors[s]} · {n} зап.
            </p>
          ))}
          <p className="text-sm text-lab-muted">
            {counts.has(2)
              ? "Проверьте питание и нагрузку датчика. "
              : counts.has(5)
                ? "Проверьте проводку и резистор 10 кОм на датчике. "
                : counts.has(8)
                  ? "Проверьте, была ли команда на вращение вентилятора. "
                  : ""}
            Значения с учётом калибровки. Для пересчёта в бары и градусы нужна
            характеристика датчика. Демоотчёты и чат ниже используют только
            учебные поездки.
          </p>
        </div>
      )}
    </div>
  );
}
