"use client";
import { useMemo } from "react";

type Row = number[];
const fmt = (n: number, d = 1) => n.toFixed(d).replace(".", ",");
const code = (n: number) =>
  "PCBU".charAt(n >>> 14) +
  ((n >> 12) & 3) +
  (n & 4095).toString(16).toUpperCase().padStart(3, "0");
const tr = (a: Row, j: number) => (((a[j] ?? 128) - 128) * 100) / 128;
const has = (a: Row, b: number) => Boolean((a[53] ?? 0) & b);
const advice: readonly (readonly [string, string])[] = [
  [
    "Быстрый нагрев",
    "Сопоставьте рост температуры с нагрузкой и скоростью. Проверьте уровень ОЖ на холодном двигателе и работу системы охлаждения.",
  ],
  [
    "Нет импульсов вентилятора",
    "Проверьте сигнал D4 и разъём, затем сопоставьте обороты с командой ЭБУ на включение. Без этой команды отказ вентилятора не подтверждён.",
  ],
  [
    "Затяжной прогрев",
    "Сравните с прогревом в похожую погоду и с той же нагрузкой. Проверьте датчик ОЖ и закрытие термостата на холодном двигателе.",
  ],
  [
    "Устойчивая коррекция смеси",
    "Сравните коррекции на холостом ходу и под нагрузкой. Проверьте герметичность впуска, показания расходомера и давление топлива.",
  ],
  [
    "Глубокая просадка при пуске",
    "Повторите замер на клеммах АКБ с учётом температуры. Проверьте контакты, массу и ток стартера. Один пуск не определяет остаточный ресурс АКБ.",
  ],
  [
    "Сохранённые ошибки ЭБУ",
    "Сохраните стоп-кадры и проверьте расшифровку по документации автомобиля. Код не указывает однозначно на деталь для замены.",
  ],
  [
    "Остывание на ходу",
    "Проверьте достоверность температуры и работу термостата. Учитывайте наружную температуру, отопитель и длительные спуски.",
  ],
] as const;
function summarize(rows: Row[]) {
  const start = rows[0]?.[2] ?? 0;
  const time = (r: Row) => fmt(((r[2] ?? 0) - start) / 1000);
  const notes = advice
    .flatMap(([label, action], i) => {
      const a = rows.find((r) => (r[54] ?? 0) & (1 << i));
      if (!a) return [];
      let evidence = "";
      if (i === 0 || i === 1)
        evidence =
          fmt(a[45] ?? 0, 0) +
          " °C, рост " +
          fmt((a[55] ?? 0) / 10) +
          " °C/мин";
      if (i === 2 || i === 6)
        evidence = `${fmt(a[45] ?? 0, 0)} °C при ${a[47]} км/ч`;
      if (i === 3)
        evidence = `STFT + LTFT банка 1 около ${fmt(tr(a, 56) + tr(a, 57))} %`;
      if (i === 4)
        evidence =
          fmt((a[60] ?? 0) / 1000, 2) +
          " → " +
          fmt((a[59] ?? 0) / 1000, 2) +
          " В";
      return [{ label, action, evidence, sec: time(a), ms: a[2] ?? 0 }];
    })
    .sort((a, b) => a.ms - b.ms);
  const over = rows.find((a) => (a[51] ?? 0) & 1);
  if (over)
    notes.unshift({
      label: "Критическая температура",
      action:
        "Проверьте систему охлаждения до следующей поездки. Не открывайте крышку горячей системы.",
      evidence: (over[44] ?? 0) & 1 ? `${over[45]} °C` : "Показание устарело",
      sec: time(over),
      ms: 0,
    });
  const scanned = rows.filter((a) => has(a, 16));
  const all = new Set<string>();
  for (const a of scanned)
    for (const n of a.slice(62, 62 + (a[61] ?? 0))) if (n) all.add(code(n));
  const max = (values: number[], digits: number, unit: string) =>
    values.length
      ? fmt(
          values.reduce((a, b) => Math.max(a, b)),
          digits,
        ) +
        " " +
        unit
      : "Нет данных";
  const starts = rows.filter((r) => has(r, 64)).map((a) => a[59] ?? 0);
  const trims = rows.filter(
    (r) => has(r, 2) && has(r, 4) && has(r, 8) && r[58] === 2,
  );
  const facts = [
    [
      "Пик ОЖ",
      max(
        rows.filter((r) => (r[44] ?? 0) & 1).map((a) => a[45] ?? 0),
        0,
        "°C",
      ),
    ],
    [
      "Макс. темп ОЖ",
      max(
        rows.filter((r) => has(r, 1)).map((a) => (a[55] ?? 0) / 10),
        1,
        "°C/мин",
      ),
    ],
    [
      "Мин. при пуске",
      starts.length
        ? `${fmt(starts.reduce((a, b) => Math.min(a, b)) / 1000, 2)} В`
        : "Нет замера",
    ],
    [
      "Пик |STFT + LTFT|",
      max(
        trims.map((a) => Math.abs(tr(a, 56) + tr(a, 57))),
        1,
        "%",
      ),
    ],
  ];
  const dtc = scanned.length
    ? (all.size ? Array.from(all).join(", ") : "Получен пустой список") +
      (scanned.some((a) => has(a, 32)) ? " · возможен неполный список" : "")
    : "Нет свежего ответа Mode 03";
  const partial =
    !rows.some((r) => has(r, 1)) ||
    !trims.length ||
    !starts.length ||
    !scanned.length;
  return { facts, notes, dtc, partial };
}
export function GuardPredict({ rows, demo }: { rows: Row[]; demo: boolean }) {
  const { facts, notes, dtc, partial } = useMemo(() => summarize(rows), [rows]);
  const description = `${demo ? "Учебный пример. Показания смоделированы. " : ""}Выводы по правилам Guard 0.3. Время от начала доступного фрагмента. Отсутствие признака не гарантирует исправность.`;
  const save = () => {
    const text = [
      `ParamLab Guard 0.3 · Сеанс ${rows[0]?.[1]}`,
      description,
      ...facts.map((f) => f.join(" — ")),
      `Коды ЭБУ — ${dtc}`,
      ...(notes.length
        ? []
        : [
            partial
              ? "Недостаточно данных для полной оценки."
              : "По доступным данным диагностические признаки не сработали.",
          ]),
      ...notes.map((n) =>
        [`${n.sec} с · ${n.label}`, n.evidence, n.action]
          .filter(Boolean)
          .join("\n"),
      ),
    ].join("\n\n");
    const url = URL.createObjectURL(
      new Blob([`\ufeff${text}`], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `Guard-${rows[0]?.[1]}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <section
      aria-label="Отчёт Guard 0.3"
      className="space-y-4 rounded-xl border border-lab-border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-xl font-semibold">
          Диагностика поездки{demo ? " · демо" : ""}
        </h4>
        <button
          className="cursor-pointer rounded-lg border border-lab-cyan px-3 py-2 text-sm text-lab-cyan"
          type="button"
          onClick={save}
        >
          Скачать отчёт
        </button>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-lab-muted">{k}</dt>
            <dd className="text-lg font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="break-words text-sm">Коды ЭБУ за сеанс · {dtc}</p>
      {!notes.length && (
        <p>
          {partial
            ? "Данных для полной оценки недостаточно."
            : "По доступным данным диагностические признаки не сработали."}
        </p>
      )}
      {notes.map((n) => (
        <div className="border-t border-lab-border pt-3" key={n.label}>
          <p className="font-semibold text-amber-400">
            {n.sec} с · {n.label}
          </p>
          <p className="mt-1 text-sm">{n.evidence}</p>
          <p className="mt-1 text-sm text-lab-muted">{n.action}</p>
        </div>
      ))}
      <p className="text-xs text-lab-muted">{description}</p>
    </section>
  );
}
