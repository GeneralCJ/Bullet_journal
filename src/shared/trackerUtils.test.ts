import { describe, expect, it } from "vitest";
import {
  AVOID_STARTER_TEMPLATES,
  formatCountdownBadge,
  formatDuration,
  getDaysRemaining,
  getTrackerPolarity,
  isValidCalendarDay,
  parseHHMMToMinutes,
  parseTrackerConfig,
  TRACKER_STARTER_TEMPLATES,
} from "./trackerUtils";

describe("trackerUtils", () => {
  it("parses valid and malformed config_json safely", () => {
    expect(parseTrackerConfig("")).toEqual({});
    expect(parseTrackerConfig("{bad json")).toEqual({});

    const parsed = parseTrackerConfig(
      JSON.stringify({
        targetDirection: "lte",
        countdownDate: "2027-04-06",
        countdownLabel: "Exam",
        stackItems: [
          { key: "S", label: "Sunscreen", cadence: "daily" },
          { key: "T", label: "Tretinoin", cadence: "periodic" },
        ],
      })
    );
    expect(parsed.targetDirection).toBe("lte");
    expect(parsed.stackItems).toHaveLength(2);
    expect(parsed.stackItems?.[1].cadence).toBe("periodic");
  });

  it("computes countdown days remaining and formats badges", () => {
    expect(getDaysRemaining("2027-04-06", "2026-12-07")).toBe(120);
    expect(formatCountdownBadge("2027-04-06", "", "2026-12-07")).toBe(
      "120 days left"
    );
    expect(formatCountdownBadge("2026-12-07", "Exam", "2026-12-07")).toBe(
      "Exam: Today"
    );
    expect(formatCountdownBadge(null, "Exam", "2026-12-07")).toBeNull();
  });

  it("validates calendar dates for NA handling", () => {
    expect(isValidCalendarDay(2026, 1, 28)).toBe(true); // Feb 28 2026
    expect(isValidCalendarDay(2026, 1, 29)).toBe(false); // Feb 29 2026
    expect(isValidCalendarDay(2024, 1, 29)).toBe(true); // Leap Feb 29 2024
    expect(isValidCalendarDay(2026, 1, 30)).toBe(false); // Feb 30
    expect(isValidCalendarDay(2026, 8, 31)).toBe(false); // Sep 31
    expect(isValidCalendarDay(2026, 9, 31)).toBe(true); // Oct 31
  });

  it("parses HH:MM and formats durations", () => {
    expect(parseHHMMToMinutes("06:30")).toBe(390);
    expect(parseHHMMToMinutes("00:00")).toBe(0);
    expect(parseHHMMToMinutes("24:00")).toBeNull();
    expect(formatDuration(30)).toBe("30m");
    expect(formatDuration(90)).toBe("1h 30m");
    expect(formatDuration(120)).toBe("2h");
  });

  it("includes all 7 starter templates", () => {
    expect(TRACKER_STARTER_TEMPLATES).toHaveLength(7);
  });

  it("parses habitPolarity and provides avoid starter templates", () => {
    expect(getTrackerPolarity(parseTrackerConfig("{}"))).toBe("build");
    const avoidCfg = parseTrackerConfig(
      JSON.stringify({ habitPolarity: "avoid", targetDirection: "lte" })
    );
    expect(avoidCfg.habitPolarity).toBe("avoid");
    expect(getTrackerPolarity(avoidCfg)).toBe("avoid");
    expect(AVOID_STARTER_TEMPLATES.some((t) => t.name === "Alcohol-Free")).toBe(
      true
    );
    expect(
      AVOID_STARTER_TEMPLATES.every(
        (t) => t.config.habitPolarity === "avoid" && t.showInWidget
      )
    ).toBe(true);
  });
});
