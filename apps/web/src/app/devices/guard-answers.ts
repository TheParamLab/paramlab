import { metrics, readings, type Trip } from "./guard-trips";

export type Topic = "temperature" | "voltage" | "speed";
type Answer = { body: string[]; minutes: number[]; topic?: Topic };
const stamp = (minute: number) => `${String(minute).padStart(2, "0")}:00`;

export function answerTrip(
  trip: Trip,
  question: string,
  cursor: number,
  previous?: Topic,
): Answer {
  const q = question.toLowerCase().replaceAll("ё", "е");
  const rows = readings(trip);
  const duration = (rows[0]?.length ?? 1) - 1;
  const moments = trip.findings.map((f) => f.minute);
  const advice = trip.advice.join(" ");
  const topic: Topic | undefined =
    /температур|перегр|охлажд|нагре|радиатор|термостат|вентилятор|антифриз|греет/.test(
      q,
    )
      ? "temperature"
      : /напряж|заряд|акб|аккум|батаре|генератор|вольт|просад|бортов/.test(q)
        ? "voltage"
        : /скорост|быстро ехал|разгон/.test(q)
          ? "speed"
          : undefined;
  const follow = topic ?? previous;
  const reply = (body: string[], minutes: number[] = [], subject = follow) => ({
    body,
    minutes,
    topic: subject,
  });
  if (
    /ехать дальше|можно ехать|продолж.*движ|безопасн|опасно|доеду|срочно/.test(
      q,
    )
  )
    return reply(
      [
        "По демозаписи нельзя решить, безопасно ли продолжать движение. Если в реальной машине горит красная лампа перегрева, остановитесь в безопасном месте и следуйте руководству автомобиля.",
        `${trip.summary}. ${trip.limitation}`,
      ],
      [trip.focus],
    );
  if (
    /масл|давлен|топлив|расход|ошибок|ошибк|dtc|пропуск|оборот|коробк|акпп|пробег|стоимост|сколько стоит/.test(
      q,
    )
  )
    return reply([
      "В этой записи есть только температура охлаждающей жидкости, напряжение и скорость. По ним нельзя ответить на этот вопрос.",
      "Можно спросить о минимальном напряжении или сравнить показания на двух минутах.",
    ]);
  const times = Array.from(
    q.matchAll(/(?:^|[^\d])([0-9]{1,3})(?::00|(?:-?(?:й|ой|ю|ую|я))?\s*мин)/g),
    (m) => Number(m[1]),
  );
  if (/сравн|между|с \d/.test(q) && times.length < 2) {
    const pair = q.match(
      /(\d{1,3})(?:-?(?:й|ой|ю|ую)|:00)?\s*(?:мин\S*\s*)?(?:и|до|по|–|-)\s*(\d{1,3})/,
    );
    if (pair) times.splice(0, times.length, Number(pair[1]), Number(pair[2]));
  }
  if (times.some((t) => t > duration))
    return reply([
      `Поездка длится ${duration} мин. Выберите минуту от 0 до ${duration}.`,
    ]);
  const fmt = (v: number, d: number) => v.toFixed(d).replace(".", ",");
  function snapshot(m: number) {
    const data = metrics.map(
      (metric, i) =>
        `${metric.label} — ${fmt(rows[i]?.[m] ?? 0, metric.digits)} ${metric.unit}`,
    );
    return `${stamp(m)} · ${data.join(", ")}.`;
  }
  if (
    times.length ||
    /ползунк|выбранн.*мин|в этот момент|сейчас на графике/.test(q)
  ) {
    const [a = cursor, b] = times;
    if (b !== undefined && a !== b) {
      const delta = metrics.map((metric, i) => {
        const diff = (rows[i]?.[b] ?? 0) - (rows[i]?.[a] ?? 0);
        return `${metric.label} ${diff > 0 ? "+" : ""}${fmt(diff, metric.digits)} ${metric.unit}`;
      });
      return reply(
        [
          snapshot(a),
          snapshot(b),
          `Изменение от первой точки ко второй — ${delta.join(", ")}.`,
        ],
        [a, b],
      );
    }
    const nearest = trip.findings.reduce((best, f) =>
      Math.abs(f.minute - a) < Math.abs(best.minute - a) ? f : best,
    );
    return reply(
      [
        snapshot(a),
        `Ближайшее событие в отчёте (${stamp(nearest.minute)}). ${nearest.observation}`,
      ],
      [...new Set([a, nearest.minute])],
    );
  }
  if (
    /сервис|механик|мастер|что дел|проверить|проверять|совет|рекоменд|ремонт|замен|поменя|что дальше/.test(
      q,
    )
  )
    return reply(
      [`${trip.summary}.`, ...trip.advice, trip.limitation],
      moments,
    );
  if (
    topic ||
    (follow && /почему|причин|миним|максим|пик|когда|подробнее|нормаль/.test(q))
  ) {
    const i = follow === "temperature" ? 0 : follow === "voltage" ? 1 : 2;
    const metric = metrics[i];
    const row = rows[i] ?? [];
    const low = row.indexOf(Math.min(...row)),
      high = row.indexOf(Math.max(...row));
    const key = i === 1 ? low : high;
    const value = (m: number) =>
      `${fmt(row[m] ?? 0, metric.digits)} ${metric.unit}`;
    const detail =
      i === 0
        ? (row[high] ?? 0) > 100
          ? "Пик пришёлся на остановку. После возобновления движения температура снизилась. Стоит проверить, включался ли вентилятор. Его состояние в этой записи неизвестно."
          : "В этом примере нет длительного роста температуры после прогрева. Сравните с поездкой при такой же погоде и нагрузке."
        : i === 1
          ? (row[low] ?? 0) < 12
            ? "Снижение началось ещё в движении. Проверьте зарядку под нагрузкой в сервисе. Одного графика недостаточно, чтобы обвинить генератор или аккумулятор."
            : "В записи нет длительной просадки. Чтобы оценить аккумулятор при пуске, нужна отдельная запись напряжения во время работы стартера."
          : "Сравните моменты остановок с температурой. Нулевая скорость сама по себе не говорит о том, работал ли двигатель.";
    return reply(
      [
        `${metric.label}. Минимум — ${value(low)} на ${stamp(low)}, максимум — ${value(high)} на ${stamp(high)}.`,
        snapshot(key),
        detail,
      ],
      [...new Set([low, high])],
    );
  }
  if (
    /почему|причин|что произошло|что случил|отчет|отклонен|не так|проблем|в порядке|итог|главн|неисправ|норм|подробнее|аномал/.test(
      q,
    )
  )
    return reply(
      [
        `${trip.summary}.`,
        ...trip.findings.map((f) => f.observation),
        trip.limitation,
        advice,
      ],
      moments,
    );
  return reply([
    "Уточните, что разобрать в этой поездке. Например, «Какая была максимальная скорость?», «Сравни 8 и 14 минуту» или «Что проверить в сервисе?»",
  ]);
}
