import { describe, expect, it } from "vitest";
import { computeAutoGrowHeight } from "./AutoGrowTextarea";

describe("computeAutoGrowHeight", () => {
  it("returns null when element is hidden or unlaid out so height is never locked tiny", () => {
    expect(
      computeAutoGrowHeight({
        hasLayoutRect: false,
        clientWidth: 0,
        scrollHeight: 0,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        paddingTop: 8,
        paddingBottom: 8,
        fontSize: 14,
      })
    ).toBeNull();

    expect(
      computeAutoGrowHeight({
        hasLayoutRect: true,
        clientWidth: 260,
        scrollHeight: 0,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        paddingTop: 8,
        paddingBottom: 8,
        fontSize: 14,
      })
    ).toBeNull();
  });

  it("never shrinks below one full line + padding + borders even if scrollHeight under-reports", () => {
    const height = computeAutoGrowHeight({
      hasLayoutRect: true,
      clientWidth: 260,
      scrollHeight: 14,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      paddingTop: 8,
      paddingBottom: 8,
      fontSize: 14,
    });
    // 14 * 1.4 = 19.6 -> 20 + 16 padding = 36 + 2 border + 4 buffer = 42
    expect(height).toBeGreaterThanOrEqual(42);
  });

  it("grows proportionally with multi-line scrollHeight plus border clearance", () => {
    const height = computeAutoGrowHeight({
      hasLayoutRect: true,
      clientWidth: 260,
      scrollHeight: 88,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      paddingTop: 8,
      paddingBottom: 8,
      fontSize: 14,
    });
    expect(height).toBe(88 + 2 + 4);
  });
});
