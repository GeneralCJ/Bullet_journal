import { useMemo, useState } from "react";
import type { DailyCellRecord, StackDaySummary } from "../../db/repositories/analyticsRepo";
import type { Tracker } from "../../db/types";
import {
  getAnalyticsDateBounds,
  getAnalyticsMonthKeys,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import {
  getFutureMiniCalendarRows,
  getHeatmapWindow,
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
  label: string;
  note: string;
}

export function HabitHeatmapGrid({
  tracker,
  range,
  anchorDate,
  dailyCells,
  stackSummaries = [],
}: HabitHeatmapGridProps) {
  const [hovered, setHovered] = useState<GridCell | null>(null);

  const bounds = useMemo(
    () => getAnalyticsDateBounds(range, anchorDate),
    [range, anchorDate]
  );

  const heatmapEndDate = useMemo(
    () =>
      range === "1M"
        ? bounds.endDate
        : getHeatmapWindow(anchorDate.slice(0, 7), range).endDate,
    [anchorDate, bounds.endDate, range]
  );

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
    let cursor = bounds.gridStartDate;

    for (let i = 0; i < 420; i++) {
      const inRange = cursor >= bounds.startDate && cursor <= heatmapEndDate;
      const d = parseLocalDateKey(cursor);
      let bgColor = "var(--ink-neutral)";
      let label = "No log";
      let note = "";

      if (tracker.metric_type === "stack") {
        const s = stackMap.get(cursor);
        note = s?.note ?? "";
        if (s && s.items.length > 0) {
          if (s.ratio >= 1) bgColor = "var(--ink-green-deep)";
          else if (s.ratio >= 0.5) bgColor = "var(--ink-green-soft)";
          else bgColor = "var(--ink-red-soft)";
          label = s.items
            .map((it) => `${it.itemKey} ${formatMinutes(it.loggedAt)}`)
            .join(" · ");
        }
      } else {
        const rec = cellMap.get(cursor);
        note = rec?.note ?? "";
        const val = rec?.value ?? null;
        if (val !== null) {
          if (tracker.metric_type === "boolean") {
            bgColor = val >= 1 ? "var(--ink-green-deep)" : "var(--ink-neutral)";
            label = val >= 1 ? "Completed" : "Not completed";
          } else {
            const target = tracker.target_value ?? 1;
            const ratio = target > 0 ? val / target : val > 0 ? 1 : 0;
            if (ratio >= 1) bgColor = "var(--ink-green-deep)";
            else if (ratio >= 0.5) bgColor = "var(--ink-green-soft)";
            else if (val > 0) bgColor = "var(--ink-red-soft)";
            label = `${val}${tracker.unit ? ` ${tracker.unit}` : ""}`;
          }
        }
      }

      items.push({
        dateKey: cursor,
        dayOfMonth: d.getDate(),
        inRange,
        bgColor,
        label,
        note,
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
        label: "",
        note: "",
      });
    }

    return items;
  }, [bounds.gridStartDate, bounds.startDate, heatmapEndDate, cellMap, stackMap, tracker.metric_type, tracker.target_value, tracker.unit]);

  const cellsByDate = useMemo(() => {
    const map = new Map<string, GridCell>();
    for (const c of gridCells) {
      map.set(c.dateKey, c);
    }
    return map;
  }, [gridCells]);

  const monthBlocks = useMemo(() => {
    const keys = getAnalyticsMonthKeys(anchorDate, range);
    return keys.map((monthKey) => {
      const { year, monthIndex0 } = parseMonthKey(monthKey);
      return {
        monthKey,
        title: `${MONTH_SHORT_NAMES[monthIndex0] ?? ""} ${year}`,
        rows: getFutureMiniCalendarRows(year, monthIndex0),
      };
    });
  }, [anchorDate, range]);

  return (
    <div className="space-y-3">
      {range === "1M" ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_SU_SA.map((d) => (
              <div
                key={d}
                className="text-center font-mono text-[11px]"
                style={{ color: "var(--ink-muted)" }}
              >
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {gridCells.map((cell) =>
              cell.inRange ? (
                <button
                  key={cell.dateKey}
                  type="button"
                  onMouseEnter={() => setHovered(cell)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(cell)}
                  className="flex h-9 items-center justify-between rounded border px-2 font-mono text-xs"
                  style={{
                    backgroundColor: cell.bgColor,
                    borderColor: "var(--paper-rule-strong)",
                    color:
                      cell.bgColor === "var(--ink-green-deep)"
                        ? "#FAF7F2"
                        : "var(--ink-primary)",
                  }}
                >
                  <span>{cell.dayOfMonth}</span>
                  {cell.note.trim() && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: "var(--ink-accent)" }}
                    />
                  )}
                </button>
              ) : (
                <div key={cell.dateKey} className="h-9" />
              )
            )}
          </div>
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            range === "6M"
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
              : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
          }`}
        >
          {monthBlocks.map((month) => (
            <div
              key={month.monthKey}
              className="rounded-md border p-2.5"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <div
                className="mb-1.5 flex items-baseline justify-between border-b pb-1"
                style={{ borderColor: "var(--paper-rule)" }}
              >
                <span
                  className="font-serif text-xs font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {month.title}
                </span>
              </div>

              <div className="mb-1 grid grid-cols-7 gap-1 text-center font-mono text-[9px]">
                {WEEKDAY_SU_SA.map((d) => (
                  <span key={d} style={{ color: "var(--ink-muted)" }}>
                    {d.slice(0, 1)}
                  </span>
                ))}
              </div>

              <div className="space-y-1">
                {month.rows.map((row, rIdx) => (
                  <div key={rIdx} className="grid grid-cols-7 gap-1">
                    {row.cells.map((slot, cIdx) => {
                      if (slot.day === null || !slot.dateKey) {
                        return (
                          <div
                            key={`${month.monthKey}-empty-${rIdx}-${cIdx}`}
                            className="h-5"
                          />
                        );
                      }
                      const cell = cellsByDate.get(slot.dateKey);
                      if (!cell || !cell.inRange) {
                        return (
                          <div
                            key={slot.dateKey}
                            className="flex h-5 items-center justify-center rounded-[3px] border border-dashed font-mono text-[9px] opacity-35"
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
                          aria-label={cell.dateKey}
                          onMouseEnter={() => setHovered(cell)}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered(cell)}
                          className="relative flex h-5 items-center justify-center rounded-[3px] border font-mono text-[9px] transition-transform hover:scale-110"
                          style={{
                            backgroundColor: cell.bgColor,
                            borderColor: "var(--paper-rule)",
                            color:
                              cell.bgColor === "var(--ink-green-deep)"
                                ? "#FAF7F2"
                                : "var(--ink-primary)",
                          }}
                        >
                          {slot.day}
                          {cell.note.trim() && (
                            <span
                              className="absolute right-0.5 top-0.5 h-1 w-1 rounded-full"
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
      )}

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
