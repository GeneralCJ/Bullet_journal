import { Plus, Trash2 } from "lucide-react";
import type { DailyCompletionStat } from "../../db/repositories/dayLogsRepo";
import type { Entry } from "../../db/types";
import type { MonthDayRow } from "../../shared/calendarUtils";
import { calculateDayScore, DAY_SCORE_COLORS } from "../../shared/dayScore";
import type { DeadlineItem } from "../../shared/deadlineUtils";
import type { ReminderOccurrence } from "../../shared/recurringUtils";
import { formatTimeRange } from "../../shared/timeParser";

interface CalendarStripRowProps {
  day: MonthDayRow;
  isToday: boolean;
  isPastOrToday: boolean;
  stat: DailyCompletionStat | undefined;
  events: Entry[];
  countdowns: DeadlineItem[];
  reminderOccs: ReminderOccurrence[];
  isAddingHere: boolean;
  stripDraft: string;
  onOpenDate: (dateKey: string) => void;
  onToggleEntry: (entry: Entry) => void;
  onRemoveEntry: (id: string) => void;
  onToggleReminder: (occ: ReminderOccurrence) => void;
  onStartAdding: (dateKey: string | null) => void;
  onDraftChange: (value: string) => void;
  onSubmitDraft: (dateKey: string, e: React.FormEvent) => void;
}

export function CalendarStripRow({
  day,
  isToday,
  isPastOrToday,
  stat,
  events,
  countdowns,
  reminderOccs,
  isAddingHere,
  stripDraft,
  onOpenDate,
  onToggleEntry,
  onRemoveEntry,
  onToggleReminder,
  onStartAdding,
  onDraftChange,
  onSubmitDraft,
}: CalendarStripRowProps) {
  const hasScoreSignal =
    isPastOrToday &&
    stat !== undefined &&
    (stat.totalTasks > 0 || stat.overrideScore !== null);

  const dotColor = hasScoreSignal
    ? DAY_SCORE_COLORS[
        calculateDayScore({
          completedTasks: stat.completedTasks,
          totalTasks: stat.totalTasks,
          overrideScore: stat.overrideScore,
        }).score
      ]
    : null;

  return (
    <li
      className="group py-1.5 text-sm"
      style={{
        borderColor: "var(--paper-rule)",
        backgroundColor: isToday ? "var(--paper-surface)" : "transparent",
      }}
    >
      <div className="flex items-start gap-2.5 px-1">
        <button
          type="button"
          onClick={() => onOpenDate(day.dateKey)}
          title={`Open ${day.dateKey} in Daily Log`}
          className="flex w-24 shrink-0 items-center gap-1.5 text-left font-mono hover:underline"
          style={{
            color: isToday
              ? "var(--ink-accent)"
              : day.isWeekend
                ? "var(--ink-muted)"
                : "var(--ink-secondary)",
            fontWeight: isToday ? 600 : 400,
          }}
        >
          <span className="w-5 text-right">{day.dayNumber}</span>
          <span className="w-7 text-[11px]">{day.weekdayShort}</span>
          {dotColor && (
            <span
              title="Day Quality · open Day Quality tab for heatmap"
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: dotColor }}
            />
          )}
          {stat && stat.totalTasks > 0 && (
            <span
              className="rounded border px-1 font-mono text-[10px] leading-tight"
              style={{
                borderColor: "var(--paper-rule)",
                color: "var(--ink-muted)",
              }}
            >
              {stat.completedTasks}/{stat.totalTasks}
            </span>
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          {events.map((ev) => {
            const timeBadge = formatTimeRange(ev.start_time, ev.end_time);
            const done = ev.status === "done";
            return (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleEntry(ev)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-semibold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-surface)]"
                    style={{
                      color: done ? "var(--ink-secondary)" : "var(--ink-accent)",
                    }}
                  >
                    {done ? "×" : "○"}
                  </button>
                  {timeBadge && (
                    <span
                      className="font-mono text-xs"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      {timeBadge}
                    </span>
                  )}
                  <span
                    className={`truncate ${done ? "paper-strike" : ""}`}
                    style={{
                      color: done ? "var(--ink-secondary)" : "var(--ink-primary)",
                    }}
                  >
                    {ev.content}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveEntry(ev.id)}
                  aria-label="Remove dated event"
                  className="opacity-0 transition-opacity group-hover:opacity-100"
                  style={{ color: "var(--ink-red-deep)" }}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}

          {countdowns.map((cd) => (
            <div
              key={cd.key}
              className="flex items-center gap-1.5 text-xs"
              style={{ color: "var(--ink-accent-secondary)" }}
            >
              <span className="inline-flex w-6 justify-center font-mono">◷</span>
              <span className="truncate font-medium">{cd.title}</span>
            </div>
          ))}

          {reminderOccs.map((occ) => {
            const done = occ.state === "done";
            const skipped = occ.state === "skipped";
            return (
              <button
                key={`${occ.reminderId}:${occ.periodKey}`}
                type="button"
                onClick={() => onToggleReminder(occ)}
                className="flex w-full items-center gap-1.5 text-left text-xs hover:opacity-80"
                style={{
                  color:
                    done || skipped ? "var(--ink-muted)" : "var(--ink-accent)",
                }}
              >
                <span className="inline-flex w-6 justify-center font-mono">
                  {skipped ? "—" : done ? "↻×" : "↻"}
                </span>
                <span
                  className={`truncate ${done ? "paper-strike" : ""}`}
                  style={{
                    color:
                      done || skipped ? "var(--ink-muted)" : "var(--ink-primary)",
                  }}
                >
                  {occ.title}
                </span>
              </button>
            );
          })}

          {isAddingHere && (
            <form
              onSubmit={(e) => onSubmitDraft(day.dateKey, e)}
              className="flex items-center gap-1.5 pt-0.5"
            >
              <input
                type="text"
                autoFocus
                value={stripDraft}
                onChange={(e) => onDraftChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    onStartAdding(null);
                    onDraftChange("");
                  }
                }}
                placeholder="Deadline or event (e.g. @15:00 Exam)…"
                className="min-w-0 flex-1 rounded border px-2.5 py-1 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--ink-accent)",
                  color: "var(--ink-primary)",
                }}
              />
            </form>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onStartAdding(isAddingHere ? null : day.dateKey);
            onDraftChange("");
          }}
          title={`Add dated item on ${day.dateKey}`}
          aria-label={`Add dated item on ${day.dateKey}`}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-25 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          style={{ color: "var(--ink-accent)" }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}
