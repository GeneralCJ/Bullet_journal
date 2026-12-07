import { describe, expect, it } from "vitest";
import type { Tracker } from "../db/types";
import {
  computeStreaksFromActiveDates,
  formatRolloverAxisTick,
  getAnalyticsDateBounds,
  getAnalyticsMonthKeys,
  isGoalMetForValue,
  normalizeRolloverMinutes,
} from "./analyticsUtils";

const baseTracker: Tracker = {
  id: "t1",
  name: "Sleep",
  metric_type: "time",
  target_value: 1410, // 23:30
  unit: "",
  config_json: "{}",
  show_in_widget: 1,
  archived: 0,
  sort_order: 0,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  deleted_at: null,
};

describe("analyticsUtils", () => {
  it("normalizes midnight-crossing time values when isEveningRollover is true", () => {
    expect(normalizeRolloverMinutes(30, true)).toBe(1470); // 00:30 -> 24:30
    expect(normalizeRolloverMinutes(239, true)).toBe(1679); // 03:59 -> 27:59
    expect(normalizeRolloverMinutes(240, true)).toBe(240); // 04:00 stays 04:00
    expect(normalizeRolloverMinutes(1380, true)).toBe(1380); // 23:00 stays 23:00
    expect(normalizeRolloverMinutes(30, false)).toBe(30);

    expect(formatRolloverAxisTick(1470)).toBe("00:30");
    expect(formatRolloverAxisTick(1440)).toBe("00:00");
  });

  it("computes 1M, 6M, and 1Y window bounds cleanly", () => {
    const m1 = getAnalyticsDateBounds("1M", "2026-12-07");
    expect(m1.startDate).toBe("2026-11-08");
    expect(m1.endDate).toBe("2026-12-07");
    expect(m1.totalDays).toBe(30);

    const m6 = getAnalyticsDateBounds("6M", "2026-12-07");
    expect(m6.endDate).toBe("2026-12-07");
    expect(m6.totalDays).toBeGreaterThanOrEqual(176);

    const y1 = getAnalyticsDateBounds("1Y", "2026-12-07");
    expect(y1.endDate).toBe("2026-12-07");
    expect(y1.totalDays).toBeGreaterThanOrEqual(358);

    expect(getAnalyticsMonthKeys("2026-12-07", "6M")).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(getAnalyticsMonthKeys("2026-12-07", "1Y")).toHaveLength(12);
    expect(getAnalyticsMonthKeys("2026-12-07", "1Y")[0]).toBe("2026-01");
  });

  it("computes current and best streaks accurately", () => {
    const streaks = computeStreaksFromActiveDates(
      ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"],
      "2026-12-07"
    );
    expect(streaks.currentStreak).toBe(2); // Dec 5 & Dec 6 (today Dec 7 not yet logged)
    expect(streaks.bestStreak).toBe(3); // Dec 1..3
  });

  it("evaluates time goal with evening rollover", () => {
    // Target 23:30 (1410), <= 23:30
    expect(
      isGoalMetForValue(
        baseTracker,
        { targetDirection: "lte", isEveningRollover: true },
        1400 // 23:20 -> met
      )
    ).toBe(true);
    expect(
      isGoalMetForValue(
        baseTracker,
        { targetDirection: "lte", isEveningRollover: true },
        30 // 00:30 (shifted to 1470 > 1410) -> NOT met
      )
    ).toBe(false);
  });
});
