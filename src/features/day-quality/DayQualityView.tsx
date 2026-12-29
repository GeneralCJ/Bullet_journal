import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayQualityHeatmap } from "../../shared/DayQualityHeatmap";
import {
  addMonthsToMonthKey,
  formatMonthTitle,
} from "../../shared/calendarUtils";
import { getTodayDateKey } from "../../shared/dateUtils";
import { useDayQuality } from "./useDayQuality";

interface DayQualityViewProps {
  anchorMonthKey: string;
  onAnchorMonthChange?: (monthKey: string) => void;
  onSelectDate: (dateKey: string) => void;
}

export function DayQualityView({
  anchorMonthKey,
  onAnchorMonthChange,
  onSelectDate,
}: DayQualityViewProps) {
  const { range, setRange, stats, pomodoroRollups, loading } =
    useDayQuality(anchorMonthKey);
  const currentMonthKey = getTodayDateKey().slice(0, 7);
  const isCurrentMonth = anchorMonthKey === currentMonthKey;

  return (
    <main className="paper-dots min-h-[calc(100vh-57px)] px-5 py-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border px-5 py-3.5"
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
              Day Quality
            </h1>
            <p className="text-xs" style={{ color: "var(--ink-secondary)" }}>
              Daily completion &amp; manual score overview ending{" "}
              {formatMonthTitle(anchorMonthKey)} · click any day to open it in
              Daily Log.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loading && (
              <span
                className="font-mono text-xs"
                style={{ color: "var(--ink-muted)" }}
              >
                Loading…
              </span>
            )}
            {onAnchorMonthChange && (
              <>
                <div
                  className="flex items-center rounded-md border"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--paper-rule)",
                  }}
                >
                  <button
                    type="button"
                    aria-label="Previous year"
                    onClick={() =>
                      onAnchorMonthChange(
                        addMonthsToMonthKey(anchorMonthKey, -12)
                      )
                    }
                    className="flex h-8 w-7 items-center justify-center rounded-l-md hover:opacity-80"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span
                    className="border-x px-2.5 py-1 font-mono text-xs font-medium"
                    style={{
                      borderColor: "var(--paper-rule)",
                      color: "var(--ink-primary)",
                    }}
                  >
                    {anchorMonthKey.slice(0, 4)}
                  </span>
                  <button
                    type="button"
                    aria-label="Next year"
                    onClick={() =>
                      onAnchorMonthChange(
                        addMonthsToMonthKey(anchorMonthKey, 12)
                      )
                    }
                    className="flex h-8 w-7 items-center justify-center rounded-r-md hover:opacity-80"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  disabled={isCurrentMonth}
                  onClick={() => onAnchorMonthChange(currentMonthKey)}
                  className="h-8 rounded-md border px-2.5 text-xs font-medium transition-opacity disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--paper-rule)",
                    color: isCurrentMonth
                      ? "var(--ink-muted)"
                      : "var(--ink-accent)",
                  }}
                >
                  This Month
                </button>
              </>
            )}
          </div>
        </div>

        <DayQualityHeatmap
          anchorMonthKey={anchorMonthKey}
          range={range}
          onRangeChange={setRange}
          stats={stats}
          pomodoroRollups={pomodoroRollups}
          onSelectDate={onSelectDate}
        />
      </div>
    </main>
  );
}
