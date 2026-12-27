import { getDb } from "../client";
import type { Tracker, TrackerConfig } from "../types";
import {
  computeCircularTimeStats,
  computeHonestPercent,
  computeLinearSlopePerWeek,
  computeMedian,
  computeQuantiles,
  computeStreaksFromActiveDates,
  formatSmartNumber,
  getActiveWindowStart,
  getAnalyticsDateBounds,
  getInclusiveDayCount,
  getSundayWeekKey,
  isGoalMetForValue,
  type AnalyticsBounds,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import {
  addMonthsToMonthKey,
  getDaysInMonthCount,
  getHeatmapWindow,
  MONTH_SHORT_NAMES,
  parseMonthKey,
} from "../../shared/calendarUtils";
import { addDaysToDateKey, parseLocalDateKey } from "../../shared/dateUtils";
import { formatDuration, parseTrackerConfig } from "../../shared/trackerUtils";
import { formatMinutes } from "../../shared/timeParser";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface DailyMetricPoint {
  logDate: string;
  value: number | null;
  rollingAvg: number | null;
  rollingMedian: number | null;
  rollingSamples: number;
  note: string;
}

export interface WeeklyBandPoint {
  weekKey: string;
  weekStart: string;
  avgVal: number | null;
  medianVal: number | null;
  minVal: number | null;
  maxVal: number | null;
  q25: number | null;
  q75: number | null;
  rangeBand: [number, number] | null;
  iqrBand: [number, number] | null;
  sampleCount: number;
  isPartial: boolean;
  trendVal: number | null;
}

export interface DurationAggregatePoint {
  periodKey: string;
  label: string;
  /** null = no log in the period; gaps stay honest. */
  totalMinutes: number | null;
  sampleCount: number;
  avgPerDay: number | null;
  elapsedDays: number;
  isPartial: boolean;
  rollingAvg7d: number | null;
  cumulativeMinutes: number | null;
  targetPaceMinutes: number | null;
  goalMet: boolean | null;
  note?: string;
}

export interface CountSeriesPoint {
  periodKey: string;
  label: string;
  /** 1M only: that day's logged value. */
  value: number | null;
  rollingAvg: number | null;
  rollingSamples: number;
  totalCount: number | null;
  avgPerDay: number | null;
  sampleCount: number;
  elapsedDays: number;
  isPartial: boolean;
  goalMet: boolean | null;
  note: string;
}

export interface BooleanTrendPoint {
  periodKey: string;
  label: string;
  /** 1M only: 1 met, 0 not met, null unlogged. */
  value: number | null;
  rolling7dPercent: number | null;
  /** Build: met / tracked days. Avoid: clean / logged days. */
  adherencePercent: number | null;
  cleanRatePercent: number | null;
  checkInRatePercent: number | null;
  metDays: number;
  totalDays: number;
  loggedDays: number;
  rolling4wPercent: number | null;
  rolling3mPercent: number | null;
  isPartial: boolean;
  note: string;
}

export type PeriodAdherencePoint = BooleanTrendPoint;

export interface AvoidStreakPoint {
  logDate: string;
  label: string;
  cleanStreak: number | null;
  status: "clean" | "slipped" | "unlogged";
  note: string;
}

export interface WeekdayBreakdownPoint {
  dow: number;
  label: string;
  metDays: number;
  loggedDays: number;
  totalDays: number;
  metPercent: number | null;
  avgValue: number | null;
  slipCount: number;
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
  /** null for periodic items: they are not judged as daily habits. */
  adherencePercent: number | null;
  perWeekRate: number;
  avgLoggedAt: number | null;
}

export interface StackDaySummary {
  logDate: string;
  items: Array<{ itemKey: string; loggedAt: number }>;
  ratio: number;
  note: string;
}

export interface StackCompletionPoint {
  logDate: string;
  label: string;
  ratioPercent: number | null;
  rolling7dPercent: number | null;
}

export interface StackScatterEvent {
  dateKey: string;
  dayIndex: number;
  itemKey: string;
  loggedAt: number;
  note: string;
}

export interface StackAnalytics {
  itemAdherence: StackItemAdherence[];
  dailySummaries: StackDaySummary[];
  dailyCompletionSeries: StackCompletionPoint[];
  timeScatterEvents: StackScatterEvent[];
}

export interface TrackerKpiSummary {
  adherencePercent: number | null;
  adherenceDetail: string;
  checkInRatePercent: number | null;
  currentStreak: number;
  bestStreak: number;
  periodStatLabel: string;
  periodStatValue: string;
  trendLabel: string | null;
  trendValue: string | null;
}

export interface SparklinePoint {
  date: string;
  value: number | null;
  met: boolean | null;
}

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

interface Bucket {
  key: string;
  label: string;
  start: string;
  end: string;
}

const WEEKDAY_ORDER_MON_SUN = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const maxKey = (...keys: string[]) => keys.reduce((a, b) => (b > a ? b : a));
const minKey = (...keys: string[]) => keys.reduce((a, b) => (b < a ? b : a));

function monthEnd(monthKey: string): string {
  return `${monthKey}-${String(getMonthWindowDayCount(monthKey)).padStart(2, "0")}`;
}

function bucketKeyOf(kind: "week" | "month", dateKey: string): string {
  return kind === "week" ? getSundayWeekKey(dateKey) : dateKey.slice(0, 7);
}

function buildBuckets(
  kind: "week" | "month",
  bounds: AnalyticsBounds
): Bucket[] {
  const out: Bucket[] = [];
  if (kind === "week") {
    for (
      let k = getSundayWeekKey(bounds.startDate);
      k <= bounds.endDate;
      k = addDaysToDateKey(k, 7)
    ) {
      out.push({ key: k, label: k.slice(5), start: k, end: addDaysToDateKey(k, 6) });
    }
  } else {
    for (
      let mk = bounds.startDate.slice(0, 7);
      mk <= bounds.endDate.slice(0, 7);
      mk = addMonthsToMonthKey(mk, 1)
    ) {
      out.push({
        key: mk,
        label: MONTH_SHORT_NAMES[parseMonthKey(mk).monthIndex0] ?? mk,
        start: `${mk}-01`,
        end: monthEnd(mk),
      });
    }
  }
  return out;
}

/** Days of a bucket that are inside the window and the habit's active period. */
function bucketSpan(
  b: Bucket,
  bounds: AnalyticsBounds,
  activeStart: string | null
): { elapsed: number; isPartial: boolean } {
  if (!activeStart) return { elapsed: 0, isPartial: true };
  const s = maxKey(b.start, bounds.startDate, activeStart);
  const e = minKey(b.end, bounds.endDate);
  const elapsed = s <= e ? getInclusiveDayCount(s, e) : 0;
  return { elapsed, isPartial: elapsed < getInclusiveDayCount(b.start, b.end) };
}

async function getFirstLogDate(tracker: Tracker): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<Array<{ first_date: string | null }>>(
    tracker.metric_type === "stack"
      ? `SELECT MIN(log_date) AS first_date
         FROM tracker_stack_events
         WHERE tracker_id = $1 AND deleted_at IS NULL`
      : `SELECT MIN(log_date) AS first_date
         FROM tracker_logs
         WHERE tracker_id = $1 AND deleted_at IS NULL`,
    [tracker.id]
  );
  return rows[0]?.first_date ?? null;
}

async function getActiveStart(
  tracker: Tracker,
  bounds: AnalyticsBounds
): Promise<string | null> {
  return getActiveWindowStart(
    bounds.startDate,
    tracker.created_at,
    await getFirstLogDate(tracker),
    bounds.endDate
  );
}

interface LogRow {
  log_date: string;
  value: number | null;
  note: string;
}

async function fetchLogs(
  trackerId: string,
  startDate: string,
  endDate: string
): Promise<LogRow[]> {
  const db = await getDb();
  const rows = await db.select<LogRow[]>(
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
    log_date: r.log_date,
    value: r.value !== null && r.value !== undefined ? Number(r.value) : null,
    note: r.note ?? "",
  }));
}

function groupByBucket<T extends { log_date: string }>(
  kind: "week" | "month",
  rows: T[]
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = bucketKeyOf(kind, r.log_date);
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return map;
}

const round2 = (n: number) => Number(n.toFixed(2));

/** Median of minutes-of-day on a circle (values re-centred around the circular mean). */
function circularMedian(values: number[], meanMinutes: number): number | null {
  const shifted = values.map((v) => ((v - meanMinutes + 2160) % 1440) - 720);
  const med = computeMedian(shifted);
  return med === null ? null : (((Math.round(med + meanMinutes) % 1440) + 1440) % 1440);
}

function linearFit(
  points: Array<{ x: number; y: number }>
): { slope: number; intercept: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

/* ------------------------------------------------------------------ */
/* Number / Time                                                       */
/* ------------------------------------------------------------------ */

export async function getNumericOrTime1MSeries(
  tracker: Tracker,
  anchorDate: string
): Promise<DailyMetricPoint[]> {
  const db = await getDb();
  const config = parseTrackerConfig(tracker.config_json);
  const rolloverFlag =
    tracker.metric_type === "time" && config.isEveningRollover ? 1 : 0;
  const circular = tracker.metric_type === "time" && rolloverFlag === 0;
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

    const window: number[] = [];
    for (let offset = 0; offset < 7; offset++) {
      const item = rowMap.get(addDaysToDateKey(dateKey, -offset));
      if (item && item.val !== null) window.push(item.val);
    }

    // A 1-sample "average" would just redraw the daily dot as a fake trend.
    let rollingAvg: number | null = null;
    let rollingMedian: number | null = null;
    if (window.length >= 2) {
      if (circular) {
        const stats = computeCircularTimeStats(window);
        if (stats) {
          rollingAvg = stats.meanMinutes;
          rollingMedian = circularMedian(window, stats.meanMinutes);
        }
      } else {
        rollingAvg = round2(window.reduce((a, v) => a + v, 0) / window.length);
        rollingMedian = computeMedian(window);
      }
    }

    result.push({
      logDate: dateKey,
      value: current?.val ?? null,
      rollingAvg,
      rollingMedian,
      rollingSamples: window.length,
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
  const circular = tracker.metric_type === "time" && rolloverFlag === 0;
  const bounds = getAnalyticsDateBounds(range, anchorDate);

  const rows = await db.select<Array<{ log_date: string; val: number }>>(
    `SELECT
       log_date,
       CASE WHEN $4 = 1 AND value < 240 THEN value + 1440 ELSE value END AS val
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND value IS NOT NULL
       AND deleted_at IS NULL
     ORDER BY log_date ASC`,
    [tracker.id, bounds.startDate, bounds.endDate, rolloverFlag]
  );

  const byWeek = groupByBucket("week", rows);
  const buckets = buildBuckets("week", bounds);

  const points: WeeklyBandPoint[] = buckets.map((b) => {
    const vals = (byWeek.get(b.key) ?? []).map((r) => Number(r.val));
    const isPartial = bucketSpan(b, bounds, bounds.startDate).isPartial;
    const empty: WeeklyBandPoint = {
      weekKey: b.key,
      weekStart: b.key,
      avgVal: null,
      medianVal: null,
      minVal: null,
      maxVal: null,
      q25: null,
      q75: null,
      rangeBand: null,
      iqrBand: null,
      sampleCount: 0,
      isPartial,
      trendVal: null,
    };
    const q = computeQuantiles(vals);
    if (!q) return empty;

    let avgVal = round2(vals.reduce((a, v) => a + v, 0) / vals.length);
    let medianVal = q.median;
    if (circular) {
      const stats = computeCircularTimeStats(vals);
      if (stats) {
        avgVal = stats.meanMinutes;
        medianVal = circularMedian(vals, stats.meanMinutes) ?? q.median;
      }
    }
    return {
      ...empty,
      avgVal,
      medianVal,
      minVal: q.min,
      maxVal: q.max,
      q25: q.q25,
      q75: q.q75,
      rangeBand: [q.min, q.max],
      iqrBand: [q.q25, q.q75],
      sampleCount: vals.length,
    };
  });

  // shortcut: clock times without rollover wrap at midnight, so a straight trendline is skipped.
  if (!circular) {
    const fit = linearFit(
      points.flatMap((p, i) => (p.avgVal === null ? [] : [{ x: i, y: p.avgVal }]))
    );
    if (fit) {
      points.forEach((p, i) => {
        p.trendVal = round2(fit.intercept + fit.slope * i);
      });
    }
  }
  return points;
}

/* ------------------------------------------------------------------ */
/* Duration                                                            */
/* ------------------------------------------------------------------ */

export async function getDurationSeries(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<DurationAggregatePoint[]> {
  const config = parseTrackerConfig(tracker.config_json);
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const activeStart = await getActiveStart(tracker, bounds);
  const rows = (await fetchLogs(tracker.id, bounds.startDate, bounds.endDate)).filter(
    (r) => r.value !== null
  );
  const target = tracker.target_value;
  const metFor = (v: number | null) =>
    v === null || target === null ? null : isGoalMetForValue(tracker, config, v);

  if (range === "1M") {
    const map = new Map(rows.map((r) => [r.log_date, r]));
    let cumulative = 0;
    let activeIndex = 0;
    const points: DurationAggregatePoint[] = [];
    for (let i = 0; i < bounds.totalDays; i++) {
      const dateKey = addDaysToDateKey(bounds.startDate, i);
      const active = activeStart !== null && dateKey >= activeStart;
      const row = map.get(dateKey);
      const value = row?.value ?? null;
      if (active) {
        activeIndex++;
        cumulative += value ?? 0;
      }
      // Trailing 7d window; unlogged days inside the active period count as 0.
      let sum = 0;
      let days = 0;
      for (let o = 0; o < 7; o++) {
        const dk = addDaysToDateKey(dateKey, -o);
        if (activeStart === null || dk < activeStart) break;
        sum += map.get(dk)?.value ?? 0;
        days++;
      }
      points.push({
        periodKey: dateKey,
        label: dateKey.slice(5),
        totalMinutes: value,
        sampleCount: value !== null ? 1 : 0,
        avgPerDay: value,
        elapsedDays: active ? 1 : 0,
        isPartial: false,
        rollingAvg7d: days > 0 ? round2(sum / days) : null,
        cumulativeMinutes: active ? cumulative : null,
        targetPaceMinutes: active && target !== null ? target * activeIndex : null,
        goalMet: metFor(value),
        note: row?.note ?? "",
      });
    }
    return points;
  }

  const kind = range === "6M" ? "week" : "month";
  const grouped = groupByBucket(kind, rows);
  return buildBuckets(kind, bounds).map((b) => {
    const list = grouped.get(b.key) ?? [];
    const total = list.reduce((a, r) => a + (r.value ?? 0), 0);
    const { elapsed, isPartial } = bucketSpan(b, bounds, activeStart);
    const avgPerDay =
      list.length > 0 && elapsed > 0 ? round2(total / elapsed) : null;
    return {
      periodKey: b.key,
      label: b.label,
      totalMinutes: list.length > 0 ? total : null,
      sampleCount: list.length,
      avgPerDay,
      elapsedDays: elapsed,
      isPartial,
      rollingAvg7d: null,
      cumulativeMinutes: null,
      targetPaceMinutes: null,
      goalMet: metFor(avgPerDay),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Count                                                               */
/* ------------------------------------------------------------------ */

export async function getCountSeries(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<CountSeriesPoint[]> {
  const config = parseTrackerConfig(tracker.config_json);
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const activeStart = await getActiveStart(tracker, bounds);
  const target = tracker.target_value;
  const metFor = (v: number | null) =>
    v === null || target === null ? null : isGoalMetForValue(tracker, config, v);

  if (range === "1M") {
    const rows = await fetchLogs(
      tracker.id,
      addDaysToDateKey(bounds.startDate, -6),
      bounds.endDate
    );
    const map = new Map(rows.map((r) => [r.log_date, r]));
    const points: CountSeriesPoint[] = [];
    for (let i = 0; i < bounds.totalDays; i++) {
      const dateKey = addDaysToDateKey(bounds.startDate, i);
      const row = map.get(dateKey);
      const value = row?.value ?? null;
      const window: number[] = [];
      for (let o = 0; o < 7; o++) {
        const v = map.get(addDaysToDateKey(dateKey, -o))?.value;
        if (v !== null && v !== undefined) window.push(v);
      }
      points.push({
        periodKey: dateKey,
        label: dateKey.slice(5),
        value,
        rollingAvg:
          window.length >= 2
            ? round2(window.reduce((a, v) => a + v, 0) / window.length)
            : null,
        rollingSamples: window.length,
        totalCount: value,
        avgPerDay: value,
        sampleCount: value !== null ? 1 : 0,
        elapsedDays: activeStart !== null && dateKey >= activeStart ? 1 : 0,
        isPartial: false,
        goalMet: metFor(value),
        note: row?.note ?? "",
      });
    }
    return points;
  }

  const rows = (await fetchLogs(tracker.id, bounds.startDate, bounds.endDate)).filter(
    (r) => r.value !== null
  );
  const kind = range === "6M" ? "week" : "month";
  const grouped = groupByBucket(kind, rows);
  return buildBuckets(kind, bounds).map((b) => {
    const list = grouped.get(b.key) ?? [];
    const total = list.reduce((a, r) => a + (r.value ?? 0), 0);
    const { elapsed, isPartial } = bucketSpan(b, bounds, activeStart);
    const avgPerDay =
      list.length > 0 && elapsed > 0 ? round2(total / elapsed) : null;
    return {
      periodKey: b.key,
      label: b.label,
      value: null,
      rollingAvg: null,
      rollingSamples: 0,
      totalCount: list.length > 0 ? total : null,
      avgPerDay,
      sampleCount: list.length,
      elapsedDays: elapsed,
      isPartial,
      goalMet: metFor(avgPerDay),
      note: "",
    };
  });
}

/* ------------------------------------------------------------------ */
/* Boolean (build + avoid)                                             */
/* ------------------------------------------------------------------ */

export async function getDailyCellsForRange(
  trackerId: string,
  startDate: string,
  endDate: string
): Promise<DailyCellRecord[]> {
  return (await fetchLogs(trackerId, startDate, endDate)).map((r) => ({
    logDate: r.log_date,
    value: r.value,
    note: r.note,
  }));
}

async function getBucketedBooleanTrend(
  tracker: Tracker,
  range: "6M" | "1Y",
  anchorDate: string
): Promise<BooleanTrendPoint[]> {
  const config = parseTrackerConfig(tracker.config_json);
  const isAvoid = config.habitPolarity === "avoid";
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const activeStart = await getActiveStart(tracker, bounds);
  const kind = range === "6M" ? "week" : "month";
  const rows = (await fetchLogs(tracker.id, bounds.startDate, bounds.endDate)).filter(
    (r) => r.value !== null
  );
  const grouped = groupByBucket(kind, rows);

  const points: BooleanTrendPoint[] = buildBuckets(kind, bounds).map((b) => {
    const list = grouped.get(b.key) ?? [];
    const met = list.filter((r) => isGoalMetForValue(tracker, config, r.value)).length;
    const { elapsed, isPartial } = bucketSpan(b, bounds, activeStart);
    const cleanRatePercent = isAvoid ? computeHonestPercent(met, list.length) : null;
    return {
      periodKey: b.key,
      label: b.label,
      value: null,
      rolling7dPercent: null,
      adherencePercent: isAvoid
        ? cleanRatePercent
        : computeHonestPercent(met, elapsed),
      cleanRatePercent,
      checkInRatePercent: computeHonestPercent(list.length, elapsed),
      metDays: met,
      totalDays: elapsed,
      loggedDays: list.length,
      rolling4wPercent: null,
      rolling3mPercent: null,
      isPartial,
      note: "",
    };
  });

  // Rolling window pools raw counts (not percent-of-percent) so tiny buckets don't dominate.
  const span = kind === "week" ? 4 : 3;
  points.forEach((p, i) => {
    let m = 0;
    let d = 0;
    for (const q of points.slice(Math.max(0, i - span + 1), i + 1)) {
      m += q.metDays;
      d += isAvoid ? q.loggedDays : q.totalDays;
    }
    const pct = computeHonestPercent(m, d);
    if (kind === "week") p.rolling4wPercent = pct;
    else p.rolling3mPercent = pct;
  });
  return points;
}

export async function getMonthlyAdherenceSummary(
  tracker: Tracker,
  anchorDate: string
): Promise<PeriodAdherencePoint[]> {
  return getBucketedBooleanTrend(tracker, "1Y", anchorDate);
}

/** Every date with an explicit value, split into met / not met, up to endDate (full history). */
async function getAvoidHistory(
  tracker: Tracker,
  endDate: string
): Promise<Map<string, { met: boolean; note: string }>> {
  const config = parseTrackerConfig(tracker.config_json);
  const db = await getDb();
  const rows = await db.select<
    Array<{ log_date: string; value: number; note: string }>
  >(
    `SELECT log_date, value, note
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date <= $2
       AND value IS NOT NULL
       AND deleted_at IS NULL
     ORDER BY log_date ASC`,
    [tracker.id, endDate]
  );
  return new Map(
    rows.map((r) => [
      r.log_date,
      {
        met: isGoalMetForValue(tracker, config, Number(r.value)),
        note: r.note ?? "",
      },
    ])
  );
}

export async function getBooleanTrendSeries(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<{ points: BooleanTrendPoint[]; avoidStreak: AvoidStreakPoint[] }> {
  const config = parseTrackerConfig(tracker.config_json);
  const isAvoid = config.habitPolarity === "avoid";
  const bounds = getAnalyticsDateBounds(range, anchorDate);

  let avoidStreak: AvoidStreakPoint[] = [];
  if (isAvoid) {
    const history = await getAvoidHistory(tracker, bounds.endDate);
    const first = history.size > 0 ? Array.from(history.keys())[0] : null;
    // Walk from the first ever log so a streak entering the window keeps its true length.
    let running = 0;
    if (first !== null) {
      for (
        let d = first;
        d < bounds.startDate;
        d = addDaysToDateKey(d, 1)
      ) {
        const h = history.get(d);
        running = h?.met ? running + 1 : 0;
      }
    }
    for (let i = 0; i < bounds.totalDays; i++) {
      const d = addDaysToDateKey(bounds.startDate, i);
      const h = history.get(d);
      running = h?.met ? running + 1 : 0;
      avoidStreak.push({
        logDate: d,
        label: d.slice(5),
        cleanStreak: h ? running : null,
        status: !h ? "unlogged" : h.met ? "clean" : "slipped",
        note: h?.note ?? "",
      });
    }
  }

  if (range !== "1M") {
    return { points: await getBucketedBooleanTrend(tracker, range, anchorDate), avoidStreak };
  }

  const activeStart = await getActiveStart(tracker, bounds);
  const rows = await fetchLogs(
    tracker.id,
    addDaysToDateKey(bounds.startDate, -6),
    bounds.endDate
  );
  const map = new Map(rows.map((r) => [r.log_date, r]));
  const metOn = (d: string) => {
    const v = map.get(d)?.value;
    return v === null || v === undefined ? null : isGoalMetForValue(tracker, config, v);
  };

  const points: BooleanTrendPoint[] = [];
  for (let i = 0; i < bounds.totalDays; i++) {
    const d = addDaysToDateKey(bounds.startDate, i);
    const m = metOn(d);
    let met = 0;
    let logged = 0;
    let active = 0;
    for (let o = 0; o < 7; o++) {
      const dk = addDaysToDateKey(d, -o);
      if (activeStart === null || dk < activeStart) break;
      active++;
      const x = metOn(dk);
      if (x !== null) {
        logged++;
        if (x) met++;
      }
    }
    points.push({
      periodKey: d,
      label: d.slice(5),
      value: m === null ? null : m ? 1 : 0,
      // Avoid: judge only checked-in days; build: unlogged active days count as missed.
      rolling7dPercent: computeHonestPercent(met, isAvoid ? logged : active),
      adherencePercent: null,
      cleanRatePercent: null,
      checkInRatePercent: null,
      metDays: m ? 1 : 0,
      totalDays: activeStart !== null && d >= activeStart ? 1 : 0,
      loggedDays: m === null ? 0 : 1,
      rolling4wPercent: null,
      rolling3mPercent: null,
      isPartial: false,
      note: map.get(d)?.note ?? "",
    });
  }
  return { points, avoidStreak };
}

/* ------------------------------------------------------------------ */
/* Weekday breakdown                                                   */
/* ------------------------------------------------------------------ */

export async function getWeekdayBreakdown(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<WeekdayBreakdownPoint[]> {
  const config = parseTrackerConfig(tracker.config_json);
  const isAvoid = config.habitPolarity === "avoid";
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const activeStart = await getActiveStart(tracker, bounds);
  const rows = (await fetchLogs(tracker.id, bounds.startDate, bounds.endDate)).filter(
    (r) => r.value !== null
  );

  const acc = WEEKDAY_SHORT.map(() => ({ met: 0, logged: 0, total: 0, sum: 0 }));
  if (activeStart) {
    for (let d = activeStart; d <= bounds.endDate; d = addDaysToDateKey(d, 1)) {
      acc[parseLocalDateKey(d).getDay()].total++;
    }
  }
  for (const r of rows) {
    const a = acc[parseLocalDateKey(r.log_date).getDay()];
    a.logged++;
    a.sum += r.value ?? 0;
    if (isGoalMetForValue(tracker, config, r.value)) a.met++;
  }

  return WEEKDAY_ORDER_MON_SUN.map((dow) => {
    const a = acc[dow];
    return {
      dow,
      label: WEEKDAY_SHORT[dow],
      metDays: a.met,
      loggedDays: a.logged,
      totalDays: a.total,
      metPercent: computeHonestPercent(a.met, isAvoid ? a.logged : a.total),
      avgValue: a.logged > 0 ? round2(a.sum / a.logged) : null,
      slipCount: a.logged - a.met,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Stack                                                               */
/* ------------------------------------------------------------------ */

/** Fraction (0..1) of the stack's daily items logged on a day. */
function stackDayRatio(config: TrackerConfig, itemKeys: string[]): number {
  const stackItems = config.stackItems ?? [];
  const uniqueKeys = new Set(itemKeys);
  const dailyKeys = new Set(
    stackItems.filter((i) => i.cadence === "daily").map((i) => i.key)
  );
  const denominator = Math.max(
    1,
    dailyKeys.size || stackItems.length || uniqueKeys.size || 1
  );
  let matched = 0;
  if (dailyKeys.size > 0) {
    for (const k of uniqueKeys) if (dailyKeys.has(k)) matched++;
  } else {
    matched = uniqueKeys.size;
  }
  return Math.min(1, matched / denominator);
}

export async function getStackAnalytics(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<StackAnalytics> {
  const db = await getDb();
  const config = parseTrackerConfig(tracker.config_json);
  const stackItems = config.stackItems ?? [];
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const monthWin = getHeatmapWindow(anchorDate.slice(0, 7), range);
  const heatmapStartDate =
    monthWin.startDate < bounds.startDate ? monthWin.startDate : bounds.startDate;
  // Never read past the anchor: future days must not appear in summaries.
  const heatmapEndDate =
    monthWin.endDate < anchorDate ? monthWin.endDate : anchorDate;
  // 6 extra days so the first rolling-7d point has its full look-back.
  const fetchStart = addDaysToDateKey(heatmapStartDate, -6);

  const [dayRows, noteRows, activeStart] = await Promise.all([
    db.select<Array<{ log_date: string; item_key: string; logged_at: number }>>(
      `SELECT log_date, item_key, logged_at
       FROM tracker_stack_events
       WHERE tracker_id = $1
         AND log_date >= $2
         AND log_date <= $3
         AND deleted_at IS NULL
       ORDER BY log_date ASC, logged_at ASC`,
      [tracker.id, fetchStart, heatmapEndDate]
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
    getActiveStart(tracker, bounds),
  ]);
  const activeDays = activeStart
    ? getInclusiveDayCount(activeStart, bounds.endDate)
    : 0;

  const noteMap = new Map(noteRows.map((n) => [n.log_date, n.note ?? ""]));
  const eventsByDate = new Map<
    string,
    Array<{ itemKey: string; loggedAt: number }>
  >();
  for (const row of dayRows) {
    const entry = { itemKey: row.item_key, loggedAt: Number(row.logged_at) };
    const list = eventsByDate.get(row.log_date);
    if (list) list.push(entry);
    else eventsByDate.set(row.log_date, [entry]);
  }

  // Per item: distinct days and per-day mean time (so double taps don't outweigh single taps).
  const perItem = new Map<string, Map<string, number[]>>();
  const scatter: StackScatterEvent[] = [];
  for (const [dateKey, events] of eventsByDate) {
    if (dateKey < bounds.startDate || dateKey > bounds.endDate) continue;
    for (const ev of events) {
      let days = perItem.get(ev.itemKey);
      if (!days) perItem.set(ev.itemKey, (days = new Map()));
      const times = days.get(dateKey);
      if (times) times.push(ev.loggedAt);
      else days.set(dateKey, [ev.loggedAt]);
      scatter.push({
        dateKey,
        dayIndex: getInclusiveDayCount(bounds.startDate, dateKey) - 1,
        itemKey: ev.itemKey,
        loggedAt: ev.loggedAt,
        note: noteMap.get(dateKey) ?? "",
      });
    }
  }
  scatter.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const allKeys = new Set<string>(stackItems.map((i) => i.key));
  for (const k of perItem.keys()) allKeys.add(k);

  const itemAdherence: StackItemAdherence[] = Array.from(allKeys).map((key) => {
    const def = stackItems.find((i) => i.key === key);
    const cadence = def?.cadence ?? "daily";
    const days = perItem.get(key) ?? new Map<string, number[]>();
    const dailyMeans = Array.from(days.values()).map(
      (t) => computeCircularTimeStats(t)?.meanMinutes ?? 0
    );
    return {
      itemKey: key,
      label: def?.label ?? key,
      cadence,
      daysLogged: days.size,
      adherencePercent:
        cadence === "daily" ? computeHonestPercent(days.size, activeDays) : null,
      perWeekRate: Number(
        (days.size / Math.max(1 / 7, activeDays / 7)).toFixed(1)
      ),
      avgLoggedAt: computeCircularTimeStats(dailyMeans)?.meanMinutes ?? null,
    };
  });

  const allDates = new Set<string>([
    ...Array.from(eventsByDate.keys()).filter((d) => d >= heatmapStartDate),
    ...noteMap.keys(),
  ]);
  const dailySummaries: StackDaySummary[] = Array.from(allDates)
    .sort()
    .map((dateKey) => {
      const items = eventsByDate.get(dateKey) ?? [];
      return {
        logDate: dateKey,
        items,
        ratio: stackDayRatio(config, items.map((i) => i.itemKey)),
        note: noteMap.get(dateKey) ?? "",
      };
    });

  const ratioOf = (d: string): number =>
    stackDayRatio(config, (eventsByDate.get(d) ?? []).map((i) => i.itemKey));
  const dailyCompletionSeries: StackCompletionPoint[] = [];
  for (let i = 0; i < bounds.totalDays; i++) {
    const d = addDaysToDateKey(bounds.startDate, i);
    const active = activeStart !== null && d >= activeStart;
    const ratio = ratioOf(d);
    let sum = 0;
    let days = 0;
    for (let o = 0; o < 7; o++) {
      const dk = addDaysToDateKey(d, -o);
      if (activeStart === null || dk < activeStart) break;
      sum += ratioOf(dk);
      days++;
    }
    dailyCompletionSeries.push({
      logDate: d,
      label: d.slice(5),
      ratioPercent: active && ratio > 0 ? Math.round(ratio * 100) : null,
      rolling7dPercent: days > 0 ? Math.round((sum / days) * 100) : null,
    });
  }

  return {
    itemAdherence,
    dailySummaries,
    dailyCompletionSeries,
    timeScatterEvents: scatter,
  };
}

/* ------------------------------------------------------------------ */
/* Streaks                                                             */
/* ------------------------------------------------------------------ */

/** Unbounded-history met/failed dates (<= anchorDate) so streaks never depend on the chart range. */
async function getAllStreakDates(
  tracker: Tracker,
  anchorDate: string
): Promise<{ metDates: string[]; failedDates: string[] }> {
  const db = await getDb();
  const config = parseTrackerConfig(tracker.config_json);

  if (tracker.metric_type === "stack") {
    const rows = await db.select<Array<{ log_date: string; item_key: string }>>(
      `SELECT log_date, item_key
       FROM tracker_stack_events
       WHERE tracker_id = $1 AND log_date <= $2 AND deleted_at IS NULL`,
      [tracker.id, anchorDate]
    );
    const byDate = new Map<string, string[]>();
    for (const r of rows) {
      const list = byDate.get(r.log_date);
      if (list) list.push(r.item_key);
      else byDate.set(r.log_date, [r.item_key]);
    }
    const metDates = Array.from(byDate.entries())
      .filter(([, keys]) => stackDayRatio(config, keys) >= 1)
      .map(([d]) => d);
    return { metDates, failedDates: [] };
  }

  const rows = await db.select<Array<{ log_date: string; value: number }>>(
    `SELECT log_date, value
     FROM tracker_logs
     WHERE tracker_id = $1 AND log_date <= $2
       AND value IS NOT NULL AND deleted_at IS NULL`,
    [tracker.id, anchorDate]
  );
  const metDates: string[] = [];
  const failedDates: string[] = [];
  for (const r of rows) {
    (isGoalMetForValue(tracker, config, Number(r.value))
      ? metDates
      : failedDates
    ).push(r.log_date);
  }
  return { metDates, failedDates };
}

export async function getTrackerCurrentStreak(
  tracker: Tracker,
  anchorDate: string
): Promise<number> {
  const { metDates, failedDates } = await getAllStreakDates(tracker, anchorDate);
  return computeStreaksFromActiveDates(metDates, anchorDate, failedDates)
    .currentStreak;
}

/* ------------------------------------------------------------------ */
/* KPI summary                                                         */
/* ------------------------------------------------------------------ */

export async function getTrackerKpiSummary(
  tracker: Tracker,
  range: AnalyticsRange,
  anchorDate: string
): Promise<TrackerKpiSummary> {
  const config: TrackerConfig = parseTrackerConfig(tracker.config_json);
  const bounds = getAnalyticsDateBounds(range, anchorDate);
  const effectiveStart = await getActiveStart(tracker, bounds);
  const activeDays = effectiveStart
    ? getInclusiveDayCount(effectiveStart, bounds.endDate)
    : 0;
  const isAvoid = config.habitPolarity === "avoid";

  if (tracker.metric_type === "stack") {
    const stackData = await getStackAnalytics(tracker, range, anchorDate);
    // Heatmap padding / note-only days must not leak into KPIs.
    const inRange = stackData.dailySummaries.filter(
      (d) =>
        d.items.length > 0 &&
        d.logDate >= bounds.startDate &&
        d.logDate <= bounds.endDate
    );
    const ratioSum = inRange.reduce((acc, d) => acc + d.ratio, 0);
    const totalEvents = inRange.reduce((acc, d) => acc + d.items.length, 0);
    const streaks = computeStreaksFromActiveDates(
      (await getAllStreakDates(tracker, anchorDate)).metDates,
      anchorDate
    );
    return {
      adherencePercent: computeHonestPercent(ratioSum, activeDays),
      adherenceDetail: `${inRange.length} / ${activeDays}d logged`,
      checkInRatePercent: null,
      currentStreak: streaks.currentStreak,
      bestStreak: streaks.bestStreak,
      periodStatLabel: "Logs in Period",
      periodStatValue: `${totalEvents} taps`,
      trendLabel: activeDays > 0 ? "Avg / Day" : null,
      trendValue:
        activeDays > 0
          ? `${formatSmartNumber(totalEvents / activeDays)} taps`
          : null,
    };
  }

  const rows = (await fetchLogs(tracker.id, bounds.startDate, bounds.endDate)).filter(
    (r) => r.value !== null
  );
  const values = rows.map((r) => Number(r.value));
  const metDays = rows.filter((r) =>
    isGoalMetForValue(tracker, config, r.value)
  ).length;
  const loggedDays = rows.length;
  const all = await getAllStreakDates(tracker, anchorDate);
  const streaks = computeStreaksFromActiveDates(
    all.metDates,
    anchorDate,
    all.failedDates
  );

  const checkInRatePercent = isAvoid
    ? computeHonestPercent(loggedDays, activeDays)
    : null;
  const adherencePercent = isAvoid
    ? computeHonestPercent(metDays, loggedDays)
    : computeHonestPercent(metDays, activeDays);
  const adherenceDetail = isAvoid
    ? `${loggedDays} / ${activeDays}d logged${
        checkInRatePercent !== null ? ` · ${checkInRatePercent}% check-in` : ""
      }`
    : `${metDays} / ${activeDays}d tracked`;

  const unit = tracker.unit ? ` ${tracker.unit}` : "";
  let periodStatLabel = "Period Avg";
  let periodStatValue = "—";
  let trendLabel: string | null = null;
  let trendValue: string | null = null;

  if (loggedDays > 0) {
    const sum = values.reduce((a, v) => a + v, 0);
    if (tracker.metric_type === "duration") {
      periodStatLabel = "Period Total";
      periodStatValue = formatDuration(sum);
      if (activeDays > 0) {
        trendLabel = "Daily Pace";
        trendValue = `${formatDuration(Math.round(sum / Math.max(1, activeDays)))}/d`;
      }
    } else if (tracker.metric_type === "boolean") {
      periodStatLabel = isAvoid ? "Clean Days" : "Days Completed";
      periodStatValue = isAvoid
        ? `${metDays} / ${loggedDays} logged`
        : `${metDays} / ${activeDays}d`;
      if (isAvoid) {
        trendLabel = "Check-ins";
        trendValue = `${loggedDays} / ${activeDays}d`;
      }
    } else if (tracker.metric_type === "count") {
      periodStatLabel = "Period Total";
      periodStatValue = `${formatSmartNumber(sum)}${unit}`;
      if (activeDays > 0) {
        trendLabel = "Avg / Day";
        trendValue = `${formatSmartNumber(sum / activeDays)}${unit}`;
      }
    } else if (tracker.metric_type === "time") {
      const stats = computeCircularTimeStats(values);
      periodStatLabel = "Period Avg Time";
      periodStatValue = stats ? formatMinutes(stats.meanMinutes) : "—";
      if (stats && loggedDays >= 2) {
        trendLabel = "Regularity";
        trendValue = `±${stats.sdMinutes}m SD`;
      }
    } else {
      periodStatLabel = "Period Avg";
      periodStatValue = `${formatSmartNumber(sum / loggedDays)}${unit}`;
      const slope = computeLinearSlopePerWeek(
        rows.map((r) => ({
          dayOffset: getInclusiveDayCount(bounds.startDate, r.log_date) - 1,
          value: Number(r.value),
        }))
      );
      if (slope !== null) {
        trendLabel = "Trend";
        trendValue = `${slope < 0 ? "−" : "+"}${formatSmartNumber(Math.abs(slope))}${unit}/wk`;
      }
    }
  }

  return {
    adherencePercent,
    adherenceDetail,
    checkInRatePercent,
    currentStreak: streaks.currentStreak,
    bestStreak: streaks.bestStreak,
    periodStatLabel,
    periodStatValue,
    trendLabel,
    trendValue,
  };
}

/* ------------------------------------------------------------------ */
/* Today-card sparklines (two batched queries, no N+1)                 */
/* ------------------------------------------------------------------ */

export async function getTrackerSparklines(
  trackers: Tracker[],
  anchorDate: string
): Promise<Record<string, SparklinePoint[]>> {
  if (trackers.length === 0) return {};
  const db = await getDb();
  const startDate = addDaysToDateKey(anchorDate, -29);
  const [logRows, eventRows] = await Promise.all([
    db.select<Array<{ tracker_id: string; log_date: string; value: number | null }>>(
      `SELECT tracker_id, log_date, value
       FROM tracker_logs
       WHERE log_date >= $1 AND log_date <= $2 AND deleted_at IS NULL`,
      [startDate, anchorDate]
    ),
    db.select<Array<{ tracker_id: string; log_date: string; item_key: string }>>(
      `SELECT tracker_id, log_date, item_key
       FROM tracker_stack_events
       WHERE log_date >= $1 AND log_date <= $2 AND deleted_at IS NULL`,
      [startDate, anchorDate]
    ),
  ]);

  const logMap = new Map<string, number | null>();
  for (const r of logRows) {
    logMap.set(`${r.tracker_id}|${r.log_date}`, r.value !== null ? Number(r.value) : null);
  }
  const eventMap = new Map<string, string[]>();
  for (const r of eventRows) {
    const k = `${r.tracker_id}|${r.log_date}`;
    const list = eventMap.get(k);
    if (list) list.push(r.item_key);
    else eventMap.set(k, [r.item_key]);
  }

  const out: Record<string, SparklinePoint[]> = {};
  for (const t of trackers) {
    const config = parseTrackerConfig(t.config_json);
    out[t.id] = Array.from({ length: 30 }, (_, i) => {
      const date = addDaysToDateKey(startDate, i);
      const key = `${t.id}|${date}`;
      if (t.metric_type === "stack") {
        const keys = eventMap.get(key);
        if (!keys) return { date, value: null, met: null };
        const ratio = stackDayRatio(config, keys);
        return { date, value: ratio, met: ratio >= 1 };
      }
      const value = logMap.get(key) ?? null;
      return {
        date,
        value,
        met: value === null ? null : isGoalMetForValue(t, config, value),
      };
    });
  }
  return out;
}

export function getMonthWindowDayCount(monthKey: string): number {
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  return getDaysInMonthCount(year, monthIndex0);
}
