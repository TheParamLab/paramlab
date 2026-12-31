import type { Metadata } from "next";
import Link from "next/link";
import { BentoAdvantages } from "~/components/landing/bento-advantages";
import { CalculatorProvider } from "~/components/landing/calculator-context";
import { NAV_LINKS } from "~/components/landing/data";
import { Faq } from "~/components/landing/faq";
import { Hero } from "~/components/landing/hero";
import { LandingHeader, Logo } from "~/components/landing/landing-header";
import { Materials } from "~/components/landing/materials";
import { ProductionCycle } from "~/components/landing/production-cycle";
import { structuredData } from "~/components/landing/structured-data";
import { TemplateShowcase } from "~/components/landing/template-showcase";
import { UploadHero } from "~/components/landing/upload-hero";
import { LEGAL_ENTITY, LEGAL_LINKS } from "~/lib/legal";
import { Showcase } from "./devices/showcase";

// `<` экранируем, чтобы текст данных не мог закрыть тег <script>.
const jsonLd = JSON.stringify(structuredData).replace(/</g, "\\u003c");

// canonical только у лендинга: /cabinet и /auth не должны ссылаться на `/`.
export const metadata: Metadata = {
  alternates: {
    canonical: "/",
    types: {
      "text/markdown": [
        {
          url: "/index.md",
          title: "Markdown-версия главной страницы ParamLab",
        },
      ],
    },
  },
};

export default function HomePage() {
  return (
    <CalculatorProvider>
      <div className="min-h-screen bg-lab-bg text-lab-text selection:bg-brand-action selection:text-brand-action-foreground">
        <script
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: статический JSON-LD из наших же данных, `<` экранирован
          dangerouslySetInnerHTML={{ __html: jsonLd }}
        />
        <LandingHeader />
        <main
          id="main-content"
          tabIndex={-1}
          className="scroll-mt-20 motion-reduce:precision"
        >
          <UploadHero />
          <TemplateShowcase />
          <Hero />
          <Materials />
          <Showcase home />
          <ProductionCycle />
          <BentoAdvantages />
          <Faq />
          <section className="bg-[#16181d] px-5 py-20 text-center text-white lg:py-32">
            <h2 className="section-title">Что напечатаем?</h2>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <a
                href="#top"
                className="rounded-lg bg-brand-action px-6 py-4 font-semibold text-brand-action-foreground hover:bg-brand-action-hover"
              >
                Рассчитать по STL
              </a>
              <a
                href="#templates"
                className="rounded-lg border border-white/40 px-6 py-4 font-medium hover:bg-white/10"
              >
                Выбрать изделие
              </a>
            </div>
          </section>
        </main>
        <footer className="mx-auto flex max-w-360 flex-col gap-6 px-5 py-12 sm:px-8 md:flex-row md:flex-wrap md:items-center md:justify-between lg:px-12">
          <div className="flex flex-col gap-2">
            <Logo />
            <p className="text-sm text-lab-muted">
              Печать готовых 3D-моделей и изделий ParamLab · Точность до{" "}
              <span className="font-mono text-lab-cyan">0.1 мм</span>.
            </p>
          </div>
          <nav
            aria-label="Разделы страницы в подвале"
            className="flex flex-wrap gap-x-6 gap-y-2"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm text-lab-muted transition-colors duration-240 hover:text-lab-text"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex w-full flex-col gap-2 border-t border-lab-border pt-6">
            <p className="text-xs leading-relaxed text-lab-muted">
              {LEGAL_ENTITY.line}
            </p>
            <nav
              aria-label="Юридические документы в подвале"
              className="flex flex-wrap gap-x-6 gap-y-2"
            >
              <Link
                href={LEGAL_LINKS.oferta}
                className="text-xs text-lab-muted transition-colors duration-240 hover:text-lab-text"
              >
                Публичная оферта
              </Link>
              <Link
                href={LEGAL_LINKS.privacy}
                className="text-xs text-lab-muted transition-colors duration-240 hover:text-lab-text"
              >
                Политика конфиденциальности
              </Link>
            </nav>
          </div>
        </footer>
      </div>
    </CalculatorProvider>
  );
}
