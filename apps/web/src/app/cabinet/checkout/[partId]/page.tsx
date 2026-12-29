import { ORPCError } from "@orpc/server";
import { Skeleton } from "@paramlab/ui";
import {
  type InstantMaterialId,
  ORDER_QUANTITY,
  toInstantMaterialId,
} from "@paramlab/validators";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SiteHeader } from "~/components/layout";
import { CheckoutExperience } from "~/components/parts/checkout-experience";
import { api } from "~/orpc/server";

export const metadata: Metadata = { title: "Оформление заказа" };

type SearchParams = Promise<{
  material?: string | string[];
  quantity?: string | string[];
}>;

export default function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ partId: string }>;
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader title="Оформление заказа" />
      <div className="flex flex-1 flex-col p-4 lg:p-6">
        {/* Оболочка пререндерится; деталь и query-параметры ждут запроса. */}
        <Suspense fallback={<CheckoutSkeleton />}>
          <CheckoutData params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function CheckoutData({
  params,
  searchParams,
}: {
  params: Promise<{ partId: string }>;
  searchParams: SearchParams;
}) {
  const [{ partId }, query] = await Promise.all([params, searchParams]);
  const part = await api.part.byId({ id: partId }).catch((error: unknown) => {
    // Чужая, удаленная деталь или не-UUID в адресе — одна и та же 404.
    if (
      error instanceof ORPCError &&
      (error.code === "NOT_FOUND" || error.code === "BAD_REQUEST")
    ) {
      notFound();
    }
    throw error;
  });

  const materialParam = first(query.material);
  const initialMaterialId: InstantMaterialId | undefined = materialParam
    ? toInstantMaterialId(materialParam)
    : undefined;
  const quantityParam = Number(first(query.quantity));
  const initialQuantity =
    Number.isInteger(quantityParam) &&
    quantityParam >= ORDER_QUANTITY.min &&
    quantityParam <= ORDER_QUANTITY.max
      ? quantityParam
      : undefined;

  return (
    <CheckoutExperience
      part={part}
      initialMaterialId={initialMaterialId}
      initialQuantity={initialQuantity}
    />
  );
}

function CheckoutSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-32 rounded-2xl" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-52 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
        <Skeleton className="h-[420px] rounded-2xl" />
      </div>
    </div>
  );
}
