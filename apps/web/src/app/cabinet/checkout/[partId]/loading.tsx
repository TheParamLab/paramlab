import { Skeleton } from "@paramlab/ui";

export default function CheckoutLoading() {
  return (
    <div className="flex flex-1 flex-col gap-5 p-4 lg:p-6">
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
