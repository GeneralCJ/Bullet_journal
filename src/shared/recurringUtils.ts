import type {
  RecurringReminder,
  RecurringReminderLog,
  ReminderRuleType,
} from "../db/types";
import { getDaysInMonthCount, getWeekStartMonday, parseMonthKey } from "./calendarUtils";
import { addDaysToDateKey, parseLocalDateKey } from "./dateUtils";
import { getMonthBounds } from "./deadlineUtils";

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export interface ReminderInput {
  title: string;
  ruleType: ReminderRuleType;
  dayOfMonth?: number | null;
  dayOfWeek?: number | null;
}

export interface NormalizedReminderInput {
  title: string;
  ruleType: ReminderRuleType;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
}

export function normalizeReminderInput(
  input: ReminderInput
): NormalizedReminderInput {
  const title = input.title.trim();
  if (!title) throw new Error("Reminder title required");
  if (title.length > 120) throw new Error("Reminder title too long");

  switch (input.ruleType) {
    case "monthly_day": {
      const dom = input.dayOfMonth;
      if (typeof dom !== "number" || !Number.isInteger(dom) || dom < 1 || dom > 31) {
        throw new Error("Day of month must be an integer between 1 and 31");
      }
      return { title, ruleType: "monthly_day", dayOfMonth: dom, dayOfWeek: null };
    }
    case "weekly_dow": {
      const dow = input.dayOfWeek;
      if (typeof dow !== "number" || !Number.isInteger(dow) || dow < 0 || dow > 6) {
        throw new Error("Day of week must be an integer between 0 and 6");
      }
      return { title, ruleType: "weekly_dow", dayOfMonth: null, dayOfWeek: dow };
    }
    case "monthly_last_day":
    case "monthly_anytime":
      return { title, ruleType: input.ruleType, dayOfMonth: null, dayOfWeek: null };
    default:
      throw new Error("Invalid reminder rule type");
  }
}

export function getReminderPeriodKey(
  ruleType: ReminderRuleType,
  dueDate: string
): string {
  if (ruleType === "weekly_dow") {
    return getWeekStartMonday(dueDate);
  }
  return dueDate.slice(0, 7);
}

export function expandReminderDueDates(
  rule: RecurringReminder,
  monthKey: string
): string[] {
  if (rule.deleted_at !== null) return [];
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  const daysInMonth = getDaysInMonthCount(year, monthIndex0);
  const monthEnd = `${monthKey}-${String(daysInMonth).padStart(2, "0")}`;

  if (rule.rule_type === "monthly_anytime") {
    return monthKey >= rule.starts_on.slice(0, 7) ? [monthEnd] : [];
  }

  if (rule.rule_type === "monthly_last_day") {
    return monthEnd >= rule.starts_on ? [monthEnd] : [];
  }

  if (rule.rule_type === "monthly_day") {
    const clampedDay = Math.min(Math.max(1, rule.day_of_month ?? 1), daysInMonth);
    const due = `${monthKey}-${String(clampedDay).padStart(2, "0")}`;
    return due >= rule.starts_on ? [due] : [];
  }

  const targetDow = rule.day_of_week;
  if (targetDow === null) return [];
  const dates: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dk = `${monthKey}-${String(d).padStart(2, "0")}`;
    if (dk < rule.starts_on) continue;
    if (parseLocalDateKey(dk).getDay() === targetDow) {
      dates.push(dk);
    }
  }
  return dates;
}

export function getReminderLogKeyRange(monthKey: string): {
  start: string;
  end: string;
} {
  const { end } = getMonthBounds(monthKey);
  const ws = getWeekStartMonday(`${monthKey}-01`);
  return {
    start: ws < monthKey ? ws : monthKey,
    end,
  };
}

export type OccurrenceState = "done" | "skipped" | "due" | "overdue" | "upcoming";

export interface ReminderOccurrence {
  reminderId: string;
  title: string;
  ruleType: ReminderRuleType;
  dueDate: string;
  isAnytime: boolean;
  periodKey: string;
  state: OccurrenceState;
  logId: string | null;
  sortOrder: number;
}

export function buildReminderOccurrences(
  rules: RecurringReminder[],
  logs: RecurringReminderLog[],
  monthKey: string,
  todayKey: string
): ReminderOccurrence[] {
  const activeRuleIds = new Set(
    rules.filter((r) => r.deleted_at === null).map((r) => r.id)
  );
  const logMap = new Map<string, RecurringReminderLog>();
  for (const log of logs) {
    if (log.deleted_at !== null || !activeRuleIds.has(log.reminder_id)) continue;
    logMap.set(`${log.reminder_id}|${log.period_key}`, log);
  }

  const out: ReminderOccurrence[] = [];
  for (const rule of rules) {
    if (rule.deleted_at !== null) continue;
    const dueDates = expandReminderDueDates(rule, monthKey);
    const isAnytime = rule.rule_type === "monthly_anytime";

    for (const dueDate of dueDates) {
      const periodKey = getReminderPeriodKey(rule.rule_type, dueDate);
      const log = logMap.get(`${rule.id}|${periodKey}`);
      let state: OccurrenceState;
      if (log) {
        state = log.status;
      } else if (isAnytime) {
        state = todayKey > dueDate ? "overdue" : "upcoming";
      } else if (dueDate === todayKey) {
        state = "due";
      } else if (dueDate < todayKey) {
        state = "overdue";
      } else {
        state = "upcoming";
      }

      out.push({
        reminderId: rule.id,
        title: rule.title,
        ruleType: rule.rule_type,
        dueDate,
        isAnytime,
        periodKey,
        state,
        logId: log?.id ?? null,
        sortOrder: rule.sort_order,
      });
    }
  }

  return out.sort((a, b) => {
    if (a.isAnytime !== b.isAnytime) return a.isAnytime ? 1 : -1;
    const byDate = a.dueDate.localeCompare(b.dueDate);
    if (byDate !== 0) return byDate;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.title.localeCompare(b.title);
  });
}

export function getSurfacedReminders(
  rules: RecurringReminder[],
  logs: RecurringReminderLog[],
  todayKey: string
): ReminderOccurrence[] {
  const monthKey = todayKey.slice(0, 7);
  const { end: monthEnd } = getMonthBounds(monthKey);
  const all = buildReminderOccurrences(rules, logs, monthKey, todayKey);
  const latestByRule = new Map<string, ReminderOccurrence>();

  for (const occ of all) {
    if (occ.isAnytime) {
      if (
        occ.state !== "done" &&
        occ.state !== "skipped" &&
        todayKey >= addDaysToDateKey(monthEnd, -6)
      ) {
        latestByRule.set(occ.reminderId, occ);
      }
      continue;
    }

    if (occ.dueDate <= todayKey) {
      const prev = latestByRule.get(occ.reminderId);
      if (!prev || occ.dueDate > prev.dueDate) {
        latestByRule.set(occ.reminderId, occ);
      }
    }
  }

  return Array.from(latestByRule.values()).filter((occ) =>
    occ.isAnytime ? true : occ.state === "due" || occ.state === "overdue"
  );
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function describeReminderRule(
  rule: Pick<RecurringReminder, "rule_type" | "day_of_month" | "day_of_week">
): string {
  switch (rule.rule_type) {
    case "monthly_day": {
      const dom = rule.day_of_month ?? 1;
      return dom >= 29
        ? `Monthly · ${ordinal(dom)} (or last day)`
        : `Monthly · ${ordinal(dom)}`;
    }
    case "monthly_last_day":
      return "Monthly · last day";
    case "monthly_anytime":
      return "Anytime this month";
    case "weekly_dow":
      return `Every ${WEEKDAY_SHORT[rule.day_of_week ?? 0] ?? "Sun"}`;
  }
}

export function parseLegacyReminderLines(text: string): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const cleaned = raw.replace(/^[\s•*\-–]+/, "").trim().slice(0, 120);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(cleaned);
  }
  return lines;
}
