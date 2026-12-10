import { DayQualityHeatmap } from "../../shared/DayQualityHeatmap";
import { formatMonthTitle } from "../../shared/calendarUtils";
import { useDayQuality } from "./useDayQuality";

interface DayQualityViewProps {
  anchorMonthKey: string;
  onSelectDate: (dateKey: string) => void;
}

export function DayQualityView({
  anchorMonthKey,
  onSelectDate,
}: DayQualityViewProps) {
  const { range, setRange, stats, pomodoroRollups, loading } =
    useDayQuality(anchorMonthKey);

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

          {loading && (
            <span
              className="font-mono text-xs"
              style={{ color: "var(--ink-muted)" }}
            >
              Loading…
            </span>
          )}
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
