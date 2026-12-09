import { addDaysToDateKey, parseLocalDateKey, toLocalDateKey } from "./dateUtils";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const MONTH_SHORT_NAMES = [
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
] as const;

export const WEEKDAY_SU_SA = ["Su", "M", "Tu", "W", "Th", "F", "Sa"] as const;

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function getMonthKeyFromDate(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function formatMonthKey(year: number, monthIndex0: number): string {
  const m = String(monthIndex0 + 1).padStart(2, "0");
  return `${year}-${m}`;
}

export function parseMonthKey(monthKey: string): {
  year: number;
  monthIndex0: number;
} {
  const [yStr, mStr] = monthKey.split("-");
  return {
    year: Number(yStr),
    monthIndex0: Number(mStr) - 1,
  };
}

export function formatMonthTitle(monthKey: string): string {
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  return `${MONTH_NAMES[monthIndex0] ?? ""} ${year}`;
}

export function addMonthsToMonthKey(monthKey: string, deltaMonths: number): string {
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  const d = new Date(year, monthIndex0 + deltaMonths, 1, 12, 0, 0, 0);
  return formatMonthKey(d.getFullYear(), d.getMonth());
}

export function getDaysInMonthCount(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0, 12, 0, 0, 0).getDate();
}

export interface MonthDayRow {
  dateKey: string;
  dayNumber: number;
  weekdayShort: string;
  isWeekend: boolean;
}

export function getDaysInMonthList(monthKey: string): MonthDayRow[] {
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  const totalDays = getDaysInMonthCount(year, monthIndex0);
  const result: MonthDayRow[] = [];

  for (let day = 1; day <= totalDays; day++) {
    const date = new Date(year, monthIndex0, day, 12, 0, 0, 0);
    const dow = date.getDay();
    result.push({
      dateKey: toLocalDateKey(date),
      dayNumber: day,
      weekdayShort: WEEKDAY_SHORT[dow],
      isWeekend: dow === 0 || dow === 6,
    });
  }
  return result;
}

/**
 * ISO-8601 week number (1..53).
 */
export function getIsoWeekNumber(date: Date): number {
  const temp = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  return Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export interface MiniCalendarCell {
  day: number | null;
  dateKey: string | null;
}

export interface MiniCalendarWeekRow {
  weekNumber: number;
  cells: MiniCalendarCell[];
}

export function getFutureMiniCalendarRows(
  year: number,
  monthIndex0: number
): MiniCalendarWeekRow[] {
  const firstDay = new Date(year, monthIndex0, 1, 12, 0, 0, 0);
  const startOffset = firstDay.getDay(); // 0=Su .. 6=Sa
  const totalDays = getDaysInMonthCount(year, monthIndex0);
  const rows: MiniCalendarWeekRow[] = [];

  let cursor = 1 - startOffset;
  while (cursor <= totalDays) {
    const cells: MiniCalendarCell[] = [];
    let refDateForWeek: Date | null = null;

    for (let col = 0; col < 7; col++) {
      const dayNum = cursor + col;
      if (dayNum >= 1 && dayNum <= totalDays) {
        const d = new Date(year, monthIndex0, dayNum, 12, 0, 0, 0);
        if (!refDateForWeek) refDateForWeek = d;
        cells.push({ day: dayNum, dateKey: toLocalDateKey(d) });
      } else {
        cells.push({ day: null, dateKey: null });
      }
    }

    const fallbackDate = refDateForWeek ?? new Date(year, monthIndex0, 1, 12, 0, 0, 0);
    rows.push({
      weekNumber: getIsoWeekNumber(fallbackDate),
      cells,
    });
    cursor += 7;
  }

  return rows;
}

/**
 * Returns the Monday YYYY-MM-DD of the Mon–Sun week containing dateKey.
 */
export function getWeekStartMonday(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  const dow = date.getDay(); // 0=Sun, 1=Mon .. 6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysToDateKey(dateKey, offsetToMonday);
}

export interface WeekDayInfo {
  dateKey: string;
  dayNumber: number;
  weekdayShort: string;
  weekdayLong: string;
}

export function getWeekDaysMonSun(weekStartDate: string): WeekDayInfo[] {
  const days: WeekDayInfo[] = [];
  for (let i = 0; i < 7; i++) {
    const dateKey = addDaysToDateKey(weekStartDate, i);
    const date = parseLocalDateKey(dateKey);
    const dow = date.getDay();
    days.push({
      dateKey,
      dayNumber: date.getDate(),
      weekdayShort: WEEKDAY_SHORT[dow],
      weekdayLong: WEEKDAY_LONG[dow],
    });
  }
  return days;
}

export type HeatmapRange = "1M" | "3M" | "6M" | "1Y";

export interface HeatmapRangeWindow {
  startDate: string;
  endDate: string;
  gridStartDate: string;
  gridEndDate: string;
}

/**
 * Returns chronological YYYY-MM keys ending at anchorMonthKey for 1M (1), 3M (3), 6M (6), or 1Y (12).
 */
export function getHeatmapMonths(
  anchorMonthKey: string,
  range: HeatmapRange
): string[] {
  const count =
    range === "1M" ? 1 : range === "3M" ? 3 : range === "6M" ? 6 : 12;
  const months: string[] = [];
  for (let offset = -(count - 1); offset <= 0; offset++) {
    months.push(addMonthsToMonthKey(anchorMonthKey, offset));
  }
  return months;
}

/**
 * Computes inclusive data window and Sun-aligned week grid bounds for 1M / 6M / 1Y heatmaps.
 */
export function getHeatmapWindow(
  anchorMonthKey: string,
  range: HeatmapRange
): HeatmapRangeWindow {
  const { year, monthIndex0 } = parseMonthKey(anchorMonthKey);
  const totalDays = getDaysInMonthCount(year, monthIndex0);
  const monthStart = toLocalDateKey(new Date(year, monthIndex0, 1, 12, 0, 0, 0));
  const monthEnd = toLocalDateKey(
    new Date(year, monthIndex0, totalDays, 12, 0, 0, 0)
  );

  if (range === "1M") {
    const startDow = parseLocalDateKey(monthStart).getDay();
    const endDow = parseLocalDateKey(monthEnd).getDay();
    return {
      startDate: monthStart,
      endDate: monthEnd,
      gridStartDate: addDaysToDateKey(monthStart, -startDow),
      gridEndDate: addDaysToDateKey(monthEnd, 6 - endDow),
    };
  }

  const months = getHeatmapMonths(anchorMonthKey, range);
  const firstMonthStart = `${months[0]}-01`;
  const startDow = parseLocalDateKey(firstMonthStart).getDay();
  const endDow = parseLocalDateKey(monthEnd).getDay();

  return {
    startDate: firstMonthStart,
    endDate: monthEnd,
    gridStartDate: addDaysToDateKey(firstMonthStart, -startDow),
    gridEndDate: addDaysToDateKey(monthEnd, 6 - endDow),
  };
}
