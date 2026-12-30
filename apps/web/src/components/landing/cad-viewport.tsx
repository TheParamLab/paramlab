"use client";

import { cn, useTheme } from "@paramlab/ui";
import { Box, Grid3X3, Layers, Pause, Play, RotateCcw } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import {
  useCalculator,
  type ViewportRenderMode,
} from "~/components/landing/calculator-context";
import {
  type DimensionKey,
  type Dimensions,
  MATERIALS,
  type Material,
  PART_TYPES,
  type PartTypeId,
} from "~/components/landing/data";
import { clampBore } from "~/components/landing/pricing";
import { normalizePlantTagLabel } from "~/lib/plant-tag-label";

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Face3D {
  vertices: [Vec3, Vec3, Vec3, Vec3];
  normal: Vec3;
  centerY: number;
  isTop?: boolean;
  isInner?: boolean;
  isAccent?: boolean;
  isContext?: boolean;
}

interface Callout3D {
  key: DimensionKey;
  code: string;
  value: number;
  start: Vec3;
  end: Vec3;
  labelPos: Vec3;
}

interface GeometryResult {
  faces: Face3D[];
  minY: number;
  maxY: number;
  callouts: Callout3D[];
  layerContoursAtY?: (
    y: number,
  ) => ReadonlyArray<ReadonlyArray<Pick<Vec3, "x" | "z">>>;
  layerRadiusAtY?: (y: number) => number;
  isBoxy?: boolean;
  halfL?: number;
  halfW?: number;
}

const DIN_BASE_DROP = 2.4;
const DIN_RAIL_HALF_W = 17.5;
const DIN_RAIL_HEIGHT = 7.5;
const DIN_RAIL_GAP = 0.15;
const DIN_CLIP_STOCK = 1.8;
const DIN_CLIP_REACH = 8.2;
const DIN_LATCH_TAPER = 1;
const DIN_TAB_PROTRUSION = 1.8;
const DIN_CLIP_EXTRA_HEIGHT =
  DIN_BASE_DROP +
  DIN_RAIL_GAP +
  DIN_RAIL_HEIGHT +
  DIN_RAIL_GAP +
  DIN_CLIP_STOCK +
  DIN_TAB_PROTRUSION;

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function quadFace(
  v0: Vec3,
  v1: Vec3,
  v2: Vec3,
  v3: Vec3,
  opts?: {
    isTop?: boolean;
    isInner?: boolean;
    isAccent?: boolean;
    isContext?: boolean;
  },
): Face3D {
  const n = normalize(cross(sub(v1, v0), sub(v3, v0)));
  const centerY = (v0.y + v1.y + v2.y + v3.y) * 0.25;
  return {
    vertices: [v0, v1, v2, v3],
    normal: n,
    centerY,
    isTop: opts?.isTop,
    isInner: opts?.isInner,
    isAccent: opts?.isAccent,
    isContext: opts?.isContext,
  };
}

function addPrismRing(
  faces: Face3D[],
  rOuterBottom: number,
  rOuterTop: number,
  rInnerBottom: number,
  rInnerTop: number,
  y0: number,
  y1: number,
  segments: number,
) {
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const ob0: Vec3 = { x: rOuterBottom * c0, y: y0, z: rOuterBottom * s0 };
    const ob1: Vec3 = { x: rOuterBottom * c1, y: y0, z: rOuterBottom * s1 };
    const ot1: Vec3 = { x: rOuterTop * c1, y: y1, z: rOuterTop * s1 };
    const ot0: Vec3 = { x: rOuterTop * c0, y: y1, z: rOuterTop * s0 };

    const ib0: Vec3 = { x: rInnerBottom * c0, y: y0, z: rInnerBottom * s0 };
    const ib1: Vec3 = { x: rInnerBottom * c1, y: y0, z: rInnerBottom * s1 };
    const it1: Vec3 = { x: rInnerTop * c1, y: y1, z: rInnerTop * s1 };
    const it0: Vec3 = { x: rInnerTop * c0, y: y1, z: rInnerTop * s0 };

    // Наружная грань — нормали наружу
    faces.push(quadFace(ob0, ot0, ot1, ob1));
    // Внутренний канал — нормали внутрь
    faces.push(quadFace(ib1, it1, it0, ib0, { isInner: true }));
    // Верхнее кольцо
    faces.push(quadFace(ot0, ot1, it1, it0, { isTop: true }));
    // Нижнее кольцо
    faces.push(quadFace(ib0, ib1, ob1, ob0));
  }
}

function addBoxWall(
  faces: Face3D[],
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  opts?: { isAccent?: boolean; isContext?: boolean },
) {
  const b00: Vec3 = { x: x0, y: y0, z: z0 };
  const b10: Vec3 = { x: x1, y: y0, z: z0 };
  const b11: Vec3 = { x: x1, y: y0, z: z1 };
  const b01: Vec3 = { x: x0, y: y0, z: z1 };

  const t00: Vec3 = { x: x0, y: y1, z: z0 };
  const t10: Vec3 = { x: x1, y: y1, z: z0 };
  const t11: Vec3 = { x: x1, y: y1, z: z1 };
  const t01: Vec3 = { x: x0, y: y1, z: z1 };

  faces.push(quadFace(b01, b11, t11, t01, opts)); // front +Z
  faces.push(quadFace(b10, b00, t00, t10, opts)); // back -Z
  faces.push(quadFace(b11, b10, t10, t11, opts)); // right +X
  faces.push(quadFace(b00, b01, t01, t00, opts)); // left -X
  faces.push(quadFace(t01, t11, t10, t00, { isTop: true, ...opts })); // top +Y
  faces.push(quadFace(b00, b10, b11, b01, opts)); // bottom -Y
}

function addYZPrism(
  faces: Face3D[],
  x0: number,
  x1: number,
  profile: readonly [
    Pick<Vec3, "y" | "z">,
    Pick<Vec3, "y" | "z">,
    Pick<Vec3, "y" | "z">,
    Pick<Vec3, "y" | "z">,
  ],
  opts?: { isAccent?: boolean },
) {
  const at = (x: number, p: Pick<Vec3, "y" | "z">): Vec3 => ({
    x,
    y: p.y,
    z: p.z,
  });
  const [p0, p1, p2, p3] = profile;

  faces.push(quadFace(at(x0, p0), at(x0, p1), at(x0, p2), at(x0, p3), opts));
  faces.push(quadFace(at(x1, p3), at(x1, p2), at(x1, p1), at(x1, p0), opts));

  for (let i = 0; i < profile.length; i++) {
    const a = profile[i];
    const b = profile[(i + 1) % profile.length];
    if (!a || !b) continue;
    faces.push(quadFace(at(x0, a), at(x1, a), at(x1, b), at(x0, b), opts));
  }
}

function addTriangularRib(
  faces: Face3D[],
  xUpright: number,
  yBase: number,
  ribSize: number,
  zCenter: number,
  thickness: number,
) {
  const yTop = yBase + ribSize;
  const xOut = xUpright + ribSize;
  const zf = zCenter - thickness / 2;
  const zb = zCenter + thickness / 2;

  const A: Vec3 = { x: xUpright, y: yBase, z: zf };
  const B: Vec3 = { x: xUpright, y: yTop, z: zf };
  const C: Vec3 = { x: xOut, y: yBase, z: zf };
  const Ab: Vec3 = { x: xUpright, y: yBase, z: zb };
  const Bb: Vec3 = { x: xUpright, y: yTop, z: zb };
  const Cb: Vec3 = { x: xOut, y: yBase, z: zb };

  faces.push(quadFace(A, C, B, B)); // front face
  faces.push(quadFace(Ab, Bb, Cb, Cb)); // back face
  faces.push(quadFace(A, Ab, Bb, B)); // vertical side along upright
  faces.push(quadFace(A, C, Cb, Ab)); // bottom side along base top
  faces.push(quadFace(B, Bb, Cb, C)); // sloped hypotenuse side
}

function buildGeometry(
  partType: PartTypeId,
  dimensions: Dimensions,
): GeometryResult {
  const faces: Face3D[] = [];
  const { d1, d2, h } = dimensions;
  const halfH = h / 2;

  if (partType === "bushing" || partType === "spacer-ring") {
    const rOuter = d1 / 2;
    const bore = clampBore(d1, d2);
    const rInner = Math.max(3, bore / 2);
    const hasFlange = partType === "bushing";
    const flangeR = hasFlange ? rOuter + Math.max(5, d1 * 0.11) : rOuter;
    const flangeH = hasFlange ? Math.min(h * 0.24, 12) : 0;
    const yBottom = -halfH;
    const yFlangeTop = yBottom + flangeH;
    const yTop = halfH;
    const segments = 28;

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const ib0: Vec3 = { x: rInner * c0, y: yBottom, z: rInner * s0 };
      const ib1: Vec3 = { x: rInner * c1, y: yBottom, z: rInner * s1 };
      const it1: Vec3 = { x: rInner * c1, y: yTop, z: rInner * s1 };
      const it0: Vec3 = { x: rInner * c0, y: yTop, z: rInner * s0 };

      const f0b: Vec3 = { x: flangeR * c0, y: yBottom, z: flangeR * s0 };
      const f1b: Vec3 = { x: flangeR * c1, y: yBottom, z: flangeR * s1 };
      const f0t: Vec3 = { x: flangeR * c0, y: yFlangeTop, z: flangeR * s0 };
      const f1t: Vec3 = { x: flangeR * c1, y: yFlangeTop, z: flangeR * s1 };

      const o0b: Vec3 = { x: rOuter * c0, y: yFlangeTop, z: rOuter * s0 };
      const o1b: Vec3 = { x: rOuter * c1, y: yFlangeTop, z: rOuter * s1 };
      const o0t: Vec3 = { x: rOuter * c0, y: yTop, z: rOuter * s0 };
      const o1t: Vec3 = { x: rOuter * c1, y: yTop, z: rOuter * s1 };

      // Внутренняя цилиндрическая поверхность на полную высоту
      faces.push(quadFace(ib1, it1, it0, ib0, { isInner: true }));
      if (hasFlange) {
        // Наружная поверхность фланца
        faces.push(quadFace(f0b, f0t, f1t, f1b));
        // Горизонтальный ступенчатый буртик
        faces.push(quadFace(f0t, f1t, o1b, o0b, { isTop: true }));
      }
      // Наружная поверхность основного тела
      faces.push(quadFace(o0b, o0t, o1t, o1b));
      // Нижняя крышка (rInner..flangeR)
      faces.push(quadFace(ib0, ib1, f1b, f0b));
      // Верхняя крышка (rInner..rOuter)
      faces.push(quadFace(o0t, o1t, it1, it0, { isTop: true }));
    }

    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "D",
        value: d1,
        start: { x: -rOuter, y: yTop + 6, z: 0 },
        end: { x: rOuter, y: yTop + 6, z: 0 },
        labelPos: { x: 0, y: yTop + 14, z: 0 },
      },
      {
        key: "d2",
        code: "d",
        value: bore,
        start: { x: -rInner, y: yTop + 3, z: 0 },
        end: { x: rInner, y: yTop + 3, z: 0 },
        labelPos: { x: 0, y: yTop + 22, z: 12 },
      },
      {
        key: "h",
        code: "H",
        value: h,
        start: { x: flangeR + 10, y: yBottom, z: 0 },
        end: { x: flangeR + 10, y: yTop, z: 0 },
        labelPos: { x: flangeR + 22, y: 0, z: 0 },
      },
    ];

    return {
      faces,
      minY: yBottom,
      maxY: yTop,
      callouts,
      layerRadiusAtY: (y) => (hasFlange && y <= yFlangeTop ? flangeR : rOuter),
    };
  }

  if (partType === "belt-pulley") {
    const rBody = d1 / 2;
    const bore = clampBore(d1, d2);
    const rInner = Math.max(3, bore / 2);
    const rimR = rBody + Math.max(3.5, d1 * 0.075);
    const rimH = Math.min(4, h * 0.16);
    const y0 = -halfH;
    const y1 = y0 + rimH;
    const y2 = halfH - rimH;
    const y3 = halfH;

    addPrismRing(faces, rimR, rimR, rInner, rInner, y0, y1, 28);
    addPrismRing(faces, rBody, rBody, rInner, rInner, y1, y2, 28);
    addPrismRing(faces, rimR, rimR, rInner, rInner, y2, y3, 28);

    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "D",
        value: d1,
        start: { x: -rBody, y: y3 + 6, z: 0 },
        end: { x: rBody, y: y3 + 6, z: 0 },
        labelPos: { x: 0, y: y3 + 15, z: 0 },
      },
      {
        key: "d2",
        code: "d",
        value: bore,
        start: { x: -rInner, y: y3 + 3, z: 0 },
        end: { x: rInner, y: y3 + 3, z: 0 },
        labelPos: { x: 0, y: y3 + 23, z: 12 },
      },
      {
        key: "h",
        code: "H",
        value: h,
        start: { x: rimR + 10, y: y0, z: 0 },
        end: { x: rimR + 10, y: y3, z: 0 },
        labelPos: { x: rimR + 22, y: 0, z: 0 },
      },
    ];

    return {
      faces,
      minY: y0,
      maxY: y3,
      callouts,
      layerRadiusAtY: (y) => (y <= y1 || y >= y2 ? rimR : rBody),
    };
  }

  if (partType === "gear") {
    const pitchR = d1 / 2;
    const bore = clampBore(d1, d2);
    const rInner = Math.max(3, bore / 2);
    const teeth = Math.max(8, Math.round(d1 / 4));
    const steps = teeth * 4;
    let toothDepth = Math.max(2.6, Math.min(6.5, d1 * 0.065));
    let rRoot = Math.max(rInner + 3, pitchR - toothDepth * 0.55);
    let rTip = pitchR + toothDepth * 0.45;

    while (rRoot >= rTip && toothDepth > 0.5) {
      toothDepth -= 0.2;
      rRoot = Math.max(rInner + 3, pitchR - toothDepth * 0.55);
      rTip = pitchR + toothDepth * 0.45;
    }

    const y0 = -halfH;
    const y1 = halfH;

    for (let i = 0; i < steps; i++) {
      const mod0 = i % 4;
      const mod1 = (i + 1) % 4;
      const r0 = mod0 === 1 || mod0 === 2 ? rTip : rRoot;
      const r1 = mod1 === 1 || mod1 === 2 ? rTip : rRoot;

      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 1) / steps) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const ob0: Vec3 = { x: r0 * c0, y: y0, z: r0 * s0 };
      const ob1: Vec3 = { x: r1 * c1, y: y0, z: r1 * s1 };
      const ot1: Vec3 = { x: r1 * c1, y: y1, z: r1 * s1 };
      const ot0: Vec3 = { x: r0 * c0, y: y1, z: r0 * s0 };

      const ib0: Vec3 = { x: rInner * c0, y: y0, z: rInner * s0 };
      const ib1: Vec3 = { x: rInner * c1, y: y0, z: rInner * s1 };
      const it1: Vec3 = { x: rInner * c1, y: y1, z: rInner * s1 };
      const it0: Vec3 = { x: rInner * c0, y: y1, z: rInner * s0 };

      faces.push(quadFace(ob0, ot0, ot1, ob1));
      faces.push(quadFace(ib1, it1, it0, ib0, { isInner: true }));
      faces.push(quadFace(ot0, ot1, it1, it0, { isTop: true }));
      faces.push(quadFace(ib0, ib1, ob1, ob0));
    }

    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "D",
        value: d1,
        start: { x: -rTip, y: y1 + 7, z: 0 },
        end: { x: rTip, y: y1 + 7, z: 0 },
        labelPos: { x: 0, y: y1 + 16, z: 0 },
      },
      {
        key: "d2",
        code: "d",
        value: bore,
        start: { x: -rInner, y: y1 + 3, z: 0 },
        end: { x: rInner, y: y1 + 3, z: 0 },
        labelPos: { x: 0, y: y1 + 25, z: 14 },
      },
      {
        key: "h",
        code: "H",
        value: h,
        start: { x: rTip + 11, y: y0, z: 0 },
        end: { x: rTip + 11, y: y1, z: 0 },
        labelPos: { x: rTip + 24, y: 0, z: 0 },
      },
    ];

    return {
      faces,
      minY: y0,
      maxY: y1,
      callouts,
      layerRadiusAtY: () => rTip,
    };
  }

  if (partType === "adapter" || partType === "flange-nozzle") {
    const isNozzle = partType === "flange-nozzle";
    const effectiveD2 = isNozzle ? clampBore(d1, d2) : d2;
    const r1 = d1 / 2;
    const r2 = effectiveD2 / 2;
    const wall = 2.8;
    const y0 = -halfH;
    const y1 = isNozzle ? y0 + Math.min(8, h * 0.16) : -halfH + h * 0.38;
    const y2 = isNozzle ? y1 + Math.min(6, h * 0.12) : -halfH + h * 0.64;
    const y3 = halfH;

    addPrismRing(
      faces,
      r1,
      r1,
      Math.max(3, (isNozzle ? r2 : r1) - wall),
      Math.max(3, (isNozzle ? r2 : r1) - wall),
      y0,
      y1,
      26,
    );
    addPrismRing(
      faces,
      r1,
      r2,
      Math.max(3, (isNozzle ? r2 : r1) - wall),
      Math.max(3, r2 - wall),
      y1,
      y2,
      26,
    );
    addPrismRing(
      faces,
      r2,
      r2,
      Math.max(3, r2 - wall),
      Math.max(3, r2 - wall),
      y2,
      y3,
      26,
    );

    const maxR = Math.max(r1, r2);
    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "D1",
        value: d1,
        start: { x: -r1, y: y0 - 5, z: 0 },
        end: { x: r1, y: y0 - 5, z: 0 },
        labelPos: { x: 0, y: y0 - 14, z: 0 },
      },
      {
        key: "d2",
        code: "D2",
        value: effectiveD2,
        start: { x: -r2, y: y3 + 6, z: 0 },
        end: { x: r2, y: y3 + 6, z: 0 },
        labelPos: { x: 0, y: y3 + 15, z: 0 },
      },
      {
        key: "h",
        code: "H",
        value: h,
        start: { x: maxR + 11, y: y0, z: 0 },
        end: { x: maxR + 11, y: y3, z: 0 },
        labelPos: { x: maxR + 23, y: 0, z: 0 },
      },
    ];

    return {
      faces,
      minY: y0,
      maxY: y3,
      callouts,
      layerRadiusAtY: (y) => {
        if (y <= y1) return r1;
        if (y >= y2) return r2;
        const t = (y - y1) / (y2 - y1);
        return r1 + (r2 - r1) * t;
      },
    };
  }

  if (partType === "pipe-clamp") {
    const L = d1;
    const bore = clampBore(d1, d2);
    const W = h;
    const halfL = L / 2;
    const halfW = W / 2;
    const rInner = Math.max(4, bore / 2);
    const archWall = Math.max(4, Math.min(8, (L - bore) * 0.22));
    const rOuter = Math.min(halfL - 4, rInner + archWall);
    const baseThick = Math.max(5, Math.min(10, archWall * 1.1));
    const totalH = baseThick + rOuter;
    const y0 = -totalH / 2;
    const ySplit = y0 + baseThick;
    const yTop = y0 + totalH;

    // Боковые монтажные уши основания (слева и справа от полукруглого ложемента)
    if (halfL > rInner + 2) {
      addBoxWall(faces, -halfL, -rInner, y0, ySplit, -halfW, halfW);
      addBoxWall(faces, rInner, halfL, y0, ySplit, -halfW, halfW);
    }

    // Полукруглый ложемент-хомут (арка от 0 до π над ySplit)
    const segments = 18;
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI;
      const a1 = ((i + 1) / segments) * Math.PI;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const ox0 = rOuter * c0;
      const oy0 = ySplit + rOuter * s0;
      const ox1 = rOuter * c1;
      const oy1 = ySplit + rOuter * s1;

      const ix0 = rInner * c0;
      const iy0 = ySplit + rInner * s0;
      const ix1 = rInner * c1;
      const iy1 = ySplit + rInner * s1;

      const of0: Vec3 = { x: ox0, y: oy0, z: halfW };
      const of1: Vec3 = { x: ox1, y: oy1, z: halfW };
      const ob1: Vec3 = { x: ox1, y: oy1, z: -halfW };
      const ob0: Vec3 = { x: ox0, y: oy0, z: -halfW };

      const if0: Vec3 = { x: ix0, y: iy0, z: halfW };
      const if1: Vec3 = { x: ix1, y: iy1, z: halfW };
      const ib1: Vec3 = { x: ix1, y: iy1, z: -halfW };
      const ib0: Vec3 = { x: ix0, y: iy0, z: -halfW };

      // Наружный свод арки
      faces.push(quadFace(of0, ob0, ob1, of1, { isTop: s0 > 0.5 && s1 > 0.5 }));
      // Внутренний полукруглый ложемент под трубу/вал
      faces.push(quadFace(if1, ib1, ib0, if0, { isInner: true }));
      // Передний и задний торцы арки
      faces.push(quadFace(if0, of0, of1, if1));
      faces.push(quadFace(ob0, ib0, ib1, ob1));
    }

    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "L",
        value: L,
        start: { x: -halfL, y: y0 - 5, z: halfW },
        end: { x: halfL, y: y0 - 5, z: halfW },
        labelPos: { x: 0, y: y0 - 14, z: halfW },
      },
      {
        key: "d2",
        code: "d",
        value: bore,
        start: { x: -rInner, y: ySplit + 2, z: halfW + 3 },
        end: { x: rInner, y: ySplit + 2, z: halfW + 3 },
        labelPos: { x: 0, y: yTop + 14, z: halfW },
      },
      {
        key: "h",
        code: "H",
        value: W,
        start: { x: halfL + 10, y: y0, z: -halfW },
        end: { x: halfL + 10, y: y0, z: halfW },
        labelPos: { x: halfL + 20, y: y0, z: 0 },
      },
    ];

    return {
      faces,
      minY: y0,
      maxY: yTop,
      callouts,
      isBoxy: true,
      halfL,
      halfW,
    };
  }

  if (partType === "bracket") {
    const L = d1;
    const W = d2;
    const H = h;
    const halfL = L / 2;
    const halfW = W / 2;
    const wall = Math.max(3.2, Math.min(6, Math.min(L, W) * 0.065));
    const y0 = -H / 2;
    const y1 = H / 2;
    const baseTop = y0 + wall;
    const xUpright = -halfL;

    // Основание
    addBoxWall(faces, -halfL, halfL, y0, baseTop, -halfW, halfW);
    // Вертикальная стенка
    addBoxWall(faces, xUpright, xUpright + wall, baseTop, y1, -halfW, halfW);

    // Треугольные ребра жесткости
    const ribSize = Math.min((y1 - baseTop) * 0.85, L * 0.35, H * 0.45);
    const ribThick = Math.min(wall, W * 0.18);
    if (ribSize > 4 && ribThick > 1.5) {
      const ribZ1 = halfW * 0.45;
      const ribZ2 = -halfW * 0.45;
      addTriangularRib(
        faces,
        xUpright + wall,
        baseTop,
        ribSize,
        ribZ1,
        ribThick,
      );
      addTriangularRib(
        faces,
        xUpright + wall,
        baseTop,
        ribSize,
        ribZ2,
        ribThick,
      );
    }

    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "L",
        value: L,
        start: { x: -halfL, y: y1 + 7, z: halfW },
        end: { x: halfL, y: y1 + 7, z: halfW },
        labelPos: { x: 0, y: y1 + 15, z: halfW },
      },
      {
        key: "d2",
        code: "W",
        value: W,
        start: { x: halfL + 10, y: y0, z: -halfW },
        end: { x: halfL + 10, y: y0, z: halfW },
        labelPos: { x: halfL + 20, y: y0, z: 0 },
      },
      {
        key: "h",
        code: "H",
        value: H,
        start: { x: -halfL - 12, y: y0, z: halfW },
        end: { x: -halfL - 12, y: y1, z: halfW },
        labelPos: { x: -halfL - 22, y: 0, z: halfW },
      },
    ];

    return {
      faces,
      minY: y0,
      maxY: y1,
      callouts,
      isBoxy: true,
      halfL,
      halfW,
    };
  }

  if (partType === "organizer") {
    const L = d1;
    const W = d2;
    const H = h;
    const halfL = L / 2;
    const halfW = W / 2;
    const wall = Math.max(2.8, Math.min(5, Math.min(L, W) * 0.055));
    const y0 = -H / 2;
    const y1 = H / 2;
    const floorY = y0 + wall;

    // Дно
    addBoxWall(faces, -halfL, halfL, y0, floorY, -halfW, halfW);
    // Стенки
    addBoxWall(faces, -halfL, halfL, floorY, y1, halfW - wall, halfW);
    addBoxWall(faces, -halfL, halfL, floorY, y1, -halfW, -halfW + wall);
    addBoxWall(
      faces,
      -halfL,
      -halfL + wall,
      floorY,
      y1,
      -halfW + wall,
      halfW - wall,
    );
    addBoxWall(
      faces,
      halfL - wall,
      halfL,
      floorY,
      y1,
      -halfW + wall,
      halfW - wall,
    );

    // Внутренние перегородки
    const innerL = L - 2 * wall;
    const dividerCount = Math.min(2, Math.max(1, Math.floor(L / 70)));
    const spacing = innerL / (dividerCount + 1);
    for (let i = 1; i <= dividerCount; i++) {
      const x = -halfL + wall + i * spacing;
      addBoxWall(
        faces,
        x - wall / 2,
        x + wall / 2,
        floorY,
        y1,
        -halfW + wall,
        halfW - wall,
      );
    }

    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "L",
        value: L,
        start: { x: -halfL, y: y1 + 7, z: halfW },
        end: { x: halfL, y: y1 + 7, z: halfW },
        labelPos: { x: 0, y: y1 + 15, z: halfW },
      },
      {
        key: "d2",
        code: "W",
        value: W,
        start: { x: halfL + 10, y: y0, z: -halfW },
        end: { x: halfL + 10, y: y0, z: halfW },
        labelPos: { x: halfL + 20, y: y0, z: 0 },
      },
      {
        key: "h",
        code: "H",
        value: H,
        start: { x: -halfL - 12, y: y0, z: halfW },
        end: { x: -halfL - 12, y: y1, z: halfW },
        labelPos: { x: -halfL - 22, y: 0, z: halfW },
      },
    ];

    return {
      faces,
      minY: y0,
      maxY: y1,
      callouts,
      isBoxy: true,
      halfL,
      halfW,
    };
  }

  if (partType === "plant-tag") {
    const L = d1;
    const W = d2;
    const H = Math.max(3, h);
    const halfL = L / 2;
    const halfW = W / 2;
    const y0 = -H / 2;
    const baseTop = y0 + 2.4;
    const y1 = H / 2;

    const tipX = -halfL;
    const neckX = -halfL + L * 0.48;
    const headStartX = -halfL + L * 0.52;
    const headEndX = halfL;
    const tipHalfW = 2.3;
    const neckHalfW = Math.min(halfW * 0.62, 7.5);

    // 1. Ножка-колышек (клин)
    const sb0: Vec3 = { x: tipX, y: y0, z: -tipHalfW };
    const sb1: Vec3 = { x: neckX, y: y0, z: -neckHalfW };
    const sb2: Vec3 = { x: neckX, y: y0, z: neckHalfW };
    const sb3: Vec3 = { x: tipX, y: y0, z: tipHalfW };
    const st0: Vec3 = { x: tipX, y: baseTop, z: -tipHalfW };
    const st1: Vec3 = { x: neckX, y: baseTop, z: -neckHalfW };
    const st2: Vec3 = { x: neckX, y: baseTop, z: neckHalfW };
    const st3: Vec3 = { x: tipX, y: baseTop, z: tipHalfW };

    faces.push(quadFace(sb3, sb2, st2, st3));
    faces.push(quadFace(sb1, sb0, st0, st1));
    faces.push(quadFace(sb0, sb3, st3, st0));
    faces.push(quadFace(st3, st2, st1, st0, { isTop: true }));
    faces.push(quadFace(sb0, sb1, sb2, sb3));

    // 2. Переходная галтель от ножки к головке
    const tb0: Vec3 = { x: neckX, y: y0, z: -neckHalfW };
    const tb1: Vec3 = { x: headStartX, y: y0, z: -halfW };
    const tb2: Vec3 = { x: headStartX, y: y0, z: halfW };
    const tb3: Vec3 = { x: neckX, y: y0, z: neckHalfW };
    const tt0: Vec3 = { x: neckX, y: baseTop, z: -neckHalfW };
    const tt1: Vec3 = { x: headStartX, y: baseTop, z: -halfW };
    const tt2: Vec3 = { x: headStartX, y: baseTop, z: halfW };
    const tt3: Vec3 = { x: neckX, y: baseTop, z: neckHalfW };

    faces.push(quadFace(tb3, tb2, tt2, tt3));
    faces.push(quadFace(tb1, tb0, tt0, tt1));
    faces.push(quadFace(tt3, tt2, tt1, tt0, { isTop: true }));
    faces.push(quadFace(tb0, tb1, tb2, tb3));

    // 3. Основная головка бирки (база Серого цвета)
    addBoxWall(faces, headStartX, headEndX, y0, baseTop, -halfW, halfW);

    // 4. Чёрный рельеф: продольное ребро жесткости на ножке + окантовка текстовой зоны
    const rimX0 = headStartX + 1.2;
    const rimX1 = headEndX - 6.8;
    const rimZ0 = -halfW + 1.8;
    const rimZ1 = halfW - 1.8;
    const rimW = 1.2;

    const ribStartX = tipX + 7;
    const ribHalfW = 1.3;
    addBoxWall(faces, ribStartX, rimX0, baseTop, y1, -ribHalfW, ribHalfW, {
      isAccent: true,
    });
    addBoxWall(faces, rimX0, rimX1, baseTop, y1, rimZ1 - rimW, rimZ1, {
      isAccent: true,
    });
    addBoxWall(faces, rimX0, rimX1, baseTop, y1, rimZ0, rimZ0 + rimW, {
      isAccent: true,
    });
    addBoxWall(
      faces,
      rimX0,
      rimX0 + rimW,
      baseTop,
      y1,
      rimZ0 + rimW,
      rimZ1 - rimW,
      { isAccent: true },
    );
    addBoxWall(
      faces,
      rimX1 - rimW,
      rimX1,
      baseTop,
      y1,
      rimZ0 + rimW,
      rimZ1 - rimW,
      { isAccent: true },
    );

    const callouts: Callout3D[] = [
      {
        key: "d1",
        code: "L",
        value: L,
        start: { x: -halfL, y: y1 + 6, z: halfW },
        end: { x: halfL, y: y1 + 6, z: halfW },
        labelPos: { x: 0, y: y1 + 14, z: halfW },
      },
      {
        key: "d2",
        code: "W",
        value: W,
        start: { x: halfL + 8, y: y0, z: -halfW },
        end: { x: halfL + 8, y: y0, z: halfW },
        labelPos: { x: halfL + 18, y: y0, z: 0 },
      },
      {
        key: "h",
        code: "H",
        value: H,
        start: { x: -halfL - 10, y: y0, z: halfW },
        end: { x: -halfL - 10, y: y1, z: halfW },
        labelPos: { x: -halfL - 20, y: 0, z: halfW },
      },
    ];

    const baseContour = [
      sb0,
      sb1,
      tb1,
      { x: headEndX, z: -halfW },
      { x: headEndX, z: halfW },
      tb2,
      sb2,
      sb3,
    ];
    const reliefContours = [
      [
        { x: rimX0, z: rimZ0 },
        { x: rimX1, z: rimZ0 },
        { x: rimX1, z: rimZ1 },
        { x: rimX0, z: rimZ1 },
        { x: rimX0, z: ribHalfW },
        { x: ribStartX, z: ribHalfW },
        { x: ribStartX, z: -ribHalfW },
        { x: rimX0, z: -ribHalfW },
      ],
      [
        { x: rimX0 + rimW, z: rimZ0 + rimW },
        { x: rimX1 - rimW, z: rimZ0 + rimW },
        { x: rimX1 - rimW, z: rimZ1 - rimW },
        { x: rimX0 + rimW, z: rimZ1 - rimW },
      ],
    ];
    return {
      faces,
      minY: y0,
      maxY: y1,
      callouts,
      layerContoursAtY: (y) => (y <= baseTop ? [baseContour] : reliefContours),
    };
  }

  // Корпус РЭА ("din-box") или Крепление / Заглушка ("end-cap")
  const halfL = d1 / 2;
  const halfW = d2 / 2;
  const wall = Math.max(3.2, Math.min(6, Math.min(d1, d2) * 0.065));
  const y0 = -halfH;
  const y1 = halfH;
  const floorY = y0 + Math.min(5, h * 0.16);
  const ventCount =
    partType === "din-box" ? Math.max(3, Math.min(5, Math.floor(d1 / 32))) : 0;
  const ventLen = Math.min(16, Math.max(9, d1 * 0.13));
  const ventH = Math.min(2.8, Math.max(1.8, h * 0.045));
  const ventY = y0 + Math.max(7, h * 0.34);
  const ventSpan = d1 * 0.56;
  const ventSlots =
    ventCount > 0
      ? Array.from({ length: ventCount }, (_, i) => {
          const x =
            ventCount === 1
              ? 0
              : -ventSpan / 2 + (i / (ventCount - 1)) * ventSpan;
          return { x0: x - ventLen / 2, x1: x + ventLen / 2 };
        })
      : [];
  const hasVents =
    ventSlots.length > 0 && ventY > floorY + 2 && ventY + ventH < y1 - 2;

  // Дно
  addBoxWall(faces, -halfL, halfL, y0, floorY, -halfW, halfW);
  // 4 стенки корпуса
  if (hasVents) {
    addBoxWall(faces, -halfL, halfL, floorY, ventY, halfW - wall, halfW);
    addBoxWall(faces, -halfL, halfL, ventY + ventH, y1, halfW - wall, halfW);
    let segmentX0 = -halfL;
    for (const slot of ventSlots) {
      if (slot.x0 > segmentX0) {
        addBoxWall(
          faces,
          segmentX0,
          slot.x0,
          ventY,
          ventY + ventH,
          halfW - wall,
          halfW,
        );
      }
      segmentX0 = Math.max(segmentX0, slot.x1);
    }
    if (segmentX0 < halfL) {
      addBoxWall(
        faces,
        segmentX0,
        halfL,
        ventY,
        ventY + ventH,
        halfW - wall,
        halfW,
      );
    }
  } else {
    addBoxWall(faces, -halfL, halfL, floorY, y1, halfW - wall, halfW);
  }
  addBoxWall(faces, -halfL, halfL, floorY, y1, -halfW, -halfW + wall);
  addBoxWall(
    faces,
    -halfL,
    -halfL + wall,
    floorY,
    y1,
    -halfW + wall,
    halfW - wall,
  );
  addBoxWall(
    faces,
    halfL - wall,
    halfL,
    floorY,
    y1,
    -halfW + wall,
    halfW - wall,
  );

  // Угловые монтажные стойки под плату
  const postSize = Math.min(7, wall * 1.45);
  const postH = y0 + h * 0.78;
  addBoxWall(
    faces,
    -halfL + wall,
    -halfL + wall + postSize,
    floorY,
    postH,
    -halfW + wall,
    -halfW + wall + postSize,
  );
  addBoxWall(
    faces,
    halfL - wall - postSize,
    halfL - wall,
    floorY,
    postH,
    -halfW + wall,
    -halfW + wall + postSize,
  );
  addBoxWall(
    faces,
    -halfL + wall,
    -halfL + wall + postSize,
    floorY,
    postH,
    halfW - wall - postSize,
    halfW - wall,
  );
  addBoxWall(
    faces,
    halfL - wall - postSize,
    halfL - wall,
    floorY,
    postH,
    halfW - wall - postSize,
    halfW - wall,
  );

  const dinRailHalfW = DIN_RAIL_HALF_W;
  const dinBaseBottomY = y0 - DIN_BASE_DROP;
  const railTopY = dinBaseBottomY - DIN_RAIL_GAP;
  const railBottomY = railTopY - DIN_RAIL_HEIGHT;
  const hookFootTopY = railBottomY - DIN_RAIL_GAP;
  const dinBottomY = hookFootTopY - DIN_CLIP_STOCK;
  const dinTabBottomY = dinBottomY - DIN_TAB_PROTRUSION;
  const dinClipLen = Math.min(22, Math.max(14, d1 * 0.18));
  const dinClipInset = Math.min(8, Math.max(4, d1 * 0.05));
  const dinClipCenter = Math.max(0, halfL - dinClipInset - dinClipLen / 2);
  const dinBaseHalfW = dinRailHalfW + DIN_CLIP_STOCK;
  const hookZ0 = -dinRailHalfW - DIN_CLIP_STOCK;
  const hookZ1 = -dinRailHalfW;
  const hookFootZ1 = -dinRailHalfW + DIN_CLIP_REACH;
  const latchInnerZ = dinRailHalfW;
  const latchTopOuterZ = dinRailHalfW + DIN_CLIP_STOCK;
  const latchBottomOuterZ = latchTopOuterZ + DIN_LATCH_TAPER;
  const latchTabZ0 = dinRailHalfW - DIN_CLIP_REACH;

  if (partType === "din-box") {
    for (const side of [-1, 1]) {
      const cx = side * dinClipCenter;
      const x0 = cx - dinClipLen / 2;
      const x1 = cx + dinClipLen / 2;

      addBoxWall(
        faces,
        x0,
        x1,
        dinBaseBottomY,
        y0 + 0.3,
        -dinBaseHalfW,
        dinBaseHalfW,
      );

      addBoxWall(faces, x0, x1, dinBottomY, dinBaseBottomY, hookZ0, hookZ1);
      addBoxWall(faces, x0, x1, dinBottomY, hookFootTopY, hookZ1, hookFootZ1);

      addYZPrism(faces, x0, x1, [
        { y: dinBaseBottomY, z: latchInnerZ },
        { y: dinBottomY, z: latchInnerZ },
        { y: dinBottomY, z: latchBottomOuterZ },
        { y: dinBaseBottomY, z: latchTopOuterZ },
      ]);
      addBoxWall(
        faces,
        x0 + dinClipLen * 0.24,
        x1 - dinClipLen * 0.24,
        dinTabBottomY,
        dinBottomY,
        latchTabZ0,
        latchBottomOuterZ,
      );
    }

    const railLen = d1 + Math.min(30, Math.max(16, d1 * 0.22));
    const railX0 = -railLen / 2;
    const railX1 = railLen / 2;
    addBoxWall(faces, railX0, railX1, railBottomY + 2, railTopY, -7.5, 7.5, {
      isContext: true,
    });
    addBoxWall(
      faces,
      railX0,
      railX1,
      railBottomY,
      railBottomY + 2,
      -dinRailHalfW,
      -7.5,
      { isContext: true },
    );
    addBoxWall(
      faces,
      railX0,
      railX1,
      railBottomY,
      railBottomY + 2,
      7.5,
      dinRailHalfW,
      { isContext: true },
    );
  } else {
    const earW = 9;
    const earThickness = Math.min(5, h * 0.16);
    addBoxWall(
      faces,
      -halfL - earW,
      -halfL,
      y0,
      y0 + earThickness,
      -halfW * 0.45,
      halfW * 0.45,
    );
    addBoxWall(
      faces,
      halfL,
      halfL + earW,
      y0,
      y0 + earThickness,
      -halfW * 0.45,
      halfW * 0.45,
    );
  }

  const callouts: Callout3D[] = [
    {
      key: "d1",
      code: "L",
      value: d1,
      start: { x: -halfL, y: y1 + 7, z: halfW },
      end: { x: halfL, y: y1 + 7, z: halfW },
      labelPos: { x: 0, y: y1 + 15, z: halfW },
    },
    {
      key: "d2",
      code: "W",
      value: d2,
      start: { x: halfL + 10, y: y0, z: -halfW },
      end: { x: halfL + 10, y: y0, z: halfW },
      labelPos: { x: halfL + 20, y: y0, z: 0 },
    },
    {
      key: "h",
      code: "H",
      value: h,
      start: { x: -halfL - 12, y: y0, z: halfW },
      end: { x: -halfL - 12, y: y1, z: halfW },
      labelPos: { x: -halfL - 22, y: 0, z: halfW },
    },
  ];

  const rectContour = (x0: number, x1: number, z0: number, z1: number) => [
    { x: x0, z: z0 },
    { x: x1, z: z0 },
    { x: x1, z: z1 },
    { x: x0, z: z1 },
  ];

  return {
    faces,
    minY: partType === "din-box" ? dinTabBottomY : y0,
    maxY: y1,
    callouts,
    layerContoursAtY: (y) => {
      if (partType === "din-box" && y < y0) {
        const contours: Array<Array<Pick<Vec3, "x" | "z">>> = [];
        for (const side of [-1, 1]) {
          const cx = side * dinClipCenter;
          const x0 = cx - dinClipLen / 2;
          const x1 = cx + dinClipLen / 2;

          if (y >= dinTabBottomY && y < dinBottomY) {
            contours.push(
              rectContour(
                x0 + dinClipLen * 0.24,
                x1 - dinClipLen * 0.24,
                latchTabZ0,
                latchBottomOuterZ,
              ),
            );
          } else if (y >= dinBottomY && y < dinBaseBottomY) {
            contours.push(
              rectContour(
                x0,
                x1,
                hookZ0,
                y <= hookFootTopY ? hookFootZ1 : hookZ1,
              ),
            );

            const latchT = (y - dinBottomY) / (dinBaseBottomY - dinBottomY);
            contours.push(
              rectContour(
                x0,
                x1,
                latchInnerZ,
                latchBottomOuterZ +
                  latchT * (latchTopOuterZ - latchBottomOuterZ),
              ),
            );
          } else if (y >= dinBaseBottomY) {
            contours.push(rectContour(x0, x1, -dinBaseHalfW, dinBaseHalfW));
          }
        }
        return contours;
      }
      if (y < y0) return [];
      return [
        [
          { x: -halfL, z: -halfW },
          { x: halfL, z: -halfW },
          { x: halfL, z: halfW },
          { x: -halfL, z: halfW },
        ],
      ];
    },
    isBoxy: true,
    halfL,
    halfW,
  };
}

function rotatePoint(p: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = p.y * cp - z1 * sp;
  const z2 = p.y * sp + z1 * cp;

  return { x: x1, y: y2, z: z2 };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeColor(
  material: Material,
  intensity: number,
  isTop?: boolean,
  isInner?: boolean,
): string {
  const [r1, g1, b1] = parseHexRgb(material.color);
  const [r0, g0, b0] = parseHexRgb(material.shade);
  const factor = Math.min(
    1,
    Math.max(0, intensity * (isTop ? 1.15 : 1) * (isInner ? 0.72 : 1)),
  );
  const r = Math.round(r0 + (r1 - r0) * factor);
  const g = Math.round(g0 + (g1 - g0) * factor);
  const b = Math.round(b0 + (b1 - b0) * factor);
  return `rgb(${r}, ${g}, ${b})`;
}

function intersectEdgeAtY(a: Vec3, b: Vec3, cutY: number): Vec3 {
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1e-9) return { x: a.x, y: cutY, z: a.z };
  const t = (cutY - a.y) / dy;
  return {
    x: a.x + (b.x - a.x) * t,
    y: cutY,
    z: a.z + (b.z - a.z) * t,
  };
}

function clipFaceAtY(face: Face3D, cutY: number): Vec3[] | null {
  const out: Vec3[] = [];
  const verts = face.vertices;
  const n = verts.length;

  for (let i = 0; i < n; i++) {
    const curr = verts[i];
    const next = verts[(i + 1) % n];
    if (!curr || !next) continue;
    const currIn = curr.y <= cutY;
    const nextIn = next.y <= cutY;

    if (currIn) out.push(curr);
    if (currIn !== nextIn) out.push(intersectEdgeAtY(curr, next, cutY));
  }

  return out.length > 0 ? out : null;
}

const RENDER_MODES: readonly {
  id: ViewportRenderMode;
  label: string;
  icon: typeof Box;
}[] = [
  { id: "solid", label: "Solid", icon: Box },
  { id: "wireframe", label: "Wireframe", icon: Grid3X3 },
  { id: "layers", label: "Слои", icon: Layers },
];

const CANVAS_PALETTES = {
  light: {
    bg: "#F6F7F9",
    bgRgb: "246, 247, 249",
    brand: "#FF570A",
    brandRgb: "255, 87, 10",
    brandForeground: "#1B120A",
    cyan: "#586270",
    cyanRgb: "88, 98, 112",
    ink: "#16181D",
    inkRgb: "22, 24, 29",
    ready: "#087F5B",
    surfaceRgb: "255, 255, 255",
    borderRgb: "183, 190, 200",
    wireframeFill: "rgba(255, 255, 255, 0.48)",
    accentFace: "rgb(233, 236, 240)",
    contextFace: "rgb(148, 156, 164)",
  },
  dark: {
    bg: "#101113",
    bgRgb: "16, 17, 19",
    brand: "#FF7033",
    brandRgb: "255, 112, 51",
    brandForeground: "#101113",
    cyan: "#A0A7B2",
    cyanRgb: "160, 167, 178",
    ink: "#F5F6F7",
    inkRgb: "245, 246, 247",
    ready: "#10B981",
    surfaceRgb: "25, 27, 30",
    borderRgb: "48, 51, 56",
    wireframeFill: "rgba(16, 17, 19, 0.32)",
    accentFace: "rgb(25, 27, 30)",
    contextFace: "rgb(118, 126, 136)",
  },
} as const;

const rgba = (rgb: string, alpha: number) => `rgba(${rgb}, ${alpha})`;

export function CadViewport3D() {
  const {
    partType,
    dimensions,
    materialId,
    labelText,
    activeDimension,
    renderMode,
    setRenderMode,
  } = useCalculator();
  const { resolvedTheme } = useTheme();
  const canvasPalette = CANVAS_PALETTES[resolvedTheme];

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef({ yaw: -0.62, pitch: 0.44 });
  const displayed = useRef({ partType, dimensions });
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
  }>({ active: false, pointerId: null, lastX: 0, lastY: 0 });

  const [isPrinting, setIsPrinting] = useState(false);
  const [printProgress, setPrintProgress] = useState(1);
  const [viewportVersion, setViewportVersion] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const printStartRef = useRef<number | null>(null);

  const material = MATERIALS.find((m) => m.id === materialId) ?? MATERIALS[0];
  const part = PART_TYPES.find((p) => p.id === partType) ?? PART_TYPES[0];
  const printHeight =
    dimensions.h + (partType === "din-box" ? DIN_CLIP_EXTRA_HEIGHT : 0);
  const totalLayers = Math.max(10, Math.round(printHeight / 0.2));
  const currentLayer = Math.max(
    1,
    Math.min(totalLayers, Math.round(printProgress * totalLayers)),
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Анимация послойной печати
  useEffect(() => {
    if (prefersReducedMotion) {
      if (isPrinting) {
        setIsPrinting(false);
        setPrintProgress(1);
      }
      return;
    }
    if (!isPrinting) return;
    let rafId = 0;
    const durationMs = 5600;

    const tick = (now: number) => {
      if (printStartRef.current === null) {
        printStartRef.current = now;
      }
      const elapsed = now - printStartRef.current;
      const nextProgress = Math.min(1, Math.max(0.03, elapsed / durationMs));
      setPrintProgress(nextProgress);

      if (nextProgress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setIsPrinting(false);
        printStartRef.current = null;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPrinting, prefersReducedMotion]);

  function togglePrintSimulation() {
    if (isPrinting) {
      setIsPrinting(false);
      printStartRef.current = null;
      setPrintProgress(1);
      return;
    }
    if (prefersReducedMotion) {
      setPrintProgress(1);
      return;
    }
    printStartRef.current = null;
    setPrintProgress(0.03);
    setIsPrinting(true);
  }

  function resetCamera() {
    rotationRef.current = { yaw: -0.62, pitch: 0.44 };
    setIsPrinting(false);
    setPrintProgress(1);
    setViewportVersion((v) => v + 1);
  }

  // Основной рендер-цикл High-DPI Canvas
  // biome-ignore lint/correctness/useExhaustiveDependencies: viewportVersion — искусственный триггер перерисовки после сброса ракурса
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mono = getComputedStyle(canvas).fontFamily;
    let frameId = 0;
    const from = displayed.current.dimensions;
    const animateSize =
      displayed.current.partType === partType &&
      from !== dimensions &&
      !isPrinting &&
      !prefersReducedMotion;
    const started = performance.now();

    const render = (timestamp: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(300, Math.floor(rect.width));
      const height = Math.max(300, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Радиальная подсветка рабочего стола
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.52,
        15,
        width * 0.5,
        height * 0.52,
        width * 0.62,
      );
      bgGrad.addColorStop(0, rgba(canvasPalette.cyanRgb, 0.07));
      bgGrad.addColorStop(
        0.55,
        rgba(canvasPalette.borderRgb, resolvedTheme === "light" ? 0.16 : 0.25),
      );
      bgGrad.addColorStop(1, rgba(canvasPalette.bgRgb, 0));
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const { yaw, pitch } = rotationRef.current;
      const progress = animateSize
        ? Math.min(1, Math.max(0, (timestamp - started) / 240))
        : 1;
      const interpolate = (key: DimensionKey) =>
        dimensions[key] + (from[key] - dimensions[key]) * (1 - progress) ** 3;
      const size =
        progress === 1
          ? dimensions
          : {
              d1: interpolate("d1"),
              d2: interpolate("d2"),
              h: interpolate("h"),
            };
      displayed.current = { partType, dimensions: size };
      const geometry = buildGeometry(partType, size);

      // Авто-масштаб под габарит детали
      const maxSpan = Math.max(size.d1, size.d2, size.h, 55);
      const scale = Math.min(width, height) / (maxSpan * 2.15);
      const centerX = width * 0.5;
      const centerY = height * 0.51;

      const project = (pt: Vec3) => {
        const r = rotatePoint(pt, yaw, pitch);
        const perspective = 1 + r.z / (maxSpan * 5.5);
        return {
          x: centerX + r.x * scale * perspective,
          y: centerY - r.y * scale * perspective,
          z: r.z,
        };
      };

      // 1. Отрисовка координатной сетки печатного стола (на уровне minY)
      const bedY = geometry.minY;
      const gridHalf = Math.max(size.d1, size.d2) * 0.78;
      const gridSteps = 6;
      ctx.lineWidth = 1;
      for (let i = -gridSteps; i <= gridSteps; i++) {
        const offset = (i / gridSteps) * gridHalf;
        const p1 = project({ x: -gridHalf, y: bedY, z: offset });
        const p2 = project({ x: gridHalf, y: bedY, z: offset });
        const p3 = project({ x: offset, y: bedY, z: -gridHalf });
        const p4 = project({ x: offset, y: bedY, z: gridHalf });

        ctx.strokeStyle =
          i === 0
            ? rgba(canvasPalette.cyanRgb, 0.28)
            : rgba(
                canvasPalette.borderRgb,
                resolvedTheme === "light" ? 0.38 : 0.65,
              );
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.moveTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.stroke();
      }

      // 2. Высота активного слоя при печати
      const activeCutY =
        geometry.minY + (geometry.maxY - geometry.minY) * printProgress;
      const shouldClip = isPrinting && printProgress < 1;

      // Вспомогательная отрисовка контура сечения на высоте y
      const drawLayerContour = (
        ly: number,
        strokeStyle: string,
        lineWidth: number,
      ) => {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();

        if (geometry.layerContoursAtY) {
          for (const contour of geometry.layerContoursAtY(ly)) {
            contour.forEach(({ x, z }, index) => {
              const p = project({ x, y: ly, z });
              if (index === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
          }
        } else if (
          geometry.isBoxy &&
          geometry.halfL != null &&
          geometry.halfW != null
        ) {
          const corners = [
            { x: -geometry.halfL, y: ly, z: -geometry.halfW },
            { x: geometry.halfL, y: ly, z: -geometry.halfW },
            { x: geometry.halfL, y: ly, z: geometry.halfW },
            { x: -geometry.halfL, y: ly, z: geometry.halfW },
          ];
          for (let k = 0; k <= corners.length; k++) {
            const corner = corners[k % corners.length];
            if (!corner) continue;
            const p = project(corner);
            if (k === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
        } else if (geometry.layerRadiusAtY) {
          const r = geometry.layerRadiusAtY(ly);
          const segs = 28;
          for (let k = 0; k <= segs; k++) {
            const ang = (k / segs) * Math.PI * 2;
            const p = project({
              x: Math.cos(ang) * r,
              y: ly,
              z: Math.sin(ang) * r,
            });
            if (k === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
        }

        ctx.stroke();
      };

      // 3. Отсечение и сортировка полигонов (алгоритм художника)
      const lightDir = normalize({ x: -0.45, y: 0.75, z: 0.55 });
      const preparedFaces = geometry.faces
        .map((face) => {
          if (face.isContext && isPrinting) return null;
          const clipped = shouldClip
            ? clipFaceAtY(face, activeCutY)
            : [...face.vertices];
          if (!clipped || clipped.length < 3) return null;

          const projected = clipped.map(project);
          const avgZ =
            projected.reduce((sum, p) => sum + p.z, 0) / projected.length;
          const rotNormal = rotatePoint(face.normal, yaw, pitch);
          const intensity = Math.max(
            0.18,
            dot(rotNormal, lightDir) * 0.65 + 0.45,
          );
          return {
            face,
            projected,
            avgZ,
            intensity,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => a.avgZ - b.avgZ);

      // 4. Отрисовка 3D-граней детали
      for (const item of preparedFaces) {
        const projected = item.projected;
        if (projected.length < 3) continue;

        ctx.beginPath();
        for (let k = 0; k < projected.length; k++) {
          const p = projected[k];
          if (!p) continue;
          if (k === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();

        if (renderMode === "wireframe") {
          ctx.fillStyle = canvasPalette.wireframeFill;
          ctx.fill();
          ctx.strokeStyle = item.face.isAccent
            ? rgba(canvasPalette.brandRgb, 0.85)
            : rgba(canvasPalette.cyanRgb, 0.65);
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (renderMode === "layers") {
          ctx.fillStyle = item.face.isContext
            ? canvasPalette.contextFace
            : item.face.isAccent
              ? canvasPalette.accentFace
              : shadeColor(
                  material,
                  item.intensity * 0.85,
                  item.face.isTop,
                  item.face.isInner,
                );
          ctx.fill();
          ctx.strokeStyle = rgba(canvasPalette.brandRgb, 0.42);
          ctx.lineWidth = 0.9;
          ctx.stroke();
        } else {
          // Solid режим
          ctx.fillStyle = item.face.isContext
            ? canvasPalette.contextFace
            : item.face.isAccent
              ? canvasPalette.accentFace
              : shadeColor(
                  material,
                  item.intensity,
                  item.face.isTop,
                  item.face.isInner,
                );
          ctx.fill();
          ctx.strokeStyle = item.face.isAccent
            ? rgba(canvasPalette.cyanRgb, 0.32)
            : "carbon" in material && material.carbon
              ? rgba(canvasPalette.cyanRgb, 0.16)
              : rgba(canvasPalette.inkRgb, 0.14);
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      }

      // 4b. Проекция рельефной надписи и отверстия подвеса для "plant-tag"
      if (partType === "plant-tag" && activeCutY >= geometry.maxY - 0.15) {
        const L = size.d1;
        const halfL = L / 2;
        const headStartX = -halfL + L * 0.52;
        const headEndX = halfL;
        const rimX0 = headStartX + 1.2;
        const rimX1 = headEndX - 6.8;
        const topY = geometry.maxY + 0.1;

        // Крепежное отверстие Ø 3.4 мм в головке
        const holeCenter = project({
          x: headEndX - 3.6,
          y: topY,
          z: 0,
        });
        ctx.fillStyle = canvasPalette.bg;
        ctx.strokeStyle = canvasPalette.cyan;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(
          holeCenter.x,
          holeCenter.y,
          Math.max(2.5, 1.7 * scale),
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();

        // Проекция текста вдоль оси X головки бирки
        const cleanLabel = normalizePlantTagLabel(labelText);
        if (Math.sin(pitch) > 0.15) {
          const pLeft = project({ x: rimX0 + 3, y: topY, z: 0 });
          const pRight = project({ x: rimX1 - 3, y: topY, z: 0 });
          const angle = Math.atan2(pRight.y - pLeft.y, pRight.x - pLeft.x);
          const spanPx = Math.hypot(pRight.x - pLeft.x, pRight.y - pLeft.y);
          ctx.save();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 2.4;
          for (let fontSizePx = 18; fontSizePx >= 6; fontSizePx--) {
            ctx.font = `500 ${fontSizePx}px ${mono}`;
            const metrics = ctx.measureText(cleanLabel);
            const inkWidth =
              2 *
              Math.max(
                metrics.actualBoundingBoxLeft,
                metrics.actualBoundingBoxRight,
                metrics.width / 2,
              );
            if (inkWidth + ctx.lineWidth > spanPx) continue;

            ctx.translate((pLeft.x + pRight.x) / 2, (pLeft.y + pRight.y) / 2);
            ctx.rotate(angle);
            ctx.strokeStyle = canvasPalette.bg;
            ctx.strokeText(cleanLabel, 0, 0);
            ctx.fillStyle =
              renderMode === "wireframe"
                ? canvasPalette.cyan
                : canvasPalette.ink;
            ctx.fillText(cleanLabel, 0, 0);
            break;
          }
          ctx.restore();
        }
      }

      // Горизонтальные изолинии слоев для режима "Слои" или во время печати
      if (renderMode === "layers" || isPrinting) {
        const sliceCount = 16;
        const sliceColor =
          renderMode === "layers"
            ? rgba(canvasPalette.brandRgb, 0.5)
            : rgba(canvasPalette.brandRgb, 0.28);

        for (let s = 1; s <= sliceCount; s++) {
          const ly =
            geometry.minY + ((geometry.maxY - geometry.minY) * s) / sliceCount;
          if (ly > activeCutY) break;
          drawLayerContour(ly, sliceColor, 1);
        }
      }

      // 5. Анимация активного сопла (#FF7033) при послойной печати
      if (isPrinting && printProgress < 1) {
        const nozzleAngle = timestamp * 0.0065;
        const orbitR = Math.max(dimensions.d1, dimensions.d2) * 0.36;
        const nozzleWorld: Vec3 = {
          x: Math.cos(nozzleAngle) * orbitR,
          y: activeCutY,
          z: Math.sin(nozzleAngle) * orbitR,
        };
        const nozzlePt = project(nozzleWorld);
        const nozzleTopPt = project({
          x: nozzleWorld.x,
          y: activeCutY + Math.max(14, dimensions.h * 0.25),
          z: nozzleWorld.z,
        });

        // Контур активного слоя по реальному сечению
        drawLayerContour(activeCutY, canvasPalette.brand, 2);

        // Корпус хотэнда/сопла
        ctx.strokeStyle = canvasPalette.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(nozzleTopPt.x, nozzleTopPt.y);
        ctx.lineTo(nozzlePt.x, nozzlePt.y);
        ctx.stroke();

        // Свечение точки экструзии #FF7033
        const glow = ctx.createRadialGradient(
          nozzlePt.x,
          nozzlePt.y,
          1,
          nozzlePt.x,
          nozzlePt.y,
          20,
        );
        glow.addColorStop(0, "rgba(255, 255, 255, 1)");
        glow.addColorStop(0.3, rgba(canvasPalette.brandRgb, 0.95));
        glow.addColorStop(1, rgba(canvasPalette.brandRgb, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(nozzlePt.x, nozzlePt.y, 20, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Динамические CAD-выноски размеров поверх вьюпорта
      ctx.font = `500 11px ${mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const callout of geometry.callouts) {
        const isHighlighted = activeDimension === callout.key;
        const pStart = project(callout.start);
        const pEnd = project(callout.end);
        const pLabel = project(callout.labelPos);
        const color = isHighlighted ? canvasPalette.brand : canvasPalette.cyan;

        ctx.strokeStyle = color;
        ctx.lineWidth = isHighlighted ? 1.8 : 1.15;
        ctx.setLineDash(isHighlighted ? [] : [4, 3]);
        ctx.beginPath();
        ctx.moveTo(pStart.x, pStart.y);
        ctx.lineTo(pEnd.x, pEnd.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Точки-маркеры на концах размерной линии
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pStart.x, pStart.y, isHighlighted ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.arc(pEnd.x, pEnd.y, isHighlighted ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();

        // Плашка с числом в мм
        const text = `${callout.code}: ${Math.round(callout.value)} мм`;
        const metrics = ctx.measureText(text);
        const badgeW = metrics.width + 14;
        const badgeH = 22;

        ctx.fillStyle = isHighlighted
          ? rgba(canvasPalette.brandRgb, 0.95)
          : rgba(canvasPalette.bgRgb, 0.88);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(
          pLabel.x - badgeW / 2,
          pLabel.y - badgeH / 2,
          badgeW,
          badgeH,
          6,
        );
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isHighlighted
          ? canvasPalette.brandForeground
          : canvasPalette.ink;
        ctx.fillText(text, pLabel.x, pLabel.y);
      }

      // 7. Индикатор осей X / Y / Z в левом нижнем углу вьюпорта
      const gizmoOrigin = { x: 46, y: height - 44 };
      const axisLen = 24;
      const axes: readonly { label: string; vec: Vec3; color: string }[] = [
        { label: "X", vec: { x: 1, y: 0, z: 0 }, color: canvasPalette.brand },
        { label: "Y", vec: { x: 0, y: 0, z: 1 }, color: canvasPalette.cyan },
        { label: "Z", vec: { x: 0, y: 1, z: 0 }, color: canvasPalette.ready },
      ];

      ctx.font = `500 10px ${mono}`;
      for (const axis of axes) {
        const r = rotatePoint(axis.vec, yaw, pitch);
        const ex = gizmoOrigin.x + r.x * axisLen;
        const ey = gizmoOrigin.y - r.y * axisLen;

        ctx.strokeStyle = axis.color;
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(gizmoOrigin.x, gizmoOrigin.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.fillStyle = axis.color;
        ctx.fillText(
          axis.label,
          gizmoOrigin.x + r.x * (axisLen + 10),
          gizmoOrigin.y - r.y * (axisLen + 10),
        );
      }

      ctx.restore();

      if (isPrinting || progress < 1) {
        frameId = window.requestAnimationFrame(render);
      }
    };

    frameId = window.requestAnimationFrame(render);
    const onResize = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(render);
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
    };
  }, [
    partType,
    dimensions,
    material,
    labelText,
    activeDimension,
    renderMode,
    isPrinting,
    printProgress,
    viewportVersion,
    prefersReducedMotion,
    canvasPalette,
    resolvedTheme,
  ]);

  return (
    <div className="relative flex flex-col overflow-hidden rounded-2xl border border-lab-border bg-lab-surface shadow-none">
      {/* Верхняя панель CAD-вьюпорта */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-lab-border bg-lab-bg/75 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center rounded-md border border-lab-cyan/30 bg-lab-cyan/10 px-2 py-0.5 font-mono text-[11px] font-medium text-lab-cyan">
            CAD PREVIEW
          </span>
          <span className="font-mono text-xs text-lab-muted tabular-nums">
            {part.code}
          </span>
          <span className="hidden font-mono text-xs text-lab-muted sm:inline">
            · {part.tolerance}
          </span>
        </div>

        {/* Переключатель режимов Solid / Wireframe / Слои */}
        <fieldset
          aria-label="Режим отображения 3D-модели"
          className="flex items-center rounded-lg border border-lab-border bg-lab-bg p-0.5"
        >
          {RENDER_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = renderMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() => setRenderMode(mode.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-xs transition-all duration-240 outline-none focus-visible:ring-2 focus-visible:ring-lab-cyan",
                  active
                    ? "bg-lab-surface text-lab-cyan shadow-sm"
                    : "text-lab-muted hover:text-lab-text",
                )}
              >
                <Icon className="size-3.5" />
                {mode.label}
              </button>
            );
          })}
        </fieldset>
      </div>

      {/* Интерактивный High-DPI 3D Canvas */}
      <div className="relative h-[360px] w-full select-none sm:h-[430px] lg:h-[470px]">
        <canvas
          ref={canvasRef}
          aria-label={`Интерактивный 3D CAD-вьюпорт: ${part.label}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              active: true,
              pointerId: e.pointerId,
              lastX: e.clientX,
              lastY: e.clientY,
            };
          }}
          onPointerMove={(e) => {
            if (
              !dragRef.current.active ||
              e.pointerId !== dragRef.current.pointerId
            ) {
              return;
            }
            const dx = e.clientX - dragRef.current.lastX;
            const dy = e.clientY - dragRef.current.lastY;
            dragRef.current.lastX = e.clientX;
            dragRef.current.lastY = e.clientY;
            rotationRef.current = {
              yaw: rotationRef.current.yaw + dx * 0.011,
              pitch: Math.max(
                -0.25,
                Math.min(1.15, rotationRef.current.pitch + dy * 0.009),
              ),
            };
            setViewportVersion((v) => v + 1);
          }}
          onPointerUp={(e) => {
            if (
              !dragRef.current.active ||
              e.pointerId !== dragRef.current.pointerId
            ) {
              return;
            }
            e.currentTarget.releasePointerCapture(e.pointerId);
            dragRef.current = {
              ...dragRef.current,
              active: false,
              pointerId: null,
            };
            setViewportVersion((v) => v + 1);
          }}
          onPointerCancel={(e) => {
            if (
              !dragRef.current.active ||
              e.pointerId !== dragRef.current.pointerId
            ) {
              return;
            }
            e.currentTarget.releasePointerCapture(e.pointerId);
            dragRef.current = {
              ...dragRef.current,
              active: false,
              pointerId: null,
            };
            setViewportVersion((v) => v + 1);
          }}
          className="h-full w-full cursor-grab touch-none font-mono active:cursor-grabbing"
        />

        {/* HUD телеметрии слоя и прогресса печати */}
        <div className="pointer-events-none absolute top-3.5 right-3.5 hidden sm:flex flex-col items-end gap-1.5 rounded-xl border border-lab-border bg-lab-bg/90 px-3 py-2 backdrop-blur-md">
          <div className="flex items-center gap-2 font-mono text-[11px] text-lab-muted">
            <span
              className={cn(
                "size-2 rounded-full",
                isPrinting
                  ? "animate-pulse bg-brand shadow-[0_0_8px_var(--brand)]"
                  : "bg-lab-ready",
              )}
            />
            <span>{isPrinting ? "G-CODE T0: 255 °C" : "ГОТОВО К ПЕЧАТИ"}</span>
          </div>
          <div className="font-mono text-xs font-semibold text-lab-text tabular-nums">
            Слой {currentLayer} / {totalLayers}{" "}
            <span className="text-lab-cyan">
              ({Math.round(printProgress * 100)}%)
            </span>
          </div>
          <div className="h-1 w-32 overflow-hidden rounded-full bg-lab-border">
            <div
              className="h-full w-(--print-progress) bg-brand transition-[width] duration-150"
              style={
                {
                  "--print-progress": `${Math.round(printProgress * 100)}%`,
                } as CSSProperties
              }
            />
          </div>
        </div>

        {/* Подсказка вращения */}
        <div className="pointer-events-none absolute top-3.5 left-3.5 hidden rounded-lg border border-lab-border/80 bg-lab-bg/80 px-2.5 py-1 font-mono text-[11px] text-lab-muted sm:block">
          ЛКМ / Тач — вращение 360° · Материал:{" "}
          <span className="text-lab-text">{material.code}</span>
        </div>
      </div>

      {/* Нижняя панель управления симуляцией послойной печати */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-lab-border bg-lab-bg/75 px-4 py-3">
        <div className="flex items-center gap-3 font-mono text-xs text-lab-muted tabular-nums">
          <span>
            Шаг слоя: <strong className="text-lab-text">0.20 мм</strong>
          </span>
          <span className="text-lab-border">|</span>
          <span>
            Сопло: <strong className="text-brand-soft">0.4 мм</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetCamera}
            aria-label="Сбросить ракурс 3D-модели"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-lab-border bg-lab-surface px-2.5 font-mono text-xs text-lab-muted transition-colors hover:border-lab-muted/50 hover:text-lab-text"
          >
            <RotateCcw className="size-3.5" />
            Сброс
          </button>
          <button
            type="button"
            onClick={togglePrintSimulation}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 font-mono text-xs font-medium transition-all duration-240 outline-none focus-visible:ring-2 focus-visible:ring-brand",
              isPrinting
                ? "border-brand bg-brand/15 text-brand-soft"
                : "border-brand/60 bg-brand/10 text-lab-text hover:border-brand hover:bg-brand/20",
            )}
          >
            {isPrinting ? (
              <>
                <Pause className="size-3.5 text-brand-soft" />
                Остановить печать
              </>
            ) : (
              <>
                <Play className="size-3.5 text-brand-soft" />
                Послойная печать
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
