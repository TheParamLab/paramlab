import { Skeleton } from "@paramlab/ui";
import type { Metadata } from "next";
import { Suspense } from "react";

import { SiteHeader } from "~/components/layout";
import { PartLibrary } from "~/components/parts/part-library";
import { api } from "~/orpc/server";

export const metadata: Metadata = { title: "Библиотека деталей" };

export default function PartsPage() {
  return (
    <>
      <SiteHeader title="Библиотека" />
      <div className="flex flex-1 flex-col gap-5 p-4 lg:p-6">
        <section className="relative overflow-hidden rounded-2xl border border-lab-border bg-lab-surface p-5 shadow-xs sm:p-6">
          <div
            aria-hidden
            className="absolute inset-0 bg-blueprint-fine opacity-35"
          />
          <div className="relative">
            <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
              Цифровой склад моделей
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Библиотека деталей
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Загрузка, превью, цвета печати и повторный заказ в одном месте.
              Модели хранятся бессрочно и всегда готовы к новому тиражу.
            </p>
          </div>
        </section>
        {/* Оболочка пререндерится; список деталей ждёт запроса. */}
        <Suspense fallback={<LibrarySkeleton />}>
          <Library />
        </Suspense>
      </div>
    </>
  );
}

async function Library() {
  return <PartLibrary initialParts={await api.part.list()} />;
}

function LibrarySkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-32 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {["a", "b", "c"].map((key) => (
          <Skeleton key={key} className="h-96 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
