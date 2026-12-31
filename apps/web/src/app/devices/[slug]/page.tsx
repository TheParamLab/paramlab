import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuardAI } from "~/app/devices/guard-ai";
import { devices } from "../catalog";
import { FunnelDemo } from "../funnel-demo";
import { FunnelJournal } from "../funnel-journal";
import { FunnelViewer } from "../funnel-viewer";
import { GuardDemo } from "../guard-demo";
import { GuardSensors } from "../guard-sensors";
import { Notify } from "../notify";
import { photos } from "../photos";
import { RoyDemo } from "../roy-demo";
import { deviceStructuredData } from "../structured-data";

type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return devices.map(({ slug }) => ({ slug }));
}
async function resolveDevice({ params }: Props) {
  const { slug } = await params;
  return devices.find((device) => device.slug === slug) ?? notFound();
}
export async function generateMetadata(props: Props) {
  const device = await resolveDevice(props);
  const title = device.name.startsWith("ParamLab ")
    ? device.name
    : `${device.name} · ParamLab`;
  const url = `/devices/${device.slug}`;
  return {
    title,
    description: device.description,
    alternates: {
      canonical: url,
      types: {
        "text/markdown": [
          {
            url: `${url}/index.md`,
            title: `Markdown-версия страницы ${device.name}`,
          },
        ],
      },
    },
    openGraph: {
      title,
      url,
      description: device.description,
      images: [photos[device.slug].cover.src],
    },
  };
}
export default async function DevicePage(props: Props) {
  const device = await resolveDevice(props);
  const images = photos[device.slug];
  const jsonLd = JSON.stringify(
    deviceStructuredData(device, [images.cover.src, images.detail.src]),
  ).replace(/</g, "\\u003c");
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: статический JSON-LD из данных каталога, `<` экранирован
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <Link
        className="mb-7 inline-flex items-center gap-2 text-sm text-lab-muted hover:text-lab-text"
        href="/devices"
      >
        <ArrowLeft className="size-4" />
        Все устройства
      </Link>
      <article>
        <div className="grid items-center gap-7 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
          <figure>
            <Image
              src={images.cover}
              alt={device.imageAlt}
              sizes="(min-width:1024px) 670px,100vw"
              className="w-full rounded-3xl"
              preload
            />
            <figcaption className="mt-3 text-sm text-lab-muted">
              Визуализация устройства. Внешний вид и функции могут измениться.{" "}
              {device.slug === "smart-funnel" && (
                <div className="mt-3 flex flex-wrap gap-4 font-semibold text-lab-cyan">
                  <a href="#model">▶ Заливка и разборка в 3D</a>
                  <a
                    className="flex w-fit items-center gap-2 font-semibold text-lab-cyan hover:underline"
                    href="#pour"
                  >
                    Тренажёр заливки
                  </a>
                  <a href="#fit">Подбор адаптера</a>
                  <a href="#journal">Дневник</a>
                </div>
              )}
            </figcaption>
          </figure>
          <div>
            <p className="font-mono text-xs tracking-widest text-lab-cyan uppercase">
              {device.category} ·{" "}
              {device.purchaseUrl ? "В продаже" : "В разработке"}
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
              {device.name}
            </h1>
            <p className="my-5 text-lg leading-relaxed text-lab-muted">
              {device.description}
            </p>
            {device.slug === "guard" && (
              <div className="flex flex-wrap gap-x-5">
                <a
                  className="mb-5 inline-flex font-medium text-lab-cyan underline underline-offset-4"
                  href="#sensor-hub"
                >
                  Подключить датчики ↓
                </a>
                <a
                  href="#guard-ai"
                  className="mb-5 inline-flex font-medium text-lab-cyan underline underline-offset-4"
                >
                  Попробовать разбор поездки в Guard AI ↓
                </a>
              </div>
            )}
            <div
              id="availability"
              className="scroll-mt-6 border-t border-lab-border pt-5"
            >
              {device.purchaseUrl ? (
                <a
                  className="inline-block rounded-xl bg-brand-action px-6 py-3 font-semibold text-brand-action-foreground transition-colors hover:bg-brand-action-hover"
                  href={device.purchaseUrl}
                >
                  Купить
                </a>
              ) : (
                <Notify key={device.slug} slug={device.slug} />
              )}
            </div>
          </div>
        </div>
        {device.slug === "smart-funnel" && (
          <>
            <FunnelViewer />
            <FunnelDemo />
          </>
        )}
        {device.slug === "guard" && (
          <>
            <GuardDemo />
            <GuardSensors />
            <GuardAI />
          </>
        )}
        {device.slug === "roy" && <RoyDemo />}
        <section className="mt-14 grid items-center gap-8 border-t border-lab-border pt-12 lg:grid-cols-[1fr_1.35fr] lg:gap-14">
          <Image
            className="w-full rounded-3xl lg:order-last"
            src={images.detail}
            alt={device.detailAlt}
            sizes="(min-width:1024px) 670px,100vw"
          />
          <div>
            <h2 className="mb-7 text-3xl font-semibold tracking-tight">
              {device.lead}
            </h2>
            {device.features.map((item) => (
              <div key={item.title} className="mt-5">
                <h3 className="text-lg font-semibold">{item.title}</h3>
                <p className="mt-1 leading-relaxed text-lab-muted">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>
        {device.slug === "smart-funnel" && <FunnelJournal />}
      </article>
    </>
  );
}
