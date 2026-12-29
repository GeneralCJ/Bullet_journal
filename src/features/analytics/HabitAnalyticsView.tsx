import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react";
import type { AnalyticsRange } from "../../shared/analyticsUtils";
import {
  getAnalyticsDateBounds,
  normalizeRolloverMinutes,
} from "../../shared/analyticsUtils";
import {
  addDaysToDateKey,
  getTodayDateKey,
  shiftDateKeyByYears,
} from "../../shared/dateUtils";
import { EndpaperEmblem } from "../../shared/EndpaperMotif";
import { formatMinutes } from "../../shared/timeParser";
import { parseTrackerConfig } from "../../shared/trackerUtils";
import type { Tracker } from "../../db/types";
import { TrackerModal } from "../habits/TrackerModal";
import { BooleanCharts, WeekdayBreakdownChart } from "./BooleanCharts";
import { HabitHeatmapGrid } from "./HabitHeatmapGrid";
import {
  CountChart,
  DurationChart,
  NumberChart,
  TimeChart,
} from "./MetricCharts";
import { StackCharts } from "./StackCharts";
import { useHabitAnalytics } from "./useHabitAnalytics";

interface HabitAnalyticsViewProps {
  initialTrackerId: string | null;
  anchorDate: string;
  onAnchorDateChange?: (dateKey: string) => void;
  showMotif?: boolean;
}

export function HabitAnalyticsView({
  initialTrackerId,
  anchorDate,
  onAnchorDateChange,
  showMotif = true,
}: HabitAnalyticsViewProps) {
  const {
    trackers,
    archivedTrackers,
    selectedTracker,
    selectedTrackerId,
    setSelectedTrackerId,
    range,
    setRange,
    kpi,
    dailySeries,
    weeklyBandSeries,
    durationSeries,
    dailyCells,
    countSeries,
    booleanTrend,
    weekdayBreakdown,
    stackData,
    loading,
    error,
    saveTracker,
    setTrackerArchived,
    deleteTracker,
  } = useHabitAnalytics(initialTrackerId, anchorDate);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTracker, setEditingTracker] = useState<Tracker | null>(null);

  const [hoveredMatrixCell, setHoveredMatrixCell] = useState<{
    dateKey: string;
    itemKey: string;
    timestamps: string;
    note: string;
  } | null>(null);

  const config = useMemo(
    () =>
      selectedTracker ? parseTrackerConfig(selectedTracker.config_json) : {},
    [selectedTracker]
  );

  const stackMatrixDates = useMemo(() => {
    const bounds = getAnalyticsDateBounds("1M", anchorDate);
    const list: string[] = [];
    for (let i = 0; i < bounds.totalDays; i++) {
      list.push(addDaysToDateKey(bounds.startDate, i));
    }
    return list;
  }, [anchorDate]);

  const stackSummaryMap = useMemo(
    () => new Map(stackData.dailySummaries.map((d) => [d.logDate, d])),
    [stackData.dailySummaries]
  );

  const targetDisplayValue = useMemo(() => {
    if (!selectedTracker || selectedTracker.target_value === null) return null;
    if (selectedTracker.metric_type === "time") {
      return normalizeRolloverMinutes(
        selectedTracker.target_value,
        config.isEveningRollover
      );
    }
    return selectedTracker.target_value;
  }, [selectedTracker, config.isEveningRollover]);

  const isAvoid = config.habitPolarity === "avoid";

  const kpiCards = kpi
    ? [
        {
          label: isAvoid ? "Clean Rate" : "Adherence",
          value:
            kpi.adherencePercent === null ? "—" : `${kpi.adherencePercent}%`,
          sub: kpi.adherenceDetail,
        },
        {
          label: isAvoid ? "Clean Streak" : "Current Streak",
          value: `${kpi.currentStreak}d`,
          sub: "",
        },
        {
          label: isAvoid ? "Best Clean Streak" : "Best Streak",
          value: `${kpi.bestStreak}d`,
          sub: "",
        },
        { label: kpi.periodStatLabel, value: kpi.periodStatValue, sub: "" },
        ...(kpi.trendLabel && kpi.trendValue
          ? [{ label: kpi.trendLabel, value: kpi.trendValue, sub: "" }]
          : []),
      ]
    : [];

  const metricProps = selectedTracker
    ? {
        tracker: selectedTracker,
        config,
        range,
        target: targetDisplayValue,
      }
    : null;

  return (
    <main className="paper-dots min-h-[calc(100vh-57px)] px-5 py-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Top Controls: Tracker Picker + 1M | 6M | 1Y */}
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
              Habits &amp; Trends
            </h1>
            <p className="text-xs" style={{ color: "var(--ink-secondary)" }}>
              Track build habits, quit addictions, and 1M / 6M / 1Y streaks.
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p
                className="font-mono text-[11px]"
                style={{ color: "var(--ink-muted)" }}
              >
                As of {anchorDate}
                {anchorDate !== getTodayDateKey() ? " (Past date)" : ""}
              </p>
              {onAnchorDateChange && (
                <div
                  className="inline-flex items-center rounded border"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--paper-rule)",
                  }}
                >
                  <button
                    type="button"
                    aria-label="Previous year"
                    onClick={() =>
                      onAnchorDateChange(shiftDateKeyByYears(anchorDate, -1))
                    }
                    className="flex h-5 w-5 items-center justify-center rounded-l hover:opacity-80"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    <ChevronLeft className="h-3 w-3" />
                  </button>
                  <span
                    className="border-x px-1.5 font-mono text-[10px] font-medium"
                    style={{
                      borderColor: "var(--paper-rule)",
                      color: "var(--ink-primary)",
                    }}
                  >
                    {anchorDate.slice(0, 4)}
                  </span>
                  <button
                    type="button"
                    aria-label="Next year"
                    onClick={() =>
                      onAnchorDateChange(shiftDateKeyByYears(anchorDate, 1))
                    }
                    className="flex h-5 w-5 items-center justify-center rounded-r hover:opacity-80"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {trackers.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Select habit tracker for analytics"
                  value={selectedTrackerId}
                  onChange={(e) => setSelectedTrackerId(e.target.value)}
                  className="rounded-md border px-3 py-1.5 text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--paper-rule-strong)",
                    color: "var(--ink-primary)",
                  }}
                >
                  {trackers.map((t) => {
                    const tCfg = parseTrackerConfig(t.config_json);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.name} (
                        {tCfg.habitPolarity === "avoid"
                          ? "avoid"
                          : t.metric_type}
                        )
                      </option>
                    );
                  })}
                </select>
                {selectedTracker && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTracker(selectedTracker);
                      setModalOpen(true);
                    }}
                    title="Edit selected habit"
                    aria-label="Edit selected habit"
                    className="flex h-8 w-8 items-center justify-center rounded-md border transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: "var(--btn-secondary-bg)",
                      borderColor: "var(--btn-secondary-border)",
                      color: "var(--btn-secondary-fg)",
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingTracker(null);
                setModalOpen(true);
              }}
              className="flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-primary-bg)",
                borderColor: "var(--btn-primary-border)",
                color: "var(--btn-primary-fg)",
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Habit</span>
            </button>

            <div
              className="flex rounded-md border p-0.5"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
              }}
            >
              {(["1M", "6M", "1Y"] as AnalyticsRange[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setRange(option)}
                  className="rounded px-3 py-1 font-mono text-xs font-medium transition-colors"
                  style={{
                    backgroundColor:
                      range === option
                        ? "var(--btn-primary-bg)"
                        : "transparent",
                    color:
                      range === option
                        ? "var(--btn-primary-fg)"
                        : "var(--ink-muted)",
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border px-4 py-2 text-xs"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--ink-red-deep)",
              color: "var(--ink-red-deep)",
            }}
          >
            {error}
          </p>
        )}

        {/* KPI Summary Strip */}
        {selectedTracker && kpi && (
          <div
            className={`grid grid-cols-2 gap-3 ${
              kpiCards.length > 4 ? "sm:grid-cols-5" : "sm:grid-cols-4"
            }`}
          >
            {kpiCards.map((card) => (
              <div
                key={card.label}
                className="rounded-lg border px-4 py-3"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule)",
                }}
              >
                <p
                  className="text-[11px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {card.label}
                </p>
                <p
                  className="mt-1 font-mono text-xl font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {card.value}
                </p>
                {card.sub && (
                  <p
                    className="mt-0.5 font-mono text-[11px]"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {card.sub}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Dedicated Chart Surface */}
        {!selectedTracker || !metricProps ? (
          <section
            className="rounded-lg border p-8 text-center"
            style={{
              backgroundColor: "var(--paper-elevated)",
              borderColor: "var(--paper-rule)",
            }}
          >
            {showMotif && <EndpaperEmblem className="mb-3" />}
            <p className="text-sm" style={{ color: "var(--ink-secondary)" }}>
              No habits or trackers created yet.
            </p>
            <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
              Click <strong>New Habit</strong> above to track daily habits,
              supplements, or addictions to quit (Alcohol-Free, No Smoking,
              etc.).
            </p>
          </section>
        ) : (
          <section
            className="rounded-lg border p-5"
            style={{
              backgroundColor: "var(--paper-elevated)",
              borderColor: "var(--paper-rule)",
            }}
          >
            <div
              className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b pb-2.5"
              style={{ borderColor: "var(--paper-rule)" }}
            >
              <div className="flex items-center gap-2">
                <h2
                  className="font-serif text-lg font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {selectedTracker.name} · {range} View
                </h2>
                {isAvoid && (
                  <span
                    className="rounded border px-2 py-0.5 font-mono text-[10px] font-medium uppercase"
                    style={{
                      backgroundColor: "var(--paper-surface)",
                      borderColor: "var(--ink-red-deep)",
                      color: "var(--ink-red-deep)",
                    }}
                  >
                    Avoid
                  </span>
                )}
              </div>
              {loading && (
                <span
                  className="font-mono text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Aggregating SQLite…
                </span>
              )}
            </div>

            {/* 1. BOOLEAN */}
            {selectedTracker.metric_type === "boolean" && (
              <div className="space-y-6">
                <HabitHeatmapGrid
                  tracker={selectedTracker}
                  range={range}
                  anchorDate={anchorDate}
                  dailyCells={dailyCells}
                />
                <BooleanCharts
                  isAvoid={isAvoid}
                  range={range}
                  points={booleanTrend.points}
                  avoidStreak={booleanTrend.avoidStreak}
                  weekday={weekdayBreakdown}
                />
              </div>
            )}

            {/* 2. COUNT */}
            {selectedTracker.metric_type === "count" && (
              <div className="space-y-6">
                <CountChart {...metricProps} series={countSeries} />
                {range !== "1M" && (
                  <HabitHeatmapGrid
                    tracker={selectedTracker}
                    range={range}
                    anchorDate={anchorDate}
                    dailyCells={dailyCells}
                  />
                )}
                <WeekdayBreakdownChart
                  points={weekdayBreakdown}
                  mode="value"
                  formatValue={(v) =>
                    `${v}${selectedTracker.unit ? ` ${selectedTracker.unit}` : ""}`
                  }
                />
              </div>
            )}

            {/* 3. NUMBER */}
            {selectedTracker.metric_type === "number" && (
              <NumberChart
                {...metricProps}
                daily={dailySeries}
                weekly={weeklyBandSeries}
              />
            )}

            {/* 4. TIME */}
            {selectedTracker.metric_type === "time" && (
              <TimeChart
                {...metricProps}
                daily={dailySeries}
                weekly={weeklyBandSeries}
              />
            )}

            {/* 5. DURATION */}
            {selectedTracker.metric_type === "duration" && (
              <div className="space-y-6">
                <DurationChart {...metricProps} series={durationSeries} />
                <WeekdayBreakdownChart
                  points={weekdayBreakdown}
                  mode="value"
                  formatValue={(v) => `${Math.round(v)}m`}
                />
              </div>
            )}

            {/* 6. STACK */}
            {selectedTracker.metric_type === "stack" && (
              <div className="space-y-6">
                {range === "1M" && (
                  <div className="space-y-3">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr>
                            <th
                              className="border px-2.5 py-1.5 text-left font-serif"
                              style={{
                                backgroundColor: "var(--paper-surface)",
                                borderColor: "var(--paper-rule-strong)",
                                color: "var(--ink-primary)",
                              }}
                            >
                              Item
                            </th>
                            {stackMatrixDates.map((dk) => (
                              <th
                                key={dk}
                                className="border px-1 py-1 font-mono text-[10px]"
                                style={{
                                  backgroundColor: "var(--paper-surface)",
                                  borderColor: "var(--paper-rule)",
                                  color: "var(--ink-muted)",
                                }}
                              >
                                {dk.slice(8)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(config.stackItems ?? []).map((item) => (
                            <tr key={item.key}>
                              <td
                                className="border px-2.5 py-1.5 font-medium whitespace-nowrap"
                                style={{
                                  backgroundColor: "var(--paper-surface)",
                                  borderColor: "var(--paper-rule)",
                                  color: "var(--ink-primary)",
                                }}
                              >
                                {item.key}
                                {item.label !== item.key
                                  ? ` (${item.label})`
                                  : ""}
                              </td>
                              {stackMatrixDates.map((dk) => {
                                const daySummary = stackSummaryMap.get(dk);
                                const matchingEvents =
                                  daySummary?.items.filter(
                                    (ev) => ev.itemKey === item.key
                                  ) ?? [];
                                const logged = matchingEvents.length > 0;
                                const timestamps = matchingEvents
                                  .map((ev) => formatMinutes(ev.loggedAt))
                                  .join(", ");

                                return (
                                  <td
                                    key={dk}
                                    onMouseEnter={() =>
                                      setHoveredMatrixCell({
                                        dateKey: dk,
                                        itemKey: item.key,
                                        timestamps:
                                          timestamps || "Not logged",
                                        note: daySummary?.note ?? "",
                                      })
                                    }
                                    onMouseLeave={() =>
                                      setHoveredMatrixCell(null)
                                    }
                                    className="border p-1 text-center font-mono text-[11px]"
                                    style={{
                                      borderColor: "var(--paper-rule)",
                                      backgroundColor: logged
                                        ? "var(--ink-green-deep)"
                                        : "transparent",
                                      color: logged
                                        ? "var(--ink-on-semantic)"
                                        : "var(--ink-muted)",
                                    }}
                                  >
                                    {logged ? "×" : ""}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div
                      className="flex min-h-8 flex-wrap items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs"
                      style={{
                        backgroundColor: "var(--paper-surface)",
                        borderColor: "var(--paper-rule)",
                        color: "var(--ink-secondary)",
                      }}
                    >
                      {hoveredMatrixCell ? (
                        <>
                          <span className="font-mono">
                            <strong>{hoveredMatrixCell.dateKey}</strong> ·{" "}
                            {hoveredMatrixCell.itemKey}:{" "}
                            {hoveredMatrixCell.timestamps}
                          </span>
                          {hoveredMatrixCell.note && (
                            <span
                              className="italic"
                              style={{ color: "var(--ink-muted)" }}
                            >
                              “{hoveredMatrixCell.note}”
                            </span>
                          )}
                        </>
                      ) : (
                        <span style={{ color: "var(--ink-muted)" }}>
                          Hover any matrix cell to inspect exact HH:MM logged
                          timestamps and observation notes.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <StackCharts
                  range={range}
                  anchorDate={anchorDate}
                  data={stackData}
                />

                {range !== "1M" && (
                  <HabitHeatmapGrid
                    tracker={selectedTracker}
                    range={range}
                    anchorDate={anchorDate}
                    dailyCells={[]}
                    stackSummaries={stackData.dailySummaries}
                  />
                )}
              </div>
            )}
          </section>
        )}
      </div>

      <TrackerModal
        open={modalOpen}
        editingTracker={editingTracker}
        archivedTrackers={archivedTrackers}
        onClose={() => setModalOpen(false)}
        onSave={saveTracker}
        onRestoreArchived={(id) => setTrackerArchived(id, false)}
        onDelete={deleteTracker}
      />
    </main>
  );
}
