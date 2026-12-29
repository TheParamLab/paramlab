"use client";

import { STL_PARSE_MAX_BYTES } from "@paramlab/validators";
import { useEffect, useState } from "react";

import type { ModelMesh } from "~/lib/model-mesh";

export function usePartModel(part: {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  format: string;
}) {
  const [state, setState] = useState<{
    mesh: ModelMesh | null;
    status: "loading" | "ready" | "error" | "unsupported";
  }>({ mesh: null, status: "loading" });

  useEffect(() => {
    if (
      part.format === "step" ||
      part.fileSize > STL_PARSE_MAX_BYTES ||
      !part.fileUrl
    ) {
      setState({ mesh: null, status: "unsupported" });
      return;
    }
    const controller = new AbortController();
    setState({ mesh: null, status: "loading" });
    fetch(part.fileUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("model download failed");
        return response.arrayBuffer();
      })
      .then((buffer) =>
        import("~/lib/model-mesh").then(({ parseModelBuffer }) =>
          parseModelBuffer(part.fileName, buffer),
        ),
      )
      .then((mesh) => {
        if (controller.signal.aborted) return;
        setState({ mesh, status: mesh ? "ready" : "error" });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ mesh: null, status: "error" });
        }
      });
    return () => controller.abort();
  }, [part.fileUrl, part.fileName, part.fileSize, part.format]);

  return state;
}
