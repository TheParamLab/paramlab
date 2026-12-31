"use client";

import { STL_PARSE_MAX_BYTES } from "@paramlab/validators";
import { useEffect, useState } from "react";

import type { PrintProjectAnalysis } from "~/lib/3mf-project";
import type { ModelMesh } from "~/lib/model-mesh";

export interface PartModelState {
  mesh: ModelMesh | null;
  project: PrintProjectAnalysis | null;
  status: "loading" | "ready" | "error" | "unsupported";
}

export function usePartModel(part: {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  format: string;
}) {
  const [state, setState] = useState<PartModelState>({
    mesh: null,
    project: null,
    status: "loading",
  });

  useEffect(() => {
    if (
      part.format === "step" ||
      part.fileSize > STL_PARSE_MAX_BYTES ||
      !part.fileUrl
    ) {
      setState({ mesh: null, project: null, status: "unsupported" });
      return;
    }
    const controller = new AbortController();
    setState({ mesh: null, project: null, status: "loading" });
    fetch(part.fileUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("model download failed");
        return response.arrayBuffer();
      })
      .then(async (buffer) => {
        const [{ parseModelBuffer }, { analyze3mfProject }] = await Promise.all(
          [import("~/lib/model-mesh"), import("~/lib/3mf-project")],
        );
        return {
          mesh: await parseModelBuffer(part.fileName, buffer),
          project: part.format === "3mf" ? analyze3mfProject(buffer) : null,
        };
      })
      .then(({ mesh, project }) => {
        if (controller.signal.aborted) return;
        setState({ mesh, project, status: mesh ? "ready" : "error" });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ mesh: null, project: null, status: "error" });
        }
      });
    return () => controller.abort();
  }, [part.fileUrl, part.fileName, part.fileSize, part.format]);

  return state;
}
