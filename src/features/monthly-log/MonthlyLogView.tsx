import { useMemo, useState } from "react";
import { ArrowDownToLine, Plus, Trash2 } from "lucide-react";
import type { Collection } from "../../db/types";
import {
  formatMonthTitle,
  getDaysInMonthList,
} from "../../shared/calendarUtils";
import { getTodayDateKey } from "../../shared/dateUtils";
import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";
import { CalendarStripRow } from "./CalendarStripRow";
import { DeadlinesCard } from "./DeadlinesCard";
import { ProblemsSolutionsCard } from "./ProblemsSolutionsCard";
import { RecurringRemindersCard } from "./RecurringRemindersCard";
import { useMonthlyLog } from "./useMonthlyLog";
import { useMonthlyReminders } from "./useMonthlyReminders";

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
    dayStatsByDate,
    deadlines,
    countdownsByDate,
    masterTasks,
    futureItems,
    drafts,
    legacyReminderText,
    problemRows,
    dirtyFields,
    saveState,
    loading,
    addDatedStripEvent,
    addDeadline,
    addMasterTask,
    pullFromFutureLog,
    toggleEntryStatus,
    removeEntry,
    handleFieldChange,
    saveField,
    updateProblemRow,
    addProblemRow,
    removeProblemRow,
    saveProblemRows,
    sendFixToTask,
  } = useMonthlyLog(monthKey, collections);

  const {
    rules,
    occurrencesByRule,
    occurrencesByDate,
    createRule,
    updateRule,
    deleteRule,
    toggleOccurrence,
    skipOccurrence,
    convertLegacy,
  } = useMonthlyReminders(monthKey);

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
              Click any date in the 1–31 strip to open that day&apos;s Daily Log
              · the full heatmap lives in the Day Quality tab.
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

        {/* Two-Column Paper Spread */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_1fr]">
          {/* Left Column: Alive 1–31 Calendar Strip */}
          <section
            className="h-fit rounded-lg border p-5"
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
              {monthDays.map((day) => (
                <CalendarStripRow
                  key={day.dateKey}
                  day={day}
                  isToday={day.dateKey === todayKey}
                  isPastOrToday={day.dateKey <= todayKey}
                  stat={dayStatsByDate.get(day.dateKey)}
                  events={stripEventsByDate.get(day.dateKey) ?? []}
                  countdowns={countdownsByDate.get(day.dateKey) ?? []}
                  reminderOccs={occurrencesByDate.get(day.dateKey) ?? []}
                  isAddingHere={addingDateKey === day.dateKey}
                  stripDraft={stripDraft}
                  onOpenDate={onOpenDate}
                  onToggleEntry={(ev) => {
                    void toggleEntryStatus(ev).catch((err) =>
                      console.error("Failed to toggle strip event:", err)
                    );
                  }}
                  onRemoveEntry={(id) => {
                    void removeEntry(id).catch((err) =>
                      console.error("Failed to remove strip event:", err)
                    );
                  }}
                  onToggleReminder={(occ) => {
                    void toggleOccurrence(occ).catch((err) =>
                      console.error("Failed to toggle strip reminder:", err)
                    );
                  }}
                  onStartAdding={setAddingDateKey}
                  onDraftChange={setStripDraft}
                  onSubmitDraft={(dk, e) => {
                    void submitStripEvent(dk, e);
                  }}
                />
              ))}
            </ul>
          </section>

          {/* Right Column: Focus, Deadlines, Recurring Reminders, Problems → Solution, Master Tasks */}
          <div className="space-y-5">
            {/* 1. Monthly Focus (undated north-star themes) */}
            <section
              className="rounded-lg border p-5"
              style={{
                backgroundColor: "var(--paper-elevated)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <label
                  htmlFor="monthly-focus"
                  className="font-serif text-lg font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Monthly Focus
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
                placeholder="North-star themes for this month… (Enter to save)"
                className="w-full rounded border px-3 py-2 text-[15px] leading-relaxed focus:ring-1 focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: dirtyFields.monthly_focus
                    ? "var(--ink-accent)"
                    : "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              />
            </section>

            {/* 2. Deadlines */}
            <DeadlinesCard
              monthKey={monthKey}
              todayKey={todayKey}
              deadlines={deadlines}
              onAddDeadline={addDeadline}
              onToggleEntry={toggleEntryStatus}
            />

            {/* 3. Recurring Reminders */}
            <RecurringRemindersCard
              monthKey={monthKey}
              todayKey={todayKey}
              rules={rules}
              occurrencesByRule={occurrencesByRule}
              legacyReminderText={legacyReminderText}
              onCreateRule={createRule}
              onUpdateRule={updateRule}
              onDeleteRule={deleteRule}
              onToggleOccurrence={toggleOccurrence}
              onSkipOccurrence={skipOccurrence}
              onConvertLegacy={convertLegacy}
            />

            {/* 4. Problems → Solution */}
            <ProblemsSolutionsCard
              rows={problemRows}
              masterTasks={masterTasks}
              dirty={dirtyFields.problems_solutions}
              onUpdateRow={updateProblemRow}
              onAddRow={addProblemRow}
              onRemoveRow={removeProblemRow}
              onSaveRows={saveProblemRows}
              onSendFixToTask={sendFixToTask}
            />

            {/* 5. Monthly Master Task List */}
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
                      void pullFromFutureLog().catch((err) =>
                        console.error("Failed to pull from Future Log:", err)
                      );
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
                          onClick={() => {
                            void toggleEntryStatus(task).catch((err) =>
                              console.error("Failed to toggle monthly task:", err)
                            );
                          }}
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
                          onClick={() => {
                            void removeEntry(task.id).catch((err) =>
                              console.error("Failed to delete monthly task:", err)
                            );
                          }}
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
      </div>
    </main>
  );
}
