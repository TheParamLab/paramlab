"use client";

import type { RouterOutputs } from "@paramlab/api";
import { paths } from "@paramlab/config";
import {
  Badge,
  Button,
  cn,
  Input,
  Label,
  Spinner,
  Textarea,
  toast,
} from "@paramlab/ui";
import {
  calcPartPrice,
  defaultPrintColorConfig,
  deliveryPointParcelProblem,
  getMaterial,
  INSTANT_MATERIALS,
  type InstantMaterialId,
  maxPrintLayer,
  normalizeRecipientPhone,
  ORDER_COMMENT_MAX_LENGTH,
  ORDER_QUANTITY,
  type PrintColorConfig,
  packageDimensions,
  partMassFor,
  printColorConfigSchema,
  recipientPhoneSchema,
  toInstantMaterialId,
} from "@paramlab/validators";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileBox,
  LockKeyhole,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  ShieldCheck,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ensureProjectPauseColorChange,
  hasMissingProjectPause,
  isUntouchedDefaultColorConfig,
  printColorConfigForProject,
} from "~/lib/3mf-project";
import { formatNumber, formatRub } from "~/lib/format";
import { client, orpc } from "~/orpc/react";
import { PartModelViewer } from "./part-model-viewer";
import { PrintColorEditor } from "./print-color-editor";
import { usePartModel } from "./use-part-model";
import { useReliefColorAssistant } from "./use-relief-color-assistant";

type Part = RouterOutputs["part"]["byId"];
type Point = RouterOutputs["deliveryPoint"]["search"]["points"][number];

const clampQuantity = (value: number) =>
  Math.min(ORDER_QUANTITY.max, Math.max(ORDER_QUANTITY.min, value));

function useDebounced<T>(value: T, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Мягкая маска российского мобильного номера без принудительной структуры при пустом поле. */
function formatPhoneInput(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  let national = digits;
  if (national.startsWith("8") || national.startsWith("7")) {
    national = national.slice(1);
  }
  national = national.slice(0, 10);

  let formatted = "+7";
  if (national.length > 0) formatted += ` (${national.slice(0, 3)}`;
  if (national.length > 3) formatted += ")";
  if (national.length > 3) formatted += ` ${national.slice(3, 6)}`;
  if (national.length > 6) formatted += `-${national.slice(6, 8)}`;
  if (national.length > 8) formatted += `-${national.slice(8, 10)}`;
  return formatted;
}

function SectionHeading({
  step,
  icon,
  title,
  description,
}: {
  step: string;
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Шаг {step}
        </p>
        <h2 className="mt-0.5 text-lg font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

/**
 * Полностраничное оформление заказа: параметры печати, получатель, выбор ПВЗ
 * Ozon, живой серверный расчет и переход на оплату YooKassa.
 */
export function CheckoutExperience({
  part,
  initialMaterialId,
  initialQuantity,
}: {
  part: Part;
  initialMaterialId?: InstantMaterialId;
  initialQuantity?: number;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [materialId, setMaterialId] = useState<InstantMaterialId>(() =>
    toInstantMaterialId(
      initialMaterialId ?? part.lastOrder?.materialId ?? part.materialId,
    ),
  );
  const [quantity, setQuantity] = useState(() =>
    clampQuantity(initialQuantity ?? part.lastOrder?.quantity ?? 1),
  );
  const [colorConfig, setColorConfig] = useState<PrintColorConfig>(
    () =>
      part.lastOrder?.colorConfig ??
      part.colorConfig ??
      defaultPrintColorConfig(),
  );
  const [comment, setComment] = useState("");
  const model = usePartModel(part);
  const [recipientName, setRecipientName] = useState(
    part.checkoutDefaults?.recipientName ?? "",
  );
  const [phoneInput, setPhoneInput] = useState(
    part.checkoutDefaults?.recipientPhone ?? "",
  );
  const [pointQuery, setPointQuery] = useState("");
  const pendingCheckoutIds = useRef(new Map<string, string>());
  const [point, setPoint] = useState<Point | null>(
    part.checkoutDefaults?.deliveryPoint ?? null,
  );
  const projectColorsApplied = useRef(false);

  // Для print-ready 3MF пауза — часть файла. Как только метаданные
  // прочитаны, клиент получает готовую связку «основа → рельеф» и не
  // должен знать ни номер слоя, ни высоту перехода.
  useEffect(() => {
    const project = model.project;
    if (projectColorsApplied.current || !project) return;
    projectColorsApplied.current = true;
    const generated = printColorConfigForProject(project);
    const hasSavedConfig = Boolean(
      part.lastOrder?.colorConfig ?? part.colorConfig,
    );
    setColorConfig((current) =>
      ensureProjectPauseColorChange(
        hasSavedConfig || !generated || !isUntouchedDefaultColorConfig(current)
          ? current
          : generated,
        project,
      ),
    );
  }, [model.project, part.colorConfig, part.lastOrder?.colorConfig]);

  const debouncedQuery = useDebounced(pointQuery);
  const recipientPhone = normalizeRecipientPhone(phoneInput);
  const phoneValid = recipientPhoneSchema.safeParse(recipientPhone).success;
  const recipientValid = recipientName.trim().length >= 2;

  const massGrams = partMassFor(part, materialId);
  const size =
    part.sizeX != null && part.sizeY != null && part.sizeZ != null
      ? ([part.sizeX, part.sizeY, part.sizeZ] as const)
      : null;
  const modelHeightMm = model.mesh?.size[2] ?? size?.[2] ?? null;
  const reliefAssistant = useReliefColorAssistant({
    mesh: model.mesh,
    value: colorConfig,
    onChange: setColorConfig,
    heightMm: modelHeightMm,
    pauseLayer: model.project?.pause?.layer ?? null,
  });
  const layerLimit =
    modelHeightMm != null ? maxPrintLayer(modelHeightMm, colorConfig) : 1000;
  const colorConfigValid =
    printColorConfigSchema.safeParse(colorConfig).success &&
    !hasMissingProjectPause(colorConfig, model.project) &&
    colorConfig.layerChanges.every((change) => change.layer <= layerLimit);
  const price = calcPartPrice({
    massGrams,
    materialId,
    quantity,
    channel: part.source === "generator" ? "catalog" : "custom",
    colorChangeCount: colorConfigValid ? colorConfig.layerChanges.length : 0,
  });
  const parcelDimensions = packageDimensions(massGrams, quantity, size);
  const pointParcelProblem = point
    ? deliveryPointParcelProblem(point, parcelDimensions)
    : null;

  const searchEnabled = debouncedQuery.trim().length >= 2;
  const search = useQuery({
    ...orpc.deliveryPoint.search.queryOptions({
      input: {
        query: debouncedQuery,
        limit: 10,
        parcel: {
          weightGrams: parcelDimensions.weight_g,
          lengthMm: parcelDimensions.length_mm,
          widthMm: parcelDimensions.width_mm,
          heightMm: parcelDimensions.height_mm,
        },
      },
    }),
    enabled: searchEnabled && (!point || pointParcelProblem != null),
  });

  const checkoutInput =
    point && !pointParcelProblem && phoneValid && recipientValid
      ? {
          partId: part.id,
          materialId,
          quantity,
          recipientName: recipientName.trim(),
          recipientPhone,
          deliveryPointId: point.id,
        }
      : null;
  const quoteInput =
    checkoutInput && colorConfigValid
      ? {
          ...checkoutInput,
          colorConfig,
        }
      : null;
  const orderInput =
    checkoutInput && colorConfigValid
      ? { ...checkoutInput, colorConfig, comment: comment.trim() || null }
      : null;
  const quote = useQuery({
    ...orpc.order.quote.queryOptions({
      input: quoteInput as NonNullable<typeof quoteInput>,
    }),
    enabled: quoteInput != null,
  });

  const createOrder = useMutation({
    mutationKey: orpc.order.create.mutationOptions().mutationKey,
    mutationFn: async (input: NonNullable<typeof orderInput>) => {
      // Persist only an opaque fingerprint and ID so a reload can retry
      // the same checkout without storing the recipient's contact details.
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(input)),
      );
      const key = `checkout:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
      let checkoutId = pendingCheckoutIds.current.get(key);
      if (!checkoutId) {
        checkoutId = crypto.randomUUID();
        try {
          checkoutId = sessionStorage.getItem(key) ?? checkoutId;
          sessionStorage.setItem(key, checkoutId);
        } catch {
          // Storage can be disabled; retries still work within this page.
        }
        pendingCheckoutIds.current.set(key, checkoutId);
      }
      return {
        order: await client.order.create({ ...input, checkoutId }),
        key,
      };
    },
    onSuccess: async ({ order, key }) => {
      await queryClient.invalidateQueries({ queryKey: orpc.order.key() });
      await queryClient.invalidateQueries({ queryKey: orpc.part.key() });
      pendingCheckoutIds.current.delete(key);
      try {
        sessionStorage.removeItem(key);
      } catch {
        // An in-memory key was used if storage was disabled.
      }
      if (order.paymentUrl) {
        toast.success("Заказ создан — переходим к оплате");
        window.location.href = order.paymentUrl;
        return;
      }
      toast.success(`Заказ № ${order.number} оформлен`);
      router.push(paths.orders.byId(order.id));
    },
    onError: (error) => {
      toast.error(error.message || "Не удалось оформить заказ");
    },
  });

  const orderSubmissionDisabled =
    !orderInput || !quote.data || quote.isError || createOrder.isPending;
  const points = search.data?.points ?? [];
  const steps = [
    { label: "Деталь", done: true },
    { label: "Получатель", done: recipientValid && phoneValid },
    { label: "Доставка", done: point != null && !pointParcelProblem },
  ];
  const progress =
    (steps.filter((step) => step.done).length / steps.length) * 100;
  const material = getMaterial(materialId);
  const quantityHint = price.series
    ? `Серия · ≈ ${formatRub(price.perPiece)}/шт.`
    : price.smallPart
      ? "Входной тариф · скидка на следующие детали от 2 шт."
      : "Скидка на следующие детали от 2 шт.";

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={paths.parts.root} />}
          className="-ml-2 text-muted-foreground"
        >
          <ArrowLeft data-icon="inline-start" />К библиотеке деталей
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                Оформление заказа
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Три коротких шага — цена пересчитывается сразу.
              </p>
            </div>
            <Badge variant="secondary" className="font-mono">
              {Math.round(progress)}% готово
            </Badge>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full w-(--checkout-progress) rounded-full bg-primary transition-[width] duration-500"
              style={{ "--checkout-progress": `${progress}%` } as CSSProperties}
            />
          </div>
          <ol className="grid gap-2 sm:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.label}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors",
                  step.done
                    ? "border-primary/30 bg-primary/5 text-foreground"
                    : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px]",
                    step.done &&
                      "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {step.done ? <Check className="size-3" /> : index + 1}
                </span>
                {step.label}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
            <SectionHeading
              step="01"
              icon={<FileBox className="size-5" />}
              title="Параметры печати"
              description="Проверьте модель, материал и тираж — предварительная цена обновляется мгновенно."
            />

            <div className="mt-5 flex flex-col gap-5">
              {model.mesh ? (
                <PartModelViewer
                  mesh={model.mesh}
                  colorConfig={colorConfig}
                  label={`3D-модель детали «${part.name}»`}
                  className="aspect-16/10 border bg-muted"
                  printHeightPickActive={reliefAssistant.pickActive}
                  onPrintHeightPick={reliefAssistant.handleModelPick}
                />
              ) : model.status === "loading" ? (
                <div className="flex aspect-16/10 items-center justify-center gap-2 rounded-lg border bg-muted/45 text-sm text-muted-foreground">
                  <Spinner className="size-4" /> Загружаем 3D-модель…
                </div>
              ) : null}

              <div className="flex flex-col gap-4 rounded-xl border bg-muted/35 p-3 sm:flex-row sm:items-center">
                <div className="flex aspect-square w-full max-w-36 items-center justify-center overflow-hidden rounded-lg bg-background">
                  {part.previewUrl ? (
                    // biome-ignore lint/performance/noImgElement: presigned-ссылка S3
                    <img
                      src={part.previewUrl}
                      alt={`3D-превью детали «${part.name}»`}
                      className="size-full object-contain p-2"
                    />
                  ) : (
                    <FileBox className="size-9 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className="truncate text-base font-medium"
                      title={part.name}
                    >
                      {part.name}
                    </h3>
                    <Badge variant="outline" className="font-mono uppercase">
                      {part.format}
                    </Badge>
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    {size
                      ? `${size.map((value) => Math.round(value)).join(" × ")} мм · `
                      : ""}
                    {formatNumber(massGrams)} г / шт.
                  </p>
                  {part.lastOrder && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      В прошлый раз: {formatNumber(part.lastOrder.quantity)} шт.
                      · {getMaterial(part.lastOrder.materialId).code}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <Label>Материал</Label>
                  <span className="text-xs text-muted-foreground">
                    {material.title}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {INSTANT_MATERIALS.map((item) => {
                    const active = item.id === materialId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setMaterialId(item.id)}
                        className={cn(
                          "rounded-xl border p-3 text-left transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          active
                            ? "border-primary bg-primary/6 shadow-sm"
                            : "hover:border-foreground/20 hover:bg-muted/60",
                        )}
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="font-mono text-sm font-semibold">
                            {item.code}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {item.rate} ₽/г
                          </span>
                        </span>
                        <span className="mt-1 block text-sm text-muted-foreground">
                          {item.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <PrintColorEditor
                value={colorConfig}
                onChange={setColorConfig}
                heightMm={modelHeightMm}
                project={model.project}
                assistant={reliefAssistant}
              />

              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="checkout-quantity">Тираж</Label>
                  <span className="text-xs text-muted-foreground">
                    {quantityHint}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex h-11 items-center rounded-xl border bg-background shadow-xs">
                    <button
                      type="button"
                      aria-label="Уменьшить количество"
                      disabled={quantity <= ORDER_QUANTITY.min}
                      onClick={() => setQuantity(quantity - 1)}
                      className="flex size-11 items-center justify-center rounded-l-xl transition-colors hover:bg-muted disabled:opacity-40"
                    >
                      <Minus className="size-4" />
                    </button>
                    <input
                      id="checkout-quantity"
                      type="number"
                      inputMode="numeric"
                      aria-label="Количество, шт."
                      min={ORDER_QUANTITY.min}
                      max={ORDER_QUANTITY.max}
                      value={quantity}
                      onChange={(event) =>
                        setQuantity(
                          clampQuantity(
                            Math.round(Number(event.target.value)) || 1,
                          ),
                        )
                      }
                      className="w-14 [appearance:textfield] bg-transparent text-center font-mono text-base font-medium outline-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      aria-label="Увеличить количество"
                      disabled={quantity >= ORDER_QUANTITY.max}
                      onClick={() => setQuantity(quantity + 1)}
                      className="flex size-11 items-center justify-center rounded-r-xl transition-colors hover:bg-muted disabled:opacity-40"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[1, 10, 20, 30].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setQuantity(preset)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 font-mono text-xs transition-colors",
                          quantity === preset
                            ? "border-primary bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        {preset} шт.
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="checkout-comment">Комментарий к заказу</Label>
                  <span className="text-xs text-muted-foreground">
                    необязательно
                  </span>
                </div>
                <Textarea
                  id="checkout-comment"
                  rows={3}
                  maxLength={ORDER_COMMENT_MAX_LENGTH}
                  placeholder="Например: рельеф печатать контрастным цветом, резьбу не калибровать"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Пожелания к печати и упаковке — комментарий увидит
                  производство.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
            <SectionHeading
              step="02"
              icon={<UserRound className="size-5" />}
              title="Получатель"
              description="Ozon свяжет выдачу с аккаунтом на указанный мобильный номер."
            />

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="checkout-name">ФИО получателя</Label>
                <div className="relative">
                  <Input
                    id="checkout-name"
                    placeholder="Иванов Иван Иванович"
                    autoComplete="name"
                    value={recipientName}
                    onChange={(event) => setRecipientName(event.target.value)}
                    className="h-11 pr-9"
                  />
                  {recipientValid && (
                    <CheckCircle2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-primary" />
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="checkout-phone">Мобильный телефон</Label>
                <div className="relative">
                  <Input
                    id="checkout-phone"
                    type="tel"
                    inputMode="tel"
                    placeholder="+7 (999) 123-45-67"
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(event) =>
                      setPhoneInput(formatPhoneInput(event.target.value))
                    }
                    className="h-11 pr-9"
                  />
                  {phoneValid && (
                    <CheckCircle2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-primary" />
                  )}
                </div>
                {phoneInput.length > 3 && !phoneValid ? (
                  <p className="text-xs text-destructive">
                    Нужен мобильный телефон в формате +79XXXXXXXXX
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    На него должен быть зарегистрирован аккаунт Ozon.
                  </p>
                )}
              </div>
            </div>
            {part.checkoutDefaults && (
              <p className="mt-3 text-xs text-muted-foreground">
                {part.checkoutDefaults.deliveryPoint
                  ? "Контакты и пункт выдачи подставлены из вашего последнего заказа — их можно изменить перед оплатой."
                  : "Контакты подставлены из вашего последнего заказа. Выберите пункт выдачи."}
              </p>
            )}
          </section>

          <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
            <SectionHeading
              step="03"
              icon={<Truck className="size-5" />}
              title="Пункт выдачи Ozon"
              description="Начните вводить город, улицу или название ПВЗ — покажем ближайшие варианты из справочника."
            />

            <div className="mt-5 flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="checkout-point">Поиск пункта выдачи</Label>
                <div className="relative">
                  <MapPin className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="checkout-point"
                    placeholder="Например: Москва, Арбат"
                    value={pointQuery}
                    onChange={(event) => {
                      setPointQuery(event.target.value);
                      setPoint(null);
                    }}
                    className="h-11 pr-10 pl-9"
                  />
                  {(point || pointQuery) && (
                    <button
                      type="button"
                      aria-label="Очистить пункт выдачи"
                      onClick={() => {
                        setPoint(null);
                        setPointQuery("");
                      }}
                      className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              </div>

              {search.isFetching && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner className="size-4" /> Ищем подходящие пункты…
                </p>
              )}
              {searchEnabled && !point && search.isError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-destructive/10 px-3 py-2 text-sm"
                >
                  <span>Не удалось выполнить поиск пунктов выдачи.</span>
                  <button
                    type="button"
                    disabled={search.isFetching}
                    onClick={() => void search.refetch()}
                    className="font-medium underline underline-offset-4 disabled:opacity-50"
                  >
                    Повторить
                  </button>
                </div>
              )}
              {search.isSuccess &&
                !search.isFetching &&
                searchEnabled &&
                points.length === 0 &&
                !point && (
                  <p className="rounded-xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
                    Пункты не найдены — попробуйте указать город или улицу
                    точнее.
                  </p>
                )}
              {!point && points.length > 0 && (
                <ul className="grid max-h-80 gap-2 overflow-y-auto pr-1">
                  {points.map((candidate) => {
                    const parcelProblem = deliveryPointParcelProblem(
                      candidate,
                      parcelDimensions,
                    );
                    return (
                      <li key={candidate.id}>
                        <button
                          type="button"
                          disabled={parcelProblem != null}
                          onClick={() => {
                            setPoint(candidate);
                            setPointQuery(candidate.address);
                          }}
                          className="flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors outline-none enabled:hover:border-primary/40 enabled:hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium">
                              {candidate.name ?? "Пункт выдачи Ozon"}
                            </span>
                            <span className="mt-0.5 block text-sm text-muted-foreground">
                              {candidate.address}
                            </span>
                            <span className="mt-1 flex flex-wrap gap-1">
                              {candidate.city && (
                                <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                  {candidate.city}
                                </span>
                              )}
                              {parcelProblem && (
                                <span className="inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                                  {parcelProblem === "weight"
                                    ? "Не подходит по весу посылки"
                                    : "Не подходит по габаритам посылки"}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {point && (
                <div
                  className={cn(
                    "flex items-start gap-3 rounded-xl border px-4 py-3",
                    pointParcelProblem
                      ? "border-destructive/35 bg-destructive/8"
                      : "border-primary/35 bg-primary/6",
                  )}
                >
                  <PackageCheck
                    className={cn(
                      "mt-0.5 size-5 shrink-0",
                      pointParcelProblem ? "text-destructive" : "text-primary",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {point.name ?? "Пункт выдачи Ozon"}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {point.address}
                    </p>
                    {pointParcelProblem && (
                      <p className="mt-2 text-sm text-destructive">
                        Пункт не принимает посылки такого{" "}
                        {pointParcelProblem === "weight" ? "веса" : "размера"}.
                        Уменьшите тираж или{" "}
                        <button
                          type="button"
                          onClick={() => setPoint(null)}
                          className="font-medium underline underline-offset-4"
                        >
                          выберите другой ПВЗ
                        </button>
                        .
                      </p>
                    )}
                  </div>
                  <CheckCircle2
                    className={cn(
                      "mt-0.5 size-5 shrink-0",
                      pointParcelProblem ? "text-destructive" : "text-primary",
                    )}
                  />
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="xl:sticky xl:top-4">
          <div className="overflow-hidden rounded-2xl border bg-card shadow-lg shadow-black/5">
            <div className="border-b bg-muted/35 p-5">
              <p className="text-sm text-muted-foreground">
                {quote.data ? "Итого к оплате" : "Печать без доставки"}
              </p>
              <p className="mt-1 font-mono text-3xl font-semibold tracking-tight">
                {formatRub(quote.data?.payableRub ?? price.total)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {quote.data
                  ? "Включая доставку до выбранного ПВЗ"
                  : "Доставка появится после выбора пункта"}
              </p>
            </div>

            <div className="flex flex-col gap-3 p-5">
              <div className="flex justify-between gap-4 text-sm">
                <span className="text-muted-foreground">
                  Печать · {material.code} · {formatNumber(quantity)} шт.
                </span>
                <span className="font-mono font-medium">
                  {formatRub(price.baseTotal)}
                </span>
              </div>
              {price.optionsRub > 0 && (
                <div className="flex justify-between gap-4 text-sm">
                  <span className="text-muted-foreground">
                    Смена цвета · {colorConfig.layerChanges.length} переход(а)
                  </span>
                  <span className="font-mono font-medium">
                    {formatRub(price.optionsRub)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4 text-sm">
                <span className="text-muted-foreground">
                  Доставка
                  {quote.data?.deliveryEtaDays != null &&
                    ` · ${quote.data.deliveryEtaDays} дн.`}
                </span>
                <span className="font-mono font-medium">
                  {quoteInput == null
                    ? "—"
                    : quote.isFetching
                      ? "считаем…"
                      : quote.data
                        ? `${formatRub(quote.data.deliveryRub)}${quote.data.deliveryEstimated ? "*" : ""}`
                        : "—"}
                </span>
              </div>
              {quoteInput && quote.isFetching && (
                <p className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                  <Spinner className="size-4" /> Уточняем тариф Ozon…
                </p>
              )}
              {quote.isError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <span>{quote.error.message}</span>
                  <button
                    type="button"
                    disabled={quote.isFetching}
                    onClick={() => void quote.refetch()}
                    className="font-medium underline underline-offset-4 disabled:opacity-50"
                  >
                    Повторить
                  </button>
                </div>
              )}
              {quote.data?.deliveryEstimated && (
                <p className="text-xs text-muted-foreground">
                  * предварительный тариф доставки, точную стоимость подтвердим
                  перед отправкой
                </p>
              )}
              {quoteInput == null && (
                <div className="rounded-xl border border-dashed px-3 py-3 text-sm text-muted-foreground">
                  {colorConfigValid
                    ? "Заполните получателя и выберите ПВЗ — здесь появится точная сумма с доставкой."
                    : "Проверьте переходы цвета, чтобы рассчитать стоимость."}
                </div>
              )}
            </div>

            <div className="border-t p-5">
              <Button
                size="lg"
                className="h-12 w-full text-base"
                disabled={orderSubmissionDisabled}
                onClick={() => orderInput && createOrder.mutate(orderInput)}
              >
                {createOrder.isPending ? (
                  "Создаем заказ…"
                ) : quote.isFetching && quoteInput ? (
                  "Рассчитываем стоимость…"
                ) : quote.data ? (
                  <>
                    <CreditCard data-icon="inline-start" />
                    Оплатить · {formatRub(quote.data.payableRub)}
                  </>
                ) : (
                  "Заполните данные заказа"
                )}
              </Button>
              <div className="mt-4 grid gap-2 text-xs text-muted-foreground">
                <p className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" />
                  Цену и доставку пересчитывает сервер перед оплатой
                </p>
                <p className="flex items-center gap-2">
                  <LockKeyhole className="size-4 text-primary" />
                  Платеж проходит на защищенной странице YooKassa
                </p>
                <p className="flex items-center gap-2">
                  <Clock3 className="size-4 text-primary" />
                  Повторный клик не создаст дубликат заказа
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {quote.data && (
        <>
          <div className="h-20 xl:hidden" aria-hidden />
          <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/92 p-3 shadow-[0_-12px_32px_rgb(0_0_0/0.12)] backdrop-blur xl:hidden">
            <div className="mx-auto flex max-w-3xl items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">
                  Итого с доставкой
                </p>
                <p className="truncate font-mono text-lg font-semibold">
                  {formatRub(quote.data.payableRub)}
                </p>
              </div>
              <Button
                size="lg"
                className="h-11 min-w-36"
                disabled={orderSubmissionDisabled}
                onClick={() => orderInput && createOrder.mutate(orderInput)}
              >
                {createOrder.isPending ? "Создаем…" : "Оплатить"}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
