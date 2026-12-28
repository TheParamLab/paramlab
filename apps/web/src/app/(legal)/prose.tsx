import type { ReactNode } from "react";

/** Общая типографика юридических документов в Dark Engineering Theme. */

export function LegalTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">
      {children}
    </h1>
  );
}

export function LegalUpdated({ children }: { children: ReactNode }) {
  return <p className="mt-2 font-mono text-xs text-lab-muted">{children}</p>;
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-semibold tracking-tight text-lab-text">
        {title}
      </h2>
      <div className="space-y-3 text-sm leading-relaxed text-lab-muted">
        {children}
      </div>
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-lab-cyan">
      {items.map((item, index) => (
        // Элементы статичны внутри одного документа.
        // biome-ignore lint/suspicious/noArrayIndexKey: статический юридический текст без переупорядочивания
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
