import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
import type { Entry } from "../../db/types";
import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";
import {
  formatMonthKey,
  getFutureMiniCalendarRows,
  MONTH_NAMES,
  WEEKDAY_SU_SA,
} from "../../shared/calendarUtils";
import { getTodayDateKey } from "../../shared/dateUtils";

interface MonthMiniCardProps {
  year: number;
  monthIndex0: number;
  isCurrentMonth?: boolean;
  entries: Entry[];
  themeValue: string;
  themeState?: "idle" | "unsaved" | "saving" | "saved";
  onOpenMonth: (monthKey: string) => void;
  onOpenDate: (dateKey: string) => void;
  onAddMilestone: (monthKey: string, raw: string) => Promise<boolean>;
  onToggleMilestone: (entry: Entry) => Promise<void>;
  onDeleteMilestone: (id: string) => Promise<void>;
  onThemeChange: (monthKey: string, val: string) => void;
  onThemeSave: (monthKey: string) => Promise<void> | void;
}

export function MonthMiniCard({
  year,
  monthIndex0,
  isCurrentMonth = false,
  entries,
  themeValue,
  themeState = "idle",
  onOpenMonth,
  onOpenDate,
  onAddMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  onThemeChange,
  onThemeSave,
}: MonthMiniCardProps) {
  const [draft, setDraft] = useState("");
  const milestoneInputRef = useRef<HTMLInputElement>(null);
  const monthKey = formatMonthKey(year, monthIndex0);
  const monthName = MONTH_NAMES[monthIndex0];
  const todayKey = getTodayDateKey();

  const weekRows = useMemo(
    () => getFutureMiniCalendarRows(year, monthIndex0),
    [year, monthIndex0]
  );

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const ok = await onAddMilestone(monthKey, draft);
    if (ok) {
      setDraft("");
      milestoneInputRef.current?.blur();
    }
  }

  return (
    <article
      className="flex h-full flex-col rounded-lg border p-4"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: isCurrentMonth
          ? "var(--ink-accent)"
          : "var(--paper-rule)",
      }}
    >
      {/* Month Header -> Jumps to Monthly Log */}
      <div
        className="mb-3 flex items-baseline justify-between border-b pb-2"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        <button
          type="button"
          onClick={() => onOpenMonth(monthKey)}
          className="group flex items-center gap-1.5 text-left"
        >
          <h2
            className="font-serif text-lg font-semibold group-hover:underline"
            style={{ color: "var(--ink-primary)" }}
          >
            {monthName}
          </h2>
          <ArrowUpRight
            className="h-3.5 w-3.5 opacity-50 transition-opacity group-hover:opacity-100"
            style={{ color: "var(--ink-accent)" }}
          />
        </button>

        <span
          className="font-mono text-[11px]"
          style={{ color: "var(--ink-muted)" }}
        >
          {monthKey}
        </span>
      </div>

      {/* Su-Sa Mini Calendar with Week Numbers */}
      <div
        className="mb-3 rounded border p-2"
        style={{
          backgroundColor: "var(--paper-surface)",
          borderColor: "var(--paper-rule)",
        }}
      >
        <div className="mb-1 grid grid-cols-[22px_repeat(7,1fr)] gap-0.5 text-center font-mono text-[10px]">
          <span style={{ color: "var(--ink-muted)" }}>W</span>
          {WEEKDAY_SU_SA.map((d) => (
            <span key={d} style={{ color: "var(--ink-secondary)" }}>
              {d}
            </span>
          ))}
        </div>

        <div className="space-y-0.5">
          {weekRows.map((row, idx) => (
            <div
              key={`${monthKey}-w-${idx}`}
              className="grid grid-cols-[22px_repeat(7,1fr)] items-center gap-0.5 text-center font-mono text-[11px]"
            >
              <span
                className="text-[10px]"
                style={{ color: "var(--ink-muted)" }}
              >
                {row.weekNumber}
              </span>
              {row.cells.map((cell, cIdx) =>
                cell.day !== null && cell.dateKey ? (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => onOpenDate(cell.dateKey!)}
                    title={`Open ${cell.dateKey} in Daily Log`}
                    className="rounded py-0.5 transition-colors hover:opacity-80"
                    style={{
                      backgroundColor:
                        cell.dateKey === todayKey
                          ? "var(--btn-primary-bg)"
                          : "transparent",
                      color:
                        cell.dateKey === todayKey
                          ? "var(--btn-primary-fg)"
                          : "var(--ink-primary)",
                      boxShadow:
                        cell.dateKey === todayKey
                          ? "inset 0 0 0 1px var(--btn-primary-border)"
                          : undefined,
                      fontWeight: cell.dateKey === todayKey ? 600 : 400,
                    }}
                  >
                    {cell.day}
                  </button>
                ) : (
                  <span key={`empty-${idx}-${cIdx}`} />
                )
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Milestones & Events List */}
      <div className="mb-3 flex-1">
        <ul className="space-y-1">
          {entries.map((entry) => {
            const done = entry.status === "done";
            return (
              <li
                key={entry.id}
                className="paper-row group flex items-start gap-2 py-1 text-sm"
              >
                <button
                  type="button"
                  onClick={() => onToggleMilestone(entry)}
                  className="-mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-semibold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-surface)]"
                  style={{
                    color: done ? "var(--ink-secondary)" : "var(--ink-accent)",
                  }}
                >
                  {done ? "×" : entry.entry_type === "note" ? "–" : "○"}
                </button>
                <span
                  className={`min-w-0 flex-1 leading-snug break-words ${
                    done ? "paper-strike" : ""
                  }`}
                  style={{
                    color: done ? "var(--ink-secondary)" : "var(--ink-primary)",
                  }}
                >
                  {entry.content}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteMilestone(entry.id)}
                  aria-label="Delete milestone"
                  className="opacity-0 transition-opacity group-hover:opacity-100"
                  style={{ color: "var(--ink-red-deep)" }}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleAdd} className="mt-2 flex items-center gap-1.5">
          <input
            ref={milestoneInputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add milestone or exam… (Enter)"
            className="min-w-0 flex-1 border-b bg-transparent py-1.5 text-sm focus:outline-none"
            style={{
              borderColor: "var(--paper-rule)",
              color: "var(--ink-primary)",
            }}
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label={`Add milestone to ${monthName}`}
            className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-35"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* Monthly Theme / Mindset Note */}
      <div>
        <AutoGrowTextarea
          rows={1}
          value={themeValue}
          onChange={(e) => onThemeChange(monthKey, e.target.value)}
          onEnterSave={() => onThemeSave(monthKey)}
          placeholder="Monthly theme / mindset… (Enter to save)"
          aria-label={`${monthName} theme note`}
          className="w-full rounded border px-2.5 py-1.5 text-sm focus:outline-none"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor:
              themeState === "unsaved"
                ? "var(--ink-accent)"
                : "var(--paper-rule-strong)",
            color: "var(--ink-primary)",
          }}
        />
        {themeState !== "idle" && (
          <p
            className="mt-0.5 text-right font-mono text-[11px]"
            style={{
              color:
                themeState === "unsaved"
                  ? "var(--ink-accent)"
                  : "var(--ink-muted)",
            }}
          >
            {themeState === "unsaved"
              ? "Unsaved · press Enter"
              : themeState === "saving"
                ? "Saving…"
                : "Saved"}
          </p>
        )}
      </div>
    </article>
  );
}
