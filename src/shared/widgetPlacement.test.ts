import { describe, expect, it } from "vitest";
import {
  computeWidgetPlacement,
  normalizeDockPosition,
  parseSavedCustomPos,
  type WorkAreaRect,
} from "./widgetPlacement";

const WORK_AREA_1080P_125: WorkAreaRect = {
  x: 0,
  y: 0,
  width: 1920,
  height: 1032,
  scaleFactor: 1.25, // 1536 x 825.6 logical
};

describe("widgetPlacement", () => {
  it("normalizes dock positions safely to left on invalid input", () => {
    expect(normalizeDockPosition("left")).toBe("left");
    expect(normalizeDockPosition("right")).toBe("right");
    expect(normalizeDockPosition("top-left")).toBe("top-left");
    expect(normalizeDockPosition("top-right")).toBe("top-right");
    expect(normalizeDockPosition("bottom-left")).toBe("bottom-left");
    expect(normalizeDockPosition("bottom-right")).toBe("bottom-right");
    expect(normalizeDockPosition("custom")).toBe("custom");
    expect(normalizeDockPosition(null)).toBe("left");
    expect(normalizeDockPosition("")).toBe("left");
    expect(normalizeDockPosition("center-nowhere")).toBe("left");
  });

  it("parses saved custom positions safely", () => {
    expect(parseSavedCustomPos('{"x":120,"y":80}')).toEqual({ x: 120, y: 80 });
    expect(parseSavedCustomPos(null)).toBeNull();
    expect(parseSavedCustomPos("bad-json")).toBeNull();
    expect(parseSavedCustomPos('{"x":"abc","y":10}')).toBeNull();
  });

  it("computes full-height left and right edge docks in logical pixels respecting scaleFactor", () => {
    const left = computeWidgetPlacement("left", WORK_AREA_1080P_125);
    expect(left.x).toBe(12);
    expect(left.y).toBe(12);
    expect(left.width).toBe(360);
    expect(left.height).toBe(Math.round(1032 / 1.25) - 24);

    const right = computeWidgetPlacement("right", WORK_AREA_1080P_125);
    expect(right.x).toBe(Math.round(1920 / 1.25) - 360 - 12);
    expect(right.y).toBe(12);
    expect(right.width).toBe(360);
    expect(right.height).toBe(Math.round(1032 / 1.25) - 24);
  });

  it("computes 4 corner placements and clamps secondary monitor offsets cleanly", () => {
    const secondary: WorkAreaRect = {
      x: -1280,
      y: 100,
      width: 1280,
      height: 760,
      scaleFactor: 1,
    };

    const tl = computeWidgetPlacement("top-left", secondary);
    expect(tl).toEqual({ x: -1268, y: 112, width: 360, height: 540 });

    const br = computeWidgetPlacement("bottom-right", secondary);
    expect(br).toEqual({
      x: -1280 + 1280 - 360 - 12,
      y: 100 + 760 - 540 - 12,
      width: 360,
      height: 540,
    });
  });

  it("clamps custom coordinates within visible work area bounds", () => {
    const clamped = computeWidgetPlacement("custom", WORK_AREA_1080P_125, {
      x: 5000,
      y: -50,
    });
    expect(clamped.width).toBe(360);
    expect(clamped.height).toBe(540);
    expect(clamped.x).toBe(Math.round(1920 / 1.25) - 360);
    expect(clamped.y).toBe(0);
  });
});
