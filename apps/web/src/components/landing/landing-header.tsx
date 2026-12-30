"use client";

import {
  cn,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  ThemeToggle,
} from "@paramlab/ui";
import { ArrowUpRight, Menu, Printer, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCalculator } from "~/components/landing/calculator-context";
import { NAV_LINKS } from "~/components/landing/data";
import { APP_LINKS } from "~/components/landing/links";

type NavHref = (typeof NAV_LINKS)[number]["href"];

const COMPACT_NAV_LABELS: Record<NavHref, string> = {
  "#templates": "Изделия",
  "#calculator": "Конфигуратор",
  "#materials": "Материалы",
  "/devices": "Устройства",
  "#workflow": "Процесс",
  "#advantages": "Качество",
  "#faq": "FAQ",
};

const NAV_DESCRIPTIONS: Record<NavHref, string> = {
  "#templates": "Проверенные модели с готовыми пресетами",
  "#calculator": "Размеры, материал и цена без регистрации",
  "#materials": "PLA, PETG, инженерные пластики и композиты",
  "/devices": "Устройства, которые мы проектируем и выпускаем",
  "#workflow": "Путь детали от файла до отправки",
  "#advantages": "Контроль геометрии и повторяемость печати",
  "#faq": "Сроки, оплата, доставка и ограничения",
};

const SECTION_IDS = NAV_LINKS.flatMap((link) =>
  link.href.startsWith("#") ? [link.href.slice(1)] : [],
);
const NAV_SECTION_IDS = new Set(SECTION_IDS);
const TRACKED_SECTION_IDS = [...SECTION_IDS, "devices"];

const HEADER_BREAKPOINT = "(min-width: 1280px)";

export function Logo({
  href = "#top",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <a
      href={href}
      className="group flex w-fit items-center gap-2.5 rounded-lg text-lab-text outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-lab-bg"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-lab-border bg-lab-surface shadow-sm transition-colors duration-240 group-hover:border-lab-cyan/45">
        <svg
          viewBox="0 0 32 32"
          aria-hidden="true"
          className="size-7 shrink-0"
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
        >
          {/* Изометрический CAD-куб */}
          <path
            d="M16 3 27 9.5v13L16 29 5 22.5v-13L16 3Z"
            stroke="var(--lab-text)"
          />
          <path d="M5 9.5 16 16l11-6.5M16 16v13" stroke="var(--lab-cyan)" />
          {/* Губки штангенциркуля — размер грани */}
          <path
            d="M8.5 15.5v5.2l4.5 2.6v-5.2"
            stroke="var(--brand)"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="flex min-w-0 flex-col justify-center">
        <span className="text-lg leading-none font-bold tracking-tight">
          PARAMLAB
        </span>
        {compact ? (
          <span className="mt-1 hidden font-mono text-[9px] leading-none tracking-[0.18em] text-lab-muted uppercase md:block">
            CAD · 0.1 MM
          </span>
        ) : null}
      </span>
      {!compact && (
        <span className="hidden rounded-sm border border-lab-border bg-lab-surface px-1.5 py-0.5 font-mono text-[10px] leading-none tracking-wider whitespace-nowrap text-lab-cyan uppercase sm:inline-block">
          CAD · 0.1 MM
        </span>
      )}
    </a>
  );
}

export function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState<string | null>(null);
  const [indicator, setIndicator] = useState({
    left: 0,
    width: 0,
    visible: false,
  });
  const progressRef = useRef<HTMLSpanElement>(null);
  const desktopNavRef = useRef<HTMLDivElement>(null);
  const desktopLinkRefs = useRef(new Map<string, HTMLAnchorElement>());
  const firstMobileLinkRef = useRef<HTMLAnchorElement>(null);
  const { setOrderModalOpen } = useCalculator();

  useEffect(() => {
    const sections = TRACKED_SECTION_IDS.map((id) =>
      document.getElementById(id),
    )
      .filter((section): section is HTMLElement => section !== null)
      .sort(
        (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
      );
    const navSections = sections.filter((section) =>
      NAV_SECTION_IDS.has(section.id),
    );
    let frame: number | null = null;

    function updateScrollState() {
      frame = null;
      const scrollY = window.scrollY;
      const documentHeight = document.documentElement.scrollHeight;
      const maxScroll = documentHeight - window.innerHeight;
      const progress = maxScroll > 0 ? Math.min(1, scrollY / maxScroll) : 0;

      setScrolled(scrollY > 10);
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${progress})`;
      }

      const activationLine = scrollY + 128;
      let currentSectionId: string | null = null;
      for (const section of sections) {
        const top = section.getBoundingClientRect().top + scrollY;
        if (top <= activationLine) currentSectionId = section.id;
      }

      const lastSection = navSections[navSections.length - 1];
      if (lastSection && scrollY + window.innerHeight >= documentHeight - 4) {
        currentSectionId = lastSection.id;
      }
      setActiveHash(
        currentSectionId && NAV_SECTION_IDS.has(currentSectionId)
          ? `#${currentSectionId}`
          : null,
      );
    }

    function scheduleUpdate() {
      if (frame === null)
        frame = window.requestAnimationFrame(updateScrollState);
    }

    updateScrollState();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia(HEADER_BREAKPOINT);
    function closeOnDesktop() {
      if (media.matches) setMenuOpen(false);
    }

    closeOnDesktop();
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const frame = window.requestAnimationFrame(() => {
      firstMobileLinkRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [menuOpen]);

  useEffect(() => {
    let cancelled = false;

    function updateIndicator() {
      if (cancelled) return;
      const nav = desktopNavRef.current;
      const link = activeHash
        ? desktopLinkRefs.current.get(activeHash)
        : undefined;
      if (!nav || !link) {
        setIndicator((current) => ({ ...current, visible: false }));
        return;
      }

      const navRect = nav.getBoundingClientRect();
      const linkRect = link.getBoundingClientRect();
      if (navRect.width === 0 || linkRect.width === 0) {
        setIndicator((current) => ({ ...current, visible: false }));
        return;
      }

      setIndicator({
        left: linkRect.left - navRect.left,
        width: linkRect.width,
        visible: true,
      });
    }

    updateIndicator();
    const nav = desktopNavRef.current;
    const resizeObserver = nav ? new ResizeObserver(updateIndicator) : null;
    if (nav && resizeObserver) resizeObserver.observe(nav);
    window.addEventListener("resize", updateIndicator);
    void document.fonts.ready.then(updateIndicator);

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateIndicator);
    };
  }, [activeHash]);

  function scrollToSection(href: string) {
    setMenuOpen(false);
    window.setTimeout(() => {
      const target = document.querySelector(href);
      if (!(target instanceof HTMLElement)) return;
      target.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
      window.history.pushState(null, "", href);
    }, 120);
  }

  function openOrderFromMenu() {
    setMenuOpen(false);
    window.setTimeout(() => setOrderModalOpen(true), 120);
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b text-lab-text backdrop-blur-xl backdrop-saturate-150 transition-[background-color,border-color,box-shadow] duration-300 motion-reduce:precision",
        scrolled
          ? "border-lab-border bg-lab-bg/90 shadow-[0_18px_45px_-36px_rgb(0_0_0/0.7)]"
          : "border-transparent bg-lab-bg/72",
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-3 focus-visible:left-3 focus-visible:z-50 focus-visible:rounded-lg focus-visible:border focus-visible:border-lab-cyan focus-visible:bg-lab-surface focus-visible:px-4 focus-visible:py-2.5 focus-visible:text-sm focus-visible:font-semibold focus-visible:text-lab-text focus-visible:shadow-xl"
      >
        Перейти к содержимому
      </a>

      <div className="pointer-events-none absolute inset-0 bg-blueprint-fine opacity-[0.035]" />

      <div className="relative z-10 mx-auto flex h-16 max-w-360 items-center justify-between gap-3 px-4 sm:px-6 lg:px-10 xl:px-12">
        <Logo compact />

        <nav
          aria-label="Разделы страницы"
          className="hidden min-w-0 flex-1 justify-center px-3 xl:flex"
        >
          <div
            ref={desktopNavRef}
            className="relative flex items-center gap-0.5 rounded-full border border-lab-border/80 bg-lab-surface/78 p-1 shadow-sm"
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-1 left-0 rounded-full border border-lab-cyan/35 bg-lab-cyan/12 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)] transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: indicator.width,
                transform: `translateX(${indicator.left}px)`,
                opacity: indicator.visible ? 1 : 0,
              }}
            />
            {NAV_LINKS.map((link) => {
              const active = activeHash === link.href;
              const className = cn(
                "relative z-10 flex h-8 items-center rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-240 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                active ? "text-lab-text" : "text-lab-muted hover:text-lab-text",
              );
              const label = (
                <>
                  <span className="min-[1500px]:hidden">
                    {COMPACT_NAV_LABELS[link.href]}
                  </span>
                  <span className="hidden min-[1500px]:inline">
                    {link.label}
                  </span>
                </>
              );
              const setLinkRef = (element: HTMLAnchorElement | null) => {
                if (element) {
                  desktopLinkRefs.current.set(link.href, element);
                } else {
                  desktopLinkRefs.current.delete(link.href);
                }
              };

              return link.href === "/devices" ? (
                <Link
                  key={link.href}
                  ref={setLinkRef}
                  href="/devices"
                  aria-label={link.label}
                  title={link.label}
                  className={className}
                >
                  {label}
                </Link>
              ) : (
                <a
                  key={link.href}
                  ref={setLinkRef}
                  href={link.href}
                  aria-label={link.label}
                  aria-current={active ? "location" : undefined}
                  title={link.label}
                  className={className}
                >
                  {label}
                </a>
              );
            })}
          </div>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <Link
            href={APP_LINKS.cabinet}
            aria-label="Личный кабинет"
            title="Личный кабинет"
            className="hidden h-9 shrink-0 items-center gap-2 rounded-lg border border-lab-border bg-lab-surface px-3 text-sm font-medium text-lab-text transition-colors duration-240 hover:border-lab-cyan/45 hover:text-lab-cyan sm:inline-flex"
          >
            <User className="size-4 text-lab-cyan" aria-hidden="true" />
            <span className="hidden lg:inline xl:hidden min-[1500px]:inline">
              Личный кабинет
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setOrderModalOpen(true)}
            className="cta-primary group hidden h-9 items-center justify-center gap-2 rounded-lg bg-brand-action px-3.5 text-sm font-semibold whitespace-nowrap text-brand-action-foreground transition duration-240 hover:bg-brand-action-hover outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan active:scale-[0.98] sm:inline-flex"
          >
            <Printer
              className="size-4 transition-transform duration-240 group-hover:rotate-[-4deg]"
              aria-hidden="true"
            />
            <span className="min-[1500px]:hidden">Заказать</span>
            <span className="hidden min-[1500px]:inline">Заказать печать</span>
          </button>

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              render={
                <button
                  type="button"
                  aria-label="Открыть меню"
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-lab-border bg-lab-surface text-lab-text transition-colors duration-240 hover:border-lab-cyan/45 hover:text-lab-cyan xl:hidden"
                />
              }
            >
              <Menu className="size-4.5" aria-hidden="true" />
              <span className="sr-only">Открыть меню</span>
            </SheetTrigger>
            <SheetContent
              side="right"
              initialFocus={firstMobileLinkRef}
              className="w-full gap-0 border-lab-border bg-lab-bg p-0 text-lab-text motion-reduce:precision sm:max-w-md"
            >
              <SheetHeader className="border-b border-lab-border bg-lab-surface/72 px-5 py-5 pr-16">
                <span className="font-mono text-[11px] font-medium tracking-[0.2em] text-lab-cyan uppercase">
                  ParamLab / меню
                </span>
                <SheetTitle className="mt-2 text-2xl tracking-tight">
                  Разделы лендинга
                </SheetTitle>
                <SheetDescription className="mt-1 leading-relaxed text-lab-muted">
                  Быстрый переход по странице, материалам и заказу печати.
                </SheetDescription>
              </SheetHeader>

              <nav
                aria-label="Разделы страницы в мобильном меню"
                className="lab-scrollbar flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-3"
              >
                {NAV_LINKS.map((link, index) => {
                  const active = activeHash === link.href;
                  const number = String(index + 1).padStart(2, "0");
                  const className = cn(
                    "group flex items-start gap-3 rounded-xl border px-3 py-3.5 transition-colors duration-240 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                    active
                      ? "border-lab-cyan/40 bg-lab-cyan/10"
                      : "border-transparent hover:border-lab-border hover:bg-lab-surface",
                  );
                  const content = (
                    <>
                      <span className="w-7 shrink-0 pt-1 font-mono text-[11px] font-medium text-lab-cyan tabular-nums">
                        {number}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold tracking-tight text-lab-text">
                          {link.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-lab-muted">
                          {NAV_DESCRIPTIONS[link.href]}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="mt-1 size-4 shrink-0 text-lab-muted transition-all duration-240 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-lab-cyan"
                        aria-hidden="true"
                      />
                    </>
                  );

                  return link.href === "/devices" ? (
                    <Link
                      key={link.href}
                      href="/devices"
                      onClick={() => setMenuOpen(false)}
                      className={className}
                    >
                      {content}
                    </Link>
                  ) : (
                    <a
                      key={link.href}
                      ref={index === 0 ? firstMobileLinkRef : undefined}
                      href={link.href}
                      aria-current={active ? "location" : undefined}
                      onClick={(event) => {
                        event.preventDefault();
                        scrollToSection(link.href);
                      }}
                      className={className}
                    >
                      {content}
                    </a>
                  );
                })}
              </nav>

              <div className="mt-auto border-t border-lab-border bg-lab-surface/72 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <div className="mb-3 flex items-center justify-between rounded-lg border border-lab-border bg-lab-bg px-3 py-2 font-mono text-[11px] tracking-wider uppercase">
                  <span className="text-lab-muted">Точность печати</span>
                  <span className="font-semibold text-lab-cyan">± 0.1 мм</span>
                </div>
                <div className="grid gap-2">
                  <button
                    type="button"
                    onClick={openOrderFromMenu}
                    className="cta-primary inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-action text-sm font-semibold text-brand-action-foreground transition duration-240 hover:bg-brand-action-hover active:scale-[0.99]"
                  >
                    <Printer className="size-4" aria-hidden="true" />
                    Заказать печать
                  </button>
                  <Link
                    href={APP_LINKS.cabinet}
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-lab-border bg-lab-bg text-sm font-medium text-lab-text transition-colors duration-240 hover:border-lab-cyan/45 hover:text-lab-cyan"
                  >
                    <User className="size-4 text-lab-cyan" aria-hidden="true" />
                    Личный кабинет
                  </Link>
                </div>
                <p className="mt-3 text-center text-xs leading-relaxed text-lab-muted">
                  STL можно рассчитать на главной без регистрации.
                </p>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-lab-border/45"
      >
        <span
          ref={progressRef}
          className="block h-full origin-left scale-x-0 bg-[linear-gradient(90deg,var(--brand),var(--lab-cyan))] will-change-transform"
        />
      </div>
    </header>
  );
}
