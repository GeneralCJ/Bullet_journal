import type {
  HabitPolarity,
  MetricType,
  TrackerConfig,
  TrackerStackItem,
} from "../db/types";
import { getDaysInMonthCount } from "./calendarUtils";
import { parseLocalDateKey } from "./dateUtils";

export function parseTrackerConfig(configJson: string): TrackerConfig {
  if (!configJson || !configJson.trim()) return {};
  try {
    const parsed = JSON.parse(configJson) as Partial<TrackerConfig>;
    const config: TrackerConfig = {};

    if (
      parsed.habitPolarity === "build" ||
      parsed.habitPolarity === "avoid"
    ) {
      config.habitPolarity = parsed.habitPolarity;
    }

    if (
      parsed.targetDirection === "gte" ||
      parsed.targetDirection === "lte"
    ) {
      config.targetDirection = parsed.targetDirection;
    }
    if (typeof parsed.isEveningRollover === "boolean") {
      config.isEveningRollover = parsed.isEveningRollover;
    }
    if (
      parsed.countdownDate === null ||
      typeof parsed.countdownDate === "string"
    ) {
      config.countdownDate = parsed.countdownDate;
    }
    if (typeof parsed.countdownLabel === "string") {
      config.countdownLabel = parsed.countdownLabel;
    }
    if (Array.isArray(parsed.stackItems)) {
      config.stackItems = parsed.stackItems
        .filter(
          (item): item is TrackerStackItem =>
            Boolean(item) &&
            typeof item.key === "string" &&
            typeof item.label === "string"
        )
        .map((item) => ({
          key: item.key,
          label: item.label,
          cadence: item.cadence === "periodic" ? "periodic" : "daily",
        }));
    }
    return config;
  } catch {
    return {};
  }
}

export function stringifyTrackerConfig(config: TrackerConfig): string {
  return JSON.stringify(config);
}

export function getTrackerPolarity(config: TrackerConfig): HabitPolarity {
  return config.habitPolarity === "avoid" ? "avoid" : "build";
}

export function getDaysRemaining(
  countdownDate: string | null | undefined,
  fromDateKey: string
): number | null {
  if (!countdownDate || !/^\d{4}-\d{2}-\d{2}$/.test(countdownDate)) {
    return null;
  }
  const target = parseLocalDateKey(countdownDate);
  const current = parseLocalDateKey(fromDateKey);
  return Math.round((target.getTime() - current.getTime()) / 86400000);
}

export function formatCountdownBadge(
  countdownDate: string | null | undefined,
  countdownLabel: string | undefined,
  fromDateKey: string
): string | null {
  const days = getDaysRemaining(countdownDate, fromDateKey);
  if (days === null) return null;

  const prefix = countdownLabel?.trim() ? `${countdownLabel.trim()}: ` : "";
  if (days === 0) return `${prefix}Today`;
  if (days === 1) return `${prefix}1 day left`;
  if (days > 1) return `${prefix}${days} days left`;
  return `${prefix}${Math.abs(days)}d past`;
}

export function isValidCalendarDay(
  year: number,
  monthIndex0: number,
  dayNumber: number
): boolean {
  if (dayNumber < 1) return false;
  return dayNumber <= getDaysInMonthCount(year, monthIndex0);
}

export function getCurrentMinutesFromMidnight(now = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

export function parseHHMMToMinutes(hhmm: string): number | null {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export interface TrackerTemplate {
  name: string;
  metricType: MetricType;
  targetValue: number | null;
  unit: string;
  showInWidget: boolean;
  config: TrackerConfig;
}

export const TRACKER_STARTER_TEMPLATES: TrackerTemplate[] = [
  {
    name: "Wake-Up Time",
    metricType: "time",
    targetValue: 390, // 06:30
    unit: "",
    showInWidget: true,
    config: { targetDirection: "lte" },
  },
  {
    name: "Weight",
    metricType: "number",
    targetValue: 72,
    unit: "kg",
    showInWidget: true,
    config: { targetDirection: "lte" },
  },
  {
    name: "Minoxidil",
    metricType: "count",
    targetValue: 2,
    unit: "doses",
    showInWidget: true,
    config: { targetDirection: "gte" },
  },
  {
    name: "Study Hours",
    metricType: "duration",
    targetValue: 240,
    unit: "min",
    showInWidget: true,
    config: { targetDirection: "gte" },
  },
  {
    name: "Workout",
    metricType: "boolean",
    targetValue: 1,
    unit: "",
    showInWidget: true,
    config: { targetDirection: "gte" },
  },
  {
    name: "Supplements",
    metricType: "stack",
    targetValue: null,
    unit: "",
    showInWidget: true,
    config: {
      stackItems: [
        { key: "VitD", label: "Vitamin D3 2000IU", cadence: "daily" },
        { key: "Creatine", label: "Creatine 5g", cadence: "daily" },
        { key: "Omega3", label: "Omega-3", cadence: "daily" },
      ],
    },
  },
  {
    name: "Skincare",
    metricType: "stack",
    targetValue: null,
    unit: "",
    showInWidget: true,
    config: {
      stackItems: [
        { key: "S", label: "Sunscreen", cadence: "daily" },
        { key: "M", label: "Moisturizer", cadence: "daily" },
        { key: "C", label: "Cleanser", cadence: "daily" },
        { key: "T", label: "Tretinoin", cadence: "periodic" },
      ],
    },
  },
];

export const AVOID_STARTER_TEMPLATES: TrackerTemplate[] = [
  {
    name: "Alcohol-Free",
    metricType: "boolean",
    targetValue: 1,
    unit: "",
    showInWidget: true,
    config: { habitPolarity: "avoid", targetDirection: "lte" },
  },
  {
    name: "No Smoking / Vaping",
    metricType: "boolean",
    targetValue: 1,
    unit: "",
    showInWidget: true,
    config: { habitPolarity: "avoid", targetDirection: "lte" },
  },
  {
    name: "No Junk Food / Sugar",
    metricType: "boolean",
    targetValue: 1,
    unit: "",
    showInWidget: true,
    config: { habitPolarity: "avoid", targetDirection: "lte" },
  },
  {
    name: "No Doomscrolling",
    metricType: "duration",
    targetValue: 30,
    unit: "min",
    showInWidget: true,
    config: { habitPolarity: "avoid", targetDirection: "lte" },
  },
];
