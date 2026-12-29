import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_ENTITY, LEGAL_LINKS } from "~/lib/legal";

/**
 * Оболочка юридических страниц (/oferta, /privacy): лаконичная шапка
 * с логотипом и возвратом на главную, читабельная колонка текста
 * и подвал с реквизитами. Страницы статические — динамических данных нет.
 */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-lab-bg text-lab-text selection:bg-brand-action selection:text-brand-action-foreground">
      <header className="border-b border-lab-border bg-lab-bg/90">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan"
          >
            <svg
              viewBox="0 0 32 32"
              aria-hidden="true"
              className="size-8 shrink-0"
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
            >
              <path
                d="M16 3 27 9.5v13L16 29 5 22.5v-13L16 3Z"
                stroke="var(--lab-text)"
              />
              <path d="M5 9.5 16 16l11-6.5M16 16v13" stroke="var(--lab-cyan)" />
              <path
                d="M8.5 15.5v5.2l4.5 2.6v-5.2"
                stroke="var(--brand)"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-lg leading-none font-bold tracking-tight">
              PARAMLAB
            </span>
          </Link>
          <Link
            href="/"
            className="font-mono text-xs text-lab-muted transition-colors duration-240 outline-none hover:text-lab-text focus-visible:ring-2 focus-visible:ring-lab-cyan"
          >
            ← На главную
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {children}
      </main>

      <footer className="border-t border-lab-border">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-8 sm:px-6">
          <p className="text-xs leading-relaxed text-lab-muted">
            {LEGAL_ENTITY.line}
          </p>
          <nav
            aria-label="Юридические документы"
            className="flex flex-wrap gap-x-6 gap-y-2"
          >
            <Link
              href={LEGAL_LINKS.oferta}
              className="text-xs text-lab-muted transition-colors duration-240 hover:text-lab-text"
            >
              Публичная оферта
            </Link>
            <Link
              href={LEGAL_LINKS.privacy}
              className="text-xs text-lab-muted transition-colors duration-240 hover:text-lab-text"
            >
              Политика конфиденциальности
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
