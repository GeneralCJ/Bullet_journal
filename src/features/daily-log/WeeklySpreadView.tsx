import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { DayScoreValue } from "../../db/types";
import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";
import { getTodayDateKey } from "../../shared/dateUtils";
import { calculateDayScore } from "../../shared/dayScore";
import { formatTimeRange } from "../../shared/timeParser";
import { useWeeklySpread } from "./useWeeklySpread";

interface WeeklySpreadViewProps {
  selectedDate: string;
  onSelectDateAndSwitchToToday: (dateKey: string) => void;
}

const SCORE_DOT_BG: Record<DayScoreValue, string> = {
  [-2]: "var(--ink-red-deep)",
  [-1]: "var(--ink-red-soft)",
  [0]: "var(--ink-neutral)",
  [1]: "var(--ink-green-soft)",
  [2]: "var(--ink-green-deep)",
};

export function WeeklySpreadView({
  selectedDate,
  onSelectDateAndSwitchToToday,
}: WeeklySpreadViewProps) {
  const {
    weekStartDate,
    weekDays,
    entriesByDate,
    statsByDate,
    weeklyGoals,
    wndDrafts,
    wndStateByDate,
    reviewDrafts,
    reviewSaveState,
    loading,
    addDayEntry,
    addWeeklyGoal,
    toggleEntry,
    deleteEntry,
    handleReviewChange,
    saveReviewField,
    handleDayWndChange,
    saveDayWnd,
  } = useWeeklySpread(selectedDate);

  const [addingDateKey, setAddingDateKey] = useState<string | null>(null);
  const [dayDraft, setDayDraft] = useState("");
  const [goalDraft, setGoalDraft] = useState("");
  const goalInputRef = useRef<HTMLInputElement>(null);
  const todayKey = getTodayDateKey();

  async function submitDayEntry(dateKey: string, e: React.FormEvent) {
    e.preventDefault();
    if (!dayDraft.trim()) return;
    const ok = await addDayEntry(dateKey, dayDraft);
    if (ok) {
      setDayDraft("");
      setAddingDateKey(null);
    }
  }

  async function submitGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalDraft.trim()) return;
    const ok = await addWeeklyGoal(goalDraft);
    if (ok) {
      setGoalDraft("");
      goalInputRef.current?.blur();
    }
  }

  return (
    <div className="space-y-3">
      {loading && (
        <p className="font-mono text-xs" style={{ color: "var(--ink-muted)" }}>
          Loading 8-box weekly spread…
        </p>
      )}

      {/* 4x2 Bordered Notebook Grid */}
      <div
        className="grid grid-cols-1 overflow-hidden rounded-lg border md:grid-cols-2 xl:grid-cols-4"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
        }}
      >
        {/* Boxes 1-7: Mon through Sun */}
        {weekDays.map((day) => {
          const dayEntries = entriesByDate.get(day.dateKey) ?? [];
          const stat = statsByDate.get(day.dateKey);
          const scoreResult = calculateDayScore({
            completedTasks: stat?.completedTasks ?? 0,
            totalTasks: stat?.totalTasks ?? 0,
            overrideScore: stat?.overrideScore ?? null,
          });
          const isToday = day.dateKey === todayKey;
          const isAdding = addingDateKey === day.dateKey;

          return (
            <section
              key={day.dateKey}
              className="flex min-h-[250px] flex-col justify-between border-r border-b p-3.5"
              style={{
                borderColor: "var(--paper-rule-strong)",
                backgroundColor:
                  day.dateKey === selectedDate
                    ? "var(--paper-bg)"
                    : "var(--paper-elevated)",
              }}
            >
              <div>
                {/* Box Header */}
                <div
                  className="mb-2 flex items-center justify-between border-b pb-1.5"
                  style={{ borderColor: "var(--paper-rule)" }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDateAndSwitchToToday(day.dateKey)}
                    className="flex items-center gap-2 text-left hover:underline"
                    title="Open in Today Split View"
                  >
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full border font-mono text-xs font-semibold"
                      style={{
                        borderColor: isToday
                          ? "var(--btn-primary-border)"
                          : "var(--paper-rule-strong)",
                        backgroundColor: isToday
                          ? "var(--btn-primary-bg)"
                          : "var(--paper-surface)",
                        color: isToday
                          ? "var(--btn-primary-fg)"
                          : "var(--ink-primary)",
                      }}
                    >
                      {day.dayNumber}
                    </span>
                    <span
                      className="font-serif text-sm font-medium"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      {day.weekdayShort}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <span
                      title={
                        scoreResult.percent !== null
                          ? `${scoreResult.completedTasks}/${scoreResult.totalTasks} · ${scoreResult.percent}%`
                          : "0 tasks"
                      }
                      className="inline-block h-2.5 w-2.5 rounded-full border"
                      style={{
                        backgroundColor: SCORE_DOT_BG[scoreResult.score],
                        borderColor: "var(--paper-rule-strong)",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setAddingDateKey(isAdding ? null : day.dateKey);
                        setDayDraft("");
                      }}
                      title={`Quick-add to ${day.dateKey}`}
                      className="flex h-5 w-5 items-center justify-center rounded border hover:opacity-80"
                      style={{
                        backgroundColor: "var(--paper-surface)",
                        borderColor: "var(--paper-rule)",
                        color: "var(--ink-secondary)",
                      }}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Inline Quick Add */}
                {isAdding && (
                  <form
                    onSubmit={(e) => submitDayEntry(day.dateKey, e)}
                    className="mb-2"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={dayDraft}
                      onChange={(e) => setDayDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setAddingDateKey(null);
                          setDayDraft("");
                        }
                      }}
                      placeholder="e.g. 2pm-4pm Study…"
                      className="w-full rounded border px-2.5 py-1.5 text-sm focus:outline-none"
                      style={{
                        backgroundColor: "var(--paper-elevated)",
                        borderColor: "var(--ink-accent)",
                        color: "var(--ink-primary)",
                      }}
                    />
                  </form>
                )}

                {/* Day Entries */}
                <ul className="space-y-1">
                  {dayEntries.map((entry) => {
                    const done = entry.status === "done";
                    const dropped = entry.status === "dropped";
                    const migrated = entry.status === "migrated";
                    const timeLabel = formatTimeRange(
                      entry.start_time,
                      entry.end_time
                    );
                    const signifier = migrated
                      ? ">"
                      : dropped
                        ? "—"
                        : entry.entry_type === "event"
                          ? done
                            ? "×"
                            : "○"
                          : entry.entry_type === "note"
                            ? "–"
                            : done
                              ? "×"
                              : "•";

                    return (
                      <li
                        key={entry.id}
                        className="group flex items-start gap-1.5 text-sm"
                      >
                        <button
                          type="button"
                          disabled={entry.entry_type === "note" || migrated}
                          onClick={() => toggleEntry(entry)}
                          className="-mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-semibold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-surface)] disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent"
                          style={{
                            color:
                              done || dropped || migrated
                                ? "var(--ink-secondary)"
                                : "var(--ink-primary)",
                          }}
                        >
                          {signifier}
                        </button>
                        <div className="min-w-0 flex-1 leading-snug break-words">
                          {timeLabel && (
                            <span
                              className="mr-1.5 font-mono text-xs"
                              style={{ color: "var(--ink-secondary)" }}
                            >
                              {timeLabel}
                            </span>
                          )}
                          <span
                            className={done || dropped ? "paper-strike" : ""}
                            style={{
                              color:
                                done || dropped || migrated
                                  ? "var(--ink-secondary)"
                                  : "var(--ink-primary)",
                            }}
                          >
                            {entry.content}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Interactive WNDT inside Weekly Day Box (Auto-expands, saves on Enter) */}
              <div
                className="mt-2.5 border-t pt-2"
                style={{ borderColor: "var(--paper-rule)" }}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span
                    className="font-mono text-[11px] font-semibold tracking-wide uppercase"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    WNDT
                  </span>
                  {(wndStateByDate[day.dateKey] ?? "idle") !== "idle" && (
                    <span
                      className="font-mono text-[11px]"
                      style={{
                        color:
                          wndStateByDate[day.dateKey] === "unsaved"
                            ? "var(--ink-accent)"
                            : "var(--ink-secondary)",
                      }}
                    >
                      {wndStateByDate[day.dateKey] === "unsaved"
                        ? "Enter to save"
                        : wndStateByDate[day.dateKey] === "saving"
                          ? "Saving…"
                          : "Saved"}
                    </span>
                  )}
                </div>
                <AutoGrowTextarea
                  rows={1}
                  value={wndDrafts[day.dateKey] ?? ""}
                  onChange={(e) =>
                    handleDayWndChange(day.dateKey, e.target.value)
                  }
                  onEnterSave={() => saveDayWnd(day.dateKey)}
                  placeholder="Why not done today… (Enter)"
                  aria-label={`Why Not Done Today for ${day.dateKey}`}
                  className="w-full rounded border px-2.5 py-1.5 text-sm leading-snug focus:ring-1 focus:outline-none"
                  style={{
                    backgroundColor: "var(--paper-surface)",
                    borderColor:
                      wndStateByDate[day.dateKey] === "unsaved"
                        ? "var(--ink-accent)"
                        : "var(--paper-rule-strong)",
                    color: "var(--ink-primary)",
                    ["--tw-ring-color" as string]: "var(--ink-accent)",
                  }}
                />
              </div>
            </section>
          );
        })}

        {/* Box 8: 7th-Day Weekly Review & Weekly Goals */}
        <section
          className="flex min-h-[250px] flex-col justify-between border-b p-3.5"
          style={{
            borderColor: "var(--paper-rule-strong)",
            backgroundColor: "var(--paper-surface)",
          }}
        >
          <div>
            <div
              className="mb-2 flex items-center justify-between border-b pb-1.5"
              style={{ borderColor: "var(--paper-rule)" }}
            >
              <h2
                className="font-serif text-[15px] font-semibold"
                style={{ color: "var(--ink-primary)" }}
              >
                Weekly Goals &amp; Review
              </h2>
              <span
                className="font-mono text-[11px]"
                style={{
                  color:
                    reviewSaveState === "unsaved"
                      ? "var(--ink-accent)"
                      : "var(--ink-secondary)",
                }}
              >
                {reviewSaveState === "unsaved"
                  ? "Unsaved · press Enter"
                  : reviewSaveState === "saving"
                    ? "Saving…"
                    : reviewSaveState === "saved"
                      ? "Saved"
                      : weekStartDate}
              </span>
            </div>

            {/* Weekly Goals (* / ×) */}
            <ul className="mb-2 space-y-1">
              {weeklyGoals.map((goal) => {
                const done = goal.status === "done";
                return (
                  <li
                    key={goal.id}
                    className="group flex items-start gap-1.5 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => toggleEntry(goal)}
                      className="-mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-bold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-elevated)]"
                      style={{
                        color: done ? "var(--ink-secondary)" : "var(--ink-accent)",
                      }}
                    >
                      {done ? "×" : "*"}
                    </button>
                    <span
                      className={`min-w-0 flex-1 break-words ${
                        done ? "paper-strike" : ""
                      }`}
                      style={{
                        color: done
                          ? "var(--ink-secondary)"
                          : "var(--ink-primary)",
                      }}
                    >
                      {goal.content}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteEntry(goal.id)}
                      aria-label="Delete weekly goal"
                      className="opacity-0 group-hover:opacity-100"
                      style={{ color: "var(--ink-red-deep)" }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>

            <form onSubmit={submitGoal} className="mb-3 flex gap-1">
              <input
                ref={goalInputRef}
                type="text"
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                placeholder="* Add weekly goal… (Enter)"
                className="min-w-0 flex-1 rounded border px-2.5 py-1.5 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              />
              <button
                type="submit"
                disabled={!goalDraft.trim()}
                aria-label="Add weekly goal"
                className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {/* 7th-Day Review Textareas */}
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="weekly-achieved"
                className="mb-1 block font-mono text-[11px] font-semibold tracking-wide uppercase"
                style={{ color: "var(--ink-green-deep)" }}
              >
                Achieved
              </label>
              <AutoGrowTextarea
                id="weekly-achieved"
                rows={2}
                value={reviewDrafts.achieved_notes}
                onChange={(e) =>
                  handleReviewChange("achieved_notes", e.target.value)
                }
                onEnterSave={() => saveReviewField("achieved_notes")}
                placeholder="Wins & milestones… (Enter to save)"
                className="w-full rounded border px-2.5 py-1.5 text-sm leading-relaxed focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              />
            </div>

            <div>
              <label
                htmlFor="weekly-missed"
                className="mb-1 block font-mono text-[11px] font-semibold tracking-wide uppercase"
                style={{ color: "var(--ink-red-deep)" }}
              >
                Missed / Do Better Next Week
              </label>
              <AutoGrowTextarea
                id="weekly-missed"
                rows={2}
                value={reviewDrafts.missed_next_week_notes}
                onChange={(e) =>
                  handleReviewChange("missed_next_week_notes", e.target.value)
                }
                onEnterSave={() => saveReviewField("missed_next_week_notes")}
                placeholder="Adjustments for next week… (Enter to save)"
                className="w-full rounded border px-2.5 py-1.5 text-sm leading-relaxed focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
