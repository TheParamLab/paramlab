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
}: {
  mesh: ModelMesh;
  reveal?: boolean;
  colorConfig?: PrintColorConfig | null;
  className?: string;
  label?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<ModelViewerHandle | null>(null);
  const colorConfigRef = useRef(colorConfig);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    colorConfigRef.current = colorConfig;
    viewer.current?.setPrintColors(printColorShaderConfig(colorConfig));
  }, [colorConfig]);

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
        className="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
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
