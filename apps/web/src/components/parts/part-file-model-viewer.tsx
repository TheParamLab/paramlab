"use client";

import { cn, Spinner } from "@paramlab/ui";
import type { PrintColorConfig } from "@paramlab/validators";
import { FileBox } from "lucide-react";

import { PartModelViewer } from "./part-model-viewer";
import type { PartModelState } from "./use-part-model";

export function PartFileModelViewer({
  model,
  colorConfig = null,
  className,
  label,
  printHeightPickActive = false,
  onPrintHeightPick,
}: {
  model: PartModelState;
  colorConfig?: PrintColorConfig | null;
  className?: string;
  label: string;
  printHeightPickActive?: boolean;
  onPrintHeightPick?: (heightMm: number, faceIndex?: number) => void;
}) {
  if (model.mesh) {
    return (
      <PartModelViewer
        mesh={model.mesh}
        colorConfig={colorConfig}
        label={label}
        className={className}
        printHeightPickActive={printHeightPickActive}
        onPrintHeightPick={onPrintHeightPick}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex aspect-4/3 items-center justify-center rounded-lg bg-muted text-muted-foreground",
        className,
      )}
    >
      {model.status === "loading" ? (
        <span className="flex items-center gap-2 text-xs">
          <Spinner className="size-4" /> Загружаем 3D…
        </span>
      ) : (
        <FileBox className="size-10" />
      )}
    </div>
  );
}
