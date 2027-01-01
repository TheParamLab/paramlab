"use client";

import type { PrintColorConfig } from "@paramlab/validators";
import { useState } from "react";
import type { ModelMesh } from "~/lib/model-mesh";
import {
  applyPrintColorInstruction,
  type PrintColorInstructionApplication,
} from "~/lib/print-color-instruction";
import {
  inferReliefBaseHeight,
  printLayerForHeight,
  reliefBaseHeightForPick,
  upsertReliefLayerChange,
} from "~/lib/relief-geometry";

export function useReliefColorAssistant({
  mesh,
  value,
  onChange,
  heightMm,
  boundaryLocked = false,
}: {
  mesh: ModelMesh | null;
  value: PrintColorConfig;
  onChange: (value: PrintColorConfig) => void;
  heightMm: number | null;
  boundaryLocked?: boolean;
}) {
  const [pickActive, setPickActive] = useState(false);
  const modelHeightMm = heightMm ?? mesh?.size[2] ?? null;
  const inferredHeightMm = mesh ? inferReliefBaseHeight(mesh) : null;
  const inferredLayer =
    inferredHeightMm != null && modelHeightMm != null
      ? printLayerForHeight(value, inferredHeightMm, modelHeightMm)
      : null;
  const geometryAvailable = Boolean(
    mesh && modelHeightMm != null && !boundaryLocked,
  );

  function applyHeight(heightMm: number, inferred: boolean) {
    if (!mesh || modelHeightMm == null || boundaryLocked) return null;
    const applied = upsertReliefLayerChange(value, heightMm, modelHeightMm);
    onChange(applied.config);
    setPickActive(false);
    return { ...applied, heightMm, inferred };
  }

  function handleModelPick(pickedHeightMm: number) {
    if (!mesh) return null;
    const snapped = reliefBaseHeightForPick(mesh, pickedHeightMm);
    return applyHeight(snapped.heightMm, snapped.inferred);
  }

  function applyInferredBoundary() {
    return inferredHeightMm == null
      ? null
      : applyHeight(inferredHeightMm, true);
  }

  function applyInstruction(input: string): PrintColorInstructionApplication {
    const result = applyPrintColorInstruction(
      value,
      input,
      boundaryLocked ? null : inferredLayer,
    );
    if (result.ok) onChange(result.config);
    return result;
  }

  return {
    pickActive,
    pickAvailable: geometryAvailable,
    inferredHeightMm: boundaryLocked ? null : inferredHeightMm,
    inferredLayer: boundaryLocked ? null : inferredLayer,
    instructionAvailable: true,
    togglePicking() {
      if (geometryAvailable) setPickActive((active) => !active);
    },
    cancelPicking() {
      setPickActive(false);
    },
    handleModelPick,
    applyInferredBoundary,
    applyInstruction,
  };
}

export type ReliefColorAssistant = ReturnType<typeof useReliefColorAssistant>;
