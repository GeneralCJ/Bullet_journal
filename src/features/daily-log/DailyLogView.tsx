import { useEffect, useMemo, useState } from "react";
import type { Collection } from "../../db/types";
import {
  formatDayHeader,
  formatYearSubtitle,
  isTodayDateKey,
} from "../../shared/dateUtils";
import { TodayHabitsPane } from "../habits/TodayHabitsPane";
import { DueSoonStrip } from "../reminders/DueSoonStrip";
import { useDueSoon } from "../reminders/useDueSoon";
import { EndpaperEmblem } from "../../shared/EndpaperMotif";
import { DayQualityPill } from "./DayQualityPill";
import { EntryRow } from "./EntryRow";
import { RapidEntryInput } from "./RapidEntryInput";
import { UnfinishedTasksBanner } from "./UnfinishedTasksBanner";
import { useDailyLog } from "./useDailyLog";
import { WeeklySpreadView } from "./WeeklySpreadView";
import { WndReflectionBox } from "./WndReflectionBox";

interface DailyLogViewProps {
  selectedDate: string;
  dailyMode: "today" | "weekly";
  onChangeDailyMode: (mode: "today" | "weekly") => void;
  onSelectDate: (dateKey: string) => void;
  onOpenGraph?: (trackerId?: string) => void;
  collections: Collection[];
  collectionsById: Map<string, Collection>;
  showMotif?: boolean;
}

export function DailyLogView({
  selectedDate,
  dailyMode,
  onChangeDailyMode,
  onSelectDate,
  onOpenGraph,
  collections,
  collectionsById,
  showMotif = true,
}: DailyLogViewProps) {
  const {
    entries,
    unfinishedTasks,
    dayScore,
    wndDraft,
    wndSaveState,
    loading,
    error,
    addRapidEntry,
    toggleEntryStatus,
    toggleDropEntry,
    editEntry,
    removeEntry,
    carryForwardTask,
    carryAllYesterdayTasks,
    dropUnfinishedTask,
    setOverrideScore,
    handleWndChange,
    saveWndNote,
  } = useDailyLog(selectedDate, collections);

  const [visitedModes, setVisitedModes] = useState<{
    today: boolean;
    weekly: boolean;
  }>(() => ({
    today: dailyMode === "today",
    weekly: dailyMode === "weekly",
  }));

  useEffect(() => {
    setVisitedModes((prev) => {
      if (prev[dailyMode]) return prev;
      return { ...prev, [dailyMode]: true };
    });
  }, [dailyMode]);

  const timedEntries = useMemo(
    () => entries.filter((entry) => entry.start_time !== null),
    [entries]
  );
  const untimedEntries = useMemo(
    () => entries.filter((entry) => entry.start_time === null),
    [entries]
  );
  const activeCollections = useMemo(
    () => collections.filter((c) => c.archived === 0),
    [collections]
  );

  const dayHeading = formatDayHeader(selectedDate);
  const yearLabel = formatYearSubtitle(selectedDate);
  const isToday = isTodayDateKey(selectedDate);
  const dueSoon = useDueSoon(selectedDate, isToday);

  return (
    <main className="mx-auto max-w-7xl px-5 py-6">
      {/* Daily View Mode Switcher (Today Split | 8-Box Weekly Spread) */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-md border p-0.5"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: "var(--paper-rule)",
          }}
        >
          <button
            type="button"
            onClick={() => onChangeDailyMode("today")}
            className="rounded px-3 py-1 text-xs font-medium transition-colors"
            style={{
              backgroundColor:
                dailyMode === "today" ? "var(--btn-primary-bg)" : "transparent",
              color:
                dailyMode === "today"
                  ? "var(--btn-primary-fg)"
                  : "var(--ink-secondary)",
            }}
          >
            Today Split
          </button>
          <button
            type="button"
            onClick={() => onChangeDailyMode("weekly")}
            className="rounded px-3 py-1 text-xs font-medium transition-colors"
            style={{
              backgroundColor:
                dailyMode === "weekly"
                  ? "var(--btn-primary-bg)"
                  : "transparent",
              color:
                dailyMode === "weekly"
                  ? "var(--btn-primary-fg)"
                  : "var(--ink-secondary)",
            }}
          >
            8-Box Weekly Spread
          </button>
        </div>
      </div>

      {visitedModes.weekly && (
        <div className={dailyMode === "weekly" ? "" : "hidden"}>
          <WeeklySpreadView
            selectedDate={selectedDate}
            onSelectDateAndSwitchToToday={(dateKey) => {
              onSelectDate(dateKey);
              onChangeDailyMode("today");
            }}
          />
        </div>
      )}

      {visitedModes.today && (
        <div
          className={
            dailyMode === "today"
              ? "grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]"
              : "hidden"
          }
        >
          {/* Left Pane (60%): Daily Log, Carry-Forward, Timed Blocks & WND */}
          <section
            className="rounded-lg border p-6"
            style={{
              backgroundColor: "var(--paper-elevated)",
              borderColor: "var(--paper-rule)",
            }}
          >
            <div
              className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4"
              style={{ borderColor: "var(--paper-rule)" }}
            >
              <div>
                <div className="flex items-baseline gap-2.5">
                  <h1
                    className="font-serif text-2xl font-semibold tracking-tight"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {dayHeading}
                  </h1>
                  {isToday && (
                    <span
                      className="rounded border px-1.5 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--paper-surface)",
                        borderColor: "var(--paper-rule)",
                        color: "var(--ink-accent)",
                      }}
                    >
                      Today
                    </span>
                  )}
                </div>
                <p
                  className="mt-0.5 font-mono text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {selectedDate} · {yearLabel}
                </p>
              </div>

              <DayQualityPill
                dayScore={dayScore}
                onSelectOverride={setOverrideScore}
              />
            </div>

            <UnfinishedTasksBanner
              selectedDate={selectedDate}
              tasks={unfinishedTasks}
              collectionsById={collectionsById}
              onCarryForward={carryForwardTask}
              onDrop={dropUnfinishedTask}
              onCarryAllYesterday={carryAllYesterdayTasks}
            />

            <DueSoonStrip
              deadlines={dueSoon.deadlines}
              reminders={dueSoon.reminders}
              todayKey={selectedDate}
              variant="daily"
              onCompleteDeadline={dueSoon.completeDeadline}
              onToggleReminder={dueSoon.toggleReminder}
              onSkipReminder={dueSoon.skipReminder}
            />

            <RapidEntryInput
              collections={activeCollections}
              onAdd={addRapidEntry}
            />

            {error && (
              <div
                role="alert"
                className="mb-4 rounded border px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--ink-red-deep)",
                  color: "var(--ink-red-deep)",
                }}
              >
                {error}
              </div>
            )}

            {loading ? (
              <p
                className="py-6 text-sm"
                style={{ color: "var(--ink-muted)" }}
              >
                Loading notebook page…
              </p>
            ) : entries.length === 0 ? (
              <div
                className="border-y py-8 text-center"
                style={{ borderColor: "var(--paper-rule)" }}
              >
                {showMotif && <EndpaperEmblem className="mb-3" />}
                <p
                  className="text-sm"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  Blank page for {dayHeading}.
                </p>
                <p
                  className="mt-1 text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Type a time-blocked task like{" "}
                  <span className="font-mono">2pm-4pm Read book</span> above and
                  press Enter.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {timedEntries.length > 0 && (
                  <div>
                    <h2
                      className="mb-1 text-[11px] font-semibold tracking-wider uppercase"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Schedule
                    </h2>
                    <ul
                      className="border-t"
                      style={{ borderColor: "var(--paper-rule)" }}
                    >
                      {timedEntries.map((entry) => (
                        <EntryRow
                          key={entry.id}
                          entry={entry}
                          collection={
                            entry.collection_id
                              ? collectionsById.get(entry.collection_id)
                              : undefined
                          }
                          onToggleStatus={toggleEntryStatus}
                          onToggleDrop={toggleDropEntry}
                          onEdit={editEntry}
                          onDelete={removeEntry}
                        />
                      ))}
                    </ul>
                  </div>
                )}

                {untimedEntries.length > 0 && (
                  <div>
                    {timedEntries.length > 0 && (
                      <h2
                        className="mb-1 text-[11px] font-semibold tracking-wider uppercase"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        Rapid Log
                      </h2>
                    )}
                    <ul
                      className="border-t"
                      style={{ borderColor: "var(--paper-rule)" }}
                    >
                      {untimedEntries.map((entry) => (
                        <EntryRow
                          key={entry.id}
                          entry={entry}
                          collection={
                            entry.collection_id
                              ? collectionsById.get(entry.collection_id)
                              : undefined
                          }
                          onToggleStatus={toggleEntryStatus}
                          onToggleDrop={toggleDropEntry}
                          onEdit={editEntry}
                          onDelete={removeEntry}
                        />
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <WndReflectionBox
              value={wndDraft}
              saveState={wndSaveState}
              onChange={handleWndChange}
              onEnterSave={saveWndNote}
            />
          </section>

          {/* Right Pane (40%): 6-Type Habits, Metrics & Supplements */}
          <TodayHabitsPane
            selectedDate={selectedDate}
            onOpenGraph={onOpenGraph}
            showMotif={showMotif}
          />
        </div>
      )}
    </main>
  );
}
