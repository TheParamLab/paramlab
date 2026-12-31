"use client";

import type { RouterOutputs } from "@paramlab/api";
import { Button, cn, Input } from "@paramlab/ui";
import type { PartFormat } from "@paramlab/validators";
import { useQuery } from "@tanstack/react-query";
import { FileBox, Search, X } from "lucide-react";
import { useState } from "react";

import { plural } from "~/lib/format";
import { orpc } from "~/orpc/react";
import { PartCard } from "./part-card";
import { PartUpload } from "./part-upload";

type FormatFilter = "all" | PartFormat;

const FORMAT_FILTERS: { value: FormatFilter; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "stl", label: "STL" },
  { value: "step", label: "STEP" },
  { value: "3mf", label: "3MF" },
];

export function PartLibrary({
  initialParts,
}: {
  initialParts: RouterOutputs["part"]["list"];
}) {
  const { data: parts } = useQuery({
    ...orpc.part.list.queryOptions(),
    initialData: initialParts,
  });
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState<FormatFilter>("all");

  const normalizedQuery = query.trim().toLowerCase();
  const visibleParts = parts.filter((part) => {
    if (format !== "all" && part.format !== format) return false;
    if (!normalizedQuery) return true;
    return [part.name, part.fileName, part.format]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });

  return (
    <div className="flex flex-col gap-5">
      <PartUpload />

      {parts.length > 0 && (
        <section className="rounded-2xl border border-lab-border bg-card p-3 shadow-xs sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="lg:w-56">
              <h2 className="text-sm font-semibold tracking-tight">
                Сохранённые модели
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground" role="status">
                {visibleParts.length} из {parts.length}{" "}
                {plural(parts.length, "детали", "деталей", "деталей")}
              </p>
            </div>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Поиск по библиотеке деталей"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Название или файл…"
                className="h-10 rounded-xl pl-9"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Очистить поиск"
                  onClick={() => setQuery("")}
                  className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-muted p-1">
              {FORMAT_FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={format === item.value}
                  onClick={() => setFormat(item.value)}
                  className={cn(
                    "h-8 shrink-0 rounded-lg px-3 font-mono text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    format === item.value
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {parts.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          В библиотеке пока пусто. Загрузите первую модель — она сохранится
          здесь с габаритами и весом, и её можно будет заказывать повторно в
          один клик.
        </p>
      ) : visibleParts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-4 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <FileBox className="size-5" />
          </span>
          <div>
            <p className="font-medium">Детали не найдены</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Измените запрос или сбросьте фильтр формата.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setQuery("");
              setFormat("all");
            }}
          >
            Сбросить поиск
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleParts.map((part) => (
            <li key={part.id} className="flex">
              <div className="flex w-full flex-col [&>article]:flex-1">
                <PartCard part={part} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
