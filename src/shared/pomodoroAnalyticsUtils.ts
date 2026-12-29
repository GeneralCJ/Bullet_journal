import type { PomodoroDailyRollup } from "../db/types";
import {
  MONTH_SHORT_NAMES,
  addMonthsToMonthKey,
  getWeekStartMonday as calendarWeekStartMonday,
} from "./calendarUtils";
import { addDaysToDateKey, parseLocalDateKey } from "./dateUtils";

export type PomodoroHistoryRange = "1M" | "3M" | "6M" | "1Y";
export type PomodoroTimeUnit = "min" | "hr";
export type PomodoroGranularity = "day" | "week" | "month";

export interface PomodoroHistoryBounds {
  startDate: string;
  endDate: string;
  granularity: PomodoroGranularity;
}

export interface PomodoroHistoryBucket {
  /** YYYY-MM-DD (day or Monday week start) or YYYY-MM (month). */
  bucketKey: string;
  /** Exact SUM(actual_seconds). Never rounds × planned minutes. */
  focusSeconds: number;
  focusMinutes: number;
  focusHours: number;
  completedRounds: number;
  partialSessions: number;
  /** Total focus sessions = completedRounds + partialSessions. */
  sessionCount: number;
  avgSessionMinutes: number | null;
  activeDays: number;
  /** Clipped first/last week or ongoing month. */
  isPartial: boolean;
}

export interface PomodoroHistorySummary {
  totalFocusSeconds: number;
  totalSessions: number;
  totalCompletedRounds: number;
  totalPartialSessions: number;
  activeDays: number;
  avgSessionSeconds: number;
  avgPerActiveDaySeconds: number;
}

/** Monday YYYY-MM-DD of the Mon–Sun week containing dateKey. */
export function getWeekStartMonday(dateKey: string): string {
  return calendarWeekStartMonday(dateKey);
}

export function getPomodoroHistoryBounds(
  range: PomodoroHistoryRange,
  anchorDate: string
): PomodoroHistoryBounds {
  switch (range) {
    case "1M":
      return {
        startDate: addDaysToDateKey(anchorDate, -29),
        endDate: anchorDate,
        granularity: "day",
      };
    case "3M":
      return {
        startDate: addDaysToDateKey(anchorDate, -89),
        endDate: anchorDate,
        granularity: "week",
      };
    case "6M":
      return {
        startDate: addDaysToDateKey(anchorDate, -179),
        endDate: anchorDate,
        granularity: "week",
      };
    case "1Y":
      return {
        startDate: `${addMonthsToMonthKey(anchorDate.slice(0, 7), -11)}-01`,
        endDate: anchorDate,
        granularity: "month",
      };
  }
}

function isLastDayOfMonth(dateKey: string): boolean {
  const d = parseLocalDateKey(dateKey);
  const next = parseLocalDateKey(addDaysToDateKey(dateKey, 1));
  return next.getMonth() !== d.getMonth();
}

function bucketKeyFor(logDate: string, granularity: PomodoroGranularity): string {
  if (granularity === "day") return logDate;
  if (granularity === "week") return getWeekStartMonday(logDate);
  return logDate.slice(0, 7);
}

function emptyBucket(bucketKey: string, isPartial: boolean): PomodoroHistoryBucket {
  return {
    bucketKey,
    focusSeconds: 0,
    focusMinutes: 0,
    focusHours: 0,
    completedRounds: 0,
    partialSessions: 0,
    sessionCount: 0,
    avgSessionMinutes: null,
    activeDays: 0,
    isPartial,
  };
}

function listBucketKeys(
  bounds: PomodoroHistoryBounds
): Array<{ key: string; isPartial: boolean }> {
  const { startDate, endDate, granularity } = bounds;
  const out: Array<{ key: string; isPartial: boolean }> = [];

  if (granularity === "day") {
    for (let d = startDate; d <= endDate; d = addDaysToDateKey(d, 1)) {
      out.push({ key: d, isPartial: false });
    }
    return out;
  }

  if (granularity === "week") {
    const lastWeek = getWeekStartMonday(endDate);
    for (
      let w = getWeekStartMonday(startDate);
      w <= lastWeek;
      w = addDaysToDateKey(w, 7)
    ) {
      out.push({
        key: w,
        isPartial: w < startDate || addDaysToDateKey(w, 6) > endDate,
      });
    }
    return out;
  }

  const endMonth = endDate.slice(0, 7);
  const ongoing = !isLastDayOfMonth(endDate);
  for (
    let m = startDate.slice(0, 7);
    m <= endMonth;
    m = addMonthsToMonthKey(m, 1)
  ) {
    out.push({ key: m, isPartial: m === endMonth && ongoing });
  }
  return out;
}

export function buildPomodoroHistorySeries(
  rollups: ReadonlyArray<PomodoroDailyRollup>,
  range: PomodoroHistoryRange,
  anchorDate: string
): PomodoroHistoryBucket[] {
  const bounds = getPomodoroHistoryBounds(range, anchorDate);
  const buckets = listBucketKeys(bounds).map((b) => emptyBucket(b.key, b.isPartial));
  const byKey = new Map(buckets.map((b) => [b.bucketKey, b]));

  for (const r of rollups) {
    if (r.logDate < bounds.startDate || r.logDate > bounds.endDate) continue;
    const bucket = byKey.get(bucketKeyFor(r.logDate, bounds.granularity));
    if (!bucket) continue;
    const partial = r.partialSessions ?? 0;
    const sessions = r.sessionCount ?? r.completedRounds + partial;
    bucket.focusSeconds += r.focusSeconds;
    bucket.completedRounds += r.completedRounds;
    bucket.partialSessions += partial;
    bucket.sessionCount += sessions;
    if (r.focusSeconds > 0 || sessions > 0) bucket.activeDays += 1;
  }

  for (const b of buckets) {
    b.focusMinutes = b.focusSeconds / 60;
    b.focusHours = b.focusSeconds / 3600;
    b.avgSessionMinutes =
      b.sessionCount > 0 ? b.focusSeconds / 60 / b.sessionCount : null;
  }
  return buckets;
}

export function summarizePomodoroHistory(
  rollups: ReadonlyArray<PomodoroDailyRollup>
): PomodoroHistorySummary {
  let totalFocusSeconds = 0;
  let totalSessions = 0;
  let totalCompletedRounds = 0;
  let totalPartialSessions = 0;
  let activeDays = 0;
  for (const r of rollups) {
    const partial = r.partialSessions ?? 0;
    const sessions = r.sessionCount ?? r.completedRounds + partial;
    totalFocusSeconds += r.focusSeconds;
    totalSessions += sessions;
    totalCompletedRounds += r.completedRounds;
    totalPartialSessions += partial;
    if (r.focusSeconds > 0 || sessions > 0) activeDays += 1;
  }
  return {
    totalFocusSeconds,
    totalSessions,
    totalCompletedRounds,
    totalPartialSessions,
    activeDays,
    avgSessionSeconds: totalSessions > 0 ? totalFocusSeconds / totalSessions : 0,
    avgPerActiveDaySeconds: activeDays > 0 ? totalFocusSeconds / activeDays : 0,
  };
}

function pickEvenly(keys: string[], target: number): string[] {
  const n = keys.length;
  if (n <= target) return keys;
  const picked = new Set<number>();
  for (let i = 0; i < target; i++) {
    picked.add(Math.round((i * (n - 1)) / (target - 1)));
  }
  return [...picked].sort((a, b) => a - b).map((i) => keys[i]);
}

export function pickPomodoroTicks(
  keys: string[],
  range: PomodoroHistoryRange
): string[] {
  if (keys.length === 0) return [];
  if (range === "1Y") return keys;
  if (range === "6M") {
    const starts: string[] = [];
    let prev = "";
    for (const k of keys) {
      const mk = k.slice(0, 7);
      if (mk !== prev) {
        starts.push(k);
        prev = mk;
      }
    }
    return starts.length <= 8 ? starts : pickEvenly(starts, 7);
  }
  return pickEvenly(keys, 7);
}

export function formatPomodoroDurationWithUnit(
  seconds: number,
  unit: PomodoroTimeUnit
): string {
  if (unit === "hr") {
    if (seconds === 0) return "0h";
    return `${(seconds / 3600).toFixed(seconds % 3600 === 0 ? 0 : 1)}h`;
  }
  const mins = seconds / 60;
  if (mins === 0) return "0m";
  if (mins < 10) {
    const r = Math.round(mins * 10) / 10;
    if (!Number.isInteger(r)) return `${r}m`;
  }
  return `${Math.round(mins)}m`;
}

function formatDateLabel(key: string): string {
  const full = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (full) {
    return `${Number(full[3])} ${MONTH_SHORT_NAMES[Number(full[2]) - 1] ?? full[2]} ${full[1]}`;
  }
  const month = key.match(/^(\d{4})-(\d{2})$/);
  if (month) {
    return `${MONTH_SHORT_NAMES[Number(month[2]) - 1] ?? month[2]} ${month[1]}`;
  }
  return key;
}

export function formatPomodoroTooltipHeading(
  bucketKey: string,
  granularity: PomodoroGranularity
): string {
  const label = formatDateLabel(bucketKey);
  return granularity === "week" ? `Week of ${label}` : label;
}
