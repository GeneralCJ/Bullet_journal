import { ArrowRight, Minus } from "lucide-react";
import type { Collection, Entry } from "../../db/types";
import { addDaysToDateKey, parseLocalDateKey } from "../../shared/dateUtils";

interface UnfinishedTasksBannerProps {
  selectedDate: string;
  tasks: Entry[];
  collectionsById: Map<string, Collection>;
  onCarryForward: (entryId: string) => Promise<void>;
  onDrop: (entryId: string) => Promise<void>;
  onCarryAllYesterday: () => Promise<void>;
}

function formatAgeLabel(task: Entry, selectedDate: string): string {
  if (task.scope === "monthly") return `Monthly (${task.log_date})`;
  const target = parseLocalDateKey(selectedDate);
  const src = parseLocalDateKey(task.log_date);
  const diffDays = Math.round(
    (target.getTime() - src.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays === 1) return "Yesterday";
  return `${diffDays}d ago`;
}

export function UnfinishedTasksBanner({
  selectedDate,
  tasks,
  collectionsById,
  onCarryForward,
  onDrop,
  onCarryAllYesterday,
}: UnfinishedTasksBannerProps) {
  if (tasks.length === 0) return null;

  const yesterdayKey = addDaysToDateKey(selectedDate, -1);
  const yesterdayCount = tasks.filter(
    (t) => t.scope === "daily" && t.log_date === yesterdayKey
  ).length;

  return (
    <section
      className="mb-5 rounded-lg border p-3.5"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule-strong)",
      }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="font-serif text-sm font-semibold"
            style={{ color: "var(--ink-primary)" }}
          >
            Unfinished Tasks
          </span>
          <span
            className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
            style={{
              backgroundColor: "var(--paper-elevated)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            {tasks.length} open
          </span>
        </div>

        {yesterdayCount > 0 && (
          <button
            type="button"
            onClick={() => {
              void onCarryAllYesterday();
            }}
            className="flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--btn-primary-bg)",
              borderColor: "var(--btn-primary-border)",
              color: "var(--btn-primary-fg)",
            }}
          >
            <span>Carry All Yesterday&apos;s ({yesterdayCount})</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>

      <ul className="max-h-48 divide-y overflow-y-auto" style={{ borderColor: "var(--paper-rule)" }}>
        {tasks.map((task) => {
          const col = task.collection_id
            ? collectionsById.get(task.collection_id)
            : undefined;
          const staleWarning = task.migrated_count >= 3;

          return (
            <li
              key={task.id}
              className="flex items-center justify-between gap-2 py-1.5 text-xs"
              style={{ borderColor: "var(--paper-rule)" }}
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <span className="font-mono" style={{ color: "var(--ink-muted)" }}>
                  •
                </span>
                <span
                  className="truncate"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {task.content}
                </span>
                <span
                  className="font-mono text-[10px]"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {formatAgeLabel(task, selectedDate)}
                </span>
                {task.migrated_count > 0 && (
                  <span
                    className="rounded border px-1 font-mono text-[10px]"
                    style={{
                      borderColor: staleWarning
                        ? "var(--ink-red-deep)"
                        : "var(--paper-rule)",
                      color: staleWarning
                        ? "var(--ink-red-deep)"
                        : "var(--ink-secondary)",
                      backgroundColor: "var(--paper-elevated)",
                    }}
                  >
                    &gt;×{task.migrated_count}
                  </span>
                )}
                {col && (
                  <span
                    className="rounded border px-1 text-[10px]"
                    style={{
                      borderColor: "var(--paper-rule)",
                      color: col.color,
                      backgroundColor: "var(--paper-elevated)",
                    }}
                  >
                    #{col.name}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void onCarryForward(task.id);
                  }}
                  title="Carry Forward to this day (>)"
                  className="flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-[11px] hover:opacity-90"
                  style={{
                    backgroundColor: "var(--btn-secondary-bg)",
                    borderColor: "var(--btn-secondary-border)",
                    color: "var(--btn-secondary-fg)",
                  }}
                >
                  <span>&gt;</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void onDrop(task.id);
                  }}
                  title="Drop task (—)"
                  className="flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] hover:opacity-90"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--paper-rule)",
                    color: "var(--ink-muted)",
                  }}
                >
                  <Minus className="h-3 w-3" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
