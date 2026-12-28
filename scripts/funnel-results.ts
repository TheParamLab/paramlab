import { db } from "../packages/db/src/client";

const labels: Record<string, string> = {
  case: "Кейс",
  dock: "Станция стекания",
  export: "Выгрузка CSV",
  profiles: "Память автомобилей",
  adapter: "Адаптер",
};
const counts = await db.execute(
  "select topic, vehicle, count(*) as votes from funnel_request group by topic,vehicle order by votes desc,topic,vehicle",
);
console.log("Запросы на адаптеры и голоса по функциям");
if (!counts.rows.length) console.log("Пока нет заявок.");
else {
  console.table(
    counts.rows.map((row) => ({
      Запрос: labels[String(row.topic)],
      Машина: row.vehicle ?? "—",
      Голосов: row.votes,
    })),
  );
}
