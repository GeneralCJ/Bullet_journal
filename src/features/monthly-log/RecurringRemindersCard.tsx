import { useEffect, useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { RecurringReminder, ReminderRuleType } from "../../db/types";
import { addMonthsToMonthKey } from "../../shared/calendarUtils";
import { formatDuePill } from "../../shared/deadlineUtils";
import {
  describeReminderRule,
  expandReminderDueDates,
  normalizeReminderInput,
  type ReminderInput,
  type ReminderOccurrence,
} from "../../shared/recurringUtils";

const DOW_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

interface RecurringRemindersCardProps {
  monthKey: string;
  todayKey: string;
  rules: RecurringReminder[];
  occurrencesByRule: Map<string, ReminderOccurrence[]>;
  legacyReminderText: string;
  onCreateRule: (input: ReminderInput) => Promise<void>;
  onUpdateRule: (id: string, input: Partial<ReminderInput>) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onToggleOccurrence: (occ: ReminderOccurrence) => Promise<void>;
  onSkipOccurrence: (occ: ReminderOccurrence) => Promise<void>;
  onConvertLegacy: (legacyText: string) => Promise<void>;
}

export function RecurringRemindersCard({
  monthKey,
  todayKey,
  rules,
  occurrencesByRule,
  legacyReminderText,
  onCreateRule,
  onUpdateRule,
  onDeleteRule,
  onToggleOccurrence,
  onSkipOccurrence,
  onConvertLegacy,
}: RecurringRemindersCardProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [ruleType, setRuleType] = useState<ReminderRuleType>("monthly_day");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [dayOfWeek, setDayOfWeek] = useState("1");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedLegacy, setCopiedLegacy] = useState(false);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    };
  }, []);

  function openNewForm() {
    setEditingId(null);
    setTitle("");
    setRuleType("monthly_day");
    setDayOfMonth("1");
    setDayOfWeek("1");
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(rule: RecurringReminder) {
    setEditingId(rule.id);
    setTitle(rule.title);
    setRuleType(rule.rule_type);
    setDayOfMonth(String(rule.day_of_month ?? 1));
    setDayOfWeek(String(rule.day_of_week ?? 1));
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const input: ReminderInput = {
      title,
      ruleType,
      dayOfMonth: ruleType === "monthly_day" ? Number(dayOfMonth) : null,
      dayOfWeek: ruleType === "weekly_dow" ? Number(dayOfWeek) : null,
    };
    try {
      normalizeReminderInput(input);
      if (editingId) {
        await onUpdateRule(editingId, input);
      } else {
        await onCreateRule(input);
      }
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save rule.");
    }
  }

  function handleDeleteClick(id: string) {
    if (confirmDeleteId === id) {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      setConfirmDeleteId(null);
      void onDeleteRule(id).catch((err) =>
        console.error("Failed to delete reminder:", err)
      );
      return;
    }
    setConfirmDeleteId(id);
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = setTimeout(() => {
      setConfirmDeleteId((prev) => (prev === id ? null : prev));
    }, 3000);
  }

  const nextMonthKey = addMonthsToMonthKey(monthKey, 1);

  return (
    <section
      className="rounded-lg border p-5"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div
        className="mb-3 flex items-center justify-between gap-2 border-b pb-2"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        <h2
          className="font-serif text-lg font-semibold"
          style={{ color: "var(--ink-primary)" }}
        >
          Recurring Reminders
        </h2>
        <button
          type="button"
          onClick={() => (formOpen ? setFormOpen(false) : openNewForm())}
          className="flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-90"
          style={{
            backgroundColor: "var(--btn-secondary-bg)",
            borderColor: "var(--btn-secondary-border)",
            color: "var(--btn-secondary-fg)",
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{formOpen ? "Close" : "Add Rule"}</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmitForm}
          className="mb-3 space-y-2 rounded border p-3"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: "var(--paper-rule)",
          }}
        >
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reminder title (e.g. Pay rent, Backup export)…"
            className="w-full rounded border px-2.5 py-1.5 text-sm focus:outline-none"
            style={{
              backgroundColor: "var(--paper-bg)",
              borderColor: "var(--paper-rule-strong)",
              color: "var(--ink-primary)",
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Reminder cadence"
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value as ReminderRuleType)}
              className="rounded border px-2 py-1 text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            >
              <option value="monthly_day">On day N of month</option>
              <option value="monthly_last_day">Last day of month</option>
              <option value="monthly_anytime">Anytime this month</option>
              <option value="weekly_dow">Every weekday</option>
            </select>

            {ruleType === "monthly_day" && (
              <input
                type="number"
                min={1}
                max={31}
                aria-label="Day of month"
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(e.target.value)}
                className="w-16 rounded border px-2 py-1 font-mono text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              />
            )}

            {ruleType === "weekly_dow" && (
              <select
                aria-label="Day of week"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
                className="rounded border px-2 py-1 text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                {DOW_LABELS.map((label, idx) => (
                  <option key={label} value={String(idx)}>
                    {label}
                  </option>
                ))}
              </select>
            )}

            <button
              type="submit"
              className="ml-auto rounded border px-3 py-1 text-xs font-medium"
              style={{
                backgroundColor: "var(--btn-primary-bg)",
                borderColor: "var(--btn-primary-border)",
                color: "var(--btn-primary-fg)",
              }}
            >
              {editingId ? "Save" : "Create"}
            </button>
          </div>

          {formError && (
            <p className="text-xs" style={{ color: "var(--ink-red-deep)" }}>
              {formError}
            </p>
          )}
        </form>
      )}

      {rules.length === 0 ? (
        <p
          className="py-2 text-center text-xs"
          style={{ color: "var(--ink-muted)" }}
        >
          No recurring rules yet. Add one to auto-appear every month.
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--paper-rule)" }}>
          {rules.map((rule) => {
            const occs = occurrencesByRule.get(rule.id) ?? [];
            const isWeekly = rule.rule_type === "weekly_dow";
            const singleOcc = !isWeekly ? occs[0] ?? null : null;
            const nextStart =
              occs.length === 0
                ? expandReminderDueDates(rule, nextMonthKey)[0] ?? null
                : null;

            return (
              <li
                key={rule.id}
                className="group space-y-1.5 py-2 text-sm"
                style={{ borderColor: "var(--paper-rule)" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {singleOcc ? (
                      <button
                        type="button"
                        aria-label={`Toggle ${rule.title}`}
                        onClick={() => {
                          void onToggleOccurrence(singleOcc).catch((err) =>
                            console.error("Failed to toggle reminder:", err)
                          );
                        }}
                        className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-sm font-semibold hover:bg-[var(--paper-surface)]"
                        style={{
                          color:
                            singleOcc.state === "done" ||
                            singleOcc.state === "skipped"
                              ? "var(--ink-muted)"
                              : "var(--ink-accent)",
                        }}
                      >
                        {singleOcc.state === "skipped"
                          ? "—"
                          : singleOcc.state === "done"
                            ? "×"
                            : "○"}
                      </button>
                    ) : (
                      <span
                        className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center font-mono text-xs"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        ↻
                      </span>
                    )}

                    <div className="min-w-0">
                      <p
                        className={`truncate ${
                          singleOcc?.state === "done" ? "paper-strike" : ""
                        }`}
                        style={{
                          color:
                            singleOcc?.state === "done" ||
                            singleOcc?.state === "skipped"
                              ? "var(--ink-muted)"
                              : "var(--ink-primary)",
                        }}
                      >
                        {rule.title}
                      </p>
                      <p
                        className="font-mono text-[10px]"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {describeReminderRule(rule)}
                        {nextStart ? ` · Starts ${nextStart}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {singleOcc &&
                      singleOcc.state !== "done" &&
                      singleOcc.state !== "skipped" &&
                      !singleOcc.isAnytime && (
                        <span
                          className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                          style={
                            singleOcc.state === "overdue"
                              ? {
                                  backgroundColor: "var(--ink-red-deep)",
                                  borderColor: "var(--ink-red-deep)",
                                  color: "var(--ink-on-semantic)",
                                }
                              : {
                                  backgroundColor: "transparent",
                                  borderColor: "var(--paper-rule)",
                                  color: "var(--ink-muted)",
                                }
                          }
                        >
                          {formatDuePill(singleOcc.dueDate, todayKey).label}
                        </span>
                      )}

                    {singleOcc &&
                      (singleOcc.state === "done" ||
                      singleOcc.state === "skipped" ? (
                        <button
                          type="button"
                          onClick={() => {
                            void onToggleOccurrence(singleOcc).catch((err) =>
                              console.error("Failed to undo reminder:", err)
                            );
                          }}
                          className="font-mono text-[10px] opacity-0 transition-opacity group-hover:opacity-100 hover:underline"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          undo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            void onSkipOccurrence(singleOcc).catch((err) =>
                              console.error("Failed to skip reminder:", err)
                            );
                          }}
                          className="font-mono text-[10px] opacity-0 transition-opacity group-hover:opacity-100 hover:underline"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          skip
                        </button>
                      ))}

                    <button
                      type="button"
                      aria-label={`Edit ${rule.title}`}
                      onClick={() => openEditForm(rule)}
                      className="opacity-0 transition-opacity group-hover:opacity-100 hover:opacity-80"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete ${rule.title}`}
                      onClick={() => handleDeleteClick(rule.id)}
                      className="rounded px-1 text-[10px] font-medium opacity-0 transition-opacity group-hover:opacity-100"
                      style={{
                        color: "var(--ink-red-deep)",
                        border:
                          confirmDeleteId === rule.id
                            ? "1px solid var(--ink-red-deep)"
                            : "1px solid transparent",
                      }}
                    >
                      {confirmDeleteId === rule.id ? (
                        "Delete?"
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isWeekly && occs.length > 0 && (
                  <div className="flex flex-wrap gap-1 pl-7">
                    {occs.map((occ) => {
                      const done = occ.state === "done";
                      const skipped = occ.state === "skipped";
                      const overdue = occ.state === "overdue";
                      return (
                        <button
                          key={occ.periodKey}
                          type="button"
                          title={`${occ.dueDate} (${occ.state})`}
                          onClick={() => {
                            void onToggleOccurrence(occ).catch((err) =>
                              console.error("Failed to toggle weekly reminder:", err)
                            );
                          }}
                          className="rounded border px-2 py-0.5 font-mono text-[11px] transition-colors"
                          style={{
                            backgroundColor: done
                              ? "var(--ink-green-deep)"
                              : overdue
                                ? "var(--ink-red-soft)"
                                : "var(--paper-surface)",
                            borderColor: done
                              ? "var(--ink-green-deep)"
                              : overdue
                                ? "var(--ink-red-deep)"
                                : "var(--paper-rule)",
                            color: done
                              ? "var(--ink-on-semantic)"
                              : skipped
                                ? "var(--ink-muted)"
                                : "var(--ink-primary)",
                            textDecoration: skipped ? "line-through" : "none",
                          }}
                        >
                          {Number(occ.dueDate.slice(8, 10))}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {legacyReminderText.trim() && (
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-dashed px-2.5 py-1.5 text-[11px]"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: "var(--paper-rule-strong)",
            color: "var(--ink-muted)",
          }}
        >
          <span className="min-w-0 truncate italic">
            Legacy note: {legacyReminderText.trim().slice(0, 72)}
            {legacyReminderText.trim().length > 72 ? "…" : ""}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void onConvertLegacy(legacyReminderText).catch((err) =>
                  console.error("Failed to convert legacy reminders:", err)
                );
              }}
              className="rounded border px-2 py-0.5 font-mono text-[10px] hover:opacity-85"
              style={{
                borderColor: "var(--ink-accent)",
                color: "var(--ink-accent)",
              }}
            >
              Convert
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(legacyReminderText)
                  .then(() => {
                    setCopiedLegacy(true);
                    setTimeout(() => setCopiedLegacy(false), 1500);
                  })
                  .catch(() => {});
              }}
              className="rounded border px-2 py-0.5 font-mono text-[10px] hover:opacity-85"
              style={{
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-secondary)",
              }}
            >
              {copiedLegacy ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
