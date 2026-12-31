import {
  meshFromVertices,
  parseStl,
  partFormatFromFileName,
  STL_PARSE_MAX_BYTES,
  type StlMesh,
} from "@paramlab/validators";
import { strFromU8, unzipSync } from "fflate";
import { type Color, Mesh, Vector3 } from "three";
import { ThreeMFLoader } from "three/addons/loaders/3MFLoader.js";

export interface ModelMesh extends StlMesh {
  colors: Float32Array | null;
}

const MAX_MODEL_TRIANGLES = 1_000_000;
const MAX_3MF_ARCHIVE_ENTRIES = 128;
const MAX_3MF_UNCOMPRESSED_BYTES = STL_PARSE_MAX_BYTES * 4;
const DEFAULT_COLOR = [0.62, 0.65, 0.7] as const;

export async function parseModelFile(
  file: File,
  bytes?: ArrayBuffer,
): Promise<ModelMesh | null> {
  const format = partFormatFromFileName(file.name);
  if (!format || format === "step" || file.size > STL_PARSE_MAX_BYTES) {
    return null;
  }
  const buffer = bytes ?? (await file.arrayBuffer());
  if (format === "stl") {
    const mesh = parseStl(buffer);
    return mesh ? { ...mesh, colors: null } : null;
  }
  return parse3mf(buffer);
}

export async function parseModelBuffer(
  fileName: string,
  buffer: ArrayBuffer,
): Promise<ModelMesh | null> {
  const format = partFormatFromFileName(fileName);
  if (format === "stl") {
    const mesh = parseStl(buffer);
    return mesh ? { ...mesh, colors: null } : null;
  }
  if (format === "3mf") return parse3mf(buffer);
  return null;
}

function parse3mf(buffer: ArrayBuffer): ModelMesh | null {
  try {
    const data = new Uint8Array(buffer);
    const archive = inspect3mfArchive(data);
    if (!archive) return null;
    const unitScale = read3mfUnitScale(data, archive);
    const group = new ThreeMFLoader().parse(buffer);
    group.updateMatrixWorld(true);

    const pieces: {
      vertices: Float32Array;
      colors: Float32Array;
      volume: number;
    }[] = [];
    let trianglesTotal = 0;
    const point = new Vector3();

    group.traverse((object) => {
      if (!(object instanceof Mesh) || trianglesTotal > MAX_MODEL_TRIANGLES) {
        return;
      }
      const geometry = object.geometry;
      const position = geometry.getAttribute("position");
      if (!position) return;
      const index = geometry.getIndex();
      const triangleCount = Math.floor((index?.count ?? position.count) / 3);
      if (triangleCount === 0) return;
      trianglesTotal += triangleCount;
      if (trianglesTotal > MAX_MODEL_TRIANGLES) return;

      const vertices = new Float32Array(triangleCount * 9);
      const colors = new Float32Array(triangleCount * 9);
      const colorAttribute = geometry.getAttribute("color");
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      for (let triangle = 0; triangle < triangleCount; triangle++) {
        const material = materialForTriangle(
          materials,
          geometry.groups,
          triangle,
        );
        for (let corner = 0; corner < 3; corner++) {
          const cornerIndex = triangle * 3 + corner;
          const vertexIndex = index ? index.getX(cornerIndex) : cornerIndex;
          point
            .set(
              position.getX(vertexIndex),
              position.getY(vertexIndex),
              position.getZ(vertexIndex),
            )
            .applyMatrix4(object.matrixWorld);
          const target = triangle * 9 + corner * 3;
          vertices[target] = point.x * unitScale;
          vertices[target + 1] = point.y * unitScale;
          vertices[target + 2] = point.z * unitScale;

          const color = vertexColor(material, colorAttribute, vertexIndex);
          colors[target] = color[0];
          colors[target + 1] = color[1];
          colors[target + 2] = color[2];
        }
      }

      const measured = meshFromVertices(vertices);
      if (measured) {
        pieces.push({ vertices, colors, volume: measured.volumeCm3 });
      }
    });

    if (pieces.length === 0 || trianglesTotal > MAX_MODEL_TRIANGLES)
      return null;

    const length = pieces.reduce(
      (sum, piece) => sum + piece.vertices.length,
      0,
    );
    const vertices = new Float32Array(length);
    const colors = new Float32Array(length);
    let offset = 0;
    let volumeCm3 = 0;
    for (const piece of pieces) {
      vertices.set(piece.vertices, offset);
      colors.set(piece.colors, offset);
      offset += piece.vertices.length;
      volumeCm3 += piece.volume;
    }
    const measured = meshFromVertices(vertices);
    if (!measured) return null;
    return { ...measured, volumeCm3, colors };
  } catch {
    return null;
  }
}

function materialForTriangle(
  materials: unknown[],
  groups: { start: number; count: number; materialIndex?: number }[],
  triangle: number,
) {
  if (materials.length === 1) return materials[0];
  const start = triangle * 3;
  const group = groups.find(
    (item) => start >= item.start && start < item.start + item.count,
  );
  return materials[group?.materialIndex ?? 0] ?? materials[0];
}

function vertexColor(
  material: unknown,
  colorAttribute: {
    getX(index: number): number;
    getY(index: number): number;
    getZ(index: number): number;
  } | null,
  vertexIndex: number,
): readonly [number, number, number] {
  const colored = material as {
    color?: Color;
    vertexColors?: boolean;
  } | null;
  if (colored?.vertexColors && colorAttribute) {
    return [
      colorAttribute.getX(vertexIndex),
      colorAttribute.getY(vertexIndex),
      colorAttribute.getZ(vertexIndex),
    ];
  }
  if (colored?.color) {
    return [colored.color.r, colored.color.g, colored.color.b];
  }
  return DEFAULT_COLOR;
}

function inspect3mfArchive(data: Uint8Array) {
  try {
    const entries: { name: string; originalSize: number }[] = [];
    let uncompressedBytes = 0;
    unzipSync(data, {
      filter(file) {
        entries.push({
          name: file.name,
          originalSize: file.originalSize,
        });
        uncompressedBytes += file.originalSize;
        if (
          entries.length > MAX_3MF_ARCHIVE_ENTRIES ||
          uncompressedBytes > MAX_3MF_UNCOMPRESSED_BYTES
        ) {
          throw new Error("3MF archive budget exceeded");
        }
        return false;
      },
    });
    return entries;
  } catch {
    return null;
  }
}

function read3mfUnitScale(
  data: Uint8Array,
  archive: { name: string; originalSize: number }[],
) {
  try {
    const modelName = archive.find((entry) =>
      /^3D\/[^/]*\.model$/i.test(entry.name),
    )?.name;
    if (!modelName) return 1;
    const files = unzipSync(data, {
      filter: (file) => file.name === modelName,
    });
    const modelFile = files[modelName];
    if (!modelFile) return 1;
    const xml = new DOMParser().parseFromString(
      strFromU8(modelFile),
      "application/xml",
    );
    const unit = xml.documentElement.getAttribute("unit") ?? "millimeter";
    switch (unit) {
      case "micron":
        return 0.001;
      case "centimeter":
        return 10;
      case "inch":
        return 25.4;
      case "foot":
        return 304.8;
      case "meter":
        return 1000;
      default:
        return 1;
    }
  } catch {
    return 1;
  }
}
