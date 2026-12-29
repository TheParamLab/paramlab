import Image from "next/image";
import { CalculatorTrigger } from "~/components/landing/calculator-context";
import { MATERIALS, type MaterialId } from "~/components/landing/data";

const samples: Record<MaterialId, string> = {
  pla: "plant-tag",
  petg: "organizer",
  abs: "adapter",
  tpu: "spacer-ring",
  pa12: "gear",
  pc: "junction-box",
  petgcf: "bracket",
  pagf: "pipe-clamp",
  pa6cf: "belt-pulley",
  ppscf: "flange-nozzle",
};

export function Materials() {
  return (
    <section id="materials" className="scroll-mt-16 bg-lab-surface">
      <div className="mx-auto max-w-360 px-5 py-16 sm:px-8 lg:px-12 lg:py-28">
        <h2 className="section-title">Материалы для печати</h2>
        <p className="mt-4 text-lab-muted">
          Сравните прочность и рабочую температуру. Цвет на визуализации показан
          для примера.
        </p>
        <p className="mt-3 max-w-2xl text-sm text-lab-muted">
          Вся линейка QIDI Plus5 доступна в мгновенном расчете: PLA, PETG,
          ABS/ASA, TPU 95A, PA, PC и CF/GF-композиты вплоть до PPS-CF.
        </p>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {MATERIALS.map((material) => (
            <article key={material.id} className="flex flex-col">
              <div className="relative aspect-2/1 overflow-hidden rounded-2xl bg-lab-inset dark:bg-lab-elevated">
                <Image
                  alt=""
                  unoptimized
                  src={`/precision/${samples[material.id]}0.webp`}
                  fill
                  className="scale-150 object-cover"
                />
              </div>
              <h3 className="mt-5 text-2xl font-semibold tracking-tight">
                {material.code}
              </h3>
              <p className="mt-2 mb-6 text-sm text-lab-muted">
                {material.description}
              </p>
              <p className="mt-auto border-t py-4 font-mono text-sm">
                {material.rate} ₽/г · {material.strengthMpa} МПа ·{" "}
                {material.temp}
              </p>
              <CalculatorTrigger
                materialCode={material.code}
                className="self-start text-sm font-medium text-brand-soft hover:underline"
              >
                Применить {material.code} →
              </CalculatorTrigger>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
