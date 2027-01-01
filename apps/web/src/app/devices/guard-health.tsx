"use client";
import { useState } from "react";
import { CloudReview, GuardConnect } from "./guard-connect";

type Health = {
  version: number;
  slot: number;
  bound: number;
  error: number;
  cause: number;
  done: number;
  oil: [number, number][];
  reviews: [number, number, number, number, number, number, number][];
  points: [number, number, number, number, number, number, number, number][];
};
function check(h: Health) {
  const int = (v: number, lo: number, hi: number) =>
    Number.isInteger(v) && v >= lo && v <= hi;
  const row = (v: number[], n: number) =>
    Array.isArray(v) && v.length === n && v.every((x) => int(x, -65535, 65535));
  if (
    h?.version !== 5 ||
    !int(h.slot, 0, 3) ||
    !int(h.cause, 0, 255) ||
    ![h.done, h.bound, h.error].every((x) => int(x, 0, 1)) ||
    !Array.isArray(h.oil) ||
    h.oil.length !== 6 ||
    !h.oil.every((v) => row(v, 2) && int(v[0], 0, 5) && int(v[1], 0, 2500)) ||
    !Array.isArray(h.reviews) ||
    h.reviews.length !== 8 ||
    !h.reviews.every((v) => row(v, 7) && int(v[0], 0, 7)) ||
    !Array.isArray(h.points) ||
    h.points.length > 121 ||
    !h.points.every(
      (v, i) =>
        row(v, 8) &&
        int(v[1], 0, 15) &&
        int(v[6], -1, 2500) &&
        (!i || v[0] > (h.points[i - 1]?.[0] ?? 0)),
    ) ||
    Boolean(h.cause) !== Boolean(h.points.length) ||
    h.points.filter((p) => p[0] === 0).length !== Number(!!h.cause) ||
    (h.done && (h.points.at(-1)?.[0] ?? 0) < 60000)
  )
    throw Error();
  return h;
}
const fmt = (n: number) => n.toFixed(2).replace(".", ",");
const button =
  "cursor-pointer rounded-xl border border-lab-cyan px-4 py-2 text-sm text-lab-cyan";
function Details({ h }: { h: Health }) {
  const [idx, select] = useState(h.points.findIndex((p) => p[0] === 0));
  const p = h.points[idx];
  const start = h.reviews.filter((r) => r[0] & 2),
    fan = h.reviews.filter((r) => r[0] & 4);
  const last = start.at(-1),
    cool = fan.at(-1);
  const ready = h.oil.filter((r) => r[0] === 5).length;
  const trigger = h.points.find((r) => !r[0]);
  const oil = h.points.filter((r) => r[6] >= 0);
  const max = Math.max(100, ...oil.map((r) => r[6]));
  const x = (t: number) => 300 + (280 * t) / 61000;
  const line = h.points
    .map((r, i) =>
      r[6] < 0
        ? ""
        : (i &&
          (h.points[i - 1]?.[6] ?? -1) >= 0 &&
          r[0] - (h.points[i - 1]?.[0] ?? 0) < 2500
            ? "L"
            : "M") +
          x(r[0]) +
          " " +
          (140 - (115 * r[6]) / max),
    )
    .join(" ");
  const reason = [
    "Перегрев",
    "Недозаряд",
    "Перезаряд",
    "Датчик",
    "Связь",
    "Контакт",
    "Нагрев",
    "Давление ниже профиля",
  ]
    .filter((_, i) => h.cause & (1 << i))
    .join(" · ");
  const cards = [
    [
      "Давление масла",
      `${ready} из 6 режимов изучено`,
      trigger && trigger[6] >= 0
        ? `${fmt(trigger[6] / 100)} бар в момент события`
        : "Нет замера в момент события",
      h.cause & 128
        ? "Сверьте давление с контрольным манометром и проверьте калибровку A1 и T2."
        : "Сравнивайте при одинаковых температуре масла и оборотах.",
    ],
    [
      "Холодный пуск",
      `${start.length} замеров из последних 8`,
      last
        ? `${fmt(last[3] / 1000)} В при ${last[1]} °C ОЖ`
        : "Недостаточно данных",
      last && start[0] && start.length > 1
        ? "Изменение минимума с первого замера " +
          fmt((last[3] - start[0][3]) / 1000) +
          " В. Сравните при сходной температуре."
        : "Для сравнения нужны два подтверждённых пуска.",
    ],
    [
      "Охлаждение",
      `${fan.length} интервалов с импульсами D4`,
      cool
        ? `Изменение ОЖ ${-cool[6]} °C за ${cool[5]} с`
        : "Недостаточно данных",
      cool && cool[6] <= 0
        ? "Снижение не зафиксировано. Проверьте режим вентилятора и условия замера."
        : "Оценка на стоянке. Импульсы не подтверждают воздушный поток.",
    ],
  ];
  return (
    <div className="mt-5 space-y-4">
      <p className="text-sm text-lab-muted">
        Авто {h.slot || "без профиля"} ·{" "}
        {h.bound ? "Профиль по VIN" : "Без привязки VIN"} · Покрытие данными
        указано для каждой системы
      </p>
      {h.error === 1 && (
        <p className="text-amber-400">
          Ошибка профиля. Перед оценкой проверьте настройки Core.
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-3">
        {cards.map(([name, coverage, value, detail]) => (
          <div key={name} className="rounded-xl border border-lab-border p-4">
            <h4 className="font-semibold">{name}</h4>
            <p className="mt-1 text-xs text-lab-muted">{coverage}</p>
            <p className="mt-4 font-medium text-lab-cyan">{value}</p>
            <p className="mt-2 text-sm text-lab-muted">{detail}</p>
          </div>
        ))}
      </div>
      <details className="rounded-xl border border-lab-border p-4 text-sm">
        <summary className="cursor-pointer text-lab-cyan">
          История пусков и охлаждения
        </summary>
        <p className="my-3 text-lab-muted">
          От ранних записей к последним. Изменение ОЖ показано за самый длинный
          интервал работы D4 на стоянке.
        </p>
        <div className="space-y-2">
          {h.reviews
            .filter((r) => r[0] !== 0)
            .map((r, i) => {
              const label = String(i + 1).padStart(2, "0");
              return (
                <div
                  key={label}
                  className="grid gap-1 border-t border-lab-border pt-2 tabular-nums sm:grid-cols-2"
                >
                  <span>
                    {label} ·{" "}
                    {r[0] & 1 ? `ОЖ ${r[1]} °C` : "Без холодного пуска"} ·{" "}
                    {r[0] & 2
                      ? `${fmt(r[2] / 1000)} → ${fmt(r[3] / 1000)} В`
                      : "Нет замера"}
                  </span>
                  <span>
                    {r[0] & 4
                      ? `D4 · ${r[5]} с · изменение ОЖ ${-r[6]} °C`
                      : "Нет интервала D4"}
                  </span>
                </div>
              );
            })}
          {!h.reviews.some((r) => r[0]) && <p>Нет наблюдений.</p>}
        </div>
      </details>
      <details className="rounded-xl border border-lab-border p-4 text-sm">
        <summary className="cursor-pointer text-lab-cyan">
          Эталоны давления по режимам
        </summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {h.oil.map(([count, ref], i) => {
            const title = `${i < 3 ? "70–94" : "95–119"} °C · ${["600–1099", "1100–1999", "2000–3000"][i % 3]} об/мин`;
            return (
              <div
                key={title}
                className="rounded-lg border border-lab-border p-3"
              >
                <p className="text-xs text-lab-muted">{title}</p>
                <p>
                  {count === 5
                    ? `${fmt(ref / 100)} бар`
                    : `Обучение ${count} / 5`}
                </p>
              </div>
            );
          })}
        </div>
      </details>
      {p ? (
        <div className="rounded-xl bg-slate-950 p-4 text-slate-100">
          <p className="font-medium text-amber-300">{reason}</p>
          <p className="text-sm text-slate-400">
            {h.done ? "Запись завершена" : "Запись прервана"} ·{" "}
            {h.points.length} точек ·{" "}
            {Math.round((h.points[0]?.[0] ?? 0) / 1000)} …{" "}
            {Math.round((h.points.at(-1)?.[0] ?? 0) / 1000)} с
          </p>
          {oil.length > 0 && (
            <svg viewBox="0 0 600 175" className="mt-3 w-full">
              <title>Давление масла в барах относительно момента события</title>
              <path d="M20 140H580 M20 82H580 M20 25H580" stroke="#233447" />
              <path d="M300 10V145" stroke="#ffb356" strokeDasharray="5 4" />
              <path d={line} fill="none" stroke="#45e3cd" strokeWidth="3" />
              <path d={`M${x(p[0])} 10V145`} stroke="white" />
              <g fill="#bacbdd" fontSize="16">
                <text x="20" y="18">
                  {fmt(max / 100)} бар
                </text>
                <text x="20" y="163">
                  −60 с
                </text>
                <text x="286" y="163">
                  0 с
                </text>
                <text x="530" y="163">
                  +60 с
                </text>
              </g>
            </svg>
          )}
          <input
            aria-label="Время относительно события"
            className="w-full accent-cyan-400"
            type="range"
            min={0}
            max={h.points.length - 1}
            value={idx}
            onChange={(e) => select(Number(e.target.value))}
          />
          <p className="text-sm tabular-nums">
            {(p[0] / 1000).toFixed(1)} с ·{" "}
            {p[6] >= 0
              ? `${fmt(p[6] / 100)} бар / ${p[7]} °C масла`
              : "Нет замера масла"}{" "}
            · {p[1] & 2 ? `${p[3]} об/мин` : "Нет RPM"} ·{" "}
            {p[1] & 1 ? `${p[2]} °C ОЖ` : "Нет ОЖ"} ·{" "}
            {p[1] & 8 ? `${fmt(p[5] / 1000)} В` : "Нет напряжения"}
          </p>
          <button
            type="button"
            className="mt-3 cursor-pointer text-sm text-cyan-300"
            onClick={() => select(h.points.findIndex((r) => !r[0]))}
          >
            К моменту события
          </button>
        </div>
      ) : (
        <p>Записанного события для этого слота нет.</p>
      )}
      <p className="text-xs text-lab-muted">
        Локальный разбор по правилам Guard. Число наблюдений показывает объём
        данных. Для подтверждения причины нужна проверка.
      </p>
    </div>
  );
}
export function GuardHealth() {
  const [state, set] = useState<{
    h: Health;
    demo: boolean;
    id: number;
  } | null>(null);
  const [error, fail] = useState(false),
    [busy, wait] = useState(false);
  async function load(file?: File) {
    wait(true);
    fail(false);
    set(null);
    try {
      if (file && file.size > 65536) throw Error();
      const text = file
        ? await file.text()
        : await (await fetch("/guard-health-05.json")).text();
      set({ h: check(JSON.parse(text)), demo: !file, id: Date.now() });
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="mt-5 border-t border-lab-border pt-5">
      <GuardConnect />
      <h3 className="mt-5 font-semibold">
        Guard 0.5 / 0.6 · Состояние систем и запись события
      </h3>
      <p className="mt-1 text-sm text-lab-muted">
        Масло, пуски и охлаждение. Откройте JSON из Guard-Setup. Локальный
        разбор без отправки. Облачный анализ включается отдельно.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          className={button}
          onClick={() => load()}
        >
          Пример Guard 0.5
        </button>
        <label className={button}>
          Открыть отчёт JSON
          <input
            className="sr-only"
            type="file"
            accept=".json"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void load(f);
            }}
          />
        </label>
      </div>
      {error && (
        <p role="alert">
          Не удалось прочитать отчёт Guard 0.5. Выберите guard-health.json до 64
          КБ.
        </p>
      )}
      {state && (
        <>
          <p className="mt-4 font-medium">
            {state.demo
              ? "Учебный пример · падение давления масла"
              : "Отчёт из файла"}
          </p>
          <Details h={state.h} />
          {!state.demo && <CloudReview key={state.id} report={state.h} />}
        </>
      )}
    </section>
  );
}
