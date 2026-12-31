"use client";

import type { RouterOutputs } from "@paramlab/api";
import { paths } from "@paramlab/config";
import { Badge, Button, cn, Input, toast } from "@paramlab/ui";
import { getMaterial } from "@paramlab/validators";
import {
  ArrowRight,
  ChevronRight,
  CreditCard,
  Package,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  ORDER_FILTER_LABELS,
  ORDER_STATUS_META,
  type OrderFilter,
  orderProgress,
} from "~/components/cabinet/order-status";
import {
  formatDate,
  formatNumber,
  formatRub,
  plural,
  verbForCount,
} from "~/lib/format";
import { client } from "~/orpc/react";

type Orders = RouterOutputs["order"]["list"];
type Order = Orders[number];
type Summary = RouterOutputs["order"]["summary"];

const FILTERS: OrderFilter[] = [
  "all",
  "action",
  "production",
  "ready",
  "cancelled",
];

/** Список заказов: первая страница приходит с сервера, остальные — по кнопке. */
export function OrderList({
  initialOrders,
  pageSize,
  summary,
}: {
  initialOrders: Orders;
  pageSize: number;
  summary: Summary;
}) {
  const [results, setResults] = useState({
    key: "all\n",
    orders: initialOrders,
    hasMore: initialOrders.length === pageSize,
    offset: initialOrders.length,
  });
  const [failedSearchKey, setFailedSearchKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<OrderFilter>("all");
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestSeq = useRef(0);

  const normalizedQuery = query.trim();
  const searchKey = `${filter}
${normalizedQuery}`;
  const lastSearchKey = useRef(searchKey);
  const attention = summary.pendingPayment + summary.readyForPickup;

  const fetchOrders = useCallback(
    async function fetchOrders({
      offset: nextOffset,
      replace,
    }: {
      offset: number;
      replace: boolean;
    }) {
      if (!replace && results.key !== searchKey) return;

      const request = ++requestSeq.current;
      if (replace) {
        setRefreshing(true);
        setLoadingMore(false);
        setFailedSearchKey(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const page = await client.order.list({
          limit: pageSize,
          offset: nextOffset,
          filter,
          query: normalizedQuery,
        });
        if (request !== requestSeq.current) return;

        const pagination = {
          key: searchKey,
          // Смещение учитывает и повторы, удалённые из списка.
          offset: nextOffset + page.length,
          hasMore: page.length === pageSize,
        };
        setResults((current) => {
          if (replace) return { ...pagination, orders: page };
          if (current.key !== searchKey) return current;

          // Пока список открыт, мог появиться новый заказ и сдвинуть страницы.
          const known = new Set(current.orders.map((order) => order.id));
          return {
            ...pagination,
            orders: [
              ...current.orders,
              ...page.filter((order) => !known.has(order.id)),
            ],
          };
        });
      } catch (error) {
        if (request === requestSeq.current) {
          if (replace) {
            setFailedSearchKey(searchKey);
          } else {
            toast.error(
              error instanceof Error
                ? error.message
                : "Не удалось загрузить заказы",
            );
          }
        }
      } finally {
        if (request === requestSeq.current) {
          if (replace) setRefreshing(false);
          else setLoadingMore(false);
        }
      }
    },
    [filter, normalizedQuery, pageSize, results.key, searchKey],
  );

  // Поиск и фильтры выполняются на сервере по всей истории заказов. Дебаунс
  // не даёт отправлять запрос на каждую нажатую клавишу.
  useEffect(() => {
    // Strict Mode повторно запускает эффект при монтировании; сравнение
    // ключа отсекает такой повтор и не даёт сделать лишний первый запрос.
    if (lastSearchKey.current === searchKey) return;
    const timer = setTimeout(() => {
      lastSearchKey.current = searchKey;
      void fetchOrders({ offset: 0, replace: true });
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchOrders, searchKey]);

  const resultsMatch = results.key === searchKey;
  const replacementFailed = failedSearchKey === searchKey;
  const updating = refreshing || (!resultsMatch && !replacementFailed);

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-lab-border bg-card p-3 shadow-xs sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Поиск по заказам"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Номер, деталь или материал…"
              className="h-10 rounded-xl pl-9"
            />
          </div>
          <fieldset
            aria-label="Фильтр заказов"
            className="no-scrollbar flex min-w-0 gap-1 overflow-x-auto rounded-xl bg-muted p-1"
          >
            {FILTERS.map((item) => {
              const active = filter === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item)}
                  className={cn(
                    "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    active
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {ORDER_FILTER_LABELS[item]}
                  <span className="font-mono text-[10px] opacity-70">
                    {filterCount(item, summary)}
                  </span>
                </button>
              );
            })}
          </fieldset>
        </div>
        {updating && (
          <p className="mt-3 text-xs text-muted-foreground" role="status">
            Обновляем список…
          </p>
        )}
        {attention > 0 && (
          <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            {attention} {plural(attention, "заказ", "заказа", "заказов")}{" "}
            {verbForCount(attention, "требует", "требуют")} действия: оплатите
            печать или заберите готовое отправление.
          </p>
        )}
      </section>

      {replacementFailed ? (
        <div className="flex flex-col items-center gap-3">
          <p role="alert" className="text-sm text-muted-foreground">
            Не удалось загрузить заказы.
          </p>
          <Button
            variant="outline"
            onClick={() => void fetchOrders({ offset: 0, replace: true })}
          >
            Повторить
          </Button>
        </div>
      ) : !resultsMatch ? null : results.orders.length === 0 ? (
        <EmptyOrders
          hasOrders={summary.total > 0}
          onReset={() => {
            setFilter("all");
            setQuery("");
          }}
        />
      ) : (
        <ul className="grid gap-3">
          {results.orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </ul>
      )}

      {resultsMatch && !replacementFailed && results.hasMore && (
        <Button
          variant="outline"
          className="mx-auto"
          disabled={loadingMore || refreshing}
          onClick={() =>
            void fetchOrders({ offset: results.offset, replace: false })
          }
        >
          {loadingMore ? "Загружаем…" : "Показать ещё"}
        </Button>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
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
      <article className="group overflow-hidden rounded-2xl border border-lab-border bg-card shadow-xs transition-all hover:border-lab-border-strong/70 hover:shadow-sm">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_auto]">
          <Link
            href={paths.orders.byId(order.id)}
            className="flex min-w-0 gap-3 p-4 transition-colors outline-none hover:bg-muted/35 focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
          >
            <span
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-xl",
                meta.iconClass,
              )}
            >
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono text-base font-semibold tabular-nums">
                  № {order.number}
                </span>
                <Badge variant="outline" className={meta.badgeClass}>
                  {meta.shortLabel}
                </Badge>
                <span
                  suppressHydrationWarning
                  className="font-mono text-xs text-muted-foreground tabular-nums"
                >
                  {formatDate(order.createdAt)}
                </span>
              </span>
              <span className="mt-1.5 block truncate text-sm text-muted-foreground">
                {items}
              </span>
              {order.status !== "cancelled" && (
                <span className="mt-3 flex max-w-xl items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className={cn(
                        "block h-full rounded-full transition-[width]",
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
          </Link>

          <div className="flex items-center justify-between gap-3 border-t border-lab-border p-4 sm:px-5 lg:w-64 lg:flex-col lg:items-end lg:justify-center lg:border-t-0 lg:border-l">
            <div className="lg:text-right">
              <p className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                Итого
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums">
                {formatRub(order.payableRub || order.totalRub)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {order.status === "pending_payment" && order.paymentUrl && (
                <Button
                  size="sm"
                  nativeButton={false}
                  render={<a href={order.paymentUrl} />}
                >
                  <CreditCard data-icon="inline-start" />
                  Оплатить
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href={paths.orders.byId(order.id)} />}
              >
                Трекер
                <ChevronRight data-icon="inline-end" />
              </Button>
            </div>
          </div>
        </div>
      </article>
    </li>
  );
}

function EmptyOrders({
  hasOrders,
  onReset,
}: {
  hasOrders: boolean;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lab-border-strong/70 bg-card px-5 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <Package className="size-5" />
      </span>
      {hasOrders ? (
        <>
          <div>
            <p className="font-medium">Ничего не найдено</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Попробуйте другой номер, название детали или сбросьте фильтр.
            </p>
          </div>
          <Button variant="outline" onClick={onReset}>
            Сбросить фильтры
          </Button>
        </>
      ) : (
        <>
          <div>
            <p className="font-medium">Заказов пока нет</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Выберите деталь в библиотеке и запустите первую печать — здесь
              появится вся производственная история.
            </p>
          </div>
          <Button
            nativeButton={false}
            render={<Link href={paths.parts.root} />}
          >
            Открыть библиотеку
            <ArrowRight data-icon="inline-end" />
          </Button>
        </>
      )}
    </div>
  );
}

function filterCount(filter: OrderFilter, summary: Summary) {
  switch (filter) {
    case "all":
      return summary.total;
    case "action":
      return summary.pendingPayment + summary.readyForPickup;
    case "production":
      return summary.active;
    case "ready":
      return summary.readyForPickup;
    case "cancelled":
      return summary.cancelled;
  }
}
