/**
 * Formats a local Date instance as YYYY-MM-DD without UTC date drift.
 */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(): string {
  return toLocalDateKey(new Date());
}

/**
 * Parses a YYYY-MM-DD key into a local Date set to noon to avoid DST boundary jumps.
 */
export function parseLocalDateKey(dateKey: string): Date {
  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const date = parseLocalDateKey(dateKey);
  date.setDate(date.getDate() + deltaDays);
  return toLocalDateKey(date);
}

/** Shifts a YYYY-MM-DD key by whole years, clamping Feb 29 to Feb 28 on non-leap years. */
export function shiftDateKeyByYears(dateKey: string, deltaYears: number): string {
  const [yStr, mStr, dStr] = dateKey.split("-");
  const year = Number(yStr) + deltaYears;
  const month = Number(mStr);
  const maxDay = new Date(year, month, 0, 12, 0, 0, 0).getDate();
  const day = Math.min(Number(dStr), maxDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isTodayDateKey(dateKey: string): boolean {
  return dateKey === getTodayDateKey();
}

export function formatDayHeader(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatCompactDayHeader(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatYearSubtitle(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return String(date.getFullYear());
}
