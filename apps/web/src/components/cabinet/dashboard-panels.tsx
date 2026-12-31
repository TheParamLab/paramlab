import type { RouterOutputs } from "@paramlab/api";
import { paths } from "@paramlab/config";
import { Badge, Button, cn } from "@paramlab/ui";
import { getMaterial, ORDER_STATUS_LABELS } from "@paramlab/validators";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, ChevronRight, Package } from "lucide-react";
import Link from "next/link";

import {
  isOrderDone,
  ORDER_STATUS_META,
  orderProgress,
} from "~/components/cabinet/order-status";
import { formatDate, formatNumber, formatRub } from "~/lib/format";

export {
  FirstRun,
  LibrarySnapshot,
  QuickActions,
} from "~/components/cabinet/dashboard-side";

type Order = RouterOutputs["order"]["list"][number];
type Part = RouterOutputs["part"]["list"][number];

export function FocusPanel({ order }: { order: Order | undefined }) {
  if (!order) {
    return (
      <div className="flex h-full min-h-64 flex-col justify-between rounded-2xl border border-dashed border-lab-border-strong/70 bg-lab-surface/80 p-5">
        <div>
          <Badge
            variant="secondary"
            className="font-mono text-[11px] uppercase"
          >
            Следующий шаг
          </Badge>
          <h2 className="mt-4 text-xl font-semibold tracking-tight">
            Начните с модели
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            STL, STEP или 3MF попадёт в библиотеку с превью, габаритами и
            мгновенным расчётом стоимости.
          </p>
        </div>
        <Button
          className="mt-6 w-fit"
          nativeButton={false}
          render={<Link href={paths.parts.root} />}
        >
          Открыть библиотеку
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>
    );
  }

  const meta = ORDER_STATUS_META[order.status];
  const Icon = meta.icon;
  const progress = orderProgress(order.status);
  const title = order.items.map((item) => item.partName).join(", ");

  return (
    <div className="flex h-full min-h-64 flex-col rounded-2xl border border-lab-border bg-lab-surface/90 p-5 shadow-xs backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex size-11 items-center justify-center rounded-xl",
              meta.iconClass,
            )}
          >
            <Icon className="size-5" />
          </span>
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
              В фокусе
            </p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight whitespace-nowrap">
              Заказ №{order.number}
            </h2>
          </div>
        </div>
        <Badge variant="outline" className={meta.badgeClass}>
          {meta.shortLabel}
        </Badge>
      </div>

      <div className="mt-5 min-w-0">
        <p className="truncate text-sm font-medium" title={title}>
          {title}
        </p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {meta.hint}
        </p>
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between gap-3 font-mono text-[11px] text-muted-foreground uppercase">
          <span className="truncate">{ORDER_STATUS_LABELS[order.status]}</span>
          <span>{progress}%</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-500",
              meta.progressClass,
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
        <div>
          <p className="font-mono text-xs text-muted-foreground">
            {formatDate(order.createdAt)}
          </p>
          <p className="font-mono text-lg font-semibold tabular-nums">
            {formatRub(order.payableRub || order.totalRub)}
          </p>
        </div>
        {order.status === "pending_payment" && order.paymentUrl ? (
          <Button nativeButton={false} render={<a href={order.paymentUrl} />}>
            Оплатить
            <ArrowRight data-icon="inline-end" />
          </Button>
        ) : (
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={paths.orders.byId(order.id)} />}
          >
            Открыть трекер
            <ChevronRight data-icon="inline-end" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "neutral",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
  tone?: "neutral" | "warning" | "success";
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-lab-border bg-card p-4 shadow-xs">
      <div
        aria-hidden
        className={cn(
          "absolute inset-x-0 top-0 h-0.5",
          tone === "warning" && "bg-amber-500/70",
          tone === "success" && "bg-emerald-500/70",
          tone === "neutral" && "bg-brand/60",
        )}
      />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            {label}
          </p>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums">
            {value}
          </p>
        </div>
        <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground transition-colors group-hover:bg-brand/10 group-hover:text-brand-soft">
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{hint}</p>
    </div>
  );
}

export function RecentOrders({
  orders,
  firstPart,
}: {
  orders: Order[];
  firstPart: Part | undefined;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-lab-border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lab-border px-4 py-4 sm:px-5">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Последние заказы
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Статус, прогресс и сумма читаются с первого взгляда.
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={paths.orders.root} />}
        >
          Все заказы
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Package className="size-5" />
          </span>
          <div>
            <p className="font-medium">Заказов пока нет</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Запустите первую печать из библиотеки — здесь появится живой
              трекер производства.
            </p>
          </div>
          {firstPart && (
            <Button
              nativeButton={false}
              render={<Link href={paths.checkout.byId(firstPart.id)} />}
            >
              Заказать «{firstPart.name}»
            </Button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-lab-border">
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </ul>
      )}
    </section>
  );
}

function OrderRow({ order }: { order: Order }) {
  const meta = ORDER_STATUS_META[order.status];
  const Icon = meta.icon;
  const progress = orderProgress(order.status);
  const items = order.items
    .map(
      (item) =>
        `${item.partName} — ${formatNumber(item.quantity)} шт., ${getMaterial(item.materialId).code}`,
    )
    .join("; ");

  return (
    <li>
      <Link
        href={paths.orders.byId(order.id)}
        className="group grid gap-3 px-4 py-4 transition-colors outline-none hover:bg-muted/45 focus-visible:ring-3 focus-visible:ring-ring/50 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:px-5"
      >
        <span
          className={cn(
            "flex size-10 items-center justify-center rounded-xl",
            meta.iconClass,
          )}
        >
          <Icon className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-sm font-semibold tabular-nums">
              № {order.number}
            </span>
            <span
              suppressHydrationWarning
              className="font-mono text-xs text-muted-foreground tabular-nums"
            >
              {formatDate(order.createdAt)}
            </span>
            <Badge variant="outline" className={cn("h-5", meta.badgeClass)}>
              {meta.shortLabel}
            </Badge>
          </span>
          <span className="mt-1 block truncate text-sm text-muted-foreground">
            {items}
          </span>
          {!isOrderDone(order.status) && (
            <span className="mt-2 flex max-w-md items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span
                  className={cn(
                    "block h-full rounded-full",
                    meta.progressClass,
                  )}
                  style={{ width: `${progress}%` }}
                />
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {progress}%
              </span>
            </span>
          )}
        </span>
        <span className="flex items-center gap-3 justify-self-start sm:justify-self-end">
          <span className="font-mono text-sm font-semibold tabular-nums">
            {formatRub(order.payableRub || order.totalRub)}
          </span>
          <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}
