import { useMemo, useState } from "react";
import type { DailyCompletionStat } from "../db/repositories/dayLogsRepo";
import type {
  DayScoreResult,
  DayScoreValue,
  PomodoroDailyRollup,
} from "../db/types";
import {
  getFutureMiniCalendarRows,
  getHeatmapMonths,
  getHeatmapWindow,
  MONTH_SHORT_NAMES,
  parseMonthKey,
  WEEKDAY_SU_SA,
  type HeatmapRange,
} from "./calendarUtils";
import { calculateDayScore } from "./dayScore";
import { addDaysToDateKey, formatDayHeader, parseLocalDateKey } from "./dateUtils";
import {
  formatStudyDuration,
  summarizePomodoroRollups,
} from "./pomodoroUtils";

interface DayQualityHeatmapProps {
  anchorMonthKey: string;
  range: HeatmapRange;
  onRangeChange: (next: HeatmapRange) => void;
  stats: DailyCompletionStat[];
  pomodoroRollups?: PomodoroDailyRollup[];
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
  focusSeconds: number;
  completedRounds: number;
}

export function DayQualityHeatmap({
  anchorMonthKey,
  range,
  onRangeChange,
  stats,
  pomodoroRollups = [],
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

  const pomodoroMap = useMemo(() => {
    const map = new Map<string, PomodoroDailyRollup>();
    for (const r of pomodoroRollups) {
      map.set(r.logDate, r);
    }
    return map;
  }, [pomodoroRollups]);

  const pomodoroTotals = useMemo(
    () => summarizePomodoroRollups(pomodoroRollups),
    [pomodoroRollups]
  );

  const cells = useMemo<HeatmapCellData[]>(() => {
    const result: HeatmapCellData[] = [];
    let cursor = windowBounds.gridStartDate;
    // Safety bound <= 380 days
    for (let i = 0; i < 380; i++) {
      const stat = statsMap.get(cursor);
      const pom = pomodoroMap.get(cursor);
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
        focusSeconds: pom?.focusSeconds ?? 0,
        completedRounds: pom?.completedRounds ?? 0,
      });

      if (cursor === windowBounds.gridEndDate) break;
      cursor = addDaysToDateKey(cursor, 1);
    }
    return result;
  }, [statsMap, pomodoroMap, windowBounds]);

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

  const cellsByDate = useMemo(() => {
    const map = new Map<string, HeatmapCellData>();
    for (const c of cells) {
      map.set(c.dateKey, c);
    }
    return map;
  }, [cells]);

  const monthBlocks = useMemo(() => {
    const keys = getHeatmapMonths(anchorMonthKey, range);
    return keys.map((monthKey) => {
      const { year, monthIndex0 } = parseMonthKey(monthKey);
      return {
        monthKey,
        title: `${MONTH_SHORT_NAMES[monthIndex0] ?? ""} ${year}`,
        rows: getFutureMiniCalendarRows(year, monthIndex0),
      };
    });
  }, [anchorMonthKey, range]);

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
            {" · "}
            <span style={{ color: "var(--ink-primary)" }}>
              Focus {formatStudyDuration(pomodoroTotals.totalFocusSeconds)} (
              {pomodoroTotals.totalCompletedRounds}{" "}
              {pomodoroTotals.totalCompletedRounds === 1 ? "round" : "rounds"})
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
            {(["1M", "3M", "6M", "1Y"] as HeatmapRange[]).map((option) => (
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

      {(() => {
        const isSingleMonth = range === "1M";
        const isThreeMonth = range === "3M";
        const gridClass = isSingleMonth
          ? "mx-auto w-full max-w-lg"
          : isThreeMonth
            ? "grid grid-cols-1 gap-4 md:grid-cols-3"
            : range === "6M"
              ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
              : "grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6";

        return (
          <div className={gridClass}>
            {monthBlocks.map((month) => (
              <div
                key={month.monthKey}
                className={`rounded-md border ${
                  isSingleMonth ? "p-4" : isThreeMonth ? "p-3" : "p-2.5"
                }`}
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
                      : isThreeMonth
                        ? "mb-1.5 gap-1 text-[10px]"
                        : "mb-1 gap-1 text-[9px]"
                  }`}
                >
                  {WEEKDAY_SU_SA.map((d) => (
                    <span key={d} style={{ color: "var(--ink-muted)" }}>
                      {isSingleMonth || isThreeMonth ? d : d.slice(0, 1)}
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
                              className={
                                isSingleMonth
                                  ? "h-11"
                                  : isThreeMonth
                                    ? "h-7"
                                    : "h-5"
                              }
                            />
                          );
                        }
                        const cell = cellsByDate.get(slot.dateKey);
                        if (!cell) {
                          return (
                            <div
                              key={slot.dateKey}
                              className={
                                isSingleMonth
                                  ? "h-11"
                                  : isThreeMonth
                                    ? "h-7"
                                    : "h-5"
                              }
                            />
                          );
                        }
                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            aria-label={cell.dateKey}
                            onClick={() => onSelectDate(cell.dateKey)}
                            onMouseEnter={() => setHoveredCell(cell)}
                            onMouseLeave={() => setHoveredCell(null)}
                            onFocus={() => setHoveredCell(cell)}
                            className={`flex items-center justify-center border font-mono transition-transform hover:scale-105 ${
                              isSingleMonth
                                ? "h-11 flex-col rounded-[4px] text-xs font-medium"
                                : isThreeMonth
                                  ? "h-7 rounded-[3px] text-[11px]"
                                  : "h-5 rounded-[3px] text-[9px]"
                            }`}
                            style={{
                              backgroundColor: SCORE_BG[cell.scoreResult.score],
                              borderColor: "var(--paper-rule)",
                              color:
                                Math.abs(cell.scoreResult.score) === 2
                                  ? "#FAF7F2"
                                  : "var(--ink-primary)",
                            }}
                          >
                            <span>{slot.day}</span>
                            {isSingleMonth && cell.scoreResult.totalTasks > 0 && (
                              <span className="text-[9px] leading-none opacity-80">
                                {cell.scoreResult.completedTasks}/
                                {cell.scoreResult.totalTasks}
                              </span>
                            )}
                            {isSingleMonth && cell.focusSeconds > 0 && (
                              <span className="text-[8px] leading-none opacity-90">
                                {formatStudyDuration(cell.focusSeconds)}
                              </span>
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
        );
      })()}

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
              {(hoveredCell.focusSeconds > 0 ||
                hoveredCell.completedRounds > 0) && (
                <span
                  className="rounded border px-1.5 py-0.2 font-mono text-[10px]"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--ink-green-deep)",
                    color: "var(--ink-green-deep)",
                  }}
                >
                  Focus {formatStudyDuration(hoveredCell.focusSeconds)} ·{" "}
                  {hoveredCell.completedRounds}{" "}
                  {hoveredCell.completedRounds === 1 ? "rnd" : "rnds"}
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
            Hover any day square to inspect completion, focus time &amp; WND
            note; click to open that day in Daily Log.
          </span>
        )}
      </div>
    </section>
  );
}
