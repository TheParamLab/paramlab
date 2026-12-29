"use client";

import { ArrowUp, MessageCircle, Send } from "lucide-react";
import { useRef, useState } from "react";
import { answerTrip } from "./guard-answers";
import type { Trip } from "./guard-trips";

type Exchange = {
  id: number;
  question: string;
  answer: ReturnType<typeof answerTrip>;
};

function revealMessage(node: HTMLDivElement | null) {
  if (node?.parentElement) node.parentElement.scrollTop = node.offsetTop - 16;
}

export function GuardChat({
  trip,
  minute,
  showMinute,
}: {
  trip: Trip;
  minute: number;
  showMinute: (minute: number) => void;
}) {
  const [messages, setMessages] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");
  const nextId = useRef(0);
  const last = messages.at(-1);
  const prompts = [
    "Что произошло в поездке?",
    "Почему изменилась температура?",
    "Что с зарядкой?",
    `Сравни ${trip.findings[0]?.minute} и ${trip.focus} минуту`,
    "Что проверить в сервисе?",
  ];
  function ask(text: string) {
    const question = text.trim();
    if (!question) return;
    const answer = answerTrip(trip, question, minute, last?.answer.topic);
    const id = nextId.current++;
    setMessages((current) => [...current.slice(-29), { id, question, answer }]);
    setDraft("");
  }
  return (
    <section
      id="guard-chat"
      aria-label="Чат с AI-диагностом"
      className="mt-8 scroll-mt-6 border-t border-lab-border pt-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 text-xl font-semibold">
          <MessageCircle className="text-lab-cyan" />
          Спросить AI-диагноста
        </h4>
        {last && (
          <button
            className="cursor-pointer text-sm text-lab-muted hover:text-lab-cyan"
            type="button"
            onClick={() => {
              setMessages([]);
              setDraft("");
            }}
          >
            Очистить чат
          </button>
        )}
      </div>
      <p className="mt-2 text-sm leading-relaxed text-lab-muted">
        Демо · {trip.name}. Ответы формируются в браузере по данным поездки и
        готовым правилам, без подключения к языковой модели.
      </p>
      <div
        role="log"
        aria-label="История диалога"
        className="relative mt-5 max-h-[28rem] space-y-5 overflow-y-auto rounded-2xl bg-[#101418] p-4 text-zinc-100 sm:p-6"
      >
        <p className="text-sm leading-relaxed sm:text-base">
          Разберём отчёт «{trip.name}». Спросите о показаниях, выберите минуту
          или узнайте, что обсудить с мастером.
        </p>
        {messages.map(({ id, question, answer }) => (
          <div key={id} ref={id === last?.id ? revealMessage : undefined}>
            <p className="mb-4 ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-orange-400 px-4 py-2.5 text-zinc-950 [overflow-wrap:anywhere]">
              {question}
            </p>
            <span className="font-mono text-xs tracking-wider text-orange-300">
              GUARD AI · ДЕМО
            </span>
            {answer.body.map((line) => (
              <p
                key={line}
                className="mt-2 text-sm leading-relaxed sm:text-base"
              >
                {line}
              </p>
            ))}
            <div className="mt-3 flex flex-wrap gap-2">
              {answer.minutes.map((m) => (
                <button
                  type="button"
                  key={m}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 px-3 py-2 text-xs text-teal-300 hover:bg-white/10"
                  onClick={() => showMinute(m)}
                >
                  <ArrowUp size={14} />
                  {String(m).padStart(2, "0")}:00 · График
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="my-4 flex flex-wrap gap-2">
        {prompts.map((prompt) => (
          <button
            type="button"
            key={prompt}
            onClick={() => ask(prompt)}
            className="cursor-pointer rounded-xl border border-lab-border px-3 py-2 text-left text-sm hover:border-lab-cyan hover:text-lab-cyan"
          >
            {prompt}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(draft);
        }}
        className="flex gap-2"
      >
        <input
          aria-label="Вопрос о поездке"
          name="question"
          maxLength={400}
          className="ym-disable-keys min-w-0 flex-1 rounded-xl border border-lab-border bg-lab-bg px-3 py-3 outline-lab-cyan"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Вопрос о поездке…"
        />
        <button
          aria-label="Отправить вопрос"
          disabled={!draft.trim()}
          type="submit"
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand-action px-4 font-medium text-brand-action-foreground disabled:cursor-default disabled:opacity-50"
        >
          <Send size={18} />
          <span className="hidden sm:inline">Отправить</span>
        </button>
      </form>
    </section>
  );
}
