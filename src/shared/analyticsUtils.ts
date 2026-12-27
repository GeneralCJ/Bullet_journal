import type { Tracker, TrackerConfig } from "../db/types";
import { addMonthsToMonthKey } from "./calendarUtils";
import {
  addDaysToDateKey,
  parseLocalDateKey,
  toLocalDateKey,
} from "./dateUtils";
import { formatMinutes } from "./timeParser";
import { formatDuration } from "./trackerUtils";

export type AnalyticsRange = "1M" | "6M" | "1Y";

export interface AnalyticsBounds {
  startDate: string;
  endDate: string;
  gridStartDate: string;
  totalDays: number;
}

/**
 * Shifts 00:00..03:59 (0..239) to 1440..1679 when isEveningRollover is true
 * so late-night sleep logs average and plot monotonically.
 */
export function normalizeRolloverMinutes(
  minutes: number,
  isEveningRollover = false
): number {
  if (isEveningRollover && minutes >= 0 && minutes < 240) {
    return minutes + 1440;
  }
  return minutes;
}

export function formatRolloverAxisTick(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return formatMinutes(normalized);
}

export function getInclusiveDayCount(
  startDate: string,
  endDate: string
): number {
  const start = parseLocalDateKey(startDate);
  const end = parseLocalDateKey(endDate);
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
}

/** Percent that never rounds up to 100 unless the goal is truly met; null = no denominator. */
export function computeHonestPercent(
  numerator: number,
  denominator: number
): number | null {
  if (!(denominator > 0)) return null;
  if (numerator >= denominator) return 100;
  return Math.max(0, Math.min(99, Math.floor((numerator / denominator) * 100)));
}

/** First day a habit can be judged: later of window start and (earliest of created/first log). */
export function getActiveWindowStart(
  windowStart: string,
  createdAtIso: string,
  firstLogDate: string | null,
  windowEnd: string
): string | null {
  const created = new Date(createdAtIso);
  const createdKey = Number.isNaN(created.getTime())
    ? null
    : toLocalDateKey(created);
  let tracked: string | null = createdKey;
  if (firstLogDate && (tracked === null || firstLogDate < tracked)) {
    tracked = firstLogDate;
  }
  const effective =
    tracked === null || windowStart > tracked ? windowStart : tracked;
  return effective > windowEnd ? null : effective;
}

/** Circular mean/SD of minutes-of-day so 23:50 and 00:10 average to midnight, not noon. */
export function computeCircularTimeStats(
  minutesValues: number[]
): { meanMinutes: number; sdMinutes: number } | null {
  const n = minutesValues.length;
  if (n === 0) return null;
  let sinSum = 0;
  let cosSum = 0;
  for (const m of minutesValues) {
    const a = (m / 1440) * 2 * Math.PI;
    sinSum += Math.sin(a);
    cosSum += Math.cos(a);
  }
  const meanSin = sinSum / n;
  const meanCos = cosSum / n;
  const angle = Math.atan2(meanSin, meanCos);
  const meanMinutes =
    (((Math.round((angle / (2 * Math.PI)) * 1440) % 1440) + 1440) % 1440);
  const r = Math.hypot(meanSin, meanCos);
  const sdMinutes =
    n <= 1 || r >= 1 - 1e-12
      ? 0
      : Math.round(
          (1440 / (2 * Math.PI)) * Math.sqrt(-2 * Math.log(Math.max(r, 1e-9)))
        );
  return { meanMinutes, sdMinutes };
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  return quantile([...values].sort((a, b) => a - b), 0.5);
}

export function computeQuantiles(values: number[]): {
  min: number;
  q25: number;
  median: number;
  q75: number;
  max: number;
} | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  return {
    min: s[0],
    q25: quantile(s, 0.25),
    median: quantile(s, 0.5),
    q75: quantile(s, 0.75),
    max: s[s.length - 1],
  };
}

/** OLS slope per week from (dayOffset, value) points; needs >= 3 points and x variance. */
export function computeLinearSlopePerWeek(
  points: Array<{ dayOffset: number; value: number }>
): number | null {
  const n = points.length;
  if (n < 3) return null;
  const mx = points.reduce((a, p) => a + p.dayOffset, 0) / n;
  const my = points.reduce((a, p) => a + p.value, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.dayOffset - mx) ** 2;
    sxy += (p.dayOffset - mx) * (p.value - my);
  }
  if (sxx === 0) return null;
  return (sxy / sxx) * 7;
}

export function formatSmartNumber(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return String(Number(value.toFixed(2)));
}

/** Round tick positions to 30m / 60m / 120m grid depending on span. */
export function buildTimeAxisTicks(
  minMinutes: number,
  maxMinutes: number
): number[] {
  const lo = Math.min(minMinutes, maxMinutes);
  const hi = Math.max(minMinutes, maxMinutes);
  const span = hi - lo;
  const step = span <= 180 ? 30 : span <= 480 ? 60 : 120;
  let start = Math.floor(lo / step) * step;
  let end = Math.ceil(hi / step) * step;
  if (start === end) {
    start -= step;
    end += step;
  }
  const ticks: number[] = [];
  for (let t = start; t <= end; t += step) {
    ticks.push(t);
  }
  return ticks;
}

/** Sunday-start week key (the Sunday's date). */
export function getSundayWeekKey(dateKey: string): string {
  return addDaysToDateKey(dateKey, -parseLocalDateKey(dateKey).getDay());
}

export function getAnalyticsMonthKeys(
  anchorDate: string,
  range: AnalyticsRange
): string[] {
  const anchorMonth = anchorDate.slice(0, 7);
  const count = range === "1M" ? 1 : range === "6M" ? 6 : 12;
  const keys: string[] = [];
  for (let offset = -(count - 1); offset <= 0; offset++) {
    keys.push(addMonthsToMonthKey(anchorMonth, offset));
  }
  return keys;
}

export function getAnalyticsDateBounds(
  range: AnalyticsRange,
  anchorDate: string
): AnalyticsBounds {
  if (range === "1M") {
    const startDate = addDaysToDateKey(anchorDate, -29);
    const startDow = parseLocalDateKey(startDate).getDay();
    return {
      startDate,
      endDate: anchorDate,
      gridStartDate: addDaysToDateKey(startDate, -startDow),
      totalDays: 30,
    };
  }

  // Aligned to the calendar months shown in the heatmap / monthly summary.
  const startDate = `${getAnalyticsMonthKeys(anchorDate, range)[0]}-01`;

  return {
    startDate,
    endDate: anchorDate,
    gridStartDate: addDaysToDateKey(
      startDate,
      -parseLocalDateKey(startDate).getDay()
    ),
    totalDays: getInclusiveDayCount(startDate, anchorDate),
  };
}

export function computeStreaksFromActiveDates(
  activeDates: string[],
  anchorDate: string,
  failedDates: string[] = []
): { currentStreak: number; bestStreak: number } {
  const uniqueSorted = Array.from(new Set(activeDates)).sort();
  if (uniqueSorted.length === 0) {
    return { currentStreak: 0, bestStreak: 0 };
  }

  const dateSet = new Set(uniqueSorted);
  const failedSet = new Set(failedDates);
  let currentStreak = 0;

  if (!failedSet.has(anchorDate)) {
    let cursor = dateSet.has(anchorDate)
      ? anchorDate
      : addDaysToDateKey(anchorDate, -1);

    while (dateSet.has(cursor)) {
      currentStreak++;
      cursor = addDaysToDateKey(cursor, -1);
    }
  }

  let bestStreak = 1;
  let running = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    const prevPlusOne = addDaysToDateKey(uniqueSorted[i - 1], 1);
    if (uniqueSorted[i] === prevPlusOne) {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 1;
    }
  }

  return { currentStreak, bestStreak };
}

export interface HeatmapCellAppearance {
  bgColor: string;
  label: string;
  isDarkFill: boolean;
}

export function isGoalMetForValue(
  tracker: Tracker,
  config: TrackerConfig,
  value: number | null
): boolean {
  if (value === null) return false;
  if (tracker.metric_type === "boolean") return value >= 1;

  const isAvoid = config.habitPolarity === "avoid";
  if (tracker.target_value === null) {
    return isAvoid ? value === 0 : value > 0;
  }

  const dir = config.targetDirection ?? (isAvoid ? "lte" : "gte");
  if (tracker.metric_type === "time") {
    const normVal = normalizeRolloverMinutes(value, config.isEveningRollover);
    const normTarget = normalizeRolloverMinutes(
      tracker.target_value,
      config.isEveningRollover
    );
    return dir === "lte" ? normVal <= normTarget : normVal >= normTarget;
  }

  return dir === "lte"
    ? value <= tracker.target_value
    : value >= tracker.target_value;
}

export function getHeatmapCellAppearance(
  tracker: Tracker,
  config: TrackerConfig,
  value: number | null
): HeatmapCellAppearance {
  const isAvoid = config.habitPolarity === "avoid";
  if (value === null) {
    return {
      bgColor: "var(--ink-neutral)",
      label: isAvoid ? "No check-in" : "No log",
      isDarkFill: false,
    };
  }

  if (tracker.metric_type === "boolean") {
    if (isAvoid) {
      return value >= 1
        ? {
            bgColor: "var(--ink-green-deep)",
            label: "Stayed Clean",
            isDarkFill: true,
          }
        : {
            bgColor: "var(--ink-red-deep)",
            label: "Slipped",
            isDarkFill: true,
          };
    }

    return value >= 1
      ? {
          bgColor: "var(--ink-green-deep)",
          label: "Completed",
          isDarkFill: true,
        }
      : {
          bgColor: "var(--ink-neutral)",
          label: "Not completed",
          isDarkFill: false,
        };
  }

  const formattedValue =
    tracker.metric_type === "duration"
      ? formatDuration(value)
      : tracker.metric_type === "time"
        ? formatMinutes(((Math.round(value) % 1440) + 1440) % 1440)
        : `${value}${tracker.unit ? ` ${tracker.unit}` : ""}`;

  const dir = config.targetDirection ?? (isAvoid ? "lte" : "gte");
  const target = tracker.target_value ?? (isAvoid ? 0 : 1);

  if (dir === "lte") {
    if (isGoalMetForValue(tracker, config, value)) {
      return {
        bgColor: "var(--ink-green-deep)",
        label: formattedValue,
        isDarkFill: true,
      };
    }
    const hardSlip = isAvoid || (target > 0 && value > target * 1.25);
    return {
      bgColor: hardSlip ? "var(--ink-red-deep)" : "var(--ink-red-soft)",
      label: formattedValue,
      isDarkFill: hardSlip,
    };
  }

  if (tracker.metric_type === "time") {
    // Clock times: ratio is meaningless; judge by distance below target.
    if (isGoalMetForValue(tracker, config, value)) {
      return {
        bgColor: "var(--ink-green-deep)",
        label: formattedValue,
        isDarkFill: true,
      };
    }
    const normVal = normalizeRolloverMinutes(value, config.isEveningRollover);
    const normTarget = normalizeRolloverMinutes(target, config.isEveningRollover);
    const soft = normTarget - normVal <= 60;
    return {
      bgColor: soft ? "var(--ink-red-soft)" : "var(--ink-red-deep)",
      label: formattedValue,
      isDarkFill: !soft,
    };
  }

  const ratio = target > 0 ? value / target : value > 0 ? 1 : 0;
  if (ratio >= 1) {
    return {
      bgColor: "var(--ink-green-deep)",
      label: formattedValue,
      isDarkFill: true,
    };
  }
  if (ratio >= 0.5) {
    return {
      bgColor: "var(--ink-green-soft)",
      label: formattedValue,
      isDarkFill: false,
    };
  }
  if (value > 0) {
    return {
      bgColor: "var(--ink-red-soft)",
      label: formattedValue,
      isDarkFill: false,
    };
  }
  return {
    bgColor: "var(--ink-neutral)",
    label: formattedValue,
    isDarkFill: false,
  };
}
