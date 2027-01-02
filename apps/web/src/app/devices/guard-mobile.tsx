"use client";
import { useRef, useState } from "react";
export function MobilePair({ account }: { account: string }) {
  const [code, setCode] = useState(""),
    [status, setStatus] = useState(""),
    [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  async function run(revoke: boolean) {
    if (inFlight.current) return;
    if (location.protocol !== "https:") {
      setStatus("Для выдачи и отзыва ключа откройте сайт через HTTPS.");
      return;
    }
    if (
      !confirm(
        revoke
          ? "Отключить загрузки Guard Mobile?"
          : "Создать ключ отправки на 30 дней? Старый ключ перестанет работать.",
      )
    )
      return;
    inFlight.current = true;
    setPending(true);
    setCode("");
    try {
      const r = await fetch("/api/guard/mobile", {
        method: revoke ? "DELETE" : "POST",
        headers: { "X-Guard-Account": account },
      });
      if (!r.ok) throw Error();
      if (!revoke) setCode(`${location.origin}|${(await r.json()).token}`);
      setStatus(
        revoke
          ? "Ключ отозван"
          : "Вставьте строку в Guard Mobile. Не передавайте её другим людям.",
      );
    } catch {
      setStatus("Сервер не подтвердил операцию");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return (
    <details className="my-4 rounded-xl border border-lab-border p-3">
      <summary className="cursor-pointer">Guard Mobile · Android</summary>
      <p className="my-2 text-lab-muted">
        Ключ разрешает только добавление сводок. В аккаунте действует один ключ.
      </p>
      <button
        type="button"
        className="mr-4 text-lab-cyan"
        disabled={pending}
        onClick={() => void run(false)}
      >
        Создать ключ
      </button>
      <button type="button" disabled={pending} onClick={() => void run(true)}>
        Отозвать
      </button>
      <p role="status">{status}</p>
      {code && (
        <>
          <input
            aria-label="Ключ приложения"
            className="my-2 w-full"
            readOnly
            value={code}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" onClick={() => setCode("")}>
            Скрыть ключ
          </button>
        </>
      )}
    </details>
  );
}
