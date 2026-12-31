import { ACTIVE_ORDER_STATUSES, type OrderStatus } from "@paramlab/validators";
import type { LucideIcon } from "lucide-react";
import {
  Clock3,
  CreditCard,
  PackageCheck,
  ShieldCheck,
  Truck,
  XCircle,
  Zap,
} from "lucide-react";

/** Короткие подписи и цвета этапов для карточек кабинета. */
export const ORDER_STATUS_META: Record<
  OrderStatus,
  {
    shortLabel: string;
    hint: string;
    icon: LucideIcon;
    badgeClass: string;
    iconClass: string;
    progressClass: string;
  }
> = {
  pending_payment: {
    shortLabel: "Оплата",
    hint: "Заказ ждёт оплаты и ещё не встал в очередь производства.",
    icon: CreditCard,
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    iconClass: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
    progressClass: "bg-amber-500",
  },
  paid: {
    shortLabel: "В очереди",
    hint: "Оплата подтверждена, заказ ждёт свободный станок.",
    icon: Clock3,
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    iconClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    progressClass: "bg-sky-500",
  },
  printing: {
    shortLabel: "Печать",
    hint: "Деталь печатается в закрытой прогретой камере.",
    icon: Zap,
    badgeClass:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    iconClass: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
    progressClass: "bg-orange-500",
  },
  quality_check: {
    shortLabel: "ОТК",
    hint: "Проверяем геометрию и готовим фотоконтроль перед упаковкой.",
    icon: ShieldCheck,
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    iconClass: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
    progressClass: "bg-violet-500",
  },
  shipped: {
    shortLabel: "Доставка",
    hint: "Заказ передан логистике и едет в пункт выдачи.",
    icon: Truck,
    badgeClass:
      "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
    iconClass: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300",
    progressClass: "bg-cyan-500",
  },
  ready_for_pickup: {
    shortLabel: "К выдаче",
    hint: "Заказ уже ждёт в пункте выдачи.",
    icon: PackageCheck,
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    iconClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    progressClass: "bg-emerald-500",
  },
  cancelled: {
    shortLabel: "Отменён",
    hint: "Заказ отменён и не занимает производственную очередь.",
    icon: XCircle,
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    iconClass: "bg-red-500/12 text-red-700 dark:text-red-300",
    progressClass: "bg-red-500",
  },
};

/** Прогресс цепочки «оплата → выдача» в процентах для компактных карточек. */
export function orderProgress(status: OrderStatus) {
  if (status === "cancelled") return 0;
  const progress: Record<Exclude<OrderStatus, "cancelled">, number> = {
    pending_payment: 8,
    paid: 28,
    printing: 52,
    quality_check: 70,
    shipped: 86,
    ready_for_pickup: 100,
  };
  return progress[status];
}

export type OrderFilter =
  "all" | "action" | "production" | "ready" | "cancelled";

export const ORDER_FILTER_LABELS: Record<OrderFilter, string> = {
  all: "Все",
  action: "Действие",
  production: "В работе",
  ready: "К выдаче",
  cancelled: "Отменённые",
};

export function orderMatchesFilter(status: OrderStatus, filter: OrderFilter) {
  if (filter === "all") return true;
  if (filter === "action") {
    return status === "pending_payment" || status === "ready_for_pickup";
  }
  if (filter === "production") {
    return ACTIVE_ORDER_STATUSES.some((active) => active === status);
  }
  if (filter === "ready") return status === "ready_for_pickup";
  return status === "cancelled";
}

export function isOrderDone(status: OrderStatus) {
  return status === "ready_for_pickup" || status === "cancelled";
}
