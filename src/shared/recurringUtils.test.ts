import { describe, expect, it } from "vitest";
import type { RecurringReminder, RecurringReminderLog } from "../db/types";
import {
  buildReminderOccurrences,
  describeReminderRule,
  expandReminderDueDates,
  getReminderLogKeyRange,
  getReminderPeriodKey,
  getSurfacedReminders,
  normalizeReminderInput,
  ordinal,
  parseLegacyReminderLines,
} from "./recurringUtils";

function makeRule(overrides: Partial<RecurringReminder> = {}): RecurringReminder {
  return {
    id: "r1",
    title: "Pay rent",
    rule_type: "monthly_day",
    day_of_month: 5,
    day_of_week: null,
    starts_on: "2000-01-01",
    sort_order: 0,
    created_at: "2000-01-01T00:00:00.000Z",
    updated_at: "2000-01-01T00:00:00.000Z",
    deleted_at: null,
    ...overrides,
  };
}

function makeLog(
  overrides: Partial<RecurringReminderLog> = {}
): RecurringReminderLog {
  return {
    id: "l1",
    reminder_id: "r1",
    period_key: "2026-12",
    status: "done",
    created_at: "2026-12-05T00:00:00.000Z",
    updated_at: "2026-12-05T00:00:00.000Z",
    deleted_at: null,
    ...overrides,
  };
}

describe("recurringUtils", () => {
  it("clamps day 29-31 on shorter and leap months", () => {
    const r31 = makeRule({ day_of_month: 31 });
    const r30 = makeRule({ day_of_month: 30 });
    expect(expandReminderDueDates(r31, "2027-02")).toEqual(["2027-02-28"]);
    expect(expandReminderDueDates(r31, "2028-02")).toEqual(["2028-02-29"]);
    expect(expandReminderDueDates(r30, "2026-02")).toEqual(["2026-02-28"]);
    expect(expandReminderDueDates(r31, "2026-04")).toEqual(["2026-04-30"]);
    expect(expandReminderDueDates(r31, "2026-01")).toEqual(["2026-01-31"]);
  });

  it("expands weekly_dow occurrences with Monday period keys", () => {
    const tue = makeRule({
      rule_type: "weekly_dow",
      day_of_month: null,
      day_of_week: 2,
    });
    const dates = expandReminderDueDates(tue, "2026-12");
    expect(dates).toEqual([
      "2026-12-01",
      "2026-12-08",
      "2026-12-15",
      "2026-12-22",
      "2026-12-29",
    ]);
    expect(dates.map((d) => getReminderPeriodKey("weekly_dow", d))).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
  });

  it("respects starts_on for monthly and anytime rules", () => {
    const d5 = makeRule({ day_of_month: 5, starts_on: "2026-12-28" });
    expect(expandReminderDueDates(d5, "2026-12")).toEqual([]);
    expect(expandReminderDueDates(d5, "2027-01")).toEqual(["2027-01-05"]);

    const d30 = makeRule({ day_of_month: 30, starts_on: "2026-12-28" });
    expect(expandReminderDueDates(d30, "2026-12")).toEqual(["2026-12-30"]);

    const any = makeRule({
      rule_type: "monthly_anytime",
      day_of_month: null,
      starts_on: "2026-12-28",
    });
    expect(expandReminderDueDates(any, "2026-12")).toEqual(["2026-12-31"]);
    expect(expandReminderDueDates(any, "2026-11")).toEqual([]);
  });

  it("computes log key range including months starting on Monday", () => {
    const dec = getReminderLogKeyRange("2026-12");
    expect(dec).toEqual({ start: "2026-11-30", end: "2026-12-31" });
    expect("2026-12" >= dec.start && "2026-12" <= dec.end).toBe(true);
    expect("2026-12-28" >= dec.start && "2026-12-28" <= dec.end).toBe(true);
    expect("2026-11" >= dec.start).toBe(false);
    expect("2027-01" <= dec.end).toBe(false);

    const jun = getReminderLogKeyRange("2026-06");
    expect(jun.start).toBe("2026-06");
    expect("2026-06" >= jun.start && "2026-06" <= jun.end).toBe(true);
  });

  it("computes occurrence states and respects soft deletes", () => {
    const d5 = makeRule({ day_of_month: 5 });
    const d30 = makeRule({ id: "r2", day_of_month: 30 });
    const del = makeRule({ id: "r3", deleted_at: "2026-12-01T00:00:00.000Z" });

    expect(
      buildReminderOccurrences([d5], [], "2026-12", "2026-12-28")[0].state
    ).toBe("overdue");
    expect(
      buildReminderOccurrences(
        [d5],
        [makeLog({ status: "done" })],
        "2026-12",
        "2026-12-28"
      )[0].state
    ).toBe("done");
    expect(
      buildReminderOccurrences(
        [d5],
        [makeLog({ status: "skipped" })],
        "2026-12",
        "2026-12-28"
      )[0].state
    ).toBe("skipped");
    expect(
      buildReminderOccurrences(
        [d5],
        [makeLog({ deleted_at: "2026-12-06T00:00:00.000Z" })],
        "2026-12",
        "2026-12-28"
      )[0].state
    ).toBe("overdue");
    expect(
      buildReminderOccurrences([d30], [], "2026-12", "2026-12-28")[0].state
    ).toBe("upcoming");
    expect(
      buildReminderOccurrences([d30], [], "2026-12", "2026-12-30")[0].state
    ).toBe("due");
    expect(buildReminderOccurrences([del], [], "2026-12", "2026-12-28")).toEqual(
      []
    );
  });

  it("surfaces only the latest weekly due/overdue and late-month anytime items", () => {
    const tue = makeRule({
      rule_type: "weekly_dow",
      day_of_month: null,
      day_of_week: 2,
    });
    const surfaced = getSurfacedReminders([tue], [], "2026-12-28");
    expect(surfaced.map((s) => s.dueDate)).toEqual(["2026-12-22"]);

    const doneLatest = getSurfacedReminders(
      [tue],
      [makeLog({ period_key: "2026-12-21", status: "done" })],
      "2026-12-28"
    );
    expect(doneLatest).toEqual([]);

    const any = makeRule({
      id: "r-any",
      rule_type: "monthly_anytime",
      day_of_month: null,
    });
    expect(getSurfacedReminders([any], [], "2026-12-28")).toHaveLength(1);
    expect(getSurfacedReminders([any], [], "2026-12-20")).toEqual([]);

    const d30 = makeRule({ id: "r-30", day_of_month: 30 });
    expect(getSurfacedReminders([d30], [], "2026-12-28")).toEqual([]);
  });

  it("validates reminder inputs and formats ordinals/descriptions/legacy notes", () => {
    expect(() =>
      normalizeReminderInput({ title: "  ", ruleType: "monthly_anytime" })
    ).toThrow();
    expect(() =>
      normalizeReminderInput({
        title: "Rent",
        ruleType: "monthly_day",
        dayOfMonth: 0,
      })
    ).toThrow();
    expect(() =>
      normalizeReminderInput({
        title: "Rent",
        ruleType: "monthly_day",
        dayOfMonth: 32,
      })
    ).toThrow();
    expect(() =>
      normalizeReminderInput({
        title: "Rent",
        ruleType: "monthly_day",
        dayOfMonth: 2.5,
      })
    ).toThrow();
    expect(() =>
      normalizeReminderInput({
        title: "Call",
        ruleType: "weekly_dow",
        dayOfWeek: 7,
      })
    ).toThrow();
    expect(
      normalizeReminderInput({
        title: "Backup",
        ruleType: "monthly_last_day",
        dayOfMonth: 15,
      })
    ).toEqual({
      title: "Backup",
      ruleType: "monthly_last_day",
      dayOfMonth: null,
      dayOfWeek: null,
    });

    expect(
      [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)
    ).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "31st",
    ]);
    expect(
      describeReminderRule({
        rule_type: "monthly_day",
        day_of_month: 31,
        day_of_week: null,
      })
    ).toBe("Monthly · 31st (or last day)");
    expect(
      parseLegacyReminderLines("- Cold emails\r\n\n• Bills\nbills")
    ).toEqual(["Cold emails", "Bills"]);
  });
});
