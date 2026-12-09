import { getDb } from "../client";
import type { Tracker, TrackerConfig } from "../types";
import {
  computeStreaksFromActiveDates,
  getAnalyticsDateBounds,
  getInclusiveDayCount,
  isGoalMetForValue,
  normalizeRolloverMinutes,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import {
  getDaysInMonthCount,
  getHeatmapWindow,
  parseMonthKey,
} from "../../shared/calendarUtils";
import { addDaysToDateKey } from "../../shared/dateUtils";
import { formatMinutes } from "../../shared/timeParser";
import { formatDuration, parseTrackerConfig } from "../../shared/trackerUtils";

export interface DailyMetricPoint {
  logDate: string;
  value: number | null;
  rollingAvg: number | null;
  note: string;
}

export interface WeeklyBandPoint {
  weekKey: string;
  weekStart: string;
  avgVal: number;
  minVal: number;
  maxVal: number;
  sampleCount: number;
}

export interface DurationAggregatePoint {
  periodKey: string;
  label: string;
  totalMinutes: number;
  sampleCount: number;
  note?: string;
}

export interface PeriodAdherencePoint {
  periodKey: string;
  label: string;
  adherencePercent: number;
  metDays: number;
  totalDays: number;
}

export interface DailyCellRecord {
  logDate: string;
  value: number | null;
  note: string;
}

export interface StackItemAdherence {
  itemKey: string;
  label: string;
  cadence: "daily" | "periodic";
  daysLogged: number;
  adherencePercent: number;
  avgLoggedAt: number | null;
}

export interface StackDaySummary {
  logDate: string;
  items: Array<{ itemKey: string; loggedAt: number }>;
  ratio: number;
  note: string;
}

export interface TrackerKpiSummary {
  adherencePercent: number;
  currentStreak: number;
  bestStreak: number;
  periodStatLabel: string;
  periodStatValue: string;
}

export async function getNumericOrTime1MSeries(
  tracker: Tracker,
  anchorDate: string
): Promise<DailyMetricPoint[]> {
  const db = await getDb();
  const config = parseTrackerConfig(tracker.config_json);
  const rolloverFlag =
    tracker.metric_type === "time" && config.isEveningRollover ? 1 : 0;
  const bounds = getAnalyticsDateBounds("1M", anchorDate);
  const fetchStart = addDaysToDateKey(bounds.startDate, -6);

  const rows = await db.select<
    Array<{ log_date: string; raw_val: number | null; note: string }>
  >(
    `SELECT
       log_date,
       CASE
         WHEN value IS NOT NULL AND $4 = 1 AND value < 240 THEN value + 1440
         ELSE value
       END AS raw_val,
       note
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND deleted_at IS NULL
     ORDER BY log_date ASC`,
    [tracker.id, fetchStart, bounds.endDate, rolloverFlag]
  );

  const rowMap = new Map<string, { val: number | null; note: string }>();
  for (const r of rows) {
    rowMap.set(r.log_date, {
      val: r.raw_val !== null ? Number(r.raw_val) : null,
      note: r.note ?? "",
    });
  }

  const result: DailyMetricPoint[] = [];
  for (let i = 0; i < 30; i++) {
    const dateKey = addDaysToDateKey(bounds.startDate, i);
    const current = rowMap.get(dateKey);

    let sum = 0;
    let count = 0;
    for (let offset = 0; offset < 7; offset++) {
      const lookback = addDaysToDateKey(dateKey, -offset);
      const item = rowMap.get(lookback);
      if (item && item.val !== null) {
        sum += item.val;
        count++;
      }
    }

    result.push({
      logDate: dateKey,
      value: current?.val ?? null,
      rollingAvg: count > 0 ? Number((sum / count).toFixed(2)) : null,
      note: current?.note ?? "",
    });
  }

  return result;
}

export async function getWeeklyBandSeries(
  tracker: Tracker,
  range: "6M" | "1Y",
  anchorDate: string
): Promise<WeeklyBandPoint[]> {
  const db = await getDb();
  const config = parseTrackerConfig(tracker.config_json);
  const rolloverFlag =
    tracker.metric_type === "time" && config.isEveningRollover ? 1 : 0;
  const bounds = getAnalyticsDateBounds(range, anchorDate);

  const rows = await db.select<
    Array<{
      week_key: string;
      week_start: string;
      avg_val: number;
      min_val: number;
      max_val: number;
      sample_count: number;
    }>
  >(
    `SELECT
       strftime('%Y-W%W', log_date) AS week_key,
       MIN(log_date) AS week_start,
       AVG(CASE WHEN $4 = 1 AND value < 240 THEN value + 1440 ELSE value END) AS avg_val,
       MIN(CASE WHEN $4 = 1 AND value < 240 THEN value + 1440 ELSE value END) AS min_val,
       MAX(CASE WHEN $4 = 1 AND value < 240 THEN value + 1440 ELSE value END) AS max_val,
       COUNT(value) AS sample_count
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND value IS NOT NULL
       AND deleted_at IS NULL
     GROUP BY week_key
     ORDER BY week_start ASC`,
    [tracker.id, bounds.startDate, bounds.endDate, rolloverFlag]
  );

  return rows.map((r) => ({
    weekKey: r.week_key,
    weekStart: r.week_start,
    avgVal: Number(Number(r.avg_val).toFixed(2)),
    minVal: Number(r.min_val),
    maxVal: Number(r.max_val),
    sampleCount: Number(r.sample_count),
  }));
}

export async function getDurationSeries(
  trackerId: string,
  range: AnalyticsRange,
  anchorDate: string
): Promise<DurationAggregatePoint[]> {
  const db = await getDb();
  const bounds = getAnalyticsDateBounds(range, anchorDate);

  if (range === "1M") {
    const rows = await db.select<
      Array<{ log_date: string; value: number | null; note: string }>
    >(
      `SELECT log_date, value, note
       FROM tracker_logs
       WHERE tracker_id = $1
         AND log_date >= $2
         AND log_date <= $3
         AND deleted_at IS NULL
       ORDER BY log_date ASC`,
      [trackerId, bounds.startDate, bounds.endDate]
    );
    const map = new Map(rows.map((r) => [r.log_date, r]));
    const points: DurationAggregatePoint[] = [];
    for (let i = 0; i < 30; i++) {
      const dateKey = addDaysToDateKey(bounds.startDate, i);
      const row = map.get(dateKey);
      points.push({
        periodKey: dateKey,
        label: dateKey.slice(5),
        totalMinutes: row?.value ? Number(row.value) : 0,
        sampleCount: row?.value !== null && row?.value !== undefined ? 1 : 0,
        note: row?.note ?? "",
      });
    }
    return points;
  }

  if (range === "6M") {
    const rows = await db.select<
      Array<{
        week_key: string;
        week_start: string;
        total_minutes: number;
        sample_count: number;
      }>
    >(
      `SELECT
         strftime('%Y-W%W', log_date) AS week_key,
         MIN(log_date) AS week_start,
         COALESCE(SUM(value), 0) AS total_minutes,
         COUNT(value) AS sample_count
       FROM tracker_logs
       WHERE tracker_id = $1
         AND log_date >= $2
         AND log_date <= $3
         AND value IS NOT NULL
         AND deleted_at IS NULL
       GROUP BY week_key
       ORDER BY week_start ASC`,
      [trackerId, bounds.startDate, bounds.endDate]
    );
    return rows.map((r) => ({
      periodKey: r.week_key,
      label: r.week_start.slice(5),
      totalMinutes: Number(r.total_minutes),
      sampleCount: Number(r.sample_count),
    }));
  }

  const rows = await db.select<
    Array<{
      month_key: string;
      total_minutes: number;
      sample_count: number;
    }>
  >(
    `SELECT
       substr(log_date, 1, 7) AS month_key,
       COALESCE(SUM(value), 0) AS total_minutes,
       COUNT(value) AS sample_count
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND value IS NOT NULL
       AND deleted_at IS NULL
     GROUP BY month_key
     ORDER BY month_key ASC`,
    [trackerId, bounds.startDate, bounds.endDate]
  );
  return rows.map((r) => ({
    periodKey: r.month_key,
    label: r.month_key,
    totalMinutes: Number(r.total_minutes),
    sampleCount: Number(r.sample_count),
  }));
}

export async function getDailyCellsForRange(
  trackerId: string,
  startDate: string,
  endDate: string
): Promise<DailyCellRecord[]> {
  const db = await getDb();
  const rows = await db.select<
    Array<{ log_date: string; value: number | null; note: string }>
  >(
    `SELECT log_date, value, note
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND deleted_at IS NULL
     ORDER BY log_date ASC`,
    [trackerId, startDate, endDate]
  );

  return rows.map((r) => ({
    logDate: r.log_date,
    value: r.value !== null ? Number(r.value) : null,
    note: r.note ?? "",
  }));
}

export async function getMonthlyAdherenceSummary(
  tracker: Tracker,
  anchorDate: string
): Promise<PeriodAdherencePoint[]> {
  const db = await getDb();
  const config = parseTrackerConfig(tracker.config_json);
  const bounds = getAnalyticsDateBounds("1Y", anchorDate);

  const rows = await db.select<
    Array<{ log_date: string; value: number | null }>
  >(
    `SELECT log_date, value
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND value IS NOT NULL
       AND deleted_at IS NULL`,
    [tracker.id, bounds.startDate, bounds.endDate]
  );

  const isAvoid = config.habitPolarity === "avoid";
  const monthBuckets = new Map<
    string,
    { met: number; total: number; logged: number }
  >();
  const totalDays = getInclusiveDayCount(bounds.startDate, bounds.endDate);

  for (let i = 0; i < totalDays; i++) {
    const dk = addDaysToDateKey(bounds.startDate, i);
    const mk = dk.slice(0, 7);
    const existing = monthBuckets.get(mk);
    if (existing) existing.total++;
    else monthBuckets.set(mk, { met: 0, total: 1, logged: 0 });
  }

  for (const r of rows) {
    const mk = r.log_date.slice(0, 7);
    const bucket = monthBuckets.get(mk);
    if (!bucket) continue;
    bucket.logged++;
    if (isGoalMetForValue(tracker, config, Number(r.value))) {
      bucket.met++;
    }
  }

  return Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mk, counts]) => {
      const { monthIndex0 } = parseMonthKey(mk);
      const shortMonth = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ][monthIndex0];
      const denominator = isAvoid ? counts.logged : counts.total;
      const adherencePercent =
        isAvoid && counts.logged === 0
          ? 0
          : Math.round((counts.met / Math.max(1, denominator)) * 100);
      return {
        periodKey: mk,
        label: shortMonth ?? mk,
        metDays: counts.met,
        totalDays: counts.total,
        adherencePercent,
      };
    });
}

export async function getStackAnalytics(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<{
  itemAdherence: StackItemAdherence[];
  dailySummaries: StackDaySummary[];
}> {
  const db = await getDb();
  const config = parseTrackerConfig(tracker.config_json);
  const stackItems = config.stackItems ?? [];
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const totalDays = getInclusiveDayCount(bounds.startDate, bounds.endDate);
  const monthWin = getHeatmapWindow(anchorDate.slice(0, 7), range);
  const heatmapStartDate =
    monthWin.startDate < bounds.startDate ? monthWin.startDate : bounds.startDate;
  const heatmapEndDate = monthWin.endDate;

  const [itemRows, dayRows, noteRows] = await Promise.all([
    db.select<
      Array<{
        item_key: string;
        days_logged: number;
        avg_logged_at: number | null;
      }>
    >(
      `SELECT
         item_key,
         COUNT(DISTINCT log_date) AS days_logged,
         AVG(logged_at) AS avg_logged_at
       FROM tracker_stack_events
       WHERE tracker_id = $1
         AND log_date >= $2
         AND log_date <= $3
         AND deleted_at IS NULL
       GROUP BY item_key`,
      [tracker.id, bounds.startDate, bounds.endDate]
    ),
    db.select<
      Array<{
        log_date: string;
        item_key: string;
        logged_at: number;
      }>
    >(
      `SELECT log_date, item_key, logged_at
       FROM tracker_stack_events
       WHERE tracker_id = $1
         AND log_date >= $2
         AND log_date <= $3
         AND deleted_at IS NULL
       ORDER BY log_date ASC, logged_at ASC`,
      [tracker.id, heatmapStartDate, heatmapEndDate]
    ),
    db.select<Array<{ log_date: string; note: string }>>(
      `SELECT log_date, note
       FROM tracker_logs
       WHERE tracker_id = $1
         AND log_date >= $2
         AND log_date <= $3
         AND deleted_at IS NULL`,
      [tracker.id, heatmapStartDate, heatmapEndDate]
    ),
  ]);

  const itemStatMap = new Map(itemRows.map((r) => [r.item_key, r]));
  const allKeys = new Set<string>(stackItems.map((i) => i.key));
  for (const r of itemRows) allKeys.add(r.item_key);

  const itemAdherence: StackItemAdherence[] = Array.from(allKeys).map((key) => {
    const def = stackItems.find((i) => i.key === key);
    const stat = itemStatMap.get(key);
    const daysLogged = Number(stat?.days_logged ?? 0);
    return {
      itemKey: key,
      label: def?.label ?? key,
      cadence: def?.cadence ?? "daily",
      daysLogged,
      adherencePercent: Math.round((daysLogged / Math.max(1, totalDays)) * 100),
      avgLoggedAt:
        stat?.avg_logged_at !== null && stat?.avg_logged_at !== undefined
          ? Math.round(Number(stat.avg_logged_at))
          : null,
    };
  });

  const dailyDenominator = Math.max(
    1,
    stackItems.filter((i) => i.cadence === "daily").length || allKeys.size || 1
  );
  const dailyItemSet = new Set(
    stackItems.filter((i) => i.cadence === "daily").map((i) => i.key)
  );

  const noteMap = new Map(noteRows.map((n) => [n.log_date, n.note ?? ""]));
  const eventsByDate = new Map<
    string,
    Array<{ itemKey: string; loggedAt: number }>
  >();

  for (const row of dayRows) {
    const list = eventsByDate.get(row.log_date);
    const entry = { itemKey: row.item_key, loggedAt: Number(row.logged_at) };
    if (list) list.push(entry);
    else eventsByDate.set(row.log_date, [entry]);
  }

  const allDates = new Set<string>([
    ...eventsByDate.keys(),
    ...noteMap.keys(),
  ]);

  const dailySummaries: StackDaySummary[] = Array.from(allDates)
    .sort()
    .map((dateKey) => {
      const items = eventsByDate.get(dateKey) ?? [];
      const uniqueKeys = new Set(items.map((i) => i.itemKey));
      let matchedCount = 0;
      if (dailyItemSet.size > 0) {
        for (const k of uniqueKeys) {
          if (dailyItemSet.has(k)) matchedCount++;
        }
      } else {
        matchedCount = uniqueKeys.size;
      }

      return {
        logDate: dateKey,
        items,
        ratio: Math.min(1, matchedCount / dailyDenominator),
        note: noteMap.get(dateKey) ?? "",
      };
    });

  return { itemAdherence, dailySummaries };
}

export async function getTrackerKpiSummary(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<TrackerKpiSummary> {
  const db = await getDb();
  const config: TrackerConfig = parseTrackerConfig(tracker.config_json);
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const totalDays = getInclusiveDayCount(bounds.startDate, bounds.endDate);

  if (tracker.metric_type === "stack") {
    const stackData = await getStackAnalytics(tracker, range, anchorDate);
    const metDates = stackData.dailySummaries
      .filter((d) => d.ratio >= 1)
      .map((d) => d.logDate);
    const streaks = computeStreaksFromActiveDates(metDates, anchorDate);
    const avgRatio =
      stackData.dailySummaries.length > 0
        ? Math.round(
            (stackData.dailySummaries.reduce((acc, d) => acc + d.ratio, 0) /
              totalDays) *
              100
          )
        : 0;
    const totalEvents = stackData.dailySummaries.reduce(
      (acc, d) => acc + d.items.length,
      0
    );

    return {
      adherencePercent: avgRatio,
      currentStreak: streaks.currentStreak,
      bestStreak: streaks.bestStreak,
      periodStatLabel: "Logs in Period",
      periodStatValue: `${totalEvents} taps`,
    };
  }

  const rows = await db.select<
    Array<{ log_date: string; value: number | null }>
  >(
    `SELECT log_date, value
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND value IS NOT NULL
       AND deleted_at IS NULL
     ORDER BY log_date ASC`,
    [tracker.id, bounds.startDate, bounds.endDate]
  );

  const metDates: string[] = [];
  const failedDates: string[] = [];
  for (const r of rows) {
    if (isGoalMetForValue(tracker, config, Number(r.value))) {
      metDates.push(r.log_date);
    } else {
      failedDates.push(r.log_date);
    }
  }
  const streaks = computeStreaksFromActiveDates(
    metDates,
    anchorDate,
    failedDates
  );
  const isAvoid = config.habitPolarity === "avoid";
  const adherencePercent = isAvoid
    ? rows.length > 0
      ? Math.round((metDates.length / rows.length) * 100)
      : 0
    : Math.round((metDates.length / Math.max(1, totalDays)) * 100);

  let periodStatLabel = "Period Avg";
  let periodStatValue = "—";

  if (rows.length > 0) {
    if (tracker.metric_type === "duration") {
      const sum = rows.reduce((acc, r) => acc + Number(r.value), 0);
      periodStatLabel = "Period Total";
      periodStatValue = formatDuration(sum);
    } else if (tracker.metric_type === "boolean") {
      periodStatLabel = isAvoid ? "Clean Days" : "Days Completed";
      periodStatValue = isAvoid
        ? `${metDates.length} / ${rows.length} logged`
        : `${metDates.length} / ${totalDays}d`;
    } else if (tracker.metric_type === "count") {
      const sum = rows.reduce((acc, r) => acc + Number(r.value), 0);
      periodStatLabel = "Period Total";
      periodStatValue = `${sum}${tracker.unit ? ` ${tracker.unit}` : ""}`;
    } else if (tracker.metric_type === "time") {
      const avg =
        rows.reduce(
          (acc, r) =>
            acc +
            normalizeRolloverMinutes(
              Number(r.value),
              config.isEveningRollover
            ),
          0
        ) / rows.length;
      periodStatLabel = "Period Avg Time";
      periodStatValue = formatMinutes(((Math.round(avg) % 1440) + 1440) % 1440);
    } else {
      const avg =
        rows.reduce((acc, r) => acc + Number(r.value), 0) / rows.length;
      periodStatLabel = "Period Avg";
      periodStatValue = `${avg.toFixed(1)}${
        tracker.unit ? ` ${tracker.unit}` : ""
      }`;
    }
  }

  return {
    adherencePercent,
    currentStreak: streaks.currentStreak,
    bestStreak: streaks.bestStreak,
    periodStatLabel,
    periodStatValue,
  };
}

export function getMonthWindowDayCount(monthKey: string): number {
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  return getDaysInMonthCount(year, monthIndex0);
}
