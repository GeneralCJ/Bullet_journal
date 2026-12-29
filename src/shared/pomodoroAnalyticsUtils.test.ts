import { describe, expect, it } from "vitest";
import type { PomodoroDailyRollup } from "../db/types";
import {
  buildPomodoroHistorySeries,
  formatPomodoroDurationWithUnit,
  formatPomodoroTooltipHeading,
  getPomodoroHistoryBounds,
  getWeekStartMonday,
  pickPomodoroTicks,
  summarizePomodoroHistory,
} from "./pomodoroAnalyticsUtils";

const ANCHOR = "2026-12-29"; // Tuesday

function rollup(
  logDate: string,
  focusSeconds: number,
  completedRounds: number,
  partialSessions?: number,
  sessionCount?: number
): PomodoroDailyRollup {
  return { logDate, focusSeconds, completedRounds, partialSessions, sessionCount };
}

describe("getPomodoroHistoryBounds", () => {
  it("computes inclusive windows and granularity", () => {
    expect(getPomodoroHistoryBounds("1M", ANCHOR)).toEqual({
      startDate: "2026-11-30",
      endDate: ANCHOR,
      granularity: "day",
    });
    expect(getPomodoroHistoryBounds("3M", ANCHOR).startDate).toBe("2026-10-01");
    expect(getPomodoroHistoryBounds("3M", ANCHOR).granularity).toBe("week");
    expect(getPomodoroHistoryBounds("6M", ANCHOR).startDate).toBe("2026-07-03");
    expect(getPomodoroHistoryBounds("1Y", ANCHOR)).toEqual({
      startDate: "2026-01-01",
      endDate: ANCHOR,
      granularity: "month",
    });
  });
});

describe("buildPomodoroHistorySeries", () => {
  it("sums actual seconds for mixed 25m + 40m rounds (not rounds × minutes)", () => {
    const series = buildPomodoroHistorySeries(
      [rollup("2026-12-28", 1500 + 2400, 2)],
      "1M",
      ANCHOR
    );
    const day = series.find((b) => b.bucketKey === "2026-12-28")!;
    expect(day.focusSeconds).toBe(3900);
    expect(day.focusMinutes).toBe(65);
    expect(day.focusHours).toBeCloseTo(1.0833, 3);
    expect(day.sessionCount).toBe(2);
    expect(day.avgSessionMinutes).toBe(32.5);
    expect(day.activeDays).toBe(1);
  });

  it("counts full + early-finish sessions separately", () => {
    const series = buildPomodoroHistorySeries(
      [rollup("2026-12-28", 1500 + 1080, 1, 1, 2)],
      "1M",
      ANCHOR
    );
    const day = series.find((b) => b.bucketKey === "2026-12-28")!;
    expect(day.focusMinutes).toBe(43);
    expect(day.completedRounds).toBe(1);
    expect(day.partialSessions).toBe(1);
    expect(day.sessionCount).toBe(2);
  });

  it("defaults legacy rollups (no optional fields)", () => {
    const series = buildPomodoroHistorySeries(
      [rollup("2026-12-28", 3000, 2)],
      "1M",
      ANCHOR
    );
    const day = series.find((b) => b.bucketKey === "2026-12-28")!;
    expect(day.partialSessions).toBe(0);
    expect(day.sessionCount).toBe(2);
  });

  it("zero-fills continuous buckets", () => {
    expect(buildPomodoroHistorySeries([], "1M", ANCHOR)).toHaveLength(30);
    const w3 = buildPomodoroHistorySeries([], "3M", ANCHOR);
    expect(w3.length).toBeGreaterThanOrEqual(13);
    expect(w3.length).toBeLessThanOrEqual(14);
    const w6 = buildPomodoroHistorySeries([], "6M", ANCHOR);
    expect(w6.length).toBeGreaterThanOrEqual(26);
    expect(w6.length).toBeLessThanOrEqual(27);
    const y = buildPomodoroHistorySeries([], "1Y", ANCHOR);
    expect(y).toHaveLength(12);
    expect(y[0].bucketKey).toBe("2026-01");
    expect(y[11].bucketKey).toBe("2026-12");
    expect(y.every((b) => b.focusSeconds === 0 && b.avgSessionMinutes === null)).toBe(true);
  });

  it("aggregates days into Monday weeks and months", () => {
    const rows = [
      rollup("2026-12-21", 1500, 1), // Mon
      rollup("2026-12-27", 2400, 1), // Sun, same week
    ];
    const weekly = buildPomodoroHistorySeries(rows, "3M", ANCHOR);
    const wk = weekly.find((b) => b.bucketKey === "2026-12-21")!;
    expect(wk.focusSeconds).toBe(3900);
    expect(wk.activeDays).toBe(2);
    const monthly = buildPomodoroHistorySeries(rows, "1Y", ANCHOR);
    expect(monthly[11].focusSeconds).toBe(3900);
  });

  it("flags partial weeks and the ongoing month", () => {
    const w = buildPomodoroHistorySeries([], "3M", ANCHOR);
    expect(w[0].isPartial).toBe(true); // Monday 2026-09-28 < start
    expect(w[w.length - 1].isPartial).toBe(true); // ends Tue
    expect(w[3].isPartial).toBe(false);
    const y = buildPomodoroHistorySeries([], "1Y", ANCHOR);
    expect(y[11].isPartial).toBe(true);
    expect(y[0].isPartial).toBe(false);
    const full = buildPomodoroHistorySeries([], "1Y", "2026-12-31");
    expect(full[11].isPartial).toBe(false);
    expect(buildPomodoroHistorySeries([], "1M", ANCHOR).some((b) => b.isPartial)).toBe(false);
  });

  it("ignores rollups outside the window", () => {
    const series = buildPomodoroHistorySeries(
      [rollup("2026-01-01", 999, 1)],
      "1M",
      ANCHOR
    );
    expect(series.reduce((s, b) => s + b.focusSeconds, 0)).toBe(0);
  });
});

describe("summarizePomodoroHistory", () => {
  it("computes KPI math from actual seconds", () => {
    const s = summarizePomodoroHistory([
      rollup("2026-12-27", 3900, 2),
      rollup("2026-12-28", 2580, 1, 1, 2),
    ]);
    expect(s.totalFocusSeconds).toBe(6480);
    expect(s.totalSessions).toBe(4);
    expect(s.totalCompletedRounds).toBe(3);
    expect(s.totalPartialSessions).toBe(1);
    expect(s.activeDays).toBe(2);
    expect(s.avgSessionSeconds).toBe(1620);
    expect(s.avgPerActiveDaySeconds).toBe(3240);
  });

  it("is zero-safe", () => {
    const s = summarizePomodoroHistory([]);
    expect(s.avgSessionSeconds).toBe(0);
    expect(s.avgPerActiveDaySeconds).toBe(0);
  });
});

describe("pickPomodoroTicks", () => {
  const keysFor = (r: "1M" | "3M" | "6M" | "1Y") =>
    buildPomodoroHistorySeries([], r, ANCHOR).map((b) => b.bucketKey);

  it("keeps tick counts readable", () => {
    expect(pickPomodoroTicks(keysFor("1M"), "1M").length).toBeLessThanOrEqual(7);
    expect(pickPomodoroTicks(keysFor("3M"), "3M").length).toBeLessThanOrEqual(7);
    expect(pickPomodoroTicks(keysFor("6M"), "6M").length).toBeLessThanOrEqual(8);
    expect(pickPomodoroTicks(keysFor("1Y"), "1Y")).toHaveLength(12);
    expect(pickPomodoroTicks([], "1M")).toEqual([]);
  });

  it("returns ticks that exist in keys", () => {
    const keys = keysFor("3M");
    for (const t of pickPomodoroTicks(keys, "3M")) expect(keys).toContain(t);
  });
});

describe("formatters", () => {
  it("formats minutes", () => {
    expect(formatPomodoroDurationWithUnit(0, "min")).toBe("0m");
    expect(formatPomodoroDurationWithUnit(90, "min")).toBe("1.5m");
    expect(formatPomodoroDurationWithUnit(3900, "min")).toBe("65m");
  });
  it("formats hours", () => {
    expect(formatPomodoroDurationWithUnit(0, "hr")).toBe("0h");
    expect(formatPomodoroDurationWithUnit(7200, "hr")).toBe("2h");
    expect(formatPomodoroDurationWithUnit(3900, "hr")).toBe("1.1h");
  });
  it("formats tooltip headings", () => {
    expect(formatPomodoroTooltipHeading("2026-11-02", "day")).toBe("2 Nov 2026");
    expect(formatPomodoroTooltipHeading("2026-11-02", "week")).toBe("Week of 2 Nov 2026");
    expect(formatPomodoroTooltipHeading("2026-11", "month")).toBe("Nov 2026");
  });
  it("getWeekStartMonday handles Sunday", () => {
    expect(getWeekStartMonday("2026-12-27")).toBe("2026-12-21");
  });
});
