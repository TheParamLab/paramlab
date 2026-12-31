import { paths } from "@paramlab/config";
import { Button, Skeleton } from "@paramlab/ui";
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { SiteHeader } from "~/components/layout";
import { OrderList } from "~/components/orders/order-list";
import { plural, verbForCount } from "~/lib/format";
import { api } from "~/orpc/server";

const PAGE_SIZE = 50;

export const metadata: Metadata = { title: "Заказы" };

export default function OrdersPage() {
  return (
    <>
      <SiteHeader title="Заказы" />
      <div className="flex flex-1 flex-col gap-5 p-4 lg:p-6">
        {/* Оболочка пререндерится; список заказов ждёт запроса. */}
        <Suspense fallback={<OrdersSkeleton />}>
          <Orders />
        </Suspense>
      </div>
    </>
  );
}

async function Orders() {
  const [orders, summary] = await Promise.all([
    api.order.list({ limit: PAGE_SIZE }),
    api.order.summary(),
  ]);
  const attention = summary.pendingPayment + summary.readyForPickup;

  return (
    <div className="flex flex-col gap-5">
      <section className="relative overflow-hidden rounded-2xl border border-lab-border bg-lab-surface p-5 shadow-xs sm:p-6">
        <div
          aria-hidden
          className="absolute inset-0 bg-blueprint-fine opacity-35"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
              Производственная очередь
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Заказы и печать
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {summary.total}{" "}
              {plural(summary.total, "заказ", "заказа", "заказов")} в истории
              {attention > 0
                ? `, ${attention} ${verbForCount(attention, "требует", "требуют")} вашего действия`
                : ", срочных действий нет"}
              . Поиск работает по номеру, детали и материалу.
            </p>
          </div>
          <Button
            nativeButton={false}
            render={<Link href={paths.parts.root} />}
          >
            <Plus data-icon="inline-start" />
            Новая печать
          </Button>
        </div>
      </section>

      <OrderList
        initialOrders={orders}
        pageSize={PAGE_SIZE}
        summary={summary}
      />
    </div>
  );
}

function OrdersSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-36 rounded-2xl" />
      <Skeleton className="h-24 rounded-2xl" />
      <div className="flex flex-col gap-3">
        {["a", "b", "c"].map((key) => (
          <Skeleton key={key} className="h-28 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
