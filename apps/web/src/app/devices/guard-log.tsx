"use client";
import { useState } from "react";
import { GuardHealth } from "./guard-health";
import { channels } from "./guard-hub";
import { GuardPredict } from "./guard-predict";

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
  let format = "";
  for (const line of text.trim().split(/\r?\n/)) {
    const fields = line.split(",");
    const type = fields.shift();
    if (
      !type ||
      !["G2", "G3", "G4"].includes(type) ||
      (format && format !== type) ||
      fields.length !== (type === "G4" ? 68 : type === "G3" ? 53 : 44) ||
      fields.some((f) => !/^[-]?\d{1,10}$/.test(f))
    )
      throw Error();
    format = type;
    const a = fields.map(Number);
    if (
      type !== "G2" &&
      ((a[44] ?? -1) < 0 ||
        (a[44] ?? 16) > 15 ||
        (a[49] ?? 5) > 4 ||
        (a[49] ?? -1) < 0)
    )
      throw Error();
    if (type === "G4") {
      const within = (j: number, lo: number, hi: number) =>
        (a[j] ?? -99999) >= lo && (a[j] ?? 99999) <= hi;
      if (
        !within(53, 0, 255) ||
        !within(54, 0, 127) ||
        !within(55, -3000, 3000) ||
        ![56, 57, 58].every((j) => within(j, 0, 255)) ||
        !within(59, 0, 40000) ||
        !within(60, 0, 40000) ||
        !within(61, 0, 6) ||
        a.slice(62).some((v) => v < 0 || v > 65535)
      )
        throw Error();
    }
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
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(false);
  async function load(file?: File) {
    setLoading(true);
    try {
      if (file && file.size > 16000000) throw Error();
      const data = file
        ? await file.text()
        : await fetch("/guard-firmware-03.csv").then((r) => {
            if (!r.ok) throw Error();
            return r.text();
          });
      setDemo(!file);
      const next = parseLog(data);
      setRuns(next);
      setPort(Array.from(next.values())[0]?.[0]?.length !== 44 ? 12 : 0);
      select(Array.from(next.keys()).at(-1) ?? 0);
      setIssue(false);
    } catch {
      setRuns(new Map());
      setIssue(true);
    } finally {
      setLoading(false);
    }
  }
  const rows = runs.get(id) ?? [],
    j = 8 + port * 3;
  const engine = port >= 12;
  const g4 = rows[0]?.length === 68;
  const g3 = g4 || rows[0]?.length === 53;
  const ok = (a: number[]) =>
    port >= 16
      ? !!((a[53] ?? 0) & (1 << (port - 16)))
      : engine
        ? !!((a[44] ?? 0) & (1 << (port - 12)))
        : !!(a[3] && (a[7] ?? 0) & (1 << port));
  const val = (a: number[]) =>
    port === 16
      ? (a[55] ?? 0) / 10
      : port > 16
        ? Math.round((((a[port + 39] ?? 0) - 128) * 1000) / 128) / 10
        : engine
          ? (a[45 + port - 12] ?? 0) / (port === 15 ? 1000 : 1)
          : (a[j + 2] ?? 0) / (port === 11 ? 10 : 1);
  const unit =
    port === 16
      ? "°C/мин"
      : port > 16
        ? "%"
        : engine
          ? ["°C", "об/мин", "км/ч", "В"][port - 12]
          : port < 4
            ? "мВ"
            : port < 8
              ? "Ом"
              : port === 11
                ? "Гц"
                : "";
  const events = rows.filter(
    (a, i) =>
      !!(a[50] || a[51]) &&
      (a[50] !== rows[i - 1]?.[50] || a[51] !== rows[i - 1]?.[51]),
  );
  const vals = rows.filter(ok).map(val);
  const low = vals.length ? vals.reduce((a, b) => Math.min(a, b)) : 0,
    high = vals.length ? vals.reduce((a, b) => Math.max(a, b)) : 0;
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
    if (!engine && status) counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const onWire = rows.filter((a) => a[3] === 1).length,
    onAir = rows.filter((a) => a[3] === 2).length;
  return (
    <div className="mt-5 rounded-2xl border border-lab-border p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">Журнал вашего Guard Core</h3>
          <p className="mt-1 text-sm text-lab-muted">
            CSV формата G2, G3 или G4 · Обработка только в браузере
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="cursor-pointer rounded-xl bg-lab-cyan px-4 py-2 font-semibold text-slate-950"
            disabled={loading}
            onClick={() => load()}
          >
            {loading ? "Открываем..." : "Пример Guard 0.3"}
          </button>
          <label className="relative cursor-pointer rounded-xl border border-lab-cyan px-4 py-2 text-lab-cyan">
            Открыть журнал
            <input
              aria-label="Открыть журнал Guard Core"
              className="absolute inset-0 w-full cursor-pointer opacity-0"
              type="file"
              accept=".csv"
              disabled={loading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void load(file);
              }}
            />
          </label>
        </div>
      </div>
      <GuardHealth />
      {issue && (
        <p role="alert" className="mt-3 text-amber-400">
          Не удалось прочитать файл. Выберите экспорт G2, G3 или G4 до 16 МБ.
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
                  {demo
                    ? [
                        "Без отклонений",
                        "Долгий прогрев",
                        "Остывание на трассе",
                        "Нагрев на стоянке",
                      ][i]
                    : `Сеанс ${i + 1}`}{" "}
                  · {runs.get(k)?.length} зап.
                </option>
              ))}
            </select>
            <select
              aria-label="Датчик"
              className="max-w-full rounded-lg bg-slate-900 p-2 text-white"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
            >
              {g3 &&
                [
                  "ОЖ по ЭБУ",
                  "Обороты двигателя",
                  "Скорость",
                  "Напряжение Core",
                ].map((n, i) => (
                  <option key={n} value={12 + i}>
                    {n}
                  </option>
                ))}
              {g4 &&
                ["Темп изменения ОЖ", "STFT · банк 1", "LTFT · банк 1"].map(
                  (n, i) => (
                    <option key={n} value={16 + i}>
                      {n}
                    </option>
                  ),
                )}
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
          {g4 && <GuardPredict demo={demo} rows={rows} />}
          {g3 && events.length > 0 && (
            <div className="space-y-2 rounded-xl border border-lab-border p-3">
              <h4>Изменения уровня тревоги · {events.length}</h4>
              <div className="max-h-40 overflow-auto">
                {events.slice(0, 200).map((a) => (
                  <p
                    key={a[0]}
                    className={a[51] ? "text-red-400" : "text-amber-400"}
                  >
                    {(((a[2] ?? 0) - t0) / 1000).toFixed(1)} с ·{" "}
                    {a[51] ? "Тревога" : "Предупреждение"} ·{" "}
                    {[
                      "нагрев ОЖ",
                      "разряд",
                      "перезаряд",
                      "датчик",
                      "связь",
                      "контакт",
                      "быстрый нагрев",
                      "масло ниже минимума",
                    ]
                      .filter(
                        (_, i) => ((a[50] ?? 0) | (a[51] ?? 0)) & (1 << i),
                      )
                      .join(", ")}
                  </p>
                ))}
                {events.length > 200 && <p>Показаны первые 200 изменений.</p>}
              </div>
            </div>
          )}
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
                    d={`M8 ${y}H892`}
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
            Значения с учётом калибровки. Для пересчёта сигналов Hub в бары и
            градусы нужна характеристика датчика. Демоотчёты и чат ниже
            используют только учебные поездки.
          </p>
        </div>
      )}
    </div>
  );
}
