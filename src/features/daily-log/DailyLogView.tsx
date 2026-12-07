import { useMemo } from "react";
import type { Collection } from "../../db/types";
import {
  formatDayHeader,
  formatYearSubtitle,
  isTodayDateKey,
} from "../../shared/dateUtils";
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
  collections: Collection[];
  collectionsById: Map<string, Collection>;
}

export function DailyLogView({
  selectedDate,
  dailyMode,
  onChangeDailyMode,
  onSelectDate,
  collections,
  collectionsById,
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
    flushWndSave,
  } = useDailyLog(selectedDate, collections);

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
                dailyMode === "today" ? "var(--paper-elevated)" : "transparent",
              color:
                dailyMode === "today"
                  ? "var(--ink-primary)"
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
                  ? "var(--paper-elevated)"
                  : "transparent",
              color:
                dailyMode === "weekly"
                  ? "var(--ink-primary)"
                  : "var(--ink-secondary)",
            }}
          >
            8-Box Weekly Spread
          </button>
        </div>
      </div>

      {dailyMode === "weekly" ? (
        <WeeklySpreadView
          selectedDate={selectedDate}
          onSelectDateAndSwitchToToday={(dateKey) => {
            onSelectDate(dateKey);
            onChangeDailyMode("today");
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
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
              onBlur={() => {
                void flushWndSave();
              }}
            />
          </section>

          {/* Right Pane (40%): Clean M3 Habits & Trackers Placeholder Shell */}
          <aside
            className="h-fit rounded-lg border p-6"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
            }}
          >
            <div
              className="mb-4 flex items-center justify-between border-b pb-3"
              style={{ borderColor: "var(--paper-rule)" }}
            >
              <h2
                className="font-serif text-xl font-semibold"
                style={{ color: "var(--ink-primary)" }}
              >
                Today&apos;s Habits &amp; Trackers
              </h2>
              <span
                className="rounded border px-1.5 py-0.5 font-mono text-[11px]"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-muted)",
                }}
              >
                M3 Ready
              </span>
            </div>

            <p
              className="text-sm leading-relaxed"
              style={{ color: "var(--ink-secondary)" }}
            >
              Your 6-type habit, metric, and timestamped supplement engine will
              dock here in Milestone 3.
            </p>

            <ul className="mt-4 space-y-2">
              {[
                "Boolean habits (Workout, Running)",
                "Count targets (e.g. 2x daily)",
                "Numeric metrics (Weight + 7d avg)",
                "Time & duration logs (Wake-up, Study)",
                "Timestamped stacks (Supplements, Skincare)",
              ].map((item) => (
                <li
                  key={item}
                  className="paper-row flex items-center gap-2 py-2 text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  <span className="font-mono">○</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
    </main>
  );
}
