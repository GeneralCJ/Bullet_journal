import { describe, expect, it } from "vitest";
import { applyPaletteToRoot } from "./useColourPalette";

describe("applyPaletteToRoot", () => {
  it("sets data-palette for Wada Vol. 1 combinations and clears it for default", () => {
    const fakeRoot = { dataset: {} as Record<string, string | undefined> };

    applyPaletteToRoot(fakeRoot, "wada-263");
    expect(fakeRoot.dataset.palette).toBe("wada-263");

    applyPaletteToRoot(fakeRoot, "wada-214");
    expect(fakeRoot.dataset.palette).toBe("wada-214");

    applyPaletteToRoot(fakeRoot, "default");
    expect(fakeRoot.dataset.palette).toBeUndefined();
    expect("palette" in fakeRoot.dataset).toBe(false);
  });
});
