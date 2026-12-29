import { describe, expect, it } from "vitest";
import type { Entry, Tracker } from "../db/types";
import {
  buildDeadlines,
  formatDuePill,
  getDueSoonWindow,
  getMonthBounds,
  isValidDateKey,
} from "./deadlineUtils";

const baseEntry: Entry = {
  id: "e1",
  collection_id: null,
  scope: "monthly",
  log_date: "2026-12-28",
  original_date: "2026-12-28",
  entry_type: "event",
  status: "open",
  migrated_count: 0,
  start_time: null,
  end_time: null,
  content: "Exam",
  sort_order: 0,
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  deleted_at: null,
};

const baseTracker: Tracker = {
  id: "t1",
  name: "Study Hours",
  metric_type: "duration",
  target_value: 240,
  unit: "min",
  config_json: JSON.stringify({
    countdownDate: "2026-12-30",
    countdownLabel: "Mock Exam",
  }),
  show_in_widget: 1,
  archived: 0,
  sort_order: 0,
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  deleted_at: null,
};

describe("deadlineUtils", () => {
  it("validates real calendar date keys", () => {
    expect(isValidDateKey("2028-02-29")).toBe(true);
    expect(isValidDateKey("2027-02-29")).toBe(false);
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(isValidDateKey("2026-1-5")).toBe(false);
    expect(isValidDateKey(null)).toBe(false);
  });

  it("computes month bounds accurately", () => {
    expect(getMonthBounds("2028-02")).toEqual({
      start: "2028-02-01",
      end: "2028-02-29",
    });
    expect(getMonthBounds("2026-04")).toEqual({
      start: "2026-04-01",
      end: "2026-04-30",
    });
    expect(getMonthBounds("2026-12")).toEqual({
      start: "2026-12-01",
      end: "2026-12-31",
    });
  });

  it("formats due pills across today, soon, later, overdue, DST, and leap days", () => {
    expect(formatDuePill("2026-12-28", "2026-12-28")).toEqual({
      label: "Today",
      tone: "today",
      days: 0,
    });
    expect(formatDuePill("2026-12-31", "2026-12-28")).toEqual({
      label: "3d left",
      tone: "soon",
      days: 3,
    });
    expect(formatDuePill("2027-01-01", "2026-12-28")).toEqual({
      label: "4d left",
      tone: "later",
      days: 4,
    });
    expect(formatDuePill("2026-12-21", "2026-12-28")).toEqual({
      label: "7d overdue",
      tone: "overdue",
      days: -7,
    });
    expect(formatDuePill("2026-03-09", "2026-03-08").label).toBe("1d left");
    expect(formatDuePill("2028-03-01", "2028-02-28").label).toBe("2d left");
  });

  it("builds sorted deadlines and filters invalid/non-event/archived items", () => {
    const entries: Entry[] = [
      { ...baseEntry, id: "e-untimed", log_date: "2026-12-28", content: "Report" },
      {
        ...baseEntry,
        id: "e-timed",
        log_date: "2026-12-28",
        start_time: 540,
        content: "Morning Exam",
      },
      { ...baseEntry, id: "e-note", entry_type: "note" },
      { ...baseEntry, id: "e-task", entry_type: "task" },
      { ...baseEntry, id: "e-drop", status: "dropped" },
      { ...baseEntry, id: "e-mig", status: "migrated" },
      { ...baseEntry, id: "e-month", log_date: "2026-12" },
    ];
    const trackers: Tracker[] = [
      baseTracker,
      {
        ...baseTracker,
        id: "t-nolabel",
        name: "Goal Date",
        config_json: JSON.stringify({ countdownDate: "2026-12-29" }),
      },
      {
        ...baseTracker,
        id: "t-bad",
        config_json: JSON.stringify({ countdownDate: "2026-02-30" }),
      },
      { ...baseTracker, id: "t-null", config_json: "{}" },
      { ...baseTracker, id: "t-arch", archived: 1 },
    ];

    const list = buildDeadlines(entries, trackers, getMonthBounds("2026-12"));
    expect(list.map((d) => d.title)).toEqual([
      "Morning Exam",
      "Report",
      "Goal Date",
      "Mock Exam",
    ]);
  });

  it("computes +/- 7 day due soon window", () => {
    expect(getDueSoonWindow("2026-12-28")).toEqual({
      start: "2026-12-21",
      end: "2027-01-04",
    });
  });
});
