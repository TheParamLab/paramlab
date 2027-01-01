"use client";
import { useEffect, useRef, useState } from "react";
import { useTrips9 } from "./guard-sync";

type Gatt = {
  connect: () => Promise<Gatt>;
  disconnect: () => void;
  connected: boolean;
  getPrimaryService: (uuid: string) => Promise<{
    getCharacteristic: (
      uuid: string,
    ) => Promise<{ readValue: () => Promise<DataView> }>;
  }>;
};
type Radio = {
  requestDevice: (opts: {
    filters: { services: string[] }[];
  }) => Promise<{ gatt?: Gatt }>;
};
const uuid = "df65a000-4c5c-4372-9ba3-f52442a00410";
const control =
  "cursor-pointer rounded-xl bg-lab-cyan px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50";
const READ_TIMEOUT_MS = 3500;
function withReadTimeout<T>(operation: Promise<T>, ms = READ_TIMEOUT_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    operation,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error("BLE read timed out")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}
export function GuardConnect() {
  const { pull, panel } = useTrips9();
  const generation = useRef(0),
    connection = useRef<Gatt | null>(null);
  const [message, setMessage] = useState(""),
    [values, set] = useState<string[]>([]),
    [busy, toggle] = useState(false);
  useEffect(
    () => () => {
      generation.current++;
      connection.current?.disconnect();
    },
    [],
  );
  function stop(text: string) {
    generation.current++;
    connection.current?.disconnect();
    connection.current = null;
    toggle(false);
    set([]);
    setMessage(text);
  }
  async function connect() {
    const radio = (navigator as Navigator & { bluetooth?: Radio }).bluetooth;
    if (!radio) {
      setMessage(
        "Браузер не поддерживает Web Bluetooth. Подключитесь по Wi-Fi к Guard-Connect.",
      );
      return;
    }
    const gen = ++generation.current;
    toggle(true);
    setMessage("Выберите Guard06 и введите код с панели.");
    try {
      const device = await radio.requestDevice({
        filters: [{ services: [uuid] }],
      });
      if (!device.gatt || generation.current !== gen) throw Error();
      const gatt = await device.gatt.connect();
      if (generation.current !== gen) {
        gatt.disconnect();
        return;
      }
      connection.current = gatt;
      const service = await gatt.getPrimaryService(uuid);
      const reader = await service.getCharacteristic(
        uuid.replace("a000", "a001"),
      );
      let recent = 0;
      let previous = -1,
        changed = 0;
      while (generation.current === gen && gatt.connected) {
        const data = await withReadTimeout(
          reader.readValue(),
          previous < 0 ? 30000 : READ_TIMEOUT_MS,
        );
        if (generation.current !== gen) return;
        if (data.byteLength !== 18 || data.getUint8(0) !== 6) throw Error();
        const m = data.getUint8(1),
          oil = data.getInt16(8, true),
          seq = data.getUint8(17);
        if (seq !== previous) {
          previous = seq;
          changed = Date.now();
        }
        if (Date.now() - changed > 2000) throw Error();
        setMessage(
          data.getUint8(14)
            ? "Критическая тревога на Core"
            : data.getUint8(13) || data.getUint8(16)
              ? "Проверьте предупреждение на Core"
              : "Guard06 · На связи",
        );
        set([
          m & 1 ? `${data.getInt16(2, true)} °C` : "—",
          m & 2 ? `${data.getUint16(4, true)} об/мин` : "—",
          oil >= 0 ? `${(oil / 100).toFixed(2)} бар` : "—",
          oil >= 0 ? `${data.getInt16(10, true)} °C` : "—",
          m & 8 ? `${(data.getUint16(6, true) / 1000).toFixed(2)} В` : "—",
          m & 4 ? `${data.getUint8(12)} км/ч` : "—",
        ]);
        if (pull.current && Date.now() - recent > 30000) {
          recent = Date.now();
          await withReadTimeout(
            pull.current(async () => {
              const attr = await service.getCharacteristic(
                uuid.replace("a000", "a002"),
              );
              if (generation.current !== gen) throw Error();
              const result = await attr.readValue();
              if (generation.current !== gen) throw Error();
              return result;
            }),
          );
          changed = Date.now();
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    } catch {
    } finally {
      if (generation.current === gen)
        stop("Связь завершена. Проверьте код, режим BLE и доступ к Bluetooth.");
    }
  }
  return (
    <div className="mt-4 rounded-xl border border-lab-border p-4">
      <h4 className="font-semibold">Guard Connect · 1.0</h4>
      <p className="my-3 text-sm text-lab-muted">
        На стоянке после загрузки удерживайте SW1 и отпустите через 2–4 с для
        Wi-Fi или через 5 с для Bluetooth. В сети Guard-Connect откройте
        192.168.4.1. Код на панели.
      </p>
      <button
        type="button"
        className={control}
        onClick={() => (busy ? stop("Отключено") : void connect())}
      >
        {busy ? "Отключить BLE" : "Подключить по BLE"}
      </button>
      <p role="status" className="mt-3 text-sm">
        {message}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {values.map((v, i) => {
          const label = [
            "ОЖ",
            "Обороты",
            "Давление масла",
            "Температура масла",
            "Бортсеть",
            "Скорость",
          ][i];
          return (
            <div key={label} className="mt-3">
              <p className="text-xs text-lab-muted">{label}</p>
              <p className="text-lg tabular-nums">{v}</p>
            </div>
          );
        })}
      </div>
      {panel}
    </div>
  );
}

export function CloudReview({
  report,
}: {
  report: {
    cause: number;
    done: number;
    oil: number[][];
    reviews: number[][];
    points: number[][];
  };
}) {
  const [consent, agree] = useState(false),
    [busy, wait] = useState(false),
    [result, set] = useState("");
  const { cause, done, oil, reviews, points } = report;
  async function send() {
    if (!consent || busy) return;
    wait(true);
    agree(false);
    set("");
    try {
      const response = await fetch("/api/guard/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent: true,
          cause,
          done,
          oil,
          reviews,
          points,
        }),
      });
      if (response.status === 401) {
        set("Войдите в ParamLab для отправки отчёта.");
        return;
      }
      if (response.status === 503) {
        set("Облачная модель не настроена. Локальный отчёт доступен выше.");
        return;
      }
      if (!response.ok) throw Error();
      set((await response.json()).answer);
    } catch {
      set(
        "Не удалось получить анализ. Проверьте подключение и доступность сервиса.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="mt-5 rounded-xl border border-lab-border p-4">
      <h4 className="font-medium">Облачное заключение Guard AI</h4>
      <label className="my-3 flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={consent}
          disabled={busy}
          onChange={(e) => agree(e.target.checked)}
        />
        Разрешаю ParamLab передать облачной модели один отчёт с показаниями,
        эталонами масла, историей пусков и охлаждения. VIN, паспорт и записи ТО
        не отправляются.
      </label>
      <button
        type="button"
        className={control}
        disabled={!consent || busy}
        onClick={send}
      >
        {busy ? "Анализ…" : "Отправить один отчёт"}
      </button>
      <p role="status" className="mt-3 whitespace-pre-wrap text-sm">
        {result}
      </p>
    </div>
  );
}
