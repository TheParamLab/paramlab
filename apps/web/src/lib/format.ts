const number = new Intl.NumberFormat("ru-RU");
const dateTime = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});
const date = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export const formatNumber = (value: number) => number.format(value);
export const formatRub = (value: number) => `${number.format(value)} ₽`;
export const formatDate = (value: Date) => date.format(value);
export const formatDateTime = (value: Date) => dateTime.format(value);

export function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${number.format(Math.round((bytes / 1024 / 1024) * 10) / 10)} МБ`;
}

/** Русская плюрализация: plural(5, "заказ", "заказа", "заказов"). */
export function plural(value: number, one: string, few: string, many: string) {
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** Выбирает форму глагола для числительного: 1 заказ ждёт, 2 заказа ждут. */
export function verbForCount(count: number, singular: string, plural: string) {
  return count % 10 === 1 && count % 100 !== 11 ? singular : plural;
}
