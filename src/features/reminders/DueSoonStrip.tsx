import type { Entry } from "../../db/types";
import { formatDuePill, type DeadlineItem } from "../../shared/deadlineUtils";
import type { ReminderOccurrence } from "../../shared/recurringUtils";

interface DueSoonStripProps {
  deadlines: DeadlineItem[];
  reminders: ReminderOccurrence[];
  todayKey: string;
  variant: "daily" | "widget";
  onCompleteDeadline: (entry: Entry) => Promise<void>;
  onToggleReminder: (occ: ReminderOccurrence) => Promise<void>;
  onSkipReminder: (occ: ReminderOccurrence) => Promise<void>;
}

function DuePill({
  label,
  tone,
  compact,
}: {
  label: string;
  tone: "overdue" | "today" | "soon" | "later" | "anytime";
  compact: boolean;
}) {
  const size = compact ? "text-[10px] px-1.5 py-0.5" : "text-[10px] px-2 py-0.5";
  const style =
    tone === "overdue"
      ? {
          backgroundColor: "var(--ink-red-deep)",
          color: "var(--ink-on-semantic)",
          borderColor: "var(--ink-red-deep)",
        }
      : tone === "today"
        ? {
            backgroundColor: "var(--paper-elevated)",
            color: "var(--ink-accent)",
            borderColor: "var(--ink-accent)",
          }
        : tone === "soon"
          ? {
              backgroundColor: "var(--paper-elevated)",
              color: "var(--ink-secondary)",
              borderColor: "var(--paper-rule-strong)",
            }
          : {
              backgroundColor: "transparent",
              color: "var(--ink-muted)",
              borderColor: "var(--paper-rule)",
            };

  return (
    <span
      className={`shrink-0 rounded border font-mono leading-none ${size}`}
      style={style}
    >
      {label}
    </span>
  );
}

export function DueSoonStrip({
  deadlines,
  reminders,
  todayKey,
  variant,
  onCompleteDeadline,
  onToggleReminder,
  onSkipReminder,
}: DueSoonStripProps) {
  if (deadlines.length === 0 && reminders.length === 0) return null;
  const compact = variant === "widget";

  return (
    <section
      className={`${compact ? "rounded border p-2.5" : "mb-4 rounded-md border px-3.5 py-2.5"}`}
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <h2
        className={
          compact
            ? "mb-1.5 text-[10px] font-semibold tracking-wider uppercase"
            : "mb-1.5 font-serif text-sm font-semibold"
        }
        style={{
          color: compact ? "var(--ink-secondary)" : "var(--ink-primary)",
        }}
      >
        Due &amp; Upcoming
      </h2>

      <ul className="space-y-1">
        {deadlines.map((item) => {
          const pill = formatDuePill(item.dateKey, todayKey);
          const isTracker = item.source === "tracker";
          return (
            <li
              key={item.key}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                {isTracker ? (
                  <span
                    title={`Countdown from ${item.title}`}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center font-mono text-xs"
                    style={{ color: "var(--ink-accent-secondary)" }}
                  >
                    ◷
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Mark ${item.title} done`}
                    onClick={() => {
                      if (item.entry) {
                        void onCompleteDeadline(item.entry).catch((err) =>
                          console.error("Failed to complete deadline:", err)
                        );
                      }
                    }}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-sm hover:opacity-75"
                    style={{ color: "var(--ink-accent)" }}
                  >
                    ○
                  </button>
                )}
                <span
                  className="truncate"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {item.title}
                </span>
              </div>
              <DuePill label={pill.label} tone={pill.tone} compact={compact} />
            </li>
          );
        })}

        {reminders.map((occ) => {
          const pill = occ.isAnytime
            ? { label: "by month end", tone: "anytime" as const }
            : formatDuePill(occ.dueDate, todayKey);
          return (
            <li
              key={`${occ.reminderId}:${occ.periodKey}`}
              className="group flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`Mark reminder ${occ.title} done`}
                  onClick={() => {
                    void onToggleReminder(occ).catch((err) =>
                      console.error("Failed to toggle reminder:", err)
                    );
                  }}
                  className="inline-flex h-5 shrink-0 items-center justify-center rounded px-0.5 font-mono text-[11px] hover:opacity-75"
                  style={{ color: "var(--ink-accent)" }}
                >
                  ↻○
                </button>
                <span
                  className="truncate"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {occ.title}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    void onSkipReminder(occ).catch((err) =>
                      console.error("Failed to skip reminder:", err)
                    );
                  }}
                  className="font-mono text-[10px] opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:underline"
                  style={{ color: "var(--ink-muted)" }}
                >
                  skip
                </button>
                <DuePill
                  label={pill.label}
                  tone={pill.tone}
                  compact={compact}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
