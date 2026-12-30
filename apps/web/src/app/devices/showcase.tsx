import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { devices } from "./catalog";
import { photos } from "./photos";

export function Showcase({ home = false }: { home?: boolean }) {
  return (
    <section
      id={home ? "devices" : undefined}
      className={
        home ? "mx-auto max-w-360 px-5 py-16 sm:px-8 lg:px-12 lg:py-28" : ""
      }
    >
      {home && (
        <Link
          className="section-title mb-8 inline-flex items-center gap-3 hover:text-lab-cyan"
          href="/devices"
        >
          Устройства ParamLab <ArrowUpRight />
        </Link>
      )}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {devices.map((device) => (
          <Link
            href={`/devices/${device.slug}`}
            key={device.slug}
            className="group flex flex-col overflow-hidden rounded-2xl border border-lab-border bg-lab-surface text-lab-text"
          >
            <div className="relative aspect-3/2">
              <Image
                src={photos[device.slug].cover}
                alt={device.imageAlt}
                fill
                sizes="(min-width:1280px) 430px,(min-width:768px) 48vw,100vw"
                className="object-cover"
                loading={home ? "lazy" : "eager"}
              />
              <Image
                src={photos[device.slug].detail}
                alt=""
                fill
                sizes="(min-width:1280px) 430px,(min-width:768px) 48vw,100vw"
                className="object-cover opacity-0 motion-safe:transition-opacity motion-safe:duration-500 group-hover:opacity-100 group-focus-visible:opacity-100"
              />
            </div>
            <div className="flex flex-1 flex-col items-start p-6 lg:p-7">
              <span className="flex flex-wrap items-center gap-2 font-mono text-xs tracking-wider uppercase text-brand-soft">
                <span className="size-2 rounded-full bg-brand" />
                {device.purchaseUrl ? "В продаже" : "В разработке"} ·{" "}
                {device.category}
              </span>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight lg:text-4xl">
                {device.name}
              </h2>
              <p className="mt-3 mb-7 text-lg text-lab-muted">{device.lead}</p>
              <span className="mt-auto inline-flex items-center gap-3 font-semibold transition-colors group-hover:text-brand-soft">
                Об устройстве{" "}
                <ArrowUpRight className="size-5 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
