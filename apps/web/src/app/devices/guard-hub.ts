export const channels = [
  ["A1", "Давление масла", 46, 53, "бар", 2.8],
  ["A2", "Давление топлива", 53, 25, "бар", 3.6],
  ["A3", "Наддув", 70, 32, "бар", 0.6],
  ["A4", "Доп. давление", 27, 32, "бар", 2.1],
  ["T1", "Температура ГБЦ", 54, 40, "°C", 98],
  ["T2", "Температура масла", 37, 42, "°C", 94],
  ["T3", "Температура ОЖ", 72, 69, "°C", 92],
  ["T4", "Температура АКПП", 18, 46, "°C", 81],
  ["D1", "Уровень ОЖ", 85, 22, "", 1],
  ["D2", "Уровень масла", 37, 64, "", 1],
  ["D3", "Датчик утечки", 58, 64, "", 0],
  ["D4", "Вентилятор", 50, 81, "об/мин", 1540],
] as const;
export type Port = (typeof channels)[number][0];
export const kits: { label: string; ports: Port[] }[] = [
  { label: "Масло", ports: ["A1", "T2", "D2"] },
  { label: "Охлаждение", ports: ["T1", "T3", "D1", "D3", "D4"] },
  { label: "Трансмиссия", ports: ["T4"] },
  { label: "Все каналы", ports: channels.map((c) => c[0]) },
  { label: "Отключить все", ports: [] },
];
export const modes = [
  "Штатная работа",
  "Утечка ОЖ",
  "Падение давления",
  "Отказ вентилятора",
  "Потеря связи",
] as const;
export type Mode = (typeof modes)[number];
export function simulate(mode: Mode, seconds: number, ports: Port[]) {
  const lost = mode === modes[4] && seconds >= 3;
  const leak = mode === modes[1],
    oil = mode === modes[2],
    fan = mode === modes[3];
  const p = Math.min(1, Math.max(0, (seconds - 2) / 10));
  const values = new Map<Port, string>();
  if (!lost)
    for (const [id, , , , unit, base] of channels) {
      if (!ports.includes(id)) continue;
      let v: number = base;
      if (id === "A1" && oil) v = 2.8 - 2.4 * p;
      if (id === "T1") v += leak ? 32 * p : fan ? 23 * p : 0;
      if (id === "T3") v += fan ? 17 * p : leak ? 4 * p : 0;
      if (id === "D4" && fan) v = Math.max(0, 1540 * (1 - p * 2));
      const reading =
        id === "D1"
          ? leak && p >= 0.4
            ? "Низкий"
            : "Норма"
          : id === "D2"
            ? "Норма"
            : id === "D3"
              ? leak && p >= 0.2
                ? "Жидкость"
                : "Сухо"
              : `${v.toFixed(unit === "бар" ? 1 : 0).replace(".", ",")} ${unit}`;
      values.set(id, reading);
    }
  const has = (id: Port) => values.has(id);
  let title = "Параметры стабильны",
    level: "silent" | "warning" | "critical" = "silent";
  let detail =
    "Доступны только выбранные каналы. Сравните показания с теми же датчиками в аварийном сценарии.";
  const obd = Math.round(92 + (fan ? 17 : leak ? 4 : 0) * p);
  if (!ports.length || lost) {
    level = lost ? "warning" : "silent";
    title = lost ? "Связь с Hub потеряна" : "Только OBD-II";
    detail = lost
      ? "Показания Hub устарели и исключены из анализа. Проверьте питание модуля и канал связи. Штатный опрос OBD-II продолжается."
      : "Подключите каналы на схеме. Давление масла, уровень жидкости и вращение вентилятора в этой записи OBD-II недоступны.";
  } else if (oil) {
    if (!has("A1")) {
      title = "Давление неизвестно";
      detail =
        "Для оценки давления нужен A1. Даже нормальный уровень масла не подтверждает достаточное давление.";
    } else if (p >= 0.5) {
      level = p >= 0.85 ? "critical" : "warning";
      title =
        level === "critical"
          ? "Низкое давление масла"
          : "Давление масла падает";
      detail = `A1 показывает ${values.get("A1")} при 2400 об/мин. ${has("D2") ? "D2 показывает нормальный уровень. " : ""}Падение давления само по себе не доказывает утечку. В сервисе стоит проверить давление контрольным манометром.`;
    }
  } else if (leak) {
    const wet = has("D3") && p >= 0.2,
      low = has("D1") && p >= 0.4,
      hot = has("T1") && p >= 0.6;
    if (!has("D1") && !has("D3") && !has("T1")) {
      title = "Недостаточно данных";
      detail =
        "Добавьте D1 для контроля уровня, D3 для обнаружения жидкости или T1 для измерения температуры ГБЦ.";
    } else if (wet || low || hot) {
      level = hot || (low && wet) ? "critical" : "warning";
      title =
        wet && low
          ? "Возможна утечка ОЖ"
          : hot
            ? "Нагрев ГБЦ"
            : low
              ? "Низкий уровень ОЖ"
              : "Обнаружена жидкость";
      detail = [
        wet ? "D3 обнаружил жидкость." : "",
        low ? "D1 фиксирует низкий уровень ОЖ." : "",
        hot ? `Температура ГБЦ по T1 — ${values.get("T1")}.` : "",
        "По температуре OBD-II утечку подтвердить нельзя. Нужна проверка герметичности системы охлаждения.",
      ].join(" ");
    }
  } else if (fan && p >= 0.5) {
    level = p >= 0.75 ? "critical" : "warning";
    title = p >= 0.75 ? "Перегрев на стоянке" : "Температура растёт";
    detail = has("D4")
      ? "При запросе на включение D4 не видит оборотов. Проверьте вентилятор, его питание и сам датчик оборотов."
      : "По OBD-II заметен рост температуры. Подключите D4, чтобы проверить, вращается ли вентилятор при запросе на включение.";
  }
  if (!ports.length && fan && p >= 0.5) {
    level = p >= 0.75 ? "critical" : "warning";
    title = "Нагрев по OBD-II";
  }
  return { values, title, level, detail, lost, obd };
}
