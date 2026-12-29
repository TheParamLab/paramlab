import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@paramlab/ui";
import { FAQ } from "~/components/landing/data";

export function Faq() {
  return (
    <section
      id="faq"
      className="scroll-mt-16 border-b border-lab-border bg-lab-bg py-16 text-lab-text lg:py-28"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <p className="font-mono text-xs tracking-widest text-lab-cyan uppercase">
          Помощь
        </p>
        <h2 className="mt-3 section-title">Частые вопросы</h2>
        <div className="mt-10">
          <Accordion className="max-w-4xl border-t border-lab-border">
            {FAQ.map((item) => (
              <AccordionItem
                key={item.question}
                value={item.question}
                className="border-lab-border last:border-b-0"
              >
                <AccordionTrigger className="gap-4 py-5 text-left text-base font-semibold text-lab-text hover:text-lab-cyan">
                  {item.question}
                </AccordionTrigger>
                <AccordionContent className="pb-5 text-sm leading-relaxed text-pretty text-lab-muted">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
