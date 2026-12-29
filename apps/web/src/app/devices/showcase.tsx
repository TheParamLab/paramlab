import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { devices } from "./catalog";
import { photos } from "./photos";

export function Showcase({ home = false }: { home?: boolean }) {
  return (
    <section
      className={home ? "mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8" : ""}
    >
      {home && (
        <Link
          className="mb-6 inline-flex items-center gap-3 text-3xl font-semibold tracking-tight hover:text-lab-cyan"
          href="/devices"
        >
          Готовые устройства <ArrowUpRight />
        </Link>
      )}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {devices.map((device) => (
          <Link
            href={`/devices/${device.slug}`}
            key={device.slug}
            className="group flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#101316] text-white"
          >
            <Image
              src={photos[device.slug].cover}
              alt={device.imageAlt}
              sizes="(min-width:1280px) 390px,(min-width:768px) 48vw,100vw"
              className="aspect-[3/2] w-full object-cover transition duration-500 group-hover:brightness-110"
              loading={home ? "lazy" : "eager"}
            />
            <div className="flex flex-1 flex-col items-start p-6 lg:p-7">
              <span className="flex flex-wrap items-center gap-2 font-mono text-xs tracking-wider uppercase text-amber-300">
                <span className="size-2 rounded-full bg-amber-400" />
                {device.purchaseUrl ? "В продаже" : "В разработке"} ·{" "}
                {device.category}
              </span>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight lg:text-4xl">
                {device.name}
              </h2>
              <p className="mt-3 mb-7 text-lg text-zinc-300">{device.lead}</p>
              <span className="mt-auto inline-flex items-center gap-3 rounded-xl bg-brand-action px-5 py-3 font-semibold text-brand-action-foreground transition-colors group-hover:bg-brand-action-hover">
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
