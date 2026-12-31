import { Skeleton } from "@paramlab/ui";
import type { Metadata } from "next";
import { Suspense } from "react";

import { DashboardOverview } from "~/components/cabinet/dashboard-overview";
import { SiteHeader } from "~/components/layout";

export const metadata: Metadata = {
  title: "Центр управления — ParamLab",
  description:
    "Живой центр управления 3D-печатью: действия, заказы, производство и библиотека деталей ParamLab.",
};

export default function CabinetPage() {
  return (
    <>
      <SiteHeader title="Центр управления" />
      <div className="flex flex-1 flex-col gap-5 p-4 lg:p-6">
        {/* Каркас пререндерится; персональная сводка ждёт запроса к API. */}
        <Suspense fallback={<OverviewSkeleton />}>
          <DashboardOverview />
        </Suspense>
      </div>
    </>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-80 rounded-[1.75rem]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {["a", "b", "c", "d"].map((key) => (
          <Skeleton key={key} className="h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Skeleton className="h-96 rounded-2xl" />
        <div className="flex flex-col gap-5">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
