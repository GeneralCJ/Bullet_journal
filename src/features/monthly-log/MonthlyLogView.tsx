import { useMemo, useState } from "react";
import { ArrowDownToLine, Plus, Trash2 } from "lucide-react";
import type { Collection } from "../../db/types";
import {
  formatMonthTitle,
  getDaysInMonthList,
} from "../../shared/calendarUtils";
import { getTodayDateKey } from "../../shared/dateUtils";
import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";
import { DayQualityHeatmap } from "../../shared/DayQualityHeatmap";
import { formatTimeRange } from "../../shared/timeParser";
import { useMonthlyLog } from "./useMonthlyLog";

interface MonthlyLogViewProps {
  monthKey: string;
  collections: Collection[];
  collectionsById: Map<string, Collection>;
  onOpenDate: (dateKey: string) => void;
}

export function MonthlyLogView({
  monthKey,
  collections,
  collectionsById,
  onOpenDate,
}: MonthlyLogViewProps) {
  const {
    stripEventsByDate,
    masterTasks,
    futureItems,
    heatmapRange,
    setHeatmapRange,
    heatmapStats,
    drafts,
    dirtyFields,
    saveState,
    loading,
    addDatedStripEvent,
    addMasterTask,
    pullFromFutureLog,
    toggleEntryStatus,
    removeEntry,
    handleFieldChange,
    saveField,
  } = useMonthlyLog(monthKey, collections);

  const [addingDateKey, setAddingDateKey] = useState<string | null>(null);
  const [stripDraft, setStripDraft] = useState("");
  const [taskDraft, setTaskDraft] = useState("");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(
    null
  );

  const monthDays = useMemo(() => getDaysInMonthList(monthKey), [monthKey]);
  const todayKey = getTodayDateKey();
  const activeCollections = useMemo(
    () => collections.filter((c) => c.archived === 0),
    [collections]
  );

  async function submitStripEvent(dateKey: string, e: React.FormEvent) {
    e.preventDefault();
    if (!stripDraft.trim()) return;
    const ok = await addDatedStripEvent(dateKey, stripDraft);
    if (ok) {
      setStripDraft("");
      setAddingDateKey(null);
    }
  }

  async function submitMasterTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!taskDraft.trim()) return;
    const form = e.currentTarget;
    const ok = await addMasterTask(taskDraft, selectedCollectionId);
    if (ok) {
      setTaskDraft("");
      (form.querySelector("input") as HTMLInputElement | null)?.blur();
    }
  }

  return (
    <main className="paper-dots min-h-[calc(100vh-57px)] px-5 py-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div
          className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border px-5 py-3.5"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: "var(--paper-rule)",
          }}
        >
          <div>
            <h1
              className="font-serif text-2xl font-semibold tracking-tight"
              style={{ color: "var(--ink-primary)" }}
            >
              {formatMonthTitle(monthKey)} · Monthly Log
            </h1>
            <p className="text-xs" style={{ color: "var(--ink-secondary)" }}>
              Click any date in the 1–31 strip or a heatmap square below to open
              that day&apos;s Daily Log.
            </p>
          </div>
          <span
            className="font-mono text-xs"
            style={{
              color:
                saveState === "unsaved"
                  ? "var(--ink-accent)"
                  : "var(--ink-muted)",
            }}
          >
            {loading
              ? "Loading month…"
              : saveState === "unsaved"
                ? "Unsaved · press Enter"
                : saveState === "saving"
                  ? "Saving notes…"
                  : saveState === "saved"
                    ? "Saved"
                    : "Enter to save · Shift+Enter newline"}
          </span>
        </div>

        {/* Top Two-Column Paper Spread */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_1fr]">
          {/* Left Column: Vertical 1-31 Date Strip */}
          <section
            className="rounded-lg border p-5"
            style={{
              backgroundColor: "var(--paper-elevated)",
              borderColor: "var(--paper-rule)",
            }}
          >
            <div
              className="mb-3 flex items-center justify-between border-b pb-2"
              style={{ borderColor: "var(--paper-rule)" }}
            >
              <h2
                className="font-serif text-lg font-semibold"
                style={{ color: "var(--ink-primary)" }}
              >
                Calendar Strip
              </h2>
              <span
                className="font-mono text-[11px]"
                style={{ color: "var(--ink-muted)" }}
              >
                1–{monthDays.length}
              </span>
            </div>

            <ul className="divide-y" style={{ borderColor: "var(--paper-rule)" }}>
              {monthDays.map((day) => {
                const dayEvents = stripEventsByDate.get(day.dateKey) ?? [];
                const isToday = day.dateKey === todayKey;
                const isAddingHere = addingDateKey === day.dateKey;

                return (
                  <li
                    key={day.dateKey}
                    className="group py-1.5 text-sm"
                    style={{
                      borderColor: "var(--paper-rule)",
                      backgroundColor: isToday
                        ? "var(--paper-surface)"
                        : "transparent",
                    }}
                  >
                    <div className="flex items-start gap-2.5 px-1">
                      <button
                        type="button"
                        onClick={() => onOpenDate(day.dateKey)}
                        title={`Open ${day.dateKey} in Daily Log`}
                        className="flex w-16 shrink-0 items-baseline gap-1.5 text-left font-mono hover:underline"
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
                        <span className="text-[11px]">{day.weekdayShort}</span>
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        {dayEvents.map((ev) => {
                          const timeBadge = formatTimeRange(
                            ev.start_time,
                            ev.end_time
                          );
                          const done = ev.status === "done";
                          return (
                            <div
                              key={ev.id}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleEntryStatus(ev)}
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-semibold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-surface)]"
                                  style={{
                                    color: done
                                      ? "var(--ink-secondary)"
                                      : "var(--ink-accent)",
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
                                  className={`truncate ${
                                    done ? "paper-strike" : ""
                                  }`}
                                  style={{
                                    color: done
                                      ? "var(--ink-secondary)"
                                      : "var(--ink-primary)",
                                  }}
                                >
                                  {ev.content}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeEntry(ev.id)}
                                aria-label="Remove dated event"
                                className="opacity-0 transition-opacity group-hover:opacity-100"
                                style={{ color: "var(--ink-red-deep)" }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          );
                        })}

                        {isAddingHere && (
                          <form
                            onSubmit={(e) => submitStripEvent(day.dateKey, e)}
                            className="flex items-center gap-1.5 pt-0.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={stripDraft}
                              onChange={(e) => setStripDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  setAddingDateKey(null);
                                  setStripDraft("");
                                }
                              }}
                              placeholder="Event or milestone (e.g. @15:00 Exam)…"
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
                          setAddingDateKey(
                            isAddingHere ? null : day.dateKey
                          );
                          setStripDraft("");
                        }}
                        title={`Add dated item on ${day.dateKey}`}
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100"
                        style={{ color: "var(--ink-accent)" }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Right Column: Monthly Planning & Master Task List */}
          <div className="space-y-5">
            <section
              className="space-y-4 rounded-lg border p-5"
              style={{
                backgroundColor: "var(--paper-elevated)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="monthly-focus"
                    className="font-serif text-base font-medium"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    Monthly Focus &amp; Deadlines
                  </label>
                  {dirtyFields.monthly_focus && (
                    <span
                      className="font-mono text-xs"
                      style={{ color: "var(--ink-accent)" }}
                    >
                      Unsaved · press Enter
                    </span>
                  )}
                </div>
                <AutoGrowTextarea
                  id="monthly-focus"
                  rows={2}
                  value={drafts.monthly_focus}
                  onChange={(e) =>
                    handleFieldChange("monthly_focus", e.target.value)
                  }
                  onEnterSave={() => saveField("monthly_focus")}
                  placeholder="Top priorities, exams, or career deadlines… (Enter to save)"
                  className="w-full rounded border px-3 py-2 text-[15px] leading-relaxed focus:ring-1 focus:outline-none"
                  style={{
                    backgroundColor: "var(--paper-bg)",
                    borderColor: dirtyFields.monthly_focus
                      ? "var(--ink-accent)"
                      : "var(--paper-rule-strong)",
                    color: "var(--ink-primary)",
                    ["--tw-ring-color" as string]: "var(--ink-accent)",
                  }}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="problems-solutions"
                    className="font-serif text-base font-medium"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    Problems → Solution
                  </label>
                  {dirtyFields.problems_solutions && (
                    <span
                      className="font-mono text-xs"
                      style={{ color: "var(--ink-accent)" }}
                    >
                      Unsaved · press Enter
                    </span>
                  )}
                </div>
                <AutoGrowTextarea
                  id="problems-solutions"
                  rows={2}
                  value={drafts.problems_solutions}
                  onChange={(e) =>
                    handleFieldChange("problems_solutions", e.target.value)
                  }
                  onEnterSave={() => saveField("problems_solutions")}
                  placeholder="Friction noticed -> Concrete fix… (Enter to save)"
                  className="w-full rounded border px-3 py-2 text-[15px] leading-relaxed focus:ring-1 focus:outline-none"
                  style={{
                    backgroundColor: "var(--paper-bg)",
                    borderColor: dirtyFields.problems_solutions
                      ? "var(--ink-accent)"
                      : "var(--paper-rule-strong)",
                    color: "var(--ink-primary)",
                    ["--tw-ring-color" as string]: "var(--ink-accent)",
                  }}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="recurring-reminders"
                    className="font-serif text-base font-medium"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    Recurring Reminders
                  </label>
                  {dirtyFields.recurring_reminders && (
                    <span
                      className="font-mono text-xs"
                      style={{ color: "var(--ink-accent)" }}
                    >
                      Unsaved · press Enter
                    </span>
                  )}
                </div>
                <AutoGrowTextarea
                  id="recurring-reminders"
                  rows={2}
                  value={drafts.recurring_reminders}
                  onChange={(e) =>
                    handleFieldChange("recurring_reminders", e.target.value)
                  }
                  onEnterSave={() => saveField("recurring_reminders")}
                  placeholder="Cold emails, referrals, bill checks… (Enter to save)"
                  className="w-full rounded border px-3 py-2 text-[15px] leading-relaxed focus:ring-1 focus:outline-none"
                  style={{
                    backgroundColor: "var(--paper-bg)",
                    borderColor: dirtyFields.recurring_reminders
                      ? "var(--ink-accent)"
                      : "var(--paper-rule-strong)",
                    color: "var(--ink-primary)",
                    ["--tw-ring-color" as string]: "var(--ink-accent)",
                  }}
                />
              </div>
            </section>

            <section
              className="rounded-lg border p-5"
              style={{
                backgroundColor: "var(--paper-elevated)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <div
                className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2"
                style={{ borderColor: "var(--paper-rule)" }}
              >
                <h2
                  className="font-serif text-lg font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Monthly Master Task List
                </h2>

                {futureItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      void pullFromFutureLog();
                    }}
                    className="flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: "var(--btn-secondary-bg)",
                      borderColor: "var(--btn-secondary-border)",
                      color: "var(--btn-secondary-fg)",
                    }}
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                    Pull {futureItems.length} from Future Log
                  </button>
                )}
              </div>

              <form onSubmit={submitMasterTask} className="mb-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={taskDraft}
                  onChange={(e) => setTaskDraft(e.target.value)}
                  placeholder="Add monthly task (optional #Collection)…"
                  className="min-w-0 flex-1 rounded border px-3 py-1.5 text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--paper-bg)",
                    borderColor: "var(--paper-rule-strong)",
                    color: "var(--ink-primary)",
                  }}
                />

                {activeCollections.length > 0 && (
                  <select
                    aria-label="Collection tag"
                    value={selectedCollectionId ?? ""}
                    onChange={(e) =>
                      setSelectedCollectionId(e.target.value || null)
                    }
                    className="rounded border px-2 py-1.5 text-xs focus:outline-none"
                    style={{
                      backgroundColor: "var(--paper-surface)",
                      borderColor: "var(--paper-rule)",
                      color: "var(--ink-secondary)",
                    }}
                  >
                    <option value="">No tag</option>
                    {activeCollections.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="submit"
                  disabled={!taskDraft.trim()}
                  className="flex items-center gap-1 rounded border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
                  style={{
                    backgroundColor: "var(--btn-primary-bg)",
                    borderColor: "var(--btn-primary-border)",
                    color: "var(--btn-primary-fg)",
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </form>

              {masterTasks.length === 0 ? (
                <p
                  className="py-4 text-center text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  No monthly tasks yet.
                </p>
              ) : (
                <ul
                  className="border-t"
                  style={{ borderColor: "var(--paper-rule)" }}
                >
                  {masterTasks.map((task) => {
                    const done = task.status === "done";
                    const migrated = task.status === "migrated";
                    const col = task.collection_id
                      ? collectionsById.get(task.collection_id)
                      : undefined;
                    return (
                      <li
                        key={task.id}
                        className="paper-row group flex items-start gap-2.5 py-2 text-sm"
                      >
                        <button
                          type="button"
                          disabled={migrated}
                          onClick={() => toggleEntryStatus(task)}
                          className="-mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-semibold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-surface)] disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent"
                          style={{
                            color:
                              done || migrated
                                ? "var(--ink-muted)"
                                : "var(--ink-primary)",
                          }}
                        >
                          {migrated ? ">" : done ? "×" : "•"}
                        </button>
                        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
                          <span
                            className={`break-words ${
                              done ? "paper-strike" : ""
                            }`}
                            style={{
                              color:
                                done || migrated
                                  ? "var(--ink-muted)"
                                  : "var(--ink-primary)",
                            }}
                          >
                            {task.content}
                          </span>
                          {col && (
                            <span
                              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]"
                              style={{
                                borderColor: "var(--paper-rule)",
                                color: col.color,
                                backgroundColor: "var(--paper-surface)",
                              }}
                            >
                              #{col.name}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeEntry(task.id)}
                          aria-label="Delete monthly task"
                          className="opacity-0 transition-opacity group-hover:opacity-100"
                          style={{ color: "var(--ink-red-deep)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>

        {/* Bottom Section: Red/Green Day Quality Heatmap */}
        <DayQualityHeatmap
          anchorMonthKey={monthKey}
          range={heatmapRange}
          onRangeChange={setHeatmapRange}
          stats={heatmapStats}
          onSelectDate={onOpenDate}
        />
      </div>
    </main>
  );
}
