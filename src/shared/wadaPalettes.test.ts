import { describe, expect, it } from "vitest";
import {
  getWadaPalette,
  normalizePaletteId,
  WADA_PALETTES,
} from "./wadaPalettes";

describe("wadaPalettes", () => {
  it("exposes Paper Default plus 5 curated Wada Vol. 1 palettes with 4 hex swatches each", () => {
    expect(WADA_PALETTES).toHaveLength(6);
    expect(WADA_PALETTES.map((p) => p.id)).toEqual([
      "default",
      "wada-263",
      "wada-348",
      "wada-285",
      "wada-214",
      "wada-253",
    ]);

    for (const palette of WADA_PALETTES) {
      expect(palette.swatches).toHaveLength(4);
      for (const hex of palette.swatches) {
        expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }
  });

  it("normalizes unknown, null, and empty values safely to default", () => {
    expect(normalizePaletteId("wada-263")).toBe("wada-263");
    expect(normalizePaletteId("wada-348")).toBe("wada-348");
    expect(normalizePaletteId("wada-285")).toBe("wada-285");
    expect(normalizePaletteId("wada-214")).toBe("wada-214");
    expect(normalizePaletteId("wada-253")).toBe("wada-253");
    expect(normalizePaletteId("default")).toBe("default");
    expect(normalizePaletteId(null)).toBe("default");
    expect(normalizePaletteId(undefined)).toBe("default");
    expect(normalizePaletteId("")).toBe("default");
    expect(normalizePaletteId("unknown-999")).toBe("default");
  });

  it("returns exact palette metadata by id", () => {
    const p = getWadaPalette("wada-263");
    expect(p.code).toBe("#263");
    expect(p.swatches).toEqual(["#ae5224", "#eeb480", "#b5decc", "#34454c"]);
  });
});
