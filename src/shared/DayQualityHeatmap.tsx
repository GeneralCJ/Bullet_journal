import { useMemo, useState } from "react";
import type { DailyCompletionStat } from "../db/repositories/dayLogsRepo";
import type { DayScoreResult, DayScoreValue } from "../db/types";
import {
  getHeatmapWindow,
  MONTH_SHORT_NAMES,
  WEEKDAY_SU_SA,
  type HeatmapRange,
} from "./calendarUtils";
import { calculateDayScore } from "./dayScore";
import { addDaysToDateKey, formatDayHeader, parseLocalDateKey } from "./dateUtils";

interface DayQualityHeatmapProps {
  anchorMonthKey: string;
  range: HeatmapRange;
  onRangeChange: (next: HeatmapRange) => void;
  stats: DailyCompletionStat[];
  onSelectDate: (dateKey: string) => void;
}

const SCORE_BG: Record<DayScoreValue, string> = {
  [-2]: "var(--ink-red-deep)",
  [-1]: "var(--ink-red-soft)",
  [0]: "var(--ink-neutral)",
  [1]: "var(--ink-green-soft)",
  [2]: "var(--ink-green-deep)",
};

interface HeatmapCellData {
  dateKey: string;
  dayOfMonth: number;
  inRange: boolean;
  scoreResult: DayScoreResult;
  wndNote: string;
}

export function DayQualityHeatmap({
  anchorMonthKey,
  range,
  onRangeChange,
  stats,
  onSelectDate,
}: DayQualityHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<HeatmapCellData | null>(null);

  const windowBounds = useMemo(
    () => getHeatmapWindow(anchorMonthKey, range),
    [anchorMonthKey, range]
  );

  const statsMap = useMemo(() => {
    const map = new Map<string, DailyCompletionStat>();
    for (const s of stats) {
      map.set(s.logDate, s);
    }
    return map;
  }, [stats]);

  const cells = useMemo<HeatmapCellData[]>(() => {
    const result: HeatmapCellData[] = [];
    let cursor = windowBounds.gridStartDate;
    // Safety bound <= 380 days
    for (let i = 0; i < 380; i++) {
      const stat = statsMap.get(cursor);
      const scoreResult = calculateDayScore({
        completedTasks: stat?.completedTasks ?? 0,
        totalTasks: stat?.totalTasks ?? 0,
        overrideScore: stat?.overrideScore ?? null,
      });
      const inRange =
        cursor >= windowBounds.startDate && cursor <= windowBounds.endDate;
      const d = parseLocalDateKey(cursor);

      result.push({
        dateKey: cursor,
        dayOfMonth: d.getDate(),
        inRange,
        scoreResult,
        wndNote: stat?.wndNote ?? "",
      });

      if (cursor === windowBounds.gridEndDate) break;
      cursor = addDaysToDateKey(cursor, 1);
    }
    return result;
  }, [statsMap, windowBounds]);

  const summary = useMemo(() => {
    let green = 0;
    let red = 0;
    let neutral = 0;
    for (const cell of cells) {
      if (!cell.inRange) continue;
      if (cell.scoreResult.score > 0) green++;
      else if (cell.scoreResult.score < 0) red++;
      else neutral++;
    }
    return { green, red, neutral };
  }, [cells]);

  const weekColumns = useMemo(() => {
    const cols: HeatmapCellData[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      cols.push(cells.slice(i, i + 7));
    }
    return cols;
  }, [cells]);

  return (
    <section
      className="rounded-lg border p-5"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            className="font-serif text-lg font-semibold"
            style={{ color: "var(--ink-primary)" }}
          >
            Day Quality Heatmap
          </h2>
          <p className="mt-0.5 font-mono text-xs" style={{ color: "var(--ink-secondary)" }}>
            <span style={{ color: "var(--ink-green-deep)" }}>
              {summary.green} Green Days
            </span>{" "}
            ·{" "}
            <span style={{ color: "var(--ink-red-deep)" }}>
              {summary.red} Red Days
            </span>{" "}
            ·{" "}
            <span style={{ color: "var(--ink-muted)" }}>
              {summary.neutral} Rest/Empty
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Legend */}
          <div className="hidden items-center gap-1 text-[11px] sm:flex" style={{ color: "var(--ink-muted)" }}>
            <span>0%</span>
            {([-2, -1, 0, 1, 2] as DayScoreValue[]).map((score) => (
              <span
                key={score}
                className="inline-block h-3 w-3 rounded-[2px] border"
                style={{
                  backgroundColor: SCORE_BG[score],
                  borderColor: "var(--paper-rule-strong)",
                }}
              />
            ))}
            <span>100%</span>
          </div>

          <div
            className="flex rounded-md border p-0.5"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
            }}
          >
            {(["1M", "6M", "1Y"] as HeatmapRange[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => onRangeChange(option)}
                className="rounded px-2.5 py-1 font-mono text-xs font-medium transition-colors"
                style={{
                  backgroundColor:
                    range === option ? "var(--btn-primary-bg)" : "transparent",
                  color:
                    range === option
                      ? "var(--btn-primary-fg)"
                      : "var(--ink-muted)",
                }}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      </div>

      {range === "1M" ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_SU_SA.map((label) => (
              <div
                key={label}
                className="text-center font-mono text-[11px]"
                style={{ color: "var(--ink-muted)" }}
              >
                {label}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell) =>
              cell.inRange ? (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => onSelectDate(cell.dateKey)}
                  onMouseEnter={() => setHoveredCell(cell)}
                  onMouseLeave={() => setHoveredCell(null)}
                  onFocus={() => setHoveredCell(cell)}
                  className="flex h-9 items-center justify-between rounded border px-2 font-mono text-xs transition-transform hover:scale-[1.02]"
                  style={{
                    backgroundColor: SCORE_BG[cell.scoreResult.score],
                    borderColor: "var(--paper-rule-strong)",
                    color:
                      Math.abs(cell.scoreResult.score) === 2
                        ? "#FAF7F2"
                        : "var(--ink-primary)",
                  }}
                >
                  <span>{cell.dayOfMonth}</span>
                  {cell.scoreResult.totalTasks > 0 && (
                    <span className="text-[10px] opacity-85">
                      {cell.scoreResult.completedTasks}/{cell.scoreResult.totalTasks}
                    </span>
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
              {weekColumns.map((col, colIdx) => {
                const firstInMonth = col.find((c) => c.dayOfMonth === 1);
                const monthLabel = firstInMonth
                  ? MONTH_SHORT_NAMES[
                      parseLocalDateKey(firstInMonth.dateKey).getMonth()
                    ]
                  : "";

                return (
                  <div key={colIdx} className="flex flex-col gap-1">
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
                          onClick={() => onSelectDate(cell.dateKey)}
                          onMouseEnter={() => setHoveredCell(cell)}
                          onMouseLeave={() => setHoveredCell(null)}
                          onFocus={() => setHoveredCell(cell)}
                          className="h-3.5 w-3.5 rounded-[2px] border transition-transform hover:scale-125"
                          style={{
                            backgroundColor: SCORE_BG[cell.scoreResult.score],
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

      {/* Paper Inspection Slip (Always stable height so layout never jumps) */}
      <div
        className="mt-3 flex min-h-9 flex-wrap items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs"
        style={{
          backgroundColor: "var(--paper-surface)",
          borderColor: "var(--paper-rule)",
          color: "var(--ink-secondary)",
        }}
      >
        {hoveredCell ? (
          <>
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border"
                style={{
                  backgroundColor: SCORE_BG[hoveredCell.scoreResult.score],
                  borderColor: "var(--paper-rule-strong)",
                }}
              />
              <span className="font-medium" style={{ color: "var(--ink-primary)" }}>
                {formatDayHeader(hoveredCell.dateKey)} ({hoveredCell.dateKey})
              </span>
              <span className="font-mono">
                {hoveredCell.scoreResult.totalTasks > 0 &&
                hoveredCell.scoreResult.percent !== null
                  ? `${hoveredCell.scoreResult.completedTasks}/${hoveredCell.scoreResult.totalTasks} · ${hoveredCell.scoreResult.percent}%`
                  : "0 tasks"}
              </span>
              {hoveredCell.scoreResult.source === "manual" && (
                <span
                  className="rounded border px-1.5 py-0.2 font-mono text-[10px]"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--paper-rule)",
                  }}
                >
                  {hoveredCell.scoreResult.score === 0 ? "Rest" : "Manual"}
                </span>
              )}
            </div>
            {hoveredCell.wndNote.trim() && (
              <span className="max-w-md truncate italic" style={{ color: "var(--ink-muted)" }}>
                “{hoveredCell.wndNote.split("\n")[0]}”
              </span>
            )}
          </>
        ) : (
          <span style={{ color: "var(--ink-muted)" }}>
            Hover any day square to inspect completion &amp; WND note; click to
            open that day in Daily Log.
          </span>
        )}
      </div>
    </section>
  );
}
