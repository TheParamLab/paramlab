"use client";
import { useState, useTransition } from "react";
import { savePreference } from "./funnel-feedback";

const options = [
  ["case", "Кейс для хранения и перевозки"],
  ["export", "Выгрузка истории в CSV"],
  ["profiles", "Память объёмов для разных автомобилей"],
  ["dock", "Настенная станция для стекания масла"],
] as const;
const cars: Record<string, Record<string, string[]>> = {
  Renault: {
    Logan: ["K7M", "K7J", "K4M"],
    Sandero: ["K7M", "K4M"],
    Duster: ["F4R", "K4M"],
  },
  Lada: {
    Largus: ["K7M", "K4M"],
    Vesta: ["21129", "21179"],
    Granta: ["11186", "21127"],
  },
  Nissan: { Almera: ["K4M"] },
};
const input =
  "w-full min-w-0 rounded-xl border border-lab-border bg-lab-bg px-3 py-3 text-base";
const cta =
  "w-full cursor-pointer rounded-xl bg-brand-action px-3 py-3 font-semibold text-brand-action-foreground transition-colors hover:bg-brand-action-hover disabled:opacity-50";
export function FunnelPoll() {
  const [car, setCar] = useState(["", "", ""]);
  const [checked, setChecked] = useState(false);
  const [voted, setVoted] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, run] = useTransition();
  const models = cars[car[0] ?? ""] ?? {};
  const key = car.map((s) => s.trim().toUpperCase()).join("/");
  const catalog: Record<string, string> = {
    "RENAULT/LOGAN/K7M":
      "K7M · исходный вариант для проработки. Посадка не подтверждена.",
    "RENAULT/SANDERO/K7M":
      "K7M · нужна отдельная проверка расположения горловины на Sandero.",
  };
  const lists = [
    Object.keys(cars),
    Object.keys(models),
    models[car[1] ?? ""] ?? [],
  ];
  function send(topic: string) {
    setError("");
    run(async () => {
      try {
        const result = await savePreference({ topic, car });
        if (result.error) {
          setError(result.error);
          return;
        }
        if (topic === "adapter") setSaved(true);
        else setVoted((old) => [...old, topic]);
      } catch {
        setError("Проверьте подключение и повторите попытку.");
      }
    });
  }
  return (
    <section id="fit" className="mt-14 scroll-mt-6">
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-lab-border bg-lab-surface p-6 sm:p-8">
          <h2 className="text-2xl font-semibold">Подойдёт ли к моей машине?</h2>
          <p className="mt-3 mb-5 text-sm text-lab-muted">
            Пока проверяем стендовое крепление. Выберите вариант из подсказок
            или укажите свой. Не вводите VIN и контактные данные.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setChecked(true);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {["Марка", "Модель", "Двигатель"].map((name, i) => (
                <label className="min-w-0 text-sm" key={name}>
                  {name}
                  <input
                    disabled={pending}
                    className={input}
                    placeholder={["Renault", "Logan", "K7M"][i]}
                    value={car[i]}
                    onChange={(e) => {
                      setCar(
                        car.map((item, k) =>
                          k === i ? e.target.value : k > i ? "" : item,
                        ),
                      );
                      setChecked(false);
                      setSaved(false);
                      setError("");
                    }}
                    list={`fit${i}`}
                    required
                    maxLength={32}
                  />
                  <datalist id={`fit${i}`}>
                    {lists[i]?.map((value) => (
                      <option key={value} value={value} />
                    ))}
                  </datalist>
                </label>
              ))}
            </div>
            {!checked && (
              <button
                className={cta}
                disabled={pending || car.some((value) => !value.trim())}
                type="submit"
              >
                Проверить совместимость
              </button>
            )}
          </form>
          {checked && (
            <div role="status" className="mt-4">
              <p className="font-semibold">{car.join(" · ")}</p>
              <p className="my-3 text-sm text-lab-muted">
                {catalog[key] ??
                  "Для этой комплектации нет проверенного адаптера."}{" "}
                Нужна проверка формы горловины, уплотнения и свободного места
                для поворота ручки. Заявка помогает выбрать следующую машину для
                обмера.
              </p>
              {saved ? (
                <p className="text-lab-cyan">Запрос на адаптер сохранён.</p>
              ) : (
                <button
                  className={cta}
                  disabled={pending}
                  type="button"
                  onClick={() => send("adapter")}
                >
                  Запросить адаптер
                </button>
              )}
              <p className="mt-2 text-xs text-lab-muted">
                Сохраняется последний выбор в этом браузере. Ответ по почте не
                предусмотрен.
              </p>
            </div>
          )}
        </div>
        <div className="rounded-3xl border border-lab-border bg-lab-surface p-6 sm:p-8">
          <h2 className="text-2xl font-semibold">
            Что добавить в следующую версию?
          </h2>
          <p className="my-3 text-sm text-lab-muted">
            Можно поддержать несколько идей. Повторный выбор с тем же файлом
            cookie учитывается один раз.
          </p>
          <div className="grid gap-2">
            {options.map(([id, text]) => (
              <button
                type="button"
                key={id}
                disabled={pending || voted.includes(id)}
                onClick={() => send(id)}
                className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-lab-border bg-lab-bg p-3 text-left hover:border-lab-cyan disabled:cursor-default"
              >
                <span>{text}</span>
                <span className="text-sm font-semibold text-lab-cyan">
                  {voted.includes(id) ? "Учтено" : "+1"}
                </span>
              </button>
            ))}
          </div>
          <p aria-live="polite" className="mt-3 text-sm text-lab-muted">
            {voted.length > 0 && "Спасибо! Ваш голос сохранён."}
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3">
          {error}
        </p>
      )}
    </section>
  );
}
