import {
  type FilamentColorId,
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

const SCARLET_TOKENS = new Set([
  "ал",
  "ала",
  "ало",
  "алы",
  "алый",
  "алая",
  "алое",
  "алые",
  "алого",
  "алому",
  "алым",
  "алом",
  "алых",
]);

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
  if (token.startsWith("бел") || token.startsWith("молочн")) return "white";
  if (/^ч[её]рн/.test(token)) return "black";
  if (token.startsWith("сер")) return "gray";
  if (token.startsWith("красн") || SCARLET_TOKENS.has(token)) {
    return "red";
  }
  if (token.startsWith("оранжев")) return "orange";
  if (/^ж[её]лт/.test(token)) return "yellow";
  if (/^зел[её]н/.test(token)) return "green";
  if (token.startsWith("син") || token.startsWith("голуб")) return "blue";
  if (token.startsWith("фиолетов")) return "purple";
  if (token.startsWith("натуральн")) return "natural";
  return null;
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
  const colors = items.filter((item) => item.color != null);
  const roles = items.filter((item) => item.role != null);
  const pairs: {
    colorIndex: number;
    roleIndex: number;
    distance: number;
  }[] = [];
  for (const [colorIndex, color] of colors.entries()) {
    for (const [roleIndex, role] of roles.entries()) {
      const distance =
        color.index >= role.end
          ? color.index - role.end
          : role.index - color.end;
      if (distance <= 48) pairs.push({ colorIndex, roleIndex, distance });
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
  if (!baseColor && !reliefColor && orderedColors.length >= 2) {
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
    const first = changes[0];
    layer = first?.layer ?? fallbackReliefLayer;
    if (layer == null) {
      return { ok: false, reason: "no-relief-boundary", parsed };
    }
    const rest = changes.slice(1).filter((change) => change.layer !== layer);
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
