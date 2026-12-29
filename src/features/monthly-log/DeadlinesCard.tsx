import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { Entry } from "../../db/types";
import { MONTH_SHORT_NAMES, parseMonthKey } from "../../shared/calendarUtils";
import { formatDuePill, type DeadlineItem } from "../../shared/deadlineUtils";

interface DeadlinesCardProps {
  monthKey: string;
  todayKey: string;
  deadlines: DeadlineItem[];
  onAddDeadline: (title: string, dateKey: string) => Promise<boolean>;
  onToggleEntry: (entry: Entry) => Promise<void>;
}

function defaultDateForMonth(monthKey: string, todayKey: string): string {
  return todayKey.startsWith(monthKey) ? todayKey : `${monthKey}-01`;
}

function shortDate(dateKey: string): string {
  const { monthIndex0 } = parseMonthKey(dateKey.slice(0, 7));
  const month = MONTH_SHORT_NAMES[monthIndex0] ?? dateKey.slice(5, 7);
  return `${month} ${Number(dateKey.slice(8, 10))}`;
}

export function DeadlinesCard({
  monthKey,
  todayKey,
  deadlines,
  onAddDeadline,
  onToggleEntry,
}: DeadlinesCardProps) {
  const [title, setTitle] = useState("");
  const [dateKey, setDateKey] = useState(() =>
    defaultDateForMonth(monthKey, todayKey)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDateKey(defaultDateForMonth(monthKey, todayKey));
  }, [monthKey, todayKey]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return;
    try {
      const ok = await onAddDeadline(title, dateKey);
      if (ok) {
        setTitle("");
      } else {
        setError("Enter a valid date and deadline title.");
      }
    } catch (err) {
      console.error("Failed to add deadline:", err);
      setError("Could not save deadline.");
    }
  }

  return (
    <section
      className="rounded-lg border p-5"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div
        className="mb-3 flex items-baseline justify-between gap-2 border-b pb-2"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        <h2
          className="font-serif text-lg font-semibold"
          style={{ color: "var(--ink-primary)" }}
        >
          Deadlines
        </h2>
        <span
          className="font-mono text-[10px]"
          style={{ color: "var(--ink-muted)" }}
        >
          Dated events &amp; countdowns
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mb-3 flex flex-wrap gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add deadline (e.g. Submit form)…"
          className="min-w-[140px] flex-1 rounded border px-2.5 py-1.5 text-sm focus:outline-none"
          style={{
            backgroundColor: "var(--paper-bg)",
            borderColor: "var(--paper-rule-strong)",
            color: "var(--ink-primary)",
          }}
        />
        <input
          type="date"
          aria-label="Deadline date"
          value={dateKey}
          onChange={(e) => setDateKey(e.target.value)}
          className="rounded border px-2 py-1.5 font-mono text-xs focus:outline-none"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: "var(--paper-rule)",
            color: "var(--ink-secondary)",
          }}
        />
        <button
          type="submit"
          disabled={!title.trim()}
          className="flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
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

      {error && (
        <p className="mb-2 text-xs" style={{ color: "var(--ink-red-deep)" }}>
          {error}
        </p>
      )}

      {deadlines.length === 0 ? (
        <p
          className="py-2 text-center text-xs"
          style={{ color: "var(--ink-muted)" }}
        >
          No dated deadlines this month.
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--paper-rule)" }}>
          {deadlines.map((item) => {
            const pill = formatDuePill(item.dateKey, todayKey);
            const pillStyle =
              pill.tone === "overdue"
                ? {
                    backgroundColor: "var(--ink-red-deep)",
                    color: "var(--ink-on-semantic)",
                    borderColor: "var(--ink-red-deep)",
                  }
                : pill.tone === "today"
                  ? {
                      backgroundColor: "var(--paper-surface)",
                      color: "var(--ink-accent)",
                      borderColor: "var(--ink-accent)",
                    }
                  : pill.tone === "soon"
                    ? {
                        backgroundColor: "var(--paper-surface)",
                        color: "var(--ink-secondary)",
                        borderColor: "var(--paper-rule-strong)",
                      }
                    : {
                        backgroundColor: "transparent",
                        color: "var(--ink-muted)",
                        borderColor: "var(--paper-rule)",
                      };

            return (
              <li
                key={item.key}
                className="flex items-center justify-between gap-2 py-1.5 text-sm"
                style={{ borderColor: "var(--paper-rule)" }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {item.source === "tracker" ? (
                    <span
                      title="Tracker countdown (edit in Habits)"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center font-mono text-xs"
                      style={{ color: "var(--ink-accent-secondary)" }}
                    >
                      ◷
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (item.entry) {
                          void onToggleEntry(item.entry).catch((err) =>
                            console.error("Failed to toggle deadline:", err)
                          );
                        }
                      }}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-base font-semibold hover:bg-[var(--paper-surface)]"
                      style={{
                        color: item.done
                          ? "var(--ink-muted)"
                          : "var(--ink-accent)",
                      }}
                    >
                      {item.done ? "×" : "○"}
                    </button>
                  )}
                  <span
                    className="w-12 shrink-0 font-mono text-[11px]"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {shortDate(item.dateKey)}
                  </span>
                  <span
                    className={`truncate ${item.done ? "paper-strike" : ""}`}
                    style={{
                      color: item.done
                        ? "var(--ink-muted)"
                        : "var(--ink-primary)",
                    }}
                  >
                    {item.title}
                  </span>
                </div>

                {!item.done && (
                  <span
                    className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px]"
                    style={pillStyle}
                  >
                    {pill.label}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
