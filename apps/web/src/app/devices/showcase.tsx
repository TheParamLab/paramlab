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
      <div className="grid gap-6">
        {devices.slice(0, home ? 1 : devices.length).map((device) => (
          <Link
            href={`/devices/${device.slug}`}
            key={device.slug}
            className="group grid overflow-hidden rounded-3xl border border-white/10 bg-[#101316] text-white md:grid-cols-[1.25fr_1fr]"
          >
            <Image
              src={photos[device.slug].cover}
              alt={device.imageAlt}
              sizes="(min-width:768px) 660px,100vw"
              className="w-full self-center"
              loading={home ? "lazy" : "eager"}
            />
            <div className="flex flex-col items-start justify-center p-6 md:pl-5 lg:p-12">
              <span className="flex items-center gap-2 font-mono text-xs tracking-wider uppercase text-amber-300">
                <span className="size-2 rounded-full bg-amber-400" />
                {device.purchaseUrl ? "В продаже" : "В разработке"} ·{" "}
                {device.category}
              </span>
              <h2 className="mt-6 text-4xl font-semibold tracking-tight lg:text-5xl">
                {device.name}
              </h2>
              <p className="mt-4 max-w-sm text-xl text-zinc-300">
                {device.lead}
              </p>
              <span className="mt-8 inline-flex items-center gap-3 rounded-xl bg-brand px-5 py-3 font-semibold text-brand-foreground">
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
