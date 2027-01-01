import {
  type FilamentColorId,
  MAX_LAYER_COLOR_CHANGES,
  type PrintColorConfig,
  sortedLayerChanges,
} from "@paramlab/validators";

export interface ParsedPrintColorInstruction {
  baseColor: FilamentColorId | null;
  reliefColor: FilamentColorId | null;
  colorCount: number;
}

export type PrintColorInstructionApplication =
  | {
      ok: true;
      config: PrintColorConfig;
      baseColor: FilamentColorId | null;
      reliefColor: FilamentColorId | null;
      layer: number | null;
    }
  | {
      ok: false;
      reason: "no-colors" | "no-relief-boundary" | "ambiguous-color";
      parsed: ParsedPrintColorInstruction;
    };

const COLOR_FORMS: [RegExp, FilamentColorId][] = [
  [/^(?:бел|молочн)(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "white"],
  [/^ч[её]рн(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "black"],
  [/^сер(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "gray"],
  [
    /^(?:(?:красн|ал)(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)|ал[аоы]?)$/,
    "red",
  ],
  [/^оранжев(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "orange"],
  [/^ж[её]лт(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "yellow"],
  [/^зел[её]н(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "green"],
  [
    /^(?:син(?:ий|яя|ее|ие|его|ему|им|ем|юю|ей|их|ими)|голуб(?:ой|ая|ое|ые|ого|ому|ым|ом|ую|ых|ыми))$/,
    "blue",
  ],
  [/^фиолетов(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "purple"],
  [/^натуральн(?:ый|ая|ое|ые|ого|ому|ым|ом|ую|ой|ых|ыми)$/, "natural"],
];

interface Token {
  text: string;
  index: number;
  end: number;
}

function tokens(input: string): Token[] {
  return [...input.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({
    text: match[0],
    index: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
  }));
}

function colorForToken(token: string): FilamentColorId | null {
  return COLOR_FORMS.find(([pattern]) => pattern.test(token))?.[1] ?? null;
}

function roleForToken(token: string): "base" | "relief" | null {
  if (
    token.startsWith("основ") ||
    token.startsWith("баз") ||
    token.startsWith("низ") ||
    token.startsWith("ниж") ||
    token === "фон" ||
    token.startsWith("фонов")
  ) {
    return "base";
  }
  if (
    token.startsWith("рельеф") ||
    token.startsWith("верх") ||
    token.startsWith("узор") ||
    token.startsWith("рисун") ||
    token.startsWith("надпис") ||
    token.startsWith("текст")
  ) {
    return "relief";
  }
  return null;
}

export function parsePrintColorInstruction(
  input: string,
): ParsedPrintColorInstruction {
  const items = tokens(input).map((token) => ({
    ...token,
    color: colorForToken(token.text),
    role: roleForToken(token.text),
  }));
  // Negated instructions are ambiguous for this small parser.
  if (
    items.some(
      ({ text }) =>
        text === "не" ||
        text === "ни" ||
        (text.startsWith("не") && colorForToken(text.slice(2)) !== null),
    )
  ) {
    return { baseColor: null, reliefColor: null, colorCount: 0 };
  }
  const colors = items.filter((item) => item.color != null);
  const roles = items.filter((item) => item.role != null);
  const pairs: {
    colorIndex: number;
    roleIndex: number;
    distance: number;
  }[] = [];
  for (const [colorIndex, color] of colors.entries()) {
    for (const [roleIndex, role] of roles.entries()) {
      const start = Math.min(color.end, role.end);
      const end = Math.max(color.index, role.index);
      if (end - start <= 48 && !/[,.;!?\n]/.test(input.slice(start, end))) {
        pairs.push({ colorIndex, roleIndex, distance: end - start });
      }
    }
  }
  pairs.sort((a, b) => a.distance - b.distance);

  const assignedColors = new Set<number>();
  const assignedRoles = new Set<number>();
  let baseColor: FilamentColorId | null = null;
  let reliefColor: FilamentColorId | null = null;
  for (const pair of pairs) {
    if (
      assignedColors.has(pair.colorIndex) ||
      assignedRoles.has(pair.roleIndex)
    ) {
      continue;
    }
    const color = colors[pair.colorIndex]?.color;
    const role = roles[pair.roleIndex]?.role;
    if (!color || !role) continue;
    assignedColors.add(pair.colorIndex);
    assignedRoles.add(pair.roleIndex);
    if (role === "base" && !baseColor) baseColor = color;
    if (role === "relief" && !reliefColor) reliefColor = color;
  }

  const orderedColors = [
    ...new Set(colors.map((color) => color.color).filter(Boolean)),
  ] as FilamentColorId[];
  if (roles.length === 0 && orderedColors.length >= 2) {
    baseColor = orderedColors[0] ?? null;
    reliefColor = orderedColors[1] ?? null;
  }

  return {
    baseColor,
    reliefColor,
    colorCount: orderedColors.length,
  };
}

export function applyPrintColorInstruction(
  config: PrintColorConfig,
  input: string,
  fallbackReliefLayer: number | null,
  targetReliefLayer?: number | null,
): PrintColorInstructionApplication {
  const parsed = parsePrintColorInstruction(input);
  if (parsed.colorCount === 0) {
    return { ok: false, reason: "no-colors", parsed };
  }
  if (!parsed.baseColor && !parsed.reliefColor) {
    return { ok: false, reason: "ambiguous-color", parsed };
  }

  let layer: number | null = null;
  let layerChanges = config.layerChanges;
  if (parsed.reliefColor) {
    const changes = sortedLayerChanges(config);
    layer = targetReliefLayer ?? changes[0]?.layer ?? fallbackReliefLayer;
    if (layer == null) {
      return { ok: false, reason: "no-relief-boundary", parsed };
    }
    const rest = changes.filter((change) => change.layer !== layer);
    if (rest.length >= MAX_LAYER_COLOR_CHANGES) {
      return { ok: false, reason: "no-relief-boundary", parsed };
    }
    layerChanges = sortedLayerChanges({
      ...config,
      layerChanges: [{ layer, color: parsed.reliefColor }, ...rest],
    });
  }

  return {
    ok: true,
    config: {
      ...config,
      baseColor: parsed.baseColor ?? config.baseColor,
      layerChanges,
    },
    baseColor: parsed.baseColor,
    reliefColor: parsed.reliefColor,
    layer,
  };
}
