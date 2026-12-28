"use client";

import { BatteryWarning, Droplet, Thermometer, Zap } from "lucide-react";
import { useId, useState } from "react";

const alerts = [
  {
    label: "Перегрев",
    icon: Thermometer,
    title: "Перегрев двигателя",
    metric: "Температура ОЖ",
    value: "112",
    unit: "°C",
    path: "M0 86 L28 83 48 85 81 78 98 80 114 71 142 68 167 57 178 59 203 48 218 46 248 28 265 25 300 7",
    note: "В пробке температура охлаждающей жидкости продолжает расти. На графике видно, как быстро нагревается двигатель.",
    action: "Остановитесь в безопасном месте.",
    critical: true,
  },
  {
    label: "Давление масла",
    icon: Droplet,
    title: "Низкое давление масла",
    metric: "Давление масла",
    value: "0,4",
    unit: "бар",
    path: "M0 12 L38 16 53 11 74 14 92 10 119 17 141 17 157 27 172 29 185 50 202 53 222 76 235 74 259 87 281 85 300 91",
    note: "Для этого режима планируется отдельный подкапотный датчик. Утечка масла возможна, но по одному давлению установить причину нельзя.",
    action: "Безопасно остановитесь и заглушите двигатель.",
    critical: true,
  },
  {
    label: "Нет зарядки",
    icon: BatteryWarning,
    title: "Напряжение падает",
    metric: "Бортовая сеть",
    value: "11,8",
    unit: "В",
    path: "M0 10 L42 12 70 9 94 13 99 54 120 52 146 55 162 62 187 61 199 67 220 70 251 78 267 77 300 88",
    note: "Двигатель работает, а напряжение снизилось с 14,2 до 11,8 В и продолжает падать. Так может проявляться потеря зарядки.",
    action: "Проверьте систему зарядки.",
    critical: false,
  },
  {
    label: "Перезаряд",
    icon: Zap,
    title: "Высокое напряжение",
    metric: "Бортовая сеть",
    value: "16,2",
    unit: "В",
    path: "M0 84 L40 81 60 85 83 77 106 79 130 63 148 59 172 24 193 28 221 12 239 17 267 10 285 13 300 9",
    note: "В этом примере напряжение в сети 12 В подскочило и остаётся высоким. График помогает отличить устойчивый рост от короткого скачка.",
    action: "Проверьте регулятор напряжения.",
    critical: false,
  },
] as const;

export function GuardDemo() {
  const [index, select] = useState(0);
  const id = useId();
  const item = alerts[index] ?? alerts[0];
  const Icon = item.icon;
  const color = item.critical ? "#ff6559" : "#ffbf46";
  return (
    <section
      className="mt-14 border-t border-lab-border pt-12"
      aria-label="Примеры предупреждений Guard"
    >
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Что увидит водитель
      </h2>
      <p className="mt-3 text-lab-muted">
        Выберите ситуацию, чтобы посмотреть пример на экране Guard.
      </p>
      <div className="mt-7 grid items-center gap-8 lg:grid-cols-[1fr_1.7fr]">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {alerts.map(({ label, icon: SymbolIcon }, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={i === index}
              onClick={() => select(i)}
              className="flex cursor-pointer items-center gap-2 rounded-2xl border border-lab-border p-3 text-left text-sm font-medium hover:border-lab-cyan aria-pressed:border-lab-cyan aria-pressed:bg-lab-cyan/10 sm:gap-4 sm:p-5 sm:text-lg"
            >
              <SymbolIcon className="size-5 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div className="rounded-[1.6rem] border border-zinc-600 bg-zinc-950 p-2 text-white shadow-xl sm:p-4">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#071015]">
              <div className="flex items-center justify-between px-4 py-3 font-mono text-xs sm:px-7 sm:text-sm">
                <span>
                  ParamLab <b className="text-amber-400">Guard</b>
                </span>
                <span className="text-zinc-400">ДЕМО · 12 В</span>
              </div>
              <div
                style={{ color, backgroundColor: `${color}18` }}
                className="flex items-center gap-3 px-4 py-4 sm:px-7"
              >
                <Icon
                  className="size-7 shrink-0 sm:size-10"
                  aria-hidden="true"
                />
                <div>
                  <span className="font-mono text-xs tracking-widest">
                    {item.critical ? "ТРЕВОГА" : "ВНИМАНИЕ"}
                  </span>
                  <h3 className="text-xl font-semibold sm:text-3xl">
                    {item.title}
                  </h3>
                </div>
              </div>
              <div className="grid grid-cols-2 items-center gap-3 px-4 py-6 sm:px-7 sm:py-9">
                <div>
                  <div className="text-xs text-zinc-300 sm:text-base">
                    {item.metric}
                  </div>
                  <div className="mt-2 text-4xl font-semibold tracking-tight sm:text-6xl">
                    {item.value}{" "}
                    <span className="text-lg sm:text-3xl">{item.unit}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <svg
                    viewBox="0 0 300 100"
                    className="w-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id={id} x2="0" y2="1">
                        <stop stopColor={color} stopOpacity=".4" />
                        <stop offset="1" stopColor={color} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 10H300 M0 50H300 M0 90H300"
                      stroke="#33444b"
                      strokeDasharray="4 5"
                    />
                    <path d={`${item.path} V100 H0 Z`} fill={`url(#${id})`} />
                    <path
                      d={item.path}
                      fill="none"
                      stroke={color}
                      strokeLinejoin="round"
                      strokeWidth="4"
                    />
                  </svg>
                  <div className="mt-2 flex justify-between font-mono text-xs text-zinc-400">
                    <span>−60 с</span>
                    <span>сейчас</span>
                  </div>
                </div>
              </div>
              <p className="border-t border-white/10 px-4 py-4 font-medium sm:px-7 sm:text-xl">
                {item.action}
              </p>
            </div>
          </div>
          <p className="mt-5 min-h-20 leading-relaxed text-lab-muted">
            {item.note}
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm text-lab-muted">
        Показания условные. Пороги предупреждений зависят от автомобиля. При
        неисправности следуйте руководству по эксплуатации.
      </p>
    </section>
  );
}
