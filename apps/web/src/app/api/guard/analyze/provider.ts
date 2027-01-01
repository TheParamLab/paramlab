type Payload = {
  consent: boolean;
  cause: number;
  done: number;
  oil: number[][];
  reviews: number[][];
  points: number[][];
};
const matrix = (rows: number[][], width: number, count: number) =>
  Array.isArray(rows) &&
  rows.length === count &&
  rows.every(
    (r) =>
      Array.isArray(r) &&
      r.length === width &&
      r.every((v) => Number.isSafeInteger(v) && Math.abs(v) <= 65535),
  );
export function telemetry(x: Payload) {
  if (
    x?.consent !== true ||
    !Number.isInteger(x.cause) ||
    x.cause < 0 ||
    x.cause > 255 ||
    ![0, 1].includes(x.done) ||
    !matrix(x.oil, 2, 6) ||
    !matrix(x.reviews, 7, 8) ||
    !Array.isArray(x.points) ||
    x.points.length > 121 ||
    !matrix(x.points, 8, x.points.length)
  )
    return null;
  return {
    cause: x.cause,
    done: x.done,
    oil: x.oil,
    reviews: x.reviews,
    points: x.points,
  };
}
export async function analyze(
  input: NonNullable<ReturnType<typeof telemetry>> | { trip9: object },
  endpoint: string,
  key: string,
  model: string,
  transport = fetch,
) {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password) throw Error();
  const instructions =
    "trip9" in input
      ? "По-русски кратко разбери сводку Guard 0.9. Раздели факты, пробелы, возможные объяснения и проверки на стенде. Показатели агрегированы за весь сеанс, взаимный порядок неизвестен. end 1 — остановка, 2 — потеря данных, 3 — восстановление. Samples означает число срезов. Флаги criticalMask 1 нагрев 2 разряд 4 перезаряд 32 внешний канал. Не делай выводов по отсутствующим показателям, не ставь диагноз, не давай разрешений на движение или указаний по ремонту."
      : "По-русски кратко разбери данные стендового Guard. Отдельно наблюдения, качество и пропуски, возможные причины, что проверить на стенде. Не ставь окончательный диагноз, не давай разрешений на движение, численных вероятностей или указаний по ремонту. cause биты 1 перегрев 2 разряд 4 перезаряд 128 масло, done=0 неполная запись. points [мс,маска валидности 1 ОЖ 2 обороты 4 скорость 8 сеть,ОЖ °C,RPM,км/ч,мВ,кПа (-1 нет данных масла),°C масла]. reviews [флаги 1 холод 2 замер пуска 4 D4,ОЖ начала,до мВ,минимум мВ,пик °C,сек вентилятора,снижение ОЖ °C]. oil [число поездок,эталон кПа только при 5] для 70–94 затем 95–119 °C по три диапазона 600–1099,1100–1999,2000–3000 RPM.";
  const r = await transport(url, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(35000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: JSON.stringify(input) },
      ],
    }),
  });
  if (!r.ok) throw Error();
  const answer = (await r.json()).choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) throw Error();
  return answer.slice(0, 8000);
}
