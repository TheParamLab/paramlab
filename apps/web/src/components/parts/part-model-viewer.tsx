"use client";

import { Button, cn } from "@paramlab/ui";
import type { PrintColorConfig } from "@paramlab/validators";
import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { meshBaseColors, printColorShaderConfig } from "~/lib/model-colors";
import type { ModelMesh } from "~/lib/model-mesh";
import type { ModelViewerHandle } from "./model-viewer-scene";

export function PartModelViewer({
  mesh,
  reveal = false,
  colorConfig = null,
  className,
  label = "Интерактивная 3D-модель",
  printHeightPickActive = false,
  onPrintHeightPick,
}: {
  mesh: ModelMesh;
  reveal?: boolean;
  colorConfig?: PrintColorConfig | null;
  className?: string;
  label?: string;
  printHeightPickActive?: boolean;
  onPrintHeightPick?: (heightMm: number, faceIndex?: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<ModelViewerHandle | null>(null);
  const colorConfigRef = useRef(colorConfig);
  const printHeightPickActiveRef = useRef(printHeightPickActive);
  const onPrintHeightPickRef = useRef(onPrintHeightPick);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    colorConfigRef.current = colorConfig;
    viewer.current?.setPrintColors(printColorShaderConfig(colorConfig));
  }, [colorConfig]);

  useEffect(() => {
    printHeightPickActiveRef.current = printHeightPickActive;
    onPrintHeightPickRef.current = onPrintHeightPick;
    viewer.current?.setPrintHeightPicker(
      printHeightPickActive ? (onPrintHeightPick ?? null) : null,
    );
  }, [printHeightPickActive, onPrintHeightPick]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const controller = new AbortController();
    setStatus("loading");
    import("./model-viewer-scene")
      .then(({ createModelViewer }) =>
        createModelViewer(
          element,
          mesh,
          meshBaseColors(mesh),
          printColorShaderConfig(colorConfigRef.current),
          controller.signal,
          reveal,
        ),
      )
      .then((handle) => {
        if (controller.signal.aborted) return;
        handle.setPrintHeightPicker(
          printHeightPickActiveRef.current
            ? (onPrintHeightPickRef.current ?? null)
            : null,
        );
        viewer.current = handle;
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => {
      controller.abort();
      viewer.current = null;
    };
  }, [mesh, reveal]);

  return (
    <div
      className={cn(
        "relative aspect-4/3 overflow-hidden rounded-lg bg-[radial-gradient(ellipse_at_center,var(--color-muted),var(--color-background)_78%)]",
        className,
      )}
    >
      <canvas
        ref={canvas}
        aria-label={`${label}. Вращайте мышью или пальцем, масштабируйте колесиком или двумя пальцами.`}
        className={cn(
          "absolute inset-0 size-full touch-none",
          printHeightPickActive
            ? "cursor-crosshair"
            : "cursor-grab active:cursor-grabbing",
        )}
      />
      {status === "ready" && (
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Исходный ракурс"
          onClick={() => viewer.current?.reset()}
          className="absolute right-2 bottom-2 bg-background/80 backdrop-blur"
        >
          <RotateCcw />
        </Button>
      )}
      {printHeightPickActive && status === "ready" && (
        <div className="pointer-events-none absolute inset-x-3 top-3 rounded-lg border bg-background/88 px-3 py-2 text-center text-xs text-muted-foreground shadow-sm backdrop-blur">
          Кликните по рельефу на модели — границу цвета определим автоматически
        </div>
      )}
      {status !== "ready" && (
        <div
          role={status === "error" ? "alert" : "status"}
          className="absolute inset-0 grid place-items-center bg-muted/45 p-4 text-center text-sm text-muted-foreground"
        >
          {status === "loading"
            ? "Загружаем 3D-модель…"
            : "Не удалось открыть интерактивный просмотр"}
        </div>
      )}
    </div>
  );
}
