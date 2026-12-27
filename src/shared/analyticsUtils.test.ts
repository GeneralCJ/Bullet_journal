import { describe, expect, it } from "vitest";
import type { Tracker } from "../db/types";
import {
  buildTimeAxisTicks,
  computeCircularTimeStats,
  computeHonestPercent,
  computeLinearSlopePerWeek,
  computeMedian,
  computeQuantiles,
  computeStreaksFromActiveDates,
  formatRolloverAxisTick,
  formatSmartNumber,
  getActiveWindowStart,
  getAnalyticsDateBounds,
  getAnalyticsMonthKeys,
  getHeatmapCellAppearance,
  getSundayWeekKey,
  isGoalMetForValue,
  normalizeRolloverMinutes,
} from "./analyticsUtils";
import { addDaysToDateKey } from "./dateUtils";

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
    expect(m6.startDate).toBe("2026-07-01");
    expect(m6.totalDays).toBe(160);
    expect(m6.gridStartDate).toBe("2026-06-28"); // 2026-07-01 is a Wednesday

    const y1 = getAnalyticsDateBounds("1Y", "2026-12-07");
    expect(y1.endDate).toBe("2026-12-07");
    expect(y1.startDate).toBe("2026-01-01");
    expect(y1.totalDays).toBe(341);

    const y1Mid = getAnalyticsDateBounds("1Y", "2026-07-10");
    expect(y1Mid.startDate).toBe("2025-08-01");
    expect(getAnalyticsMonthKeys("2026-07-10", "1Y")).toHaveLength(12);
    expect(getAnalyticsMonthKeys("2026-07-10", "1Y")[0]).toBe("2025-08");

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

  it("does not cap streaks at 400 days", () => {
    const dates: string[] = [];
    let d = "2026-12-07";
    for (let i = 0; i < 500; i++) {
      dates.push(d);
      d = addDaysToDateKey(d, -1);
    }
    const s = computeStreaksFromActiveDates(dates, "2026-12-07");
    expect(s.currentStreak).toBe(500);
    expect(s.bestStreak).toBe(500);
  });

  it("colours time gte heatmap cells by distance from target, not ratio", () => {
    const wake: Tracker = { ...baseTracker, target_value: 420 }; // 07:00
    const cfg = { targetDirection: "gte" as const };
    expect(getHeatmapCellAppearance(wake, cfg, 450).bgColor).toBe("var(--ink-green-deep)");
    expect(getHeatmapCellAppearance(wake, cfg, 390).bgColor).toBe("var(--ink-red-soft)");
    expect(getHeatmapCellAppearance(wake, cfg, 300).bgColor).toBe("var(--ink-red-deep)");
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

  it("evaluates avoid habits and lte limits for goal satisfaction and heatmap appearance", () => {
    const avoidBoolTracker: Tracker = {
      ...baseTracker,
      id: "t-avoid",
      name: "Alcohol-Free",
      metric_type: "boolean",
      target_value: 1,
    };
    const avoidCfg = { habitPolarity: "avoid" as const };

    expect(isGoalMetForValue(avoidBoolTracker, avoidCfg, 1)).toBe(true);
    expect(isGoalMetForValue(avoidBoolTracker, avoidCfg, 0)).toBe(false);
    expect(isGoalMetForValue(avoidBoolTracker, avoidCfg, null)).toBe(false);

    const cleanCell = getHeatmapCellAppearance(avoidBoolTracker, avoidCfg, 1);
    expect(cleanCell.bgColor).toBe("var(--ink-green-deep)");
    expect(cleanCell.label).toBe("Stayed Clean");
    expect(cleanCell.isDarkFill).toBe(true);

    const slippedCell = getHeatmapCellAppearance(avoidBoolTracker, avoidCfg, 0);
    expect(slippedCell.bgColor).toBe("var(--ink-red-deep)");
    expect(slippedCell.label).toBe("Slipped");
    expect(slippedCell.isDarkFill).toBe(true);

    const emptyCell = getHeatmapCellAppearance(avoidBoolTracker, avoidCfg, null);
    expect(emptyCell.bgColor).toBe("var(--ink-neutral)");
    expect(emptyCell.isDarkFill).toBe(false);

    const limitCountTracker: Tracker = {
      ...baseTracker,
      id: "t-limit",
      name: "Drinks Limit",
      metric_type: "count",
      target_value: 0,
      unit: "drinks",
    };
    const limitCfg = { habitPolarity: "avoid" as const, targetDirection: "lte" as const };
    expect(isGoalMetForValue(limitCountTracker, limitCfg, 0)).toBe(true);
    expect(isGoalMetForValue(limitCountTracker, limitCfg, 2)).toBe(false);
    expect(getHeatmapCellAppearance(limitCountTracker, limitCfg, 0).bgColor).toBe(
      "var(--ink-green-deep)"
    );
    expect(getHeatmapCellAppearance(limitCountTracker, limitCfg, 2).bgColor).toBe(
      "var(--ink-red-deep)"
    );
  });

  it("breaks currentStreak immediately when anchorDate has an explicit failed/slipped log", () => {
    // Untouched today (2026-12-07) keeps yesterday's streak (Dec 5 & Dec 6 = 2)
    const unloggedToday = computeStreaksFromActiveDates(
      ["2026-12-05", "2026-12-06"],
      "2026-12-07",
      []
    );
    expect(unloggedToday.currentStreak).toBe(2);
    expect(unloggedToday.bestStreak).toBe(2);

    // Explicit slip logged today (2026-12-07 in failedDates) breaks currentStreak to 0
    const slippedToday = computeStreaksFromActiveDates(
      ["2026-12-05", "2026-12-06"],
      "2026-12-07",
      ["2026-12-07"]
    );
    expect(slippedToday.currentStreak).toBe(0);
    expect(slippedToday.bestStreak).toBe(2);
  });

  it("computeHonestPercent never rounds 99.x up to 100", () => {
    expect(computeHonestPercent(1, 0)).toBeNull();
    expect(computeHonestPercent(0, -3)).toBeNull();
    expect(computeHonestPercent(0, 5)).toBe(0);
    expect(computeHonestPercent(996, 1000)).toBe(99);
    expect(computeHonestPercent(5, 5)).toBe(100);
    expect(computeHonestPercent(7, 5)).toBe(100);
    expect(computeHonestPercent(1, 3)).toBe(33);
  });

  it("getActiveWindowStart clamps to created/first-log and the window", () => {
    const created = new Date(2026, 0, 10, 12).toISOString();
    expect(getActiveWindowStart("2026-01-01", created, null, "2026-01-30")).toBe(
      "2026-01-10"
    );
    // Earlier backfilled log wins over creation date.
    expect(
      getActiveWindowStart("2026-01-01", created, "2026-01-05", "2026-01-30")
    ).toBe("2026-01-05");
    // Window start later than creation wins.
    expect(getActiveWindowStart("2026-01-20", created, null, "2026-01-30")).toBe(
      "2026-01-20"
    );
    // Habit created after the window ended.
    expect(getActiveWindowStart("2025-12-01", created, null, "2026-01-02")).toBeNull();
    // Invalid created_at falls back to the window start.
    expect(getActiveWindowStart("2026-01-01", "garbage", null, "2026-01-30")).toBe(
      "2026-01-01"
    );
  });

  it("computeCircularTimeStats averages across midnight", () => {
    expect(computeCircularTimeStats([])).toBeNull();
    expect(computeCircularTimeStats([1430, 10])).toEqual({
      meanMinutes: 0,
      sdMinutes: expect.any(Number),
    });
    const same = computeCircularTimeStats([600, 600, 600]);
    expect(same).toEqual({ meanMinutes: 600, sdMinutes: 0 });
    expect(computeCircularTimeStats([720])).toEqual({
      meanMinutes: 720,
      sdMinutes: 0,
    });
    const spread = computeCircularTimeStats([600, 660]);
    expect(spread?.meanMinutes).toBe(630);
    expect(spread?.sdMinutes).toBeGreaterThan(0);
  });

  it("computes median and quantiles", () => {
    expect(computeMedian([])).toBeNull();
    expect(computeMedian([3, 1, 2])).toBe(2);
    expect(computeMedian([1, 2, 3, 4])).toBe(2.5);
    expect(computeQuantiles([])).toBeNull();
    expect(computeQuantiles([1, 2, 3, 4, 5])).toEqual({
      min: 1,
      q25: 2,
      median: 3,
      q75: 4,
      max: 5,
    });
  });

  it("computeLinearSlopePerWeek needs 3 points and x variance", () => {
    expect(
      computeLinearSlopePerWeek([
        { dayOffset: 0, value: 1 },
        { dayOffset: 1, value: 2 },
      ])
    ).toBeNull();
    expect(
      computeLinearSlopePerWeek([
        { dayOffset: 2, value: 1 },
        { dayOffset: 2, value: 2 },
        { dayOffset: 2, value: 3 },
      ])
    ).toBeNull();
    const slope = computeLinearSlopePerWeek([
      { dayOffset: 0, value: 70 },
      { dayOffset: 7, value: 69 },
      { dayOffset: 14, value: 68 },
    ]);
    expect(slope).toBeCloseTo(-1, 6);
  });

  it("formatSmartNumber strips trailing zeros", () => {
    expect(formatSmartNumber(72)).toBe("72");
    expect(formatSmartNumber(72.5)).toBe("72.5");
    expect(formatSmartNumber(0.25)).toBe("0.25");
    expect(formatSmartNumber(72.346)).toBe("72.35");
    expect(formatSmartNumber(72.344)).toBe("72.34");
    expect(formatSmartNumber(Number.NaN)).toBe("—");
  });

  it("buildTimeAxisTicks aligns to 30/60/120 minute boundaries", () => {
    expect(buildTimeAxisTicks(367, 410)).toEqual([360, 390, 420]);
    expect(buildTimeAxisTicks(400, 800)).toEqual([360, 420, 480, 540, 600, 660, 720, 780, 840]);
    const wide = buildTimeAxisTicks(100, 1300);
    expect(wide.every((t) => t % 120 === 0)).toBe(true);
    expect(buildTimeAxisTicks(500, 100)[0]).toBe(60); // swapped args are normalised
  });

  it("getSundayWeekKey returns the preceding Sunday", () => {
    expect(getSundayWeekKey("2026-12-27")).toBe("2026-12-27"); // Sunday
    expect(getSundayWeekKey("2026-12-30")).toBe("2026-12-27"); // Wednesday
    expect(getSundayWeekKey("2026-12-26")).toBe("2026-12-20"); // Saturday
  });
});
