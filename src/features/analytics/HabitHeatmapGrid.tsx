import { useMemo, useState } from "react";
import type { DailyCellRecord, StackDaySummary } from "../../db/repositories/analyticsRepo";
import type { Tracker } from "../../db/types";
import {
  getAnalyticsDateBounds,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import { MONTH_SHORT_NAMES, WEEKDAY_SU_SA } from "../../shared/calendarUtils";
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

    for (let i = 0; i < 380; i++) {
      const inRange = cursor >= bounds.startDate && cursor <= bounds.endDate;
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

      if (cursor === bounds.endDate) break;
      cursor = addDaysToDateKey(cursor, 1);
    }

    // Pad trailing days in final week column to Saturday
    const lastDow = parseLocalDateKey(bounds.endDate).getDay();
    for (let extra = 1; extra <= 6 - lastDow; extra++) {
      const padKey = addDaysToDateKey(bounds.endDate, extra);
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
  }, [bounds, cellMap, stackMap, tracker.metric_type, tracker.target_value, tracker.unit]);

  const weekColumns = useMemo(() => {
    const cols: GridCell[][] = [];
    for (let i = 0; i < gridCells.length; i += 7) {
      cols.push(gridCells.slice(i, i + 7));
    }
    return cols;
  }, [gridCells]);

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
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1.5">
            <div
              className="grid grid-rows-7 gap-1 pt-4 pr-1 font-mono text-[10px]"
              style={{ color: "var(--ink-muted)" }}
            >
              <span />
              <span>Mon</span>
              <span />
              <span>Wed</span>
              <span />
              <span>Fri</span>
              <span />
            </div>

            <div className="flex gap-1">
              {weekColumns.map((col, idx) => {
                const firstOfMonth = col.find((c) => c.dayOfMonth === 1);
                const monthLabel = firstOfMonth
                  ? MONTH_SHORT_NAMES[
                      parseLocalDateKey(firstOfMonth.dateKey).getMonth()
                    ]
                  : "";
                return (
                  <div key={idx} className="flex flex-col gap-1">
                    <div
                      className="h-3.5 font-mono text-[10px] leading-none"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {monthLabel}
                    </div>
                    {col.map((cell) =>
                      cell.inRange ? (
                        <button
                          key={cell.dateKey}
                          type="button"
                          aria-label={cell.dateKey}
                          onMouseEnter={() => setHovered(cell)}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered(cell)}
                          className="h-3.5 w-3.5 rounded-[2px] border transition-transform hover:scale-125"
                          style={{
                            backgroundColor: cell.bgColor,
                            borderColor: "var(--paper-rule)",
                          }}
                        />
                      ) : (
                        <div key={cell.dateKey} className="h-3.5 w-3.5" />
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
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
