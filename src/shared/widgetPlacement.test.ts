import { describe, expect, it } from "vitest";
import {
  computeCompactFocusPlacement,
  computeWidgetPlacement,
  normalizeDockPosition,
  parseSavedCustomPos,
  selectTargetMonitorRect,
  shouldAutoCompactWidget,
  type WorkAreaRect,
} from "./widgetPlacement";

const WORK_AREA_1080P_125: WorkAreaRect = {
  x: 0,
  y: 0,
  width: 1920,
  height: 1032,
  scaleFactor: 1.25,
};

const SECONDARY_MONITOR: WorkAreaRect = {
  x: -1280,
  y: 100,
  width: 1280,
  height: 760,
  scaleFactor: 1,
};

describe("compact focus placement", () => {
  it("scales size and margin by DPI for every dock", () => {
    const a = WORK_AREA_1080P_125; // 1920x1032 @1.25 -> 325x93, margin 15
    const w = 325;
    const h = 93;
    const m = 15;
    expect(computeCompactFocusPlacement("left", a)).toEqual({ x: m, y: m, width: w, height: h });
    expect(computeCompactFocusPlacement("top-left", a)).toEqual({ x: m, y: m, width: w, height: h });
    expect(computeCompactFocusPlacement("right", a)).toEqual({ x: 1920 - w - m, y: m, width: w, height: h });
    expect(computeCompactFocusPlacement("top-right", a)).toEqual({ x: 1920 - w - m, y: m, width: w, height: h });
    expect(computeCompactFocusPlacement("bottom-left", a)).toEqual({ x: m, y: 1032 - h - m, width: w, height: h });
    expect(computeCompactFocusPlacement("bottom-right", a)).toEqual({
      x: 1920 - w - m,
      y: 1032 - h - m,
      width: w,
      height: h,
    });
  });

  it("clamps custom positions and falls back to left without one", () => {
    const a = WORK_AREA_1080P_125;
    expect(computeCompactFocusPlacement("custom", a, { x: 5000, y: 5000 })).toEqual({
      x: 1920 - 325,
      y: 1032 - 93,
      width: 325,
      height: 93,
    });
    expect(computeCompactFocusPlacement("custom", a, { x: -50, y: -50 })).toMatchObject({ x: 0, y: 0 });
    expect(computeCompactFocusPlacement("custom", a, null)).toEqual(
      computeCompactFocusPlacement("left", a)
    );
  });

  it("handles negative-offset monitors", () => {
    const p = computeCompactFocusPlacement("right", SECONDARY_MONITOR);
    expect(p).toEqual({ x: -1280 + 1280 - 260 - 12, y: 112, width: 260, height: 74 });
    const c = computeCompactFocusPlacement("custom", SECONDARY_MONITOR, { x: -9999, y: 0 });
    expect(c.x).toBe(-1280);
    expect(c.y).toBe(100);
  });

  it("auto-compacts only for focus sessions that are not manually expanded", () => {
    expect(shouldAutoCompactWidget("focus", "idle", false)).toBe(false);
    expect(shouldAutoCompactWidget("focus", "running", false)).toBe(true);
    expect(shouldAutoCompactWidget("focus", "paused", false)).toBe(true);
    expect(shouldAutoCompactWidget("focus", "running", true)).toBe(false);
    expect(shouldAutoCompactWidget("break", "running", false)).toBe(false);
    expect(shouldAutoCompactWidget("break", "paused", false)).toBe(false);
    expect(shouldAutoCompactWidget("break", "idle", false)).toBe(false);
  });
});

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

  it("parses saved custom positions including optional width and height safely", () => {
    expect(parseSavedCustomPos('{"x":120,"y":80}')).toEqual({ x: 120, y: 80 });
    expect(
      parseSavedCustomPos('{"x":-500,"y":140,"width":420,"height":800}')
    ).toEqual({ x: -500, y: 140, width: 420, height: 800 });
    expect(parseSavedCustomPos(null)).toBeNull();
    expect(parseSavedCustomPos("bad-json")).toBeNull();
    expect(parseSavedCustomPos('{"x":"abc","y":10}')).toBeNull();
  });

  it("computes full-height left and right edge docks in physical pixels respecting scaleFactor", () => {
    const left = computeWidgetPlacement("left", WORK_AREA_1080P_125);
    expect(left).toEqual({
      x: 15, // 12 * 1.25
      y: 15,
      width: 450, // 360 * 1.25
      height: 1032 - 30,
    });

    const right = computeWidgetPlacement("right", WORK_AREA_1080P_125);
    expect(right).toEqual({
      x: 1920 - 450 - 15,
      y: 15,
      width: 450,
      height: 1032 - 30,
    });
  });

  it("computes 4 corner placements on negative-offset monitors accurately", () => {
    const tl = computeWidgetPlacement("top-left", SECONDARY_MONITOR);
    expect(tl).toEqual({ x: -1268, y: 112, width: 360, height: 540 });

    const br = computeWidgetPlacement("bottom-right", SECONDARY_MONITOR);
    expect(br).toEqual({
      x: -1280 + 1280 - 360 - 12,
      y: 100 + 760 - 540 - 12,
      width: 360,
      height: 540,
    });
  });

  it("preserves custom size and clamps custom coordinates within target monitor bounds", () => {
    const custom = computeWidgetPlacement("custom", SECONDARY_MONITOR, {
      x: -900,
      y: 120,
      width: 400,
      height: 700,
    });
    expect(custom).toEqual({ x: -900, y: 120, width: 400, height: 700 });

    const clamped = computeWidgetPlacement("custom", WORK_AREA_1080P_125, {
      x: 5000,
      y: -50,
    });
    expect(clamped).toEqual({
      x: 1920 - 450,
      y: 0,
      width: 450,
      height: 675, // 540 * 1.25
    });
  });

  it("selects the monitor containing saved custom coordinates across mixed-DPI displays", () => {
    const picked = selectTargetMonitorRect(
      [WORK_AREA_1080P_125, SECONDARY_MONITOR],
      WORK_AREA_1080P_125,
      { x: -900, y: 200 }
    );
    expect(picked).toEqual(SECONDARY_MONITOR);

    const fallback = selectTargetMonitorRect(
      [WORK_AREA_1080P_125, SECONDARY_MONITOR],
      WORK_AREA_1080P_125,
      null
    );
    expect(fallback).toEqual(WORK_AREA_1080P_125);
  });
});
