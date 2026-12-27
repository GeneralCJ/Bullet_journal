import { useMemo, useState } from "react";
import type { DailyCellRecord, StackDaySummary } from "../../db/repositories/analyticsRepo";
import type { Tracker } from "../../db/types";
import {
  getAnalyticsDateBounds,
  getHeatmapCellAppearance,
  isGoalMetForValue,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import { parseTrackerConfig } from "../../shared/trackerUtils";
import {
  addMonthsToMonthKey,
  getFutureMiniCalendarRows,
  MONTH_SHORT_NAMES,
  parseMonthKey,
  WEEKDAY_SU_SA,
} from "../../shared/calendarUtils";
import {
  addDaysToDateKey,
  formatDayHeader,
  parseLocalDateKey,
} from "../../shared/dateUtils";
import { formatMinutes } from "../../shared/timeParser";

interface HabitHeatmapGridProps {
  tracker: Tracker;
  range: AnalyticsRange;
  anchorDate: string;
  dailyCells: DailyCellRecord[];
  stackSummaries?: StackDaySummary[];
}

interface GridCell {
  dateKey: string;
  dayOfMonth: number;
  inRange: boolean;
  bgColor: string;
  isDarkFill: boolean;
  label: string;
  note: string;
  glyph: string;
}

export function HabitHeatmapGrid({
  tracker,
  range,
  anchorDate,
  dailyCells,
  stackSummaries = [],
}: HabitHeatmapGridProps) {
  const [hovered, setHovered] = useState<GridCell | null>(null);

  const trackerConfig = useMemo(
    () => parseTrackerConfig(tracker.config_json),
    [tracker.config_json]
  );

  const bounds = useMemo(
    () => getAnalyticsDateBounds(range, anchorDate),
    [range, anchorDate]
  );

  // Active window == KPI window; days after the anchor are never "missed".
  const rangeStartDate = bounds.startDate;
  const gridStartDate = bounds.gridStartDate;
  const heatmapEndDate = bounds.endDate;

  const cellMap = useMemo(() => {
    const map = new Map<string, DailyCellRecord>();
    for (const c of dailyCells) map.set(c.logDate, c);
    return map;
  }, [dailyCells]);

  const stackMap = useMemo(() => {
    const map = new Map<string, StackDaySummary>();
    for (const s of stackSummaries) map.set(s.logDate, s);
    return map;
  }, [stackSummaries]);

  const gridCells = useMemo<GridCell[]>(() => {
    const items: GridCell[] = [];
    let cursor = gridStartDate;

    for (let i = 0; i < 420; i++) {
      const inRange = cursor >= rangeStartDate && cursor <= heatmapEndDate;
      const d = parseLocalDateKey(cursor);
      let bgColor = "var(--ink-neutral)";
      let isDarkFill = false;
      let label = trackerConfig.habitPolarity === "avoid" ? "No check-in" : "No log";
      let note = "";
      let glyph = "";

      if (tracker.metric_type === "stack") {
        const s = stackMap.get(cursor);
        note = s?.note ?? "";
        if (s && s.items.length > 0) {
          if (s.ratio >= 1) {
            bgColor = "var(--ink-green-deep)";
            isDarkFill = true;
          } else if (s.ratio >= 0.5) bgColor = "var(--ink-green-soft)";
          else bgColor = "var(--ink-red-soft)";
          label = s.items
            .map((it) => `${it.itemKey} ${formatMinutes(it.loggedAt)}`)
            .join(" · ");
        }
      } else {
        const rec = cellMap.get(cursor);
        note = rec?.note ?? "";
        const val = rec?.value ?? null;
        const appearance = getHeatmapCellAppearance(tracker, trackerConfig, val);
        bgColor = appearance.bgColor;
        isDarkFill = appearance.isDarkFill;
        label = appearance.label;
        // Shape cue so red/green is never the only signal.
        if (trackerConfig.habitPolarity === "avoid" && val !== null) {
          glyph = isGoalMetForValue(tracker, trackerConfig, val) ? "✓" : "✕";
        }
      }

      items.push({
        dateKey: cursor,
        dayOfMonth: d.getDate(),
        inRange,
        bgColor,
        isDarkFill,
        label,
        note,
        glyph,
      });

      if (cursor === heatmapEndDate) break;
      cursor = addDaysToDateKey(cursor, 1);
    }

    // Pad trailing days in final week column to Saturday
    const lastDow = parseLocalDateKey(heatmapEndDate).getDay();
    for (let extra = 1; extra <= 6 - lastDow; extra++) {
      const padKey = addDaysToDateKey(heatmapEndDate, extra);
      items.push({
        dateKey: padKey,
        dayOfMonth: parseLocalDateKey(padKey).getDate(),
        inRange: false,
        bgColor: "transparent",
        isDarkFill: false,
        label: "",
        note: "",
        glyph: "",
      });
    }

    return items;
  }, [gridStartDate, rangeStartDate, heatmapEndDate, cellMap, stackMap, tracker, trackerConfig]);

  const cellsByDate = useMemo(() => {
    const map = new Map<string, GridCell>();
    for (const c of gridCells) {
      map.set(c.dateKey, c);
    }
    return map;
  }, [gridCells]);

  const monthBlocks = useMemo(() => {
    // Every month touched by [startDate, endDate] (1M may span two months).
    const keys: string[] = [];
    const lastKey = bounds.endDate.slice(0, 7);
    for (
      let k = bounds.startDate.slice(0, 7);
      k <= lastKey;
      k = addMonthsToMonthKey(k, 1)
    ) {
      keys.push(k);
    }
    return keys.map((monthKey) => {
      const { year, monthIndex0 } = parseMonthKey(monthKey);
      return {
        monthKey,
        title: `${MONTH_SHORT_NAMES[monthIndex0] ?? ""} ${year}`,
        rows: getFutureMiniCalendarRows(year, monthIndex0),
      };
    });
  }, [bounds]);

  const isSingleMonth = range === "1M";

  return (
    <div className="space-y-3">
      <div
        className={
          isSingleMonth
            ? "mx-auto w-full max-w-lg space-y-3"
            : `grid gap-3 ${
                range === "6M"
                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
                  : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
              }`
        }
      >
        {monthBlocks.map((month) => (
          <div
            key={month.monthKey}
            className={`rounded-md border ${isSingleMonth ? "p-4" : "p-2.5"}`}
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
            }}
          >
            <div
              className={`flex items-baseline justify-between border-b ${
                isSingleMonth ? "mb-2.5 pb-1.5" : "mb-1.5 pb-1"
              }`}
              style={{ borderColor: "var(--paper-rule)" }}
            >
              <span
                className={`font-serif font-semibold ${
                  isSingleMonth ? "text-sm" : "text-xs"
                }`}
                style={{ color: "var(--ink-primary)" }}
              >
                {month.title}
              </span>
            </div>

            <div
              className={`grid grid-cols-7 text-center font-mono ${
                isSingleMonth
                  ? "mb-1.5 gap-1.5 text-[11px]"
                  : "mb-1 gap-1 text-[9px]"
              }`}
            >
              {WEEKDAY_SU_SA.map((d) => (
                <span key={d} style={{ color: "var(--ink-muted)" }}>
                  {isSingleMonth ? d : d.slice(0, 1)}
                </span>
              ))}
            </div>

            <div className={isSingleMonth ? "space-y-1.5" : "space-y-1"}>
              {month.rows.map((row, rIdx) => (
                <div
                  key={rIdx}
                  className={`grid grid-cols-7 ${
                    isSingleMonth ? "gap-1.5" : "gap-1"
                  }`}
                >
                  {row.cells.map((slot, cIdx) => {
                    if (slot.day === null || !slot.dateKey) {
                      return (
                        <div
                          key={`${month.monthKey}-empty-${rIdx}-${cIdx}`}
                          className={isSingleMonth ? "h-10" : "h-5"}
                        />
                      );
                    }
                    const cell = cellsByDate.get(slot.dateKey);
                    if (!cell || !cell.inRange) {
                      return (
                        <div
                          key={slot.dateKey}
                          className={`flex items-center justify-center rounded-[3px] border border-dashed font-mono opacity-35 ${
                            isSingleMonth
                              ? "h-10 text-xs"
                              : "h-5 text-[9px]"
                          }`}
                          style={{
                            borderColor: "var(--paper-rule)",
                            color: "var(--ink-muted)",
                          }}
                        >
                          {slot.day}
                        </div>
                      );
                    }
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        aria-label={`${cell.dateKey}: ${cell.label}`}
                        onMouseEnter={() => setHovered(cell)}
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() => setHovered(cell)}
                        className={`relative flex items-center justify-center border font-mono transition-transform hover:scale-105 ${
                          isSingleMonth
                            ? "h-10 rounded-[4px] text-xs font-medium"
                            : "h-5 rounded-[3px] text-[9px]"
                        }`}
                        style={{
                          backgroundColor: cell.bgColor,
                          borderColor: "var(--paper-rule)",
                          color: cell.isDarkFill
                            ? "var(--ink-on-semantic)"
                            : "var(--ink-primary)",
                        }}
                      >
                        {slot.day}
                        {isSingleMonth && cell.glyph && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-0.5 right-1 text-[9px] leading-none"
                          >
                            {cell.glyph}
                          </span>
                        )}
                        {cell.note.trim() && (
                          <span
                            className={`absolute rounded-full ${
                              isSingleMonth
                                ? "right-1 top-1 h-1.5 w-1.5"
                                : "right-0.5 top-0.5 h-1 w-1"
                            }`}
                            style={{ backgroundColor: "var(--ink-accent)" }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Inspection Slip */}
      <div
        className="flex min-h-8 flex-wrap items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs"
        style={{
          backgroundColor: "var(--paper-surface)",
          borderColor: "var(--paper-rule)",
          color: "var(--ink-secondary)",
        }}
      >
        {hovered ? (
          <>
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border"
                style={{
                  backgroundColor: hovered.bgColor,
                  borderColor: "var(--paper-rule-strong)",
                }}
              />
              <span className="font-medium" style={{ color: "var(--ink-primary)" }}>
                {formatDayHeader(hovered.dateKey)} ({hovered.dateKey})
              </span>
              <span className="font-mono">{hovered.label}</span>
            </div>
            {hovered.note.trim() && (
              <span className="italic" style={{ color: "var(--ink-muted)" }}>
                “{hovered.note}”
              </span>
            )}
          </>
        ) : (
          <span style={{ color: "var(--ink-muted)" }}>
            Hover any cell to inspect logged values, timestamps, and observation
            notes.
          </span>
        )}
      </div>
    </div>
  );
}
