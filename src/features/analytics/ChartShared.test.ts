import { describe, expect, it } from "vitest";
import { shiftDateKeyByYears } from "../../shared/dateUtils";
import {
  formatStackedDateParts,
  formatTooltipDateLabel,
  pickDateTicks,
} from "./ChartShared";

describe("ChartShared date axis helpers", () => {
  it("formats YYYY-MM-DD as day above short month (2 / Nov)", () => {
    expect(formatStackedDateParts("2026-11-02")).toEqual({
      top: "2",
      bottom: "Nov",
    });
    expect(formatStackedDateParts("2026-01-01", "2025-12-01")).toEqual({
      top: "1",
      bottom: "Jan '26",
    });
  });

  it("formats YYYY-MM monthly ticks with year on Jan or first tick", () => {
    expect(formatStackedDateParts("2026-02", null)).toEqual({
      top: "Feb",
      bottom: "2026",
    });
    expect(formatStackedDateParts("2026-03", "2026-02")).toEqual({
      top: "Mar",
      bottom: "",
    });
    expect(formatStackedDateParts("2027-01", "2026-12")).toEqual({
      top: "Jan",
      bottom: "2027",
    });
  });

  it("formats tooltip labels readably", () => {
    expect(formatTooltipDateLabel("2026-11-02")).toBe("2 Nov 2026");
    expect(formatTooltipDateLabel("2026-11")).toBe("Nov 2026");
  });

  it("picks spaced ticks for 1M, 6M, and 1Y without clutter", () => {
    const days30 = Array.from({ length: 30 }, (_, i) => {
      const day = String(i + 1).padStart(2, "0");
      return `2026-11-${day}`;
    });
    const ticks1M = pickDateTicks(days30, "1M");
    expect(ticks1M.length).toBeGreaterThanOrEqual(6);
    expect(ticks1M.length).toBeLessThanOrEqual(8);

    const yearDays = [
      "2026-01-05",
      "2026-01-12",
      "2026-02-02",
      "2026-02-15",
      "2026-03-01",
      "2026-03-20",
      "2026-04-04",
      "2026-05-01",
      "2026-06-03",
      "2026-07-01",
      "2026-08-05",
      "2026-09-02",
      "2026-10-01",
      "2026-11-02",
      "2026-12-01",
    ];
    const ticks1Y = pickDateTicks(yearDays, "1Y");
    expect(ticks1Y).toHaveLength(12);
    expect(ticks1Y[0]).toBe("2026-01-05");
    expect(ticks1Y[1]).toBe("2026-02-02");
  });

  it("shifts date keys by years safely across leap days", () => {
    expect(shiftDateKeyByYears("2026-12-27", -1)).toBe("2025-12-27");
    expect(shiftDateKeyByYears("2024-02-29", 1)).toBe("2025-02-28");
    expect(shiftDateKeyByYears("2024-02-29", 4)).toBe("2028-02-29");
  });
});
