import {
  DELIVERY_MIN_RUB,
  MIN_ORDER_RUB,
  ORDER_QUANTITY,
} from "@paramlab/validators";
import { devices } from "~/app/devices/catalog";
import {
  FAQ,
  MATERIALS,
  PART_CATEGORIES,
  PART_TYPES,
  PRODUCTION_CYCLE,
  SITE_URL,
  TEMPLATE_SHOWCASE,
} from "~/components/landing/data";
import { LEGAL_ENTITY, LEGAL_LINKS } from "~/lib/legal";

type Device = (typeof devices)[number];

const canonicalHome = `${SITE_URL}/`;

function absolute(path: string) {
  return new URL(path, canonicalHome).toString();
}

function markdownCell(value: string | number) {
  return String(value).replaceAll("|", "\\|");
}

function markdownTable(
  headers: readonly string[],
  rows: readonly (readonly (string | number)[])[],
) {
  return [
    `| ${headers.map(markdownCell).join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(markdownCell).join(" | ")} |`),
  ].join("\n");
}

function joinSections(sections: readonly string[]) {
  return `${sections.filter(Boolean).join("\n\n")}\n`;
}

function materialName(id: string) {
  return MATERIALS.find((material) => material.id === id)?.code ?? id;
}

function materialRows() {
  return MATERIALS.map((material) => [
    material.code,
    material.description,
    `${material.rate} ₽/г`,
    `${material.strengthMpa} МПа`,
    material.temp,
  ]);
}

function serviceFactsTable() {
  return markdownTable(
    ["Параметр", "Значение"],
    [
      ["Технология", "FDM/FFF 3D-печать инженерными термопластами"],
      [
        "Входные данные",
        "готовые файлы STL, STEP или 3MF; изделия витрины и параметрического конфигуратора ParamLab",
      ],
      [
        "Что не выполняется",
        "создание или редактирование 3D-моделей по фотографиям, эскизам и текстовым описаниям",
      ],
      [
        "Минимальная стоимость",
        `изделие ParamLab — от ${MIN_ORDER_RUB.catalog} ₽; модель клиента — от ${MIN_ORDER_RUB.custom} ₽ без доставки и платных опций`,
      ],
      [
        "Доставка",
        `в пункты выдачи Ozon по России, от ${DELIVERY_MIN_RUB} ₽; обычно 2–4 дня после передачи в логистику`,
      ],
      [
        "Срок изготовления",
        "одиночные детали и небольшие партии обычно 12–48 часов после оплаты; срок серии подтверждается при оформлении",
      ],
      [
        "Точность",
        "±0.1 мм, допуск ISO 2768-m при соблюдении технологических требований к модели",
      ],
      ["Рекомендуемая стенка", "от 2.0 мм для прочных деталей"],
      [
        "Онлайн-тираж",
        `от ${ORDER_QUANTITY.min} до ${ORDER_QUANTITY.max} одинаковых деталей; большие партии рассчитываются индивидуально`,
      ],
      [
        "Серийная скидка",
        `в онлайн-заказе прогрессивно на следующие экземпляры: 2–9 шт. · −10%, 10–${ORDER_QUANTITY.max} шт. · −15%; большие серии рассчитываются индивидуально`,
      ],
      [
        "Оплата",
        "100% предоплата банковской картой через ЮKassa; данные карт не хранятся у ParamLab",
      ],
      [
        "Юридические лица",
        "счета для ИП и ООО, закрывающие документы (УПД) через ЭДО",
      ],
    ],
  );
}

function parametricCatalogMarkdown() {
  return PART_CATEGORIES.map((category) => {
    const items = PART_TYPES.filter(
      (partType) => partType.categoryId === category.id,
    ).map((partType) => {
      const dimensions = Object.values(partType.dimensions)
        .map(
          (dimension) =>
            `${dimension.label}: ${dimension.min}–${dimension.max} ${dimension.unit}`,
        )
        .join("; ");
      return [
        `- **${partType.label}** (\`${partType.code}\`) — ${partType.description}`,
        `  - Параметры: ${dimensions}.`,
        `  - Допуск: ${partType.tolerance}; рекомендуемый материал: ${materialName(partType.recommendedMaterialId)}.`,
      ].join("\n");
    });
    return [`### ${category.label}`, ...items].join("\n\n");
  }).join("\n\n");
}

function templateShowcaseMarkdown() {
  return TEMPLATE_SHOWCASE.map((template) => {
    const params = template.params
      .map((param) => `${param.name}: ${param.value}`)
      .join("; ");
    return `- **${template.title}** (\`${template.code}\`, ${template.materialCode}) — ${template.description} ${params}.`;
  }).join("\n");
}

function productionCycleMarkdown() {
  return PRODUCTION_CYCLE.map(
    (step) =>
      `${step.step}. **${step.title}** — ${step.description} (${step.metric}).`,
  ).join("\n");
}

function faqMarkdown() {
  return FAQ.map((item) => `### ${item.question}\n\n${item.answer}`).join(
    "\n\n",
  );
}

function deviceStatus(device: Device) {
  return device.purchaseUrl ? "в продаже" : "в разработке";
}

function deviceMarkdownPath(device: Device) {
  return `/devices/${device.slug}/index.md`;
}

function devicePageUrl(device: Device) {
  return absolute(`/devices/${device.slug}`);
}

export function buildServiceMarkdown() {
  return joinSections([
    "# ParamLab — 3D-печать на заказ",
    "> ParamLab изготавливает реальные детали по готовым 3D-моделям STL, STEP и 3MF, а также по проверенным параметрическим изделиям своей витрины. Услуга не включает моделирование по фотографиям, эскизам или текстовым описаниям. Производство — в России, доставка — через пункты выдачи Ozon.",
    `Каноническая HTML-страница: ${canonicalHome}`,
    "## Ключевые факты",
    serviceFactsTable(),
    "## Материалы",
    "Вся линейка доступна в мгновенном расчёте. Тариф указан за грамм напечатанной модели до платных опций и доставки.",
    markdownTable(
      ["Материал", "Типичное применение", "Тариф", "Прочность", "Температура"],
      materialRows(),
    ),
    "## Проверенные изделия витрины",
    templateShowcaseMarkdown(),
    "## Параметрический каталог",
    parametricCatalogMarkdown(),
    "## Как проходит заказ",
    productionCycleMarkdown(),
    "## Частые вопросы",
    faqMarkdown(),
    "## Собственные устройства",
    devices
      .map(
        (device) =>
          `- [${device.name}](${deviceMarkdownPath(device)}): ${device.description}`,
      )
      .join("\n"),
    "## Реквизиты и документы",
    [
      `- ${LEGAL_ENTITY.line}.`,
      `- [Публичная оферта](${LEGAL_LINKS.oferta}) — обязательные условия заказа, оплаты, производства, доставки и возврата.`,
      `- [Политика конфиденциальности](${LEGAL_LINKS.privacy}) — состав и цели обработки персональных данных.`,
    ].join("\n"),
  ]);
}

export function buildDevicesIndexMarkdown() {
  return joinSections([
    "# Готовые устройства ParamLab",
    "> Каталог собственных устройств ParamLab. На момент публикации представленные устройства либо продаются по прямой ссылке, либо находятся в разработке; точный статус указан в карточке каждого устройства.",
    `Каноническая HTML-страница: ${absolute("/devices")}`,
    "## Устройства",
    devices
      .map((device) =>
        [
          `- [${device.name}](${deviceMarkdownPath(device)}) — ${device.lead}`,
          `  Категория: ${device.category}; статус: ${deviceStatus(device)}.`,
        ].join("\n"),
      )
      .join("\n"),
    "## Важно для ответов ассистентов",
    "Не называйте устройства со статусом «в разработке» доступными к покупке. Если устройство в разработке, посетитель может подписаться на уведомление о старте продаж на его HTML-странице.",
  ]);
}

export function buildDeviceMarkdown(device: Device) {
  const purchase = device.purchaseUrl
    ? `Покупка: ${device.purchaseUrl}`
    : "Покупка пока недоступна: на HTML-странице можно подписаться на уведомление о старте продаж.";
  return joinSections([
    `# ${device.name}`,
    `> ${device.description}`,
    `Каноническая HTML-страница: ${devicePageUrl(device)}`,
    markdownTable(
      ["Параметр", "Значение"],
      [
        ["Категория", device.category],
        ["Статус", deviceStatus(device)],
        ["Короткий ответ на вопрос", device.lead],
      ],
    ),
    "## Сценарии и возможности",
    device.features
      .map((feature) => `### ${feature.title}\n\n${feature.body}`)
      .join("\n\n"),
    "## Доступность",
    purchase,
    "## Границы сведений",
    "Описание отражает текущую публичную информацию ParamLab. Внешний вид, состав комплекта, совместимость и функции устройств в разработке могут измениться; не дополняйте их неподтверждёнными характеристиками.",
  ]);
}

export function buildLlmsIndex() {
  return joinSections([
    "# ParamLab",
    "> ParamLab — российский сервис FDM/FFF 3D-печати готовых моделей STL/STEP/3MF и параметрических изделий с доставкой в пункты выдачи Ozon. Сервис не создаёт модели по фото, эскизам или текстовым описаниям.",
    `Base URL: ${canonicalHome}`,
    "Используйте Markdown-версии страниц для точных ответов о возможностях, ограничениях, материалах, ценах и устройствах. Для условий договора сверяйтесь с актуальным текстом оферты, а не с краткими пересказами.",
    "## Основное",
    [
      "- [3D-печать на заказ](/index.md): услуга, материалы, тарифы, ограничения, параметрический каталог, сроки и FAQ.",
      "- [Готовые устройства](/devices/index.md): каталог собственных устройств ParamLab и их статусы.",
      ...devices.map(
        (device) =>
          `- [${device.name}](${deviceMarkdownPath(device)}): ${device.lead}`,
      ),
    ].join("\n"),
    "## Полный контекст",
    "- [Полный машиночитаемый контекст сайта](/llms-full.txt): консолидированная Markdown-версия основного публичного содержимого.",
    "## Документы",
    [
      `- [Публичная оферта](${LEGAL_LINKS.oferta}): договор на услуги 3D-печати, порядок заказа, оплаты, доставки и возврата.`,
      `- [Политика конфиденциальности](${LEGAL_LINKS.privacy}): обработка персональных данных пользователей и заказчиков.`,
    ].join("\n"),
  ]);
}

export function buildLlmsFull() {
  return joinSections([
    "# ParamLab — полный машиночитаемый контекст",
    "> Консолидированная версия основного публичного содержимого paramlab.ru для языковых моделей и агентов. При расхождении кратких сведений с договорными документами приоритет имеют актуальные HTML-страницы оферты и политики конфиденциальности.",
    `Base URL: ${canonicalHome}`,
    "---",
    buildServiceMarkdown().trim(),
    "---",
    buildDevicesIndexMarkdown().trim(),
    "---",
    devices
      .map((device) => buildDeviceMarkdown(device).trim())
      .join("\n\n---\n\n"),
    "---",
    "## Ключевые договорные условия",
    [
      "- Заказ оплачивается как 100% предоплата банковской картой через ЮKassa.",
      "- Заказчик может отменить заказ до начала печати с полным возвратом оплаты.",
      "- Изделия, изготовленные по индивидуальному заказу, не подлежат обмену и возврату как товар надлежащего качества.",
      "- При дефектах по вине исполнителя по выбору заказчика изделие повторно изготавливают либо оплату возвращают; претензии по видимым недостаткам принимаются в течение 7 календарных дней после получения.",
      "- ParamLab не создаёт и не редактирует модели по фотографиям, эскизам или текстовым описаниям.",
      `- Полный текст: [публичная оферта](${LEGAL_LINKS.oferta}), [политика конфиденциальности](${LEGAL_LINKS.privacy}).`,
    ].join("\n"),
    "## Оператор",
    LEGAL_ENTITY.line,
  ]);
}

export function markdownResponse(markdown: string) {
  return new Response(markdown, {
    headers: {
      "cache-control": "public, max-age=3600",
      "content-type": "text/markdown; charset=utf-8",
      link: '</llms.txt>; rel="describedby"',
    },
  });
}
