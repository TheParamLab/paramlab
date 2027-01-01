"use client";
import { useEffect, useRef, useState } from "react";
import { authClient } from "~/auth/client";
import { MobilePair } from "./guard-mobile";
import { decode9, parse9, type Summary9 } from "./guard-trip9";

type Item = { row: Summary9; done: boolean };
type Pull = (read: () => Promise<DataView>) => Promise<void>;
const api = "/api/guard/trips";
const button =
  "cursor-pointer rounded-xl border border-lab-border px-3 py-2 text-sm text-lab-cyan";
function local(prefix: string): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k?.startsWith(`${prefix}row:`)) continue;
    const x = JSON.parse(localStorage.getItem(k) ?? "null");
    if (x) out.push({ row: decode9(x.raw), done: x.done === true });
  }
  return out.sort((a, b) => b.row.utc - a.row.utc);
}
function details(x: Summary9["data"]) {
  return (
    [
      ...x.notes,
      ...[
        ["Предупреждения", x.warning.join(", ")],
        ["Тревоги", x.critical.join(", ")],
        ["Потеря сигналов", x.missing.join(", ")],
      ]
        .filter((a) => a[1])
        .map((a) => a.join(" · ")),
    ].join(". ") ||
    "Дополнительных признаков в сводке нет. Проверьте полноту измерений."
  );
}
function Guest9() {
  const [preview, setPreview] = useState<Summary9[]>([]);
  const [notice, setNotice] = useState("");
  return (
    <div className="mt-3 space-y-3">
      <p className="text-lab-muted">
        Войдите в ParamLab для автосинхронизации. Файл с Core можно посмотреть
        здесь без отправки.
      </p>
      <label className={button}>
        Открыть .g09 локально
        <input
          className="sr-only"
          type="file"
          accept=".g09"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              if (file.size !== 480) throw Error();
              const rows = parse9(new DataView(await file.arrayBuffer()));
              setPreview(rows);
              setNotice(rows.length ? "" : "Нет завершённых поездок");
            } catch {
              setPreview([]);
              setNotice("Проверьте файл GuardTrips.g09");
            }
          }}
        />
      </label>
      <div role="status">{notice}</div>
      {preview.map(({ id, data, utc }) => (
        <details className="rounded-xl border border-lab-border p-3" key={id}>
          <summary className="cursor-pointer">
            {utc ? new Date(utc * 1000).toLocaleString("ru-RU") : "Без даты"} ·{" "}
            {data.seconds} с · {data.peakRPM} об/мин
          </summary>
          <p className="mt-2">{details(data)}</p>
        </details>
      ))}
    </div>
  );
}
export function useTrips9() {
  const account = authClient.useSession().data?.user.id;
  const [owner, setOwner] = useState(""),
    [enabled, enable] = useState(false),
    [items, setItems] = useState<Item[]>([]),
    [message, status] = useState(""),
    [report, setReport] = useState<{ id: string; text: string } | null>(null);
  const pull = useRef<Pull | null>(null),
    refresh = useRef<() => void>(() => {}),
    load = useRef<(data: DataView) => void>(() => {});
  const posting = useRef(new Map<string, Promise<unknown>>()),
    removing = useRef(new Set<string>());
  const prefix = `paramlab.guard9.${encodeURIComponent(account ?? "")}:`;
  useEffect(() => {
    setOwner(account ?? "");
    setItems([]);
    setReport(null);
    status("");
    enable(false);
    if (!account) return;
    try {
      setItems(local(prefix));
      enable(localStorage.getItem(`${prefix}auto`) === "yes");
    } catch {
      status("Память браузера недоступна");
    }
  }, [account, prefix]);
  useEffect(() => {
    if (!account || owner !== account) return;
    const headers = { "X-Guard-Account": account };
    const key = (id: string) => `${prefix}row:${id}`;
    let closed = false,
      busy = false,
      retry = 0,
      next = 0;
    const controller = new AbortController();
    const allowed = () =>
      !closed && enabled && localStorage.getItem(`${prefix}auto`) === "yes";
    function put(row: Summary9, done: boolean) {
      if (localStorage.getItem(`${prefix}skip:${row.id}`)) return;
      const old = localStorage.getItem(key(row.id));
      if (old && JSON.parse(old).raw.join(",") !== row.raw.join(","))
        throw Error("Конфликт данных поездки");
      if (!old || done)
        localStorage.setItem(
          key(row.id),
          JSON.stringify({ done, raw: row.raw }),
        );
    }
    async function send() {
      if (closed || busy || !enabled || Date.now() < next) return;
      busy = true;
      try {
        if (!allowed()) return;
        if (!navigator.onLine) {
          status("Нет сети. Ожидаем подключения.");
          return;
        }
        const request = async (url: string, opts: RequestInit = {}) => {
          const r = await fetch(url, {
            ...opts,
            headers: { ...headers, ...opts.headers },
            cache: "no-store",
            redirect: "error",
            // Keep an already sent POST observable to remove() across effect restarts.
            signal:
              opts.method === "POST"
                ? AbortSignal.timeout(15000)
                : AbortSignal.any([
                    controller.signal,
                    AbortSignal.timeout(15000),
                  ]),
          });
          if (!r.ok)
            throw Error(
              r.status === 401
                ? "Войдите снова в тот же аккаунт"
                : r.status === 409
                  ? "Конфликт идентификаторов"
                  : r.status === 429
                    ? "Пауза сервера"
                    : "Сервер недоступен",
            );
          return r.json();
        };
        for (const { row, done } of local(prefix)) {
          const rowKey = key(row.id);
          if (
            done ||
            !allowed() ||
            removing.current.has(rowKey) ||
            posting.current.has(rowKey) ||
            !localStorage.getItem(rowKey)
          )
            continue;
          const post = request(api, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ consent: true, summary: row.raw }),
          }).finally(() => posting.current.delete(rowKey));
          posting.current.set(rowKey, post);
          const ack = await post;
          if (ack.id !== row.id) throw Error("Нет подтверждения записи");
          if (!allowed()) return;
          if (localStorage.getItem(key(row.id))) put(row, true);
          setItems(local(prefix));
        }
        if (allowed()) {
          const rows = await request(api);
          if (!allowed()) return;
          for (const raw of rows) put(decode9(raw), true);
        }
        if (allowed()) {
          setItems(local(prefix));
          status("Синхронизация завершена");
          retry = 0;
          next = Date.now() + 60000;
        }
      } catch (e) {
        if (!closed) {
          status(
            (e instanceof Error ? e.message : "Нет связи") +
              ". Очередь сохранена.",
          );
          next =
            Date.now() + Math.min(300000, 5000 * 2 ** Math.min(6, retry++));
        }
      } finally {
        busy = false;
      }
    }
    const wake = () => {
      next = 0;
      void send();
    };
    function add(data: DataView) {
      const rows = parse9(data);
      for (const row of rows) put(row, false);
      setItems(local(prefix));
      if (!rows.length) status("На Core пока нет завершённых поездок");
      else if (!enabled) status("Сводки сохранены в браузере");
      else if (Date.now() >= next || !retry) wake();
    }
    load.current = add;
    refresh.current = wake;
    if (enabled)
      pull.current = async (read) => {
        try {
          if (!allowed()) return;
          const data = await read();
          if (allowed()) add(data);
        } catch {
          if (!closed)
            status(
              "Сводки BLE недоступны. Проверьте версию 0.9 или импортируйте файл.",
            );
        }
      };
    const timer = setInterval(() => {
      if (!document.hidden) void send();
    }, 5000);
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);
    void send();
    return () => {
      closed = true;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
      pull.current = null;
      load.current = () => {};
      refresh.current = () => {};
    };
  }, [account, owner, prefix, enabled]);
  function consent(value: boolean) {
    if (!value) enable(false);
    try {
      localStorage.setItem(`${prefix}auto`, value ? "yes" : "no");
      enable(value);
      status(value ? "Подключение…" : "Автоматическая отправка остановлена");
    } catch {
      status("Проверьте доступ к локальному хранилищу");
    }
  }
  async function remove(item: Item) {
    const rowKey = `${prefix}row:${item.row.id}`;
    if (
      !account ||
      removing.current.has(rowKey) ||
      !confirm(
        "Удалить сводку из этого браузера и аккаунта? На Core она останется.",
      )
    )
      return;
    removing.current.add(rowKey);
    try {
      await posting.current.get(rowKey)?.catch(() => {});
      const r = await fetch(`${api}?id=${item.row.id}`, {
        method: "DELETE",
        headers: { "X-Guard-Account": account },
      });
      if (!r.ok) throw Error();
      localStorage.setItem(`${prefix}skip:${item.row.id}`, "1");
      localStorage.removeItem(rowKey);
      setItems(local(prefix));
      setReport(null);
    } catch {
      status("Удаление не подтверждено. Повторите при доступе к сети.");
    } finally {
      removing.current.delete(rowKey);
    }
  }
  async function explain(row: Summary9) {
    if (
      !account ||
      !confirm(
        "Передать числовую сводку этой поездки внешней модели Guard AI без даты, VIN и координат?",
      )
    )
      return;
    setReport({ id: row.id, text: "Анализ…" });
    try {
      const r = await fetch("/api/guard/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Guard-Account": account,
        },
        body: JSON.stringify({ consent: true, trip9: row.raw }),
      });
      if (!r.ok)
        throw Error(
          r.status === 503
            ? "Облачная модель не настроена"
            : r.status === 429
              ? "Повторите через минуту"
              : "Анализ недоступен",
        );
      setReport({ id: row.id, text: (await r.json()).answer });
    } catch (e) {
      setReport({
        id: row.id,
        text: e instanceof Error ? e.message : "Нет соединения",
      });
    }
  }
  const panel = (
    <section className="mt-4 border-t border-lab-border pt-4 text-sm">
      <h4 className="font-semibold">Поездки Guard AI · 1.0</h4>
      {!account || owner !== account ? (
        <Guest9 />
      ) : (
        <>
          <label className="my-3 flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={enabled}
              onChange={(e) => consent(e.target.checked)}
            />
            Разрешаю при подключении BLE читать до шести последних сводок и
            автоматически отправлять очередь в мой аккаунт при появлении сети.
          </label>
          <p className="text-lab-muted">
            Сохраняются время, расстояние, показатели двигателя и флаги 48
            каналов. Без VIN и координат. Оставьте страницу открытой или
            вернитесь к ней. Копии остаются в этом браузере. Внешняя модель
            вызывается отдельно.
          </p>
          <MobilePair account={account} key={account} />
          <div className="my-3 flex flex-wrap gap-2">
            <label className={button}>
              Импорт .g09
              <input
                className="sr-only"
                type="file"
                accept=".g09"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size !== 480) throw Error();
                    load.current(new DataView(await file.arrayBuffer()));
                  } catch {
                    status("Проверьте файл и память браузера");
                  }
                }}
              />
            </label>
            {enabled && (
              <button
                className={button}
                type="button"
                onClick={() => refresh.current()}
              >
                Повторить отправку
              </button>
            )}
          </div>
          <p role="status" className="text-lab-muted">
            В очереди {items.filter((x) => !x.done).length} · {message}
          </p>
          {items.map((item) => {
            const { row, done } = item,
              x = row.data;
            return (
              <details
                key={row.id}
                className="mt-3 rounded-xl border border-lab-border p-3"
              >
                <summary className="cursor-pointer">
                  {row.utc
                    ? new Date(row.utc * 1000).toLocaleString("ru-RU")
                    : `Без даты · ${row.id.slice(-6)}`}{" "}
                  · {(x.metersByOBD / 1000).toFixed(1)} км ·{" "}
                  {done ? "Сохранено" : "В очереди"}
                </summary>
                <p className="my-3">{details(row.data)}</p>
                <p className="text-lab-muted">
                  {x.seconds} с · ОЖ {x.coolantSamples}/{x.samples} · пик{" "}
                  {x.peakCoolantC ?? "—"} °C · масло {x.oilSamples}/{x.samples}{" "}
                  · максимум {x.peakRPM} об/мин
                </p>
                <div className="mt-3 flex gap-3">
                  <button
                    className={button}
                    type="button"
                    onClick={() => void explain(row)}
                  >
                    Запросить разбор AI
                  </button>
                  <button type="button" onClick={() => void remove(item)}>
                    Удалить
                  </button>
                </div>
                {report?.id === row.id && (
                  <p className="mt-3 whitespace-pre-wrap">{report.text}</p>
                )}
              </details>
            );
          })}
        </>
      )}
    </section>
  );
  return { pull, panel };
}
