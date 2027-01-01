import { z } from "zod";

const TRIP_BYTES = z.array(z.number().int().min(0).max(255)).length(80);

export function decode9(raw: unknown) {
  const bytes = TRIP_BYTES.safeParse(raw);
  if (!bytes.success) throw Error("Размер сводки");
  const a = Uint8Array.from(bytes.data),
    d = new DataView(a.buffer);
  let crc = 65535;
  for (const byte of a.subarray(0, 78)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++)
      crc = ((crc << 1) ^ (crc & 32768 ? 0x1021 : 0)) & 65535;
  }
  const u = (n: number) => d.getUint32(n, true),
    w = (n: number) => d.getUint16(n, true),
    b = (n: number) => d.getUint8(n);
  if (
    crc !== w(78) ||
    b(59) !== 9 ||
    b(58) < 1 ||
    b(58) > 3 ||
    !u(20) ||
    u(20) > u(12) + 1 ||
    [24, 28, 32, 36].some((k) => u(k) > u(20)) ||
    w(52) > 511 ||
    b(57) > 15
  )
    throw Error("Повреждённая сводка");
  const id = Array.from(a.slice(0, 8), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const channels = (base: number) =>
    Array.from({ length: 48 }, (_, i) => i)
      .filter((i) => b(base + (i >> 3)) & (1 << (i % 8)))
      .map(
        (i) =>
          "H" +
          (1 + Math.floor(i / 12)) +
          "-" +
          "ATD"[Math.floor((i % 12) / 4)] +
          (1 + (i % 4)),
      );
  const flags = w(52);
  const notes = [
    "Колебания оборотов на прогретом холостом ходу",
    "Сохранён код P0300–P0312, проверьте историю пропусков",
    "Устойчивая положительная коррекция смеси",
    "Устойчивая отрицательная коррекция смеси",
    "Расхождение температур ОЖ",
    "Давление масла ниже профиля или предела",
    "Пропадали данные об оборотах",
    "Повторные колебания напряжения",
    "Быстрый нагрев на месте",
  ].filter((_, i) => flags & (1 << i));
  if (b(56) & 1) notes.push("Критический нагрев ОЖ");
  if (b(56) & 6) notes.push("Критическое отклонение напряжения");
  if (b(54) & 2) notes.push("При нагреве отсутствовали импульсы вентилятора");
  if (b(54) & (4 | 64))
    notes.push("Отклонение прогрева или охлаждение на ходу");
  if (b(54) & 16) notes.push("Отмечена просадка при пуске");
  if (b(58) !== 1) notes.push("Сводка неполная");
  if (!u(28)) notes.push("Нет данных ОЖ");
  return {
    id,
    utc: u(8),
    raw: Array.from(a),
    data: {
      seconds: u(12),
      metersByOBD: u(16),
      samples: u(20),
      runningSamples: u(24),
      coolantSamples: u(28),
      oilSamples: u(32),
      speedSamples: u(36),
      peakCoolantC: u(28) ? d.getInt16(40, true) : null,
      peakOilC: u(32) ? d.getInt16(42, true) : null,
      peakRPM: w(44),
      minMv: w(46) === 65535 ? null : w(46),
      maxMv: w(48) || null,
      minOilKpa: u(32) ? w(50) : null,
      warningMask: b(55),
      criticalMask: b(56),
      hubMask: b(57),
      end: b(58),
      notes,
      warning: channels(60),
      critical: channels(66),
      missing: channels(72),
    },
  };
}
export type Summary9 = ReturnType<typeof decode9>;
export function parse9(input: DataView) {
  if (input.byteLength !== 480) throw Error("Нужен файл GuardTrips.g09");
  const rows: Summary9[] = [];
  for (let i = 0; i < 480; i += 80) {
    const row = Array.from(
      new Uint8Array(input.buffer, input.byteOffset + i, 80),
    );
    if (row.some(Boolean)) rows.push(decode9(row));
  }
  return rows;
}
