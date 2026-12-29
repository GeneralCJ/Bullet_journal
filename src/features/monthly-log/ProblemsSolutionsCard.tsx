import { useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import type { Entry } from "../../db/types";
import {
  isFixAlreadyTask,
  splitArrowInput,
  type ProblemSolutionRow,
} from "../../shared/problemsSolutionsUtils";

interface ProblemsSolutionsCardProps {
  rows: ProblemSolutionRow[];
  masterTasks: Entry[];
  dirty: boolean;
  onUpdateRow: (
    key: string,
    patch: Partial<Pick<ProblemSolutionRow, "problem" | "fix">>
  ) => void;
  onAddRow: (problem: string, fix: string) => Promise<boolean>;
  onRemoveRow: (key: string) => Promise<void>;
  onSaveRows: () => Promise<void>;
  onSendFixToTask: (fix: string) => Promise<"added" | "exists" | "empty">;
}

export function ProblemsSolutionsCard({
  rows,
  masterTasks,
  dirty,
  onUpdateRow,
  onAddRow,
  onRemoveRow,
  onSaveRows,
  onSendFixToTask,
}: ProblemsSolutionsCardProps) {
  const [newProblem, setNewProblem] = useState("");
  const [newFix, setNewFix] = useState("");
  const [sendingFix, setSendingFix] = useState<string | null>(null);
  const newFixRef = useRef<HTMLInputElement>(null);
  const rowFixRefs = useRef<Record<string, HTMLInputElement | null>>({});

  async function submitNewRow() {
    if (!newProblem.trim() && !newFix.trim()) return;
    const ok = await onAddRow(newProblem, newFix);
    if (ok) {
      setNewProblem("");
      setNewFix("");
    }
  }

  async function handleSend(fix: string) {
    setSendingFix(fix);
    try {
      await onSendFixToTask(fix);
    } catch (err) {
      console.error("Failed to send fix to task:", err);
    } finally {
      setSendingFix((prev) => (prev === fix ? null : prev));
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
          Problems → Solution
        </h2>
        {dirty && (
          <span
            className="font-mono text-xs"
            style={{ color: "var(--ink-accent)" }}
          >
            Unsaved · press Enter
          </span>
        )}
      </div>

      <div className="space-y-2">
        {rows.map((row) => {
          const alreadyAdded = isFixAlreadyTask(row.fix, masterTasks);
          return (
            <div
              key={row.key}
              className="group flex flex-wrap items-center gap-1.5"
            >
              <input
                type="text"
                aria-label="Problem"
                value={row.problem}
                onChange={(e) => {
                  const split = splitArrowInput(e.target.value);
                  if (split) {
                    onUpdateRow(row.key, {
                      problem: split.problem,
                      fix: row.fix ? `${split.fix} ${row.fix}`.trim() : split.fix,
                    });
                    rowFixRefs.current[row.key]?.focus();
                  } else {
                    onUpdateRow(row.key, { problem: e.target.value });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void onSaveRows();
                  }
                }}
                placeholder="Friction noticed…"
                className="min-w-[110px] flex-1 rounded border px-2 py-1 text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-primary)",
                }}
              />
              <span
                className="font-mono text-xs"
                style={{ color: "var(--ink-muted)" }}
              >
                →
              </span>
              <input
                ref={(el) => {
                  rowFixRefs.current[row.key] = el;
                }}
                type="text"
                aria-label="Solution"
                value={row.fix}
                onChange={(e) => onUpdateRow(row.key, { fix: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void onSaveRows();
                  }
                }}
                placeholder="Concrete fix…"
                className="min-w-[110px] flex-1 rounded border px-2 py-1 text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-primary)",
                }}
              />
              {row.fix.trim() &&
                (alreadyAdded ? (
                  <span
                    className="shrink-0 font-mono text-[10px]"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Added ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={sendingFix === row.fix}
                    onClick={() => {
                      void handleSend(row.fix);
                    }}
                    title="Send fix to Monthly Master Task List"
                    className="inline-flex shrink-0 items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-[10px] transition-opacity hover:opacity-85 disabled:opacity-40"
                    style={{
                      backgroundColor: "var(--paper-surface)",
                      borderColor: "var(--paper-rule-strong)",
                      color: "var(--ink-accent)",
                    }}
                  >
                    <ArrowRight className="h-2.5 w-2.5" />
                    Task
                  </button>
                ))}
              <button
                type="button"
                aria-label="Remove problem row"
                onClick={() => {
                  void onRemoveRow(row.key).catch((err) =>
                    console.error("Failed to remove problem row:", err)
                  );
                }}
                className="opacity-0 transition-opacity group-hover:opacity-100"
                style={{ color: "var(--ink-muted)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}

        {/* Blank composer row */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <input
            type="text"
            aria-label="New problem"
            value={newProblem}
            onChange={(e) => {
              const split = splitArrowInput(e.target.value);
              if (split) {
                setNewProblem(split.problem);
                setNewFix(split.fix);
                newFixRef.current?.focus();
              } else {
                setNewProblem(e.target.value);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void submitNewRow();
              }
            }}
            placeholder="New problem… (type -> to split)"
            className="min-w-[110px] flex-1 rounded border border-dashed px-2 py-1 text-xs focus:outline-none"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule-strong)",
              color: "var(--ink-primary)",
            }}
          />
          <span
            className="font-mono text-xs"
            style={{ color: "var(--ink-muted)" }}
          >
            →
          </span>
          <input
            ref={newFixRef}
            type="text"
            aria-label="New solution"
            value={newFix}
            onChange={(e) => setNewFix(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void submitNewRow();
              }
            }}
            placeholder="Fix… (Enter to add)"
            className="min-w-[110px] flex-1 rounded border border-dashed px-2 py-1 text-xs focus:outline-none"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule-strong)",
              color: "var(--ink-primary)",
            }}
          />
        </div>
      </div>
    </section>
  );
}
