import { Skeleton } from "@paramlab/ui";
import type { ReactNode } from "react";

import { SiteHeader } from "~/components/layout";

/**
 * Shared layout for the settings pages and their loading state: a header,
 * navigation and a consistent cabinet content panel.
 */
export function SettingsShell({
  header,
  sidebar,
  children,
}: {
  header: ReactNode;
  sidebar: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader title="Настройки" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 pb-16 lg:p-6">
        <div className="flex flex-col gap-1">{header}</div>
        <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
          <aside className="min-w-0 rounded-2xl border border-lab-border bg-card p-2 shadow-xs lg:sticky lg:top-20">
            {sidebar}
          </aside>
          <section className="min-w-0 rounded-2xl border border-lab-border bg-card p-4 shadow-xs sm:p-6">
            {children}
          </section>
        </div>
      </div>
    </>
  );
}

export function SettingsHeader() {
  return (
    <>
      <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
        Личные данные и доступ
      </p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        Настройки аккаунта
      </h1>
      <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
        Всё, что влияет на кабинет, уведомления и вход, собрано в одном
        спокойном интерфейсе без лишних разделов.
      </p>
    </>
  );
}

/** Placeholder for a settings form while its data streams in. */
export function SettingsFormSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      {["a", "b", "c"].map((key) => (
        <div key={key} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24 rounded-md" />
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
      ))}
      <Skeleton className="mt-2 h-10 w-28 rounded-md" />
    </div>
  );
}
