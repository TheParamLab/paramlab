import Image from "next/image";
import { FunnelPoll } from "./funnel-poll";
import service from "./service.webp";
import stand from "./stand.webp";
import workshop from "./workshop.webp";

const entries = [
  [
    workshop,
    "DF24E",
    "Съёмная ручка",
    "Два фиксатора соединяют ручку с чашей. Защитные накладки и крепление к горловине ещё предстоит проверить падениями и нагрузкой.",
  ],
  [
    service,
    "DF24F",
    "Один рычаг вместо винтов",
    "Разработаны съёмный прижим и две пары роторов. В план включены 120 опытов с маслами 5W-40 и 75W-90. Фактических результатов пролива пока нет.",
  ],
  [
    stand,
    "DF24G → DF24H",
    "Сравнительный стенд",
    "Спроектирован стенд для сравнения шестерёнчатого и ультразвукового расходомеров. Следующий этап — проверить заполнение канала без воздуха и сравнить показания с весами.",
  ],
] as const;
const rows = [
  [
    "Объём",
    "Отмеряют отдельно или по делениям канистры.",
    "На ручке видно, сколько жидкости прошло через воронку.",
  ],
  [
    "Когда остановиться",
    "Следят за уровнем самостоятельно.",
    "Свет и звук предупреждают заранее. Остановка ручная.",
  ],
  [
    "Смена жидкости",
    "Чистая воронка для каждого продукта.",
    "Отдельный тракт для каждой жидкости, общая ручка.",
  ],
  [
    "Уход",
    "Достаточно очистить чашу и носик.",
    "Дополнительно нужно проверять сетку, роторы, окно и уплотнение.",
  ],
  [
    "Питание",
    "Не требуется.",
    "Для измерения и истории нужен заряженный аккумулятор.",
  ],
];
export function FunnelJournal() {
  return (
    <>
      <section className="mt-14 border-t border-lab-border pt-10">
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">
          Чем отличается от обычной воронки?
        </h2>
        <div className="overflow-hidden rounded-2xl border border-lab-border">
          <table className="w-full table-fixed text-left text-sm sm:text-base">
            <thead className="bg-lab-surface">
              <tr>
                <th className="w-1/4 p-2 sm:p-4">Задача</th>
                <th className="p-2 sm:p-4">Обычная</th>
                <th className="p-2 text-lab-cyan sm:p-4">Умная · проект</th>
              </tr>
            </thead>
            <tbody className="[overflow-wrap:anywhere]">
              {rows.map(([task, regular, smart]) => (
                <tr key={task} className="border-t border-lab-border align-top">
                  <th scope="row" className="p-2 font-medium sm:p-4">
                    {task}
                  </th>
                  <td className="p-2 text-lab-muted sm:p-4">{regular}</td>
                  <td className="bg-lab-surface p-2 sm:p-4">{smart}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <FunnelPoll />
      <section id="journal" className="mt-14 scroll-mt-6">
        <h2 className="text-3xl font-semibold tracking-tight">
          Дневник разработки
        </h2>
        <p className="mt-3 mb-6 text-lab-muted">
          Кадры из инженерных моделей. Фотографии прототипов и результаты
          испытаний появятся после сборки и проверок.
        </p>
        <div className="grid gap-6 md:grid-cols-3">
          {entries.map(([image, version, name, body]) => (
            <article key={version}>
              <Image
                src={image}
                alt={name}
                sizes="(min-width:768px) 390px,100vw"
                className="aspect-[4/3] w-full rounded-2xl bg-[#e1e2e4] object-contain"
              />
              <p className="mt-5 font-mono text-sm text-lab-cyan">{version}</p>
              <h3 className="mt-1 mb-2 text-xl font-semibold">{name}</h3>
              <p className="leading-relaxed text-lab-muted">{body}</p>
            </article>
          ))}
        </div>
      </section>
      <a
        className="mt-10 inline-flex rounded-xl bg-brand-action px-5 py-3 font-semibold text-brand-action-foreground transition-colors hover:bg-brand-action-hover"
        href="#availability"
      >
        К началу продаж ↑
      </a>
    </>
  );
}
