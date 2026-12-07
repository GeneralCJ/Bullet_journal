export type WadaPaletteId =
  | "default"
  | "wada-263"
  | "wada-348"
  | "wada-285"
  | "wada-214"
  | "wada-253";

export interface WadaPaletteDefinition {
  id: WadaPaletteId;
  code: string;
  name: string;
  subtitle: string;
  swatches: [string, string, string, string];
}

export const WADA_PALETTES: readonly WadaPaletteDefinition[] = [
  {
    id: "default",
    code: "Base",
    name: "Paper Default",
    subtitle: "Original Cotton Paper & Night Desk",
    swatches: ["#faf7f2", "#f4efe6", "#2b4c7e", "#5e584f"],
  },
  {
    id: "wada-263",
    code: "#263",
    name: "Terracotta & Slate",
    subtitle: "Burnt Sienna · Cinnamon · Turquoise · Slate",
    swatches: ["#ae5224", "#eeb480", "#b5decc", "#34454c"],
  },
  {
    id: "wada-348",
    code: "#348",
    name: "Olive & Plum",
    subtitle: "Slate Olive · Cossack Green · Olive Buff · Cotinga Plum",
    swatches: ["#253122", "#437742", "#c1c494", "#501345"],
  },
  {
    id: "wada-285",
    code: "#285",
    name: "Peach & Seafoam",
    subtitle: "Peach Red · Burnt Sienna · Brown Drab · Turquoise",
    swatches: ["#f15a30", "#ae5224", "#b59392", "#b5decc"],
  },
  {
    id: "wada-214",
    code: "#214",
    name: "Indigo & Coral",
    subtitle: "Deep Indigo · Coral Red · Naples Yellow · King's Blue",
    swatches: ["#051230", "#f58e84", "#fbe6a0", "#a7d4e4"],
  },
  {
    id: "wada-253",
    code: "#253",
    name: "Plum & Apricot",
    subtitle: "Cotinga Purple · Apricot Orange · Lemon · Slate",
    swatches: ["#501345", "#f18f44", "#f9ee28", "#34454c"],
  },
];

const VALID_PALETTE_IDS = new Set<string>(WADA_PALETTES.map((p) => p.id));

export function normalizePaletteId(
  raw: string | null | undefined
): WadaPaletteId {
  if (raw && VALID_PALETTE_IDS.has(raw)) {
    return raw as WadaPaletteId;
  }
  return "default";
}

export function getWadaPalette(id: WadaPaletteId): WadaPaletteDefinition {
  return WADA_PALETTES.find((p) => p.id === id) ?? WADA_PALETTES[0];
}
