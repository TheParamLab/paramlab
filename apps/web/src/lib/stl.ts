/**
 * Разбор STL — в `@paramlab/validators` (используется и сервером).
 * Здесь остается только PNG-превью: оно требует DOM canvas.
 */
import type { StlMesh } from "@paramlab/validators";

export { parseStl, STL_PARSE_MAX_BYTES } from "@paramlab/validators";

export interface PreviewMesh extends StlMesh {
  colors?: Float32Array | null;
}

/** Больше — превью рисуется слишком долго; деталь сохранится без него. */
const MAX_PREVIEW_TRIANGLES = 500_000;
const YAW = Math.PI / 4;
const TILT = Math.PI / 5;
/** Свет слева сверху со стороны зрителя (экранные X, Y и глубина). */
const LIGHT = [-0.35, 0.6, -0.72] as const;

/**
 * Изометрическое превью модели: плоская заливка граней с сортировкой по
 * глубине. Фон прозрачный, поэтому картинка подходит обеим темам.
 */
export async function renderStlPreview(
  mesh: PreviewMesh,
  pixels = 480,
): Promise<Blob | null> {
  const count = mesh.vertices.length / 9;
  if (count > MAX_PREVIEW_TRIANGLES) return null;

  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = pixels;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const cosYaw = Math.cos(YAW);
  const sinYaw = Math.sin(YAW);
  const cosTilt = Math.cos(TILT);
  const sinTilt = Math.sin(TILT);

  // Экранные координаты: x — вправо, y — вверх, z — глубина от зрителя.
  const projected = new Float32Array(mesh.vertices.length);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < mesh.vertices.length; i += 3) {
    const x = mesh.vertices[i] ?? 0;
    const y = mesh.vertices[i + 1] ?? 0;
    const z = mesh.vertices[i + 2] ?? 0;
    const rx = x * cosYaw - y * sinYaw;
    const ry = x * sinYaw + y * cosYaw;
    const sx = rx;
    const sy = ry * sinTilt + z * cosTilt;
    projected[i] = sx;
    projected[i + 1] = sy;
    projected[i + 2] = ry * cosTilt - z * sinTilt;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy;
    if (sy > maxY) maxY = sy;
  }

  const faces: { index: number; depth: number; shade: number }[] = [];
  for (let i = 0; i < count; i++) {
    const p = projected.subarray(i * 9, i * 9 + 9);
    const [ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0] = p;
    const cz = p[8] ?? 0;
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    // Грань смотрит от зрителя — ее закрывают передние.
    if (nz >= 0) continue;
    const length = Math.hypot(nx, ny, nz) || 1;
    const lit = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / length;
    faces.push({
      index: i,
      depth: (az + bz + cz) / 3,
      shade: 0.4 + 0.6 * Math.max(0, lit),
    });
  }
  faces.sort((a, b) => b.depth - a.depth);

  const padding = pixels * 0.08;
  const scale =
    (pixels - padding * 2) / Math.max(maxX - minX, maxY - minY, 1e-6);
  const offsetX = (pixels - (maxX - minX) * scale) / 2;
  const offsetY = (pixels - (maxY - minY) * scale) / 2;
  const toX = (x: number) => offsetX + (x - minX) * scale;
  const toY = (y: number) => pixels - offsetY - (y - minY) * scale;

  context.lineJoin = "round";
  context.lineWidth = 0.6;
  for (const face of faces) {
    const p = projected.subarray(face.index * 9, face.index * 9 + 9);
    let color: string;
    if (mesh.colors) {
      const base = face.index * 9;
      const rgb = [0, 1, 2].map((channel) => {
        const value =
          ((mesh.colors?.[base + channel] ?? 0.7) +
            (mesh.colors?.[base + 3 + channel] ?? 0.7) +
            (mesh.colors?.[base + 6 + channel] ?? 0.7)) /
          3;
        const intensity = Math.max(0.22, Math.min(1, face.shade));
        const linear = Math.max(0, Math.min(1, value * intensity + 0.04));
        const srgb =
          linear <= 0.0031308
            ? linear * 12.92
            : 1.055 * linear ** (1 / 2.4) - 0.055;
        return Math.round(srgb * 255);
      });
      color = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
    } else {
      const lightness = Math.round(34 + face.shade * 48);
      color = `hsl(215 12% ${lightness}%)`;
    }
    context.fillStyle = color;
    // Обводка тем же цветом закрывает щели между соседними гранями.
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(toX(p[0] ?? 0), toY(p[1] ?? 0));
    context.lineTo(toX(p[3] ?? 0), toY(p[4] ?? 0));
    context.lineTo(toX(p[6] ?? 0), toY(p[7] ?? 0));
    context.closePath();
    context.fill();
    context.stroke();
  }

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
