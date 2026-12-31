import type { RouterOutputs } from "@paramlab/api";
import { paths } from "@paramlab/config";
import { Badge, Button } from "@paramlab/ui";
import {
  ArrowRight,
  Boxes,
  CircleDashed,
  CloudUpload,
  Library,
  Package,
  Repeat,
} from "lucide-react";
import Link from "next/link";

import {
  FirstRun,
  FocusPanel,
  LibrarySnapshot,
  QuickActions,
  RecentOrders,
  StatCard,
} from "~/components/cabinet/dashboard-panels";
import { orderMatchesFilter } from "~/components/cabinet/order-status";
import { formatRub, plural, verbForCount } from "~/lib/format";
import { api } from "~/orpc/server";

type Summary = RouterOutputs["order"]["summary"];

export async function DashboardOverview() {
  const [user, summary, orders, parts] = await Promise.all([
    api.user.me(),
    api.order.summary(),
    api.order.list({ limit: 8 }),
    api.part.list(),
  ]);

  const focusOrder =
    orders.find((order) => order.status === "ready_for_pickup") ??
    orders.find((order) => order.status === "pending_payment") ??
    orders.find((order) => orderMatchesFilter(order.status, "production")) ??
    orders[0];
  const firstName = user?.name.trim().split(/\s+/)[0];
  const attentionCount = summary.pendingPayment + summary.readyForPickup;
  const firstPart = parts[0];

  return (
    <div className="flex flex-col gap-5">
      <section className="relative overflow-hidden rounded-[1.75rem] border border-lab-border bg-lab-surface shadow-sm">
        <div
          aria-hidden
          className="absolute inset-0 bg-blueprint-fine opacity-45"
        />
        <div
          aria-hidden
          className="absolute -top-24 right-0 size-72 rounded-full bg-brand/10 blur-3xl"
        />
        <div className="relative grid xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.75fr)]">
          <div className="flex flex-col justify-between gap-8 p-5 sm:p-7 lg:p-8">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="border-brand/25 bg-brand/8 font-mono text-[11px] tracking-[0.16em] text-brand-soft uppercase"
                >
                  ParamLab production OS
                </Badge>
                {attentionCount > 0 && (
                  <Badge
                    variant="outline"
                    className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  >
                    {attentionCount}{" "}
                    {plural(attentionCount, "действие", "действия", "действий")}
                  </Badge>
                )}
              </div>
              <h1 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-balance sm:text-4xl">
                {firstName
                  ? `${firstName}, производство под контролем`
                  : "Производство под контролем"}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
                {heroCopy(summary, parts.length)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="lg"
                className="cta-primary"
                nativeButton={false}
                render={<Link href={paths.parts.root} />}
              >
                <CloudUpload data-icon="inline-start" />
                Загрузить деталь
              </Button>
              {firstPart ? (
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      href={paths.checkout.byId(firstPart.id, {
                        materialId: firstPart.lastOrder?.materialId,
                        quantity: firstPart.lastOrder?.quantity,
                      })}
                    />
                  }
                >
                  <Repeat data-icon="inline-start" />
                  Повторить печать
                </Button>
              ) : (
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={paths.orders.root} />}
                >
                  Смотреть заказы
                  <ArrowRight data-icon="inline-end" />
                </Button>
              )}
            </div>
          </div>

          <div className="relative border-t border-lab-border bg-lab-inset/55 p-4 sm:p-5 xl:border-t-0 xl:border-l">
            <FocusPanel order={focusOrder} />
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Package}
          label="В производстве"
          value={String(summary.active)}
          hint="оплачено, печатается или едет"
        />
        <StatCard
          icon={CircleDashed}
          label="Ждут оплаты"
          value={String(summary.pendingPayment)}
          hint="запуск после подтверждения"
          tone="warning"
        />
        <StatCard
          icon={Boxes}
          label="К выдаче"
          value={String(summary.readyForPickup)}
          hint="уже ждут в пункте Ozon"
          tone="success"
        />
        <StatCard
          icon={Library}
          label="Библиотека"
          value={String(parts.length)}
          hint={
            summary.spentRub > 0
              ? `${formatRub(summary.spentRub)} запущено в работу`
              : "детали для повторной печати"
          }
        />
      </div>

      {orders.length === 0 && parts.length === 0 ? (
        <FirstRun />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
          <RecentOrders orders={orders} firstPart={firstPart} />
          <div className="flex min-w-0 flex-col gap-5">
            <LibrarySnapshot parts={parts} />
            <QuickActions firstPart={firstPart} />
          </div>
        </div>
      )}
    </div>
  );
}

function heroCopy(summary: Summary, partCount: number) {
  if (summary.readyForPickup > 0) {
    return `${summary.readyForPickup} ${plural(summary.readyForPickup, "заказ", "заказа", "заказов")} уже ${verbForCount(summary.readyForPickup, "ждёт", "ждут")} выдачи. Заберите детали, а остальным производством можно управлять отсюда без перезагрузки страниц.`;
  }
  if (summary.pendingPayment > 0) {
    return `${summary.pendingPayment} ${plural(summary.pendingPayment, "заказ", "заказа", "заказов")} ${verbForCount(summary.pendingPayment, "ждёт", "ждут")} оплаты. Подтвердите платёж — и он автоматически встанет в очередь печати.`;
  }
  if (summary.active > 0) {
    return `Сейчас в работе ${summary.active} ${plural(summary.active, "заказ", "заказа", "заказов")}. Статусы, фотоконтроль и трек-номера собраны в одном живом центре.`;
  }
  if (partCount > 0) {
    return "Очередь свободна. Выберите деталь из библиотеки — получатель и пункт выдачи подставятся из прошлого заказа.";
  }
  return "Загрузите первую 3D-модель: мы посчитаем вес и цену, сохраним деталь в библиотеку и покажем каждый этап производства.";
}
