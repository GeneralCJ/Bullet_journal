import type { EntryType, ParsedRapidInput } from "../db/types";

interface ParsedToken {
  minutes: number;
  hasColon: boolean;
  period: "am" | "pm" | null;
  hourRaw: number;
  minuteRaw: number;
}

const PREFIX_RE = /^(t|e|n):(?:\s*(.*))?$/i;
const RANGE_RE =
  /^@?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*[-–—]\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)(?:\s+(.*))?$/i;
const POINT_RE =
  /^(@?)(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)(?:\s+(.*))?$/i;
const TIME_TOKEN_RE = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i;

function toMinutes(
  hourRaw: number,
  minuteRaw: number,
  period: "am" | "pm" | null
): number | null {
  if (minuteRaw < 0 || minuteRaw > 59) return null;

  if (period) {
    if (hourRaw < 1 || hourRaw > 12) return null;
    let hour24 = hourRaw % 12;
    if (period === "pm") hour24 += 12;
    return hour24 * 60 + minuteRaw;
  }

  if (hourRaw < 0 || hourRaw > 23) return null;
  return hourRaw * 60 + minuteRaw;
}

function parseTimeToken(token: string): ParsedToken | null {
  const match = token.trim().match(TIME_TOKEN_RE);
  if (!match) return null;

  const hourRaw = Number(match[1]);
  const hasColon = match[2] !== undefined;
  const minuteRaw = hasColon ? Number(match[2]) : 0;
  const period = match[3] ? (match[3].toLowerCase() as "am" | "pm") : null;

  const minutes = toMinutes(hourRaw, minuteRaw, period);
  if (minutes === null) return null;

  return { minutes, hasColon, period, hourRaw, minuteRaw };
}

/**
 * Parses rapid Bullet Journal syntax:
 * - Optional prefix: `t:` (task), `e:` (event), `n:` (note)
 * - Optional time range: `2pm-4pm Read book`, `14:00-16:00 Deep work`
 * - Optional time point: `@18:30 Submit form`, `6:30pm Submit form`
 */
export function parseRapidInput(raw: string): ParsedRapidInput {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      entryType: "task",
      startTime: null,
      endTime: null,
      content: "",
    };
  }

  let entryType: EntryType = "task";
  let rest = trimmed;

  const prefixMatch = trimmed.match(PREFIX_RE);
  if (prefixMatch) {
    const code = prefixMatch[1].toLowerCase();
    if (code === "e") entryType = "event";
    else if (code === "n") entryType = "note";
    else entryType = "task";
    rest = (prefixMatch[2] ?? "").trim();
  }

  if (!rest) {
    return {
      entryType,
      startTime: null,
      endTime: null,
      content: "",
    };
  }

  const rangeMatch = rest.match(RANGE_RE);
  if (rangeMatch) {
    const leftToken = parseTimeToken(rangeMatch[1]);
    const rightToken = parseTimeToken(rangeMatch[2]);
    const trailing = (rangeMatch[3] ?? "").trim();

    if (
      leftToken &&
      rightToken &&
      (leftToken.hasColon ||
        rightToken.hasColon ||
        leftToken.period !== null ||
        rightToken.period !== null)
    ) {
      let startMinutes = leftToken.minutes;
      let endMinutes = rightToken.minutes;

      // Support compact ranges like "2-4pm" or "11-1pm".
      if (leftToken.period === null && rightToken.period !== null && !leftToken.hasColon) {
        const samePeriod = toMinutes(
          leftToken.hourRaw,
          leftToken.minuteRaw,
          rightToken.period
        );
        if (samePeriod !== null && samePeriod <= endMinutes) {
          startMinutes = samePeriod;
        } else if (rightToken.period === "pm") {
          const morningStart = toMinutes(leftToken.hourRaw, leftToken.minuteRaw, "am");
          if (morningStart !== null && morningStart <= endMinutes) {
            startMinutes = morningStart;
          }
        }
      }

      // Support ranges like "2pm-4" when right side has no explicit suffix/colon?
      // Avoid ambiguous plain numbers unless both have explicit time markers or right inherits left period.
      if (endMinutes >= startMinutes) {
        return {
          entryType,
          startTime: startMinutes,
          endTime: endMinutes,
          content: trailing,
        };
      }
    }
  }

  const pointMatch = rest.match(POINT_RE);
  if (pointMatch) {
    const hasAt = pointMatch[1] === "@";
    const token = parseTimeToken(pointMatch[2]);
    const trailing = (pointMatch[3] ?? "").trim();

    if (token && (hasAt || token.hasColon || token.period !== null)) {
      return {
        entryType,
        startTime: token.minutes,
        endTime: null,
        content: trailing,
      };
    }
  }

  return {
    entryType,
    startTime: null,
    endTime: null,
    content: rest,
  };
}

export function formatMinutes(
  mins: number,
  format: "24h" | "12h" = "24h"
): string {
  const clamped = ((Math.round(mins) % 1440) + 1440) % 1440;
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  const mm = String(minutes).padStart(2, "0");

  if (format === "12h") {
    const suffix = hours >= 12 ? "PM" : "AM";
    const h12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${h12}:${mm} ${suffix}`;
  }

  const hh = String(hours).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatTimeRange(
  startTime: number | null,
  endTime: number | null,
  format: "24h" | "12h" = "24h"
): string | null {
  if (startTime === null) return null;
  const startLabel = formatMinutes(startTime, format);
  if (endTime === null) return startLabel;
  return `${startLabel}–${formatMinutes(endTime, format)}`;
}

/**
 * Extracts an optional #CollectionName tag from rapid input without disturbing
 * the time-block syntax at the start of the string.
 */
export function extractCollectionTag(raw: string): {
  cleanedText: string;
  tagName: string | null;
} {
  const match = raw.match(/(?:^|\s)#([A-Za-z0-9_-]{1,32})(?=\s|$)/);
  if (!match) {
    return { cleanedText: raw, tagName: null };
  }
  const tagName = match[1];
  const cleanedText = raw
    .replace(match[0], match[0].startsWith(" ") ? " " : "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { cleanedText, tagName };
}
