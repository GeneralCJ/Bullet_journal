import { describe, expect, it } from "vitest";
import {
  addMonthsToMonthKey,
  getDaysInMonthList,
  getFutureMiniCalendarRows,
  getHeatmapMonths,
  getHeatmapWindow,
  getWeekDaysMonSun,
  getWeekStartMonday,
} from "./calendarUtils";

describe("calendarUtils", () => {
  it("builds Su-Sa mini calendar rows with week numbers", () => {
    // Dec 2026 starts on Tuesday (offset 2), 31 days
    const rows = getFutureMiniCalendarRows(2026, 11);
    expect(rows[0].cells.map((c) => c.day)).toEqual([
      null,
      null,
      1,
      2,
      3,
      4,
      5,
    ]);
    expect(rows[0].weekNumber).toBe(49);
    // Sun Dec 6 - Sat Dec 12 belongs to ISO week 50 (Thursday Dec 10)
    expect(rows[1].weekNumber).toBe(50);
    expect(rows[rows.length - 1].cells[4]?.day).toBe(31);
  });

  it("computes Mon-Sun week start and 7 days", () => {
    // 2026-12-06 is Sunday -> Monday is 2026-11-30
    expect(getWeekStartMonday("2026-12-06")).toBe("2026-11-30");
    // 2026-12-07 is Monday -> Monday is 2026-12-07
    expect(getWeekStartMonday("2026-12-07")).toBe("2026-12-07");

    const week = getWeekDaysMonSun("2026-12-07");
    expect(week).toHaveLength(7);
    expect(week[0].weekdayShort).toBe("Mon");
    expect(week[6].weekdayShort).toBe("Sun");
    expect(week[6].dateKey).toBe("2026-12-13");
  });

  it("navigates month keys across year boundaries", () => {
    expect(addMonthsToMonthKey("2026-01", -1)).toBe("2025-12");
    expect(addMonthsToMonthKey("2026-12", 1)).toBe("2027-01");
  });

  it("lists exact days in February leap vs non-leap years", () => {
    expect(getDaysInMonthList("2026-02")).toHaveLength(28);
    expect(getDaysInMonthList("2024-02")).toHaveLength(29);
  });

  it("computes 1M, 3M, 6M, and 1Y heatmap bounds aligned to Sun-Sat", () => {
    const win1M = getHeatmapWindow("2026-12", "1M");
    expect(win1M.startDate).toBe("2026-12-01");
    expect(win1M.endDate).toBe("2026-12-31");
    expect(win1M.gridStartDate).toBe("2026-11-29"); // Sunday
    expect(win1M.gridEndDate).toBe("2027-01-02"); // Saturday

    const win3M = getHeatmapWindow("2026-12", "3M");
    expect(win3M.startDate).toBe("2026-10-01");
    expect(win3M.endDate).toBe("2026-12-31");

    const win6M = getHeatmapWindow("2026-12", "6M");
    expect(win6M.startDate).toBe("2026-07-01");
    expect(win6M.endDate).toBe("2026-12-31");

    expect(getHeatmapMonths("2026-12", "1M")).toEqual(["2026-12"]);
    expect(getHeatmapMonths("2026-12", "3M")).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(getHeatmapMonths("2026-12", "6M")).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(getHeatmapMonths("2026-12", "1Y")).toHaveLength(12);
    expect(getHeatmapMonths("2026-12", "1Y")[0]).toBe("2026-01");
  });
});
