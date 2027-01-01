"use client";

import { maxPrintLayer, type PrintColorConfig } from "@paramlab/validators";
import { useMemo, useState } from "react";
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
  pauseLayer = null,
}: {
  mesh: ModelMesh | null;
  value: PrintColorConfig;
  onChange: (value: PrintColorConfig) => void;
  heightMm: number | null;
  pauseLayer?: number | null;
}) {
  const [pickActive, setPickActive] = useState(false);
  const [reliefLayer, setReliefLayer] = useState<number>();
  const modelHeightMm = heightMm ?? mesh?.size[2] ?? null;
  const boundaryLocked = pauseLayer != null;
  const hasSecondLayer =
    modelHeightMm != null && maxPrintLayer(modelHeightMm, value) >= 2;
  const pickAvailable = mesh != null && hasSecondLayer && !boundaryLocked;
  const [previous, setPrevious] = useState({ mesh, pickAvailable, pauseLayer });
  if (
    previous.mesh !== mesh ||
    previous.pickAvailable !== pickAvailable ||
    previous.pauseLayer !== pauseLayer
  ) {
    setPrevious({ mesh, pickAvailable, pauseLayer });
    setPickActive(false);
    if (previous.mesh !== mesh || previous.pauseLayer !== pauseLayer) {
      setReliefLayer(undefined);
    }
  }

  const inferredHeightMm = useMemo(
    () => (pickAvailable ? inferReliefBaseHeight(mesh) : null),
    [mesh, pickAvailable],
  );
  const inferredLayer =
    inferredHeightMm != null && modelHeightMm != null
      ? printLayerForHeight(value, inferredHeightMm, modelHeightMm)
      : null;
  const targetReliefLayer = value.layerChanges.some(
    (change) => change.layer === reliefLayer,
  )
    ? reliefLayer
    : undefined;

  function applyHeight(heightMm: number, inferred: boolean) {
    if (!pickAvailable || modelHeightMm == null) return null;
    const applied = upsertReliefLayerChange(
      value,
      heightMm,
      modelHeightMm,
      targetReliefLayer,
    );
    if (!applied) return null;
    setReliefLayer(applied.layer);
    onChange(applied.config);
    setPickActive(false);
    return { ...applied, heightMm, inferred };
  }

  function handleModelPick(pickedHeightMm: number, faceIndex?: number) {
    if (!mesh || !pickAvailable || !pickActive) return null;
    const snapped = reliefBaseHeightForPick(mesh, pickedHeightMm, faceIndex);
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
      inferredLayer,
      pauseLayer ?? targetReliefLayer,
    );
    if (result.ok) {
      if (result.layer != null && !boundaryLocked) setReliefLayer(result.layer);
      onChange(result.config);
    }
    return result;
  }

  return {
    pickActive: pickAvailable && pickActive,
    pickAvailable,
    inferredHeightMm,
    inferredLayer,
    instructionAvailable: true,
    togglePicking() {
      if (pickAvailable) setPickActive((active) => !active);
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
