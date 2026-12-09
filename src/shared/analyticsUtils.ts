import type { Tracker, TrackerConfig } from "../db/types";
import { addMonthsToMonthKey } from "./calendarUtils";
import { addDaysToDateKey, parseLocalDateKey } from "./dateUtils";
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

  const weeks = range === "6M" ? 26 : 52;
  const anchorDow = parseLocalDateKey(anchorDate).getDay();
  const currentWeekSunday = addDaysToDateKey(anchorDate, -anchorDow);
  const rollingStart = addDaysToDateKey(currentWeekSunday, -(weeks - 1) * 7);
  const months = getAnalyticsMonthKeys(anchorDate, range);
  const firstMonthStart = `${months[0]}-01`;
  const startDate = firstMonthStart < rollingStart ? firstMonthStart : rollingStart;
  const totalDays = getInclusiveDayCount(startDate, anchorDate);

  return {
    startDate,
    endDate: anchorDate,
    gridStartDate: startDate,
    totalDays,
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

    for (let i = 0; i < 400; i++) {
      if (!dateSet.has(cursor)) break;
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
