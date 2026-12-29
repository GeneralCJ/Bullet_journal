import type { Entry, Tracker } from "../db/types";
import { getDaysInMonthCount, parseMonthKey } from "./calendarUtils";
import { addDaysToDateKey, parseLocalDateKey, toLocalDateKey } from "./dateUtils";
import { getDaysRemaining, parseTrackerConfig } from "./trackerUtils";

export function isValidDateKey(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toLocalDateKey(parseLocalDateKey(s)) === s;
}

export function getMonthBounds(monthKey: string): {
  start: string;
  end: string;
} {
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  const days = getDaysInMonthCount(year, monthIndex0);
  return {
    start: `${monthKey}-01`,
    end: `${monthKey}-${String(days).padStart(2, "0")}`,
  };
}

export type DueTone = "overdue" | "today" | "soon" | "later";

export function formatDuePill(
  dateKey: string,
  todayKey: string
): { label: string; tone: DueTone; days: number } {
  const days = getDaysRemaining(dateKey, todayKey) ?? 0;
  if (days === 0) return { label: "Today", tone: "today", days };
  if (days > 0) {
    return {
      label: `${days}d left`,
      tone: days <= 3 ? "soon" : "later",
      days,
    };
  }
  return { label: `${Math.abs(days)}d overdue`, tone: "overdue", days };
}

export interface DeadlineItem {
  key: string;
  source: "entry" | "tracker";
  dateKey: string;
  title: string;
  startTime: number | null;
  done: boolean;
  entry: Entry | null;
}

export function buildDeadlines(
  entries: Entry[],
  trackers: Tracker[],
  range: { start: string; end: string }
): DeadlineItem[] {
  const items: DeadlineItem[] = [];

  for (const entry of entries) {
    if (entry.deleted_at !== null) continue;
    if (entry.entry_type !== "event") continue;
    if (entry.status !== "open" && entry.status !== "done") continue;
    if (entry.log_date.length !== 10 || !isValidDateKey(entry.log_date)) continue;
    if (entry.log_date < range.start || entry.log_date > range.end) continue;

    items.push({
      key: `entry:${entry.id}`,
      source: "entry",
      dateKey: entry.log_date,
      title: entry.content,
      startTime: entry.start_time,
      done: entry.status === "done",
      entry,
    });
  }

  for (const tracker of trackers) {
    if (tracker.deleted_at !== null || tracker.archived !== 0) continue;
    const cfg = parseTrackerConfig(tracker.config_json);
    if (!isValidDateKey(cfg.countdownDate)) continue;
    if (cfg.countdownDate < range.start || cfg.countdownDate > range.end) {
      continue;
    }

    items.push({
      key: `tracker:${tracker.id}`,
      source: "tracker",
      dateKey: cfg.countdownDate,
      title: cfg.countdownLabel?.trim() || tracker.name,
      startTime: null,
      done: false,
      entry: null,
    });
  }

  return items.sort((a, b) => {
    const byDate = a.dateKey.localeCompare(b.dateKey);
    if (byDate !== 0) return byDate;
    const ta = a.startTime ?? Number.POSITIVE_INFINITY;
    const tb = b.startTime ?? Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    return a.title.localeCompare(b.title);
  });
}

export function getDueSoonWindow(todayKey: string): {
  start: string;
  end: string;
} {
  return {
    start: addDaysToDateKey(todayKey, -7),
    end: addDaysToDateKey(todayKey, 7),
  };
}
