"use client";
import { Bell, CheckCircle2 } from "lucide-react";
import { useActionState, useState } from "react";
import { LEGAL_LINKS } from "~/lib/legal";
import { subscribe } from "./subscribe";

export function Notify({ slug }: { slug: string }) {
  const [result, action, pending] = useActionState(
    subscribe.bind(null, slug),
    "",
  );
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  if (result === "ok")
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-lab-cyan p-5"
      >
        <CheckCircle2 className="shrink-0 text-lab-cyan" />
        <p>
          <strong>Вы в списке.</strong> Когда продажи начнутся, пришлём письмо
          со ссылкой на покупку.
        </p>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <h2 className="text-xl font-semibold">Сообщить о начале продаж</h2>
      <input hidden tabIndex={-1} autoComplete="off" name="website" />
      <input
        className="ym-disable-keys w-full rounded-xl border border-lab-border bg-lab-bg px-4 py-3 text-base focus:outline-lab-cyan"
        name="email"
        type="email"
        autoComplete="email"
        aria-label="Электронная почта"
        placeholder="name@example.ru"
        required
        maxLength={254}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label className="flex items-start gap-3 text-sm text-lab-muted">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-brand"
          name="consent"
          required
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
        />
        <span>
          Согласен на обработку email по{" "}
          <a
            href={LEGAL_LINKS.privacy}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            политике конфиденциальности
          </a>{" "}
          и одно письмо со ссылкой на покупку.
        </span>
      </label>
      {result && (
        <p role="alert" className="text-sm font-medium">
          {result}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-action px-4 py-3 font-semibold text-brand-action-foreground transition-colors hover:bg-brand-action-hover disabled:opacity-60"
      >
        <Bell className="size-5" />
        {pending ? "Сохраняем…" : "Уведомить меня"}
      </button>
    </form>
  );
}
