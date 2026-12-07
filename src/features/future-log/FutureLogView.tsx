import { useEffect, useRef } from "react";
import { formatMonthKey, getMonthKeyFromDate } from "../../shared/calendarUtils";
import { getTodayDateKey } from "../../shared/dateUtils";
import { MonthMiniCard } from "./MonthMiniCard";
import { useFutureLog } from "./useFutureLog";

interface FutureLogViewProps {
  year: number;
  isActive?: boolean;
  onOpenMonth: (monthKey: string) => void;
  onOpenDate: (dateKey: string) => void;
}

export function FutureLogView({
  year,
  isActive = true,
  onOpenMonth,
  onOpenDate,
}: FutureLogViewProps) {
  const {
    entriesByMonth,
    themeDrafts,
    themeStates,
    loading,
    addMilestone,
    toggleMilestone,
    removeMilestone,
    handleThemeChange,
    saveMonthTheme,
  } = useFutureLog(year);

  const currentMonthKey = getMonthKeyFromDate(getTodayDateKey());
  const currentMonthCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isActive && !loading && currentMonthKey.startsWith(`${year}-`)) {
      currentMonthCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [isActive, loading, year, currentMonthKey]);

  return (
    <main className="paper-dots min-h-[calc(100vh-57px)] px-5 py-6">
      <div className="mx-auto max-w-7xl">
        <div
          className="mb-5 flex flex-wrap items-baseline justify-between gap-2 rounded-lg border px-5 py-3.5"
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
              Future Log · {year}
            </h1>
            <p className="text-xs" style={{ color: "var(--ink-secondary)" }}>
              Click any month name to open its Monthly Log, or click a calendar
              day to jump straight to that Daily Log.
            </p>
          </div>
          {loading && (
            <span
              className="font-mono text-xs"
              style={{ color: "var(--ink-muted)" }}
            >
              Loading year…
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 12 }, (_, monthIndex0) => {
            const monthKey = formatMonthKey(year, monthIndex0);
            const isCurrentMonth = monthKey === currentMonthKey;
            return (
              <div
                key={monthKey}
                ref={isCurrentMonth ? currentMonthCardRef : undefined}
              >
                <MonthMiniCard
                  year={year}
                  monthIndex0={monthIndex0}
                  isCurrentMonth={isCurrentMonth}
                  entries={entriesByMonth.get(monthKey) ?? []}
                  themeValue={themeDrafts[monthKey] ?? ""}
                  themeState={themeStates[monthKey] ?? "idle"}
                  onOpenMonth={onOpenMonth}
                  onOpenDate={onOpenDate}
                  onAddMilestone={addMilestone}
                  onToggleMilestone={toggleMilestone}
                  onDeleteMilestone={removeMilestone}
                  onThemeChange={handleThemeChange}
                  onThemeSave={(mk) => saveMonthTheme(mk)}
                />
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
