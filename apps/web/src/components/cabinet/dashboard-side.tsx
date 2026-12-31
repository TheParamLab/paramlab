import type { RouterOutputs } from "@paramlab/api";
import { paths } from "@paramlab/config";
import { Badge, Button } from "@paramlab/ui";
import { getMaterial, partMassFor } from "@paramlab/validators";
import type { LucideIcon } from "lucide-react";
import {
  Boxes,
  ChevronRight,
  CloudUpload,
  Repeat,
  Settings2,
  Sparkles,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ComponentProps } from "react";

import { formatNumber, plural } from "~/lib/format";

type Part = RouterOutputs["part"]["list"][number];

export function LibrarySnapshot({ parts }: { parts: Part[] }) {
  const shown = parts.slice(0, 3);
  return (
    <section className="rounded-2xl border border-lab-border bg-card p-4 shadow-xs sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Библиотека</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {parts.length > 0
              ? `Можно повторно напечатать: ${parts.length} ${plural(parts.length, "деталь", "детали", "деталей")}`
              : "Загруженные модели появятся здесь"}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href={paths.parts.root} />}
        >
          Открыть
        </Button>
      </div>

      {parts.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          Загрузите первую модель — она появится здесь с превью и быстрым
          повтором заказа.
        </div>
      ) : (
        <ul className="mt-4 grid gap-3">
          {shown.map((part) => {
            const materialId = part.lastOrder?.materialId ?? part.materialId;
            return (
              <li
                key={part.id}
                className="flex min-w-0 items-center gap-3 rounded-xl border bg-background/60 p-2.5"
              >
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                  {part.previewUrl ? (
                    // biome-ignore lint/performance/noImgElement: presigned-ссылка S3
                    <img
                      src={part.previewUrl}
                      alt=""
                      className="size-full object-contain"
                    />
                  ) : (
                    <Boxes className="size-5 text-muted-foreground" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {part.name}
                  </span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {getMaterial(materialId).code}
                    {" · "}
                    {formatNumber(partMassFor(part, materialId))} г
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Повторить печать детали «${part.name}»`}
                  nativeButton={false}
                  render={<Link href={paths.checkout.byId(part.id)} />}
                >
                  <Repeat />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function QuickActions({ firstPart }: { firstPart: Part | undefined }) {
  return (
    <section className="rounded-2xl border border-lab-border bg-card p-4 shadow-xs sm:p-5">
      <h2 className="text-base font-semibold tracking-tight">
        Быстрые действия
      </h2>
      <div className="mt-4 grid gap-2">
        <QuickAction
          href={paths.parts.root}
          icon={CloudUpload}
          title="Загрузить модель"
          description="STL, STEP или 3MF до 100 МБ"
        />
        {firstPart && (
          <QuickAction
            href={paths.checkout.byId(firstPart.id) as Route}
            icon={Repeat}
            title="Повторить последнюю деталь"
            description={firstPart.name}
          />
        )}
        <QuickAction
          href={paths.settings.root}
          icon={Settings2}
          title="Настроить аккаунт"
          description="Имя, контакты и доступ"
        />
      </div>
    </section>
  );
}

function QuickAction({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: ComponentProps<typeof Link>["href"];
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 transition-colors outline-none hover:border-lab-border hover:bg-muted/55 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:bg-brand/10 group-hover:text-brand-soft">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export function FirstRun() {
  const steps = [
    {
      title: "Загрузите модель",
      text: "STL, STEP или 3MF: габариты, масса и превью появятся автоматически.",
    },
    {
      title: "Проверьте материал и цену",
      text: "Цена пересчитывается мгновенно, скидка серии видна до оформления.",
    },
    {
      title: "Отслеживайте производство",
      text: "Оплата, печать, ОТК с фото и доставка — в одном трекере.",
    },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-lab-border bg-card shadow-xs">
      <div className="border-b border-lab-border p-5 sm:p-6">
        <Badge variant="secondary" className="font-mono text-[11px] uppercase">
          Первый запуск
        </Badge>
        <h2 className="mt-3 text-xl font-semibold tracking-tight">
          Кабинет станет полезным после первой детали
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
          Мы не показываем демо-данные: здесь появятся только ваши реальные
          модели, платежи, фотоконтроль и отправления.
        </p>
      </div>
      <ol className="grid gap-px bg-lab-border md:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="bg-card p-5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand/10 font-mono text-sm font-semibold text-brand-soft">
              {index + 1}
            </span>
            <h3 className="mt-4 font-medium">{step.title}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {step.text}
            </p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3 p-5">
        <Button nativeButton={false} render={<Link href={paths.parts.root} />}>
          <Sparkles data-icon="inline-start" />
          Загрузить первую деталь
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={"/" as Route} />}
        >
          Посмотреть каталог изделий
        </Button>
      </div>
    </section>
  );
}
