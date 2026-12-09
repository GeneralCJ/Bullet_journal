import { useMemo, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsRange } from "../../shared/analyticsUtils";
import {
  formatRolloverAxisTick,
  getAnalyticsDateBounds,
  normalizeRolloverMinutes,
} from "../../shared/analyticsUtils";
import { getHeatmapWindow, type HeatmapRange } from "../../shared/calendarUtils";
import { addDaysToDateKey } from "../../shared/dateUtils";
import { DayQualityHeatmap } from "../../shared/DayQualityHeatmap";
import { EndpaperEmblem } from "../../shared/EndpaperMotif";
import { formatMinutes } from "../../shared/timeParser";
import { formatDuration, parseTrackerConfig } from "../../shared/trackerUtils";
import type { Tracker } from "../../db/types";
import { TrackerModal } from "../habits/TrackerModal";
import { HabitHeatmapGrid } from "./HabitHeatmapGrid";
import { PaperTooltip } from "./PaperTooltip";
import { useHabitAnalytics } from "./useHabitAnalytics";

interface HabitAnalyticsViewProps {
  initialTrackerId: string | null;
  anchorDate: string;
  onSelectDate: (dateKey: string) => void;
  showMotif?: boolean;
}

const AXIS_TICK_STYLE = {
  fontFamily: "var(--font-mono)",
  fontSize: 11,
  fill: "var(--ink-secondary)",
};

export function HabitAnalyticsView({
  initialTrackerId,
  anchorDate,
  onSelectDate,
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
    monthlyAdherence,
    stackData,
    dayQualityStats,
    loading,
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

  const weeklyBandChartData = useMemo(
    () =>
      weeklyBandSeries.map((pt) => ({
        ...pt,
        label: pt.weekStart.slice(5),
        rangeBand: [pt.minVal, pt.maxVal] as [number, number],
      })),
    [weeklyBandSeries]
  );

  const stackMatrixDates = useMemo(() => {
    const bounds = getAnalyticsDateBounds("1M", anchorDate);
    const list: string[] = [];
    for (let i = 0; i < 30; i++) {
      list.push(addDaysToDateKey(bounds.startDate, i));
    }
    return list;
  }, [anchorDate]);

  const stackSummaryMap = useMemo(() => {
    const map = new Map(stackData.dailySummaries.map((d) => [d.logDate, d]));
    return map;
  }, [stackData.dailySummaries]);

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

  const dayQualityAnchorMonth = useMemo(() => {
    const win = getHeatmapWindow(anchorDate.slice(0, 7), range as HeatmapRange);
    return win.endDate.slice(0, 7);
  }, [anchorDate, range]);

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

        {/* KPI Summary Strip */}
        {selectedTracker && kpi && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label:
                  config.habitPolarity === "avoid" ? "Clean Rate" : "Adherence",
                value: `${kpi.adherencePercent}%`,
              },
              {
                label:
                  config.habitPolarity === "avoid"
                    ? "Clean Streak"
                    : "Current Streak",
                value: `${kpi.currentStreak}d`,
              },
              {
                label:
                  config.habitPolarity === "avoid"
                    ? "Best Clean Streak"
                    : "Best Streak",
                value: `${kpi.bestStreak}d`,
              },
              {
                label: kpi.periodStatLabel,
                value: kpi.periodStatValue,
              },
            ].map((card) => (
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
              </div>
            ))}
          </div>
        )}

        {/* Dedicated Chart Surface */}
        {!selectedTracker ? (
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
                {config.habitPolarity === "avoid" && (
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

                {range === "1Y" && monthlyAdherence.length > 0 && (
                  <div className="h-56 w-full">
                    <p
                      className="mb-2 text-xs font-medium"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      {config.habitPolarity === "avoid"
                        ? "Monthly Clean Rate %"
                        : "Monthly Completion %"}
                    </p>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyAdherence}>
                        <CartesianGrid
                          stroke="var(--paper-rule)"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
                        <YAxis
                          domain={[0, 100]}
                          tick={AXIS_TICK_STYLE}
                          unit="%"
                        />
                        <Tooltip
                          content={(props) => (
                            <PaperTooltip
                              active={props.active}
                              label={props.label}
                              payload={props.payload}
                              formatValue={(v) => `${v}%`}
                            />
                          )}
                        />
                        <Bar
                          dataKey="adherencePercent"
                          name={
                            config.habitPolarity === "avoid"
                              ? "Clean Rate"
                              : "Completion"
                          }
                          fill="var(--ink-green-deep)"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}

            {/* 2. COUNT */}
            {selectedTracker.metric_type === "count" && (
              <div className="space-y-6">
                {range === "1M" ? (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={dailyCells.map((c) => ({
                          ...c,
                          label: c.logDate.slice(5),
                        }))}
                      >
                        <CartesianGrid
                          stroke="var(--paper-rule)"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
                        <YAxis tick={AXIS_TICK_STYLE} allowDecimals={false} />
                        <Tooltip
                          content={(props) => (
                            <PaperTooltip
                              active={props.active}
                              label={props.label}
                              payload={props.payload}
                              formatValue={(v) =>
                                `${v}${
                                  selectedTracker.unit
                                    ? ` ${selectedTracker.unit}`
                                    : ""
                                }`
                              }
                            />
                          )}
                        />
                        {targetDisplayValue !== null && (
                          <ReferenceLine
                            y={targetDisplayValue}
                            stroke="var(--ink-accent)"
                            strokeDasharray="4 4"
                          />
                        )}
                        <Bar
                          dataKey="value"
                          name={selectedTracker.name}
                          fill="var(--ink-green-deep)"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <HabitHeatmapGrid
                    tracker={selectedTracker}
                    range={range}
                    anchorDate={anchorDate}
                    dailyCells={dailyCells}
                  />
                )}
              </div>
            )}

            {/* 3. NUMBER */}
            {selectedTracker.metric_type === "number" && (
              <div className="h-72 w-full">
                {range === "1M" ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={dailySeries.map((pt) => ({
                        ...pt,
                        label: pt.logDate.slice(5),
                      }))}
                    >
                      <CartesianGrid
                        stroke="var(--paper-rule)"
                        strokeDasharray="3 3"
                      />
                      <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
                      <YAxis
                        tick={AXIS_TICK_STYLE}
                        domain={["auto", "auto"]}
                      />
                      <Tooltip
                        content={(props) => (
                          <PaperTooltip
                            active={props.active}
                            label={props.label}
                            payload={props.payload}
                            formatValue={(v) =>
                              `${v.toFixed(1)}${
                                selectedTracker.unit
                                  ? ` ${selectedTracker.unit}`
                                  : ""
                              }`
                            }
                          />
                        )}
                      />
                      {targetDisplayValue !== null && (
                        <ReferenceLine
                          y={targetDisplayValue}
                          stroke="var(--ink-green-deep)"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="value"
                        name="Daily"
                        stroke="transparent"
                        dot={{
                          r: 3.5,
                          fill: "var(--ink-muted)",
                          strokeWidth: 0,
                        }}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="rollingAvg"
                        name="7d Avg"
                        stroke="var(--ink-accent)"
                        strokeWidth={2.2}
                        dot={false}
                        connectNulls
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={weeklyBandChartData}>
                      <CartesianGrid
                        stroke="var(--paper-rule)"
                        strokeDasharray="3 3"
                      />
                      <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
                      <YAxis
                        tick={AXIS_TICK_STYLE}
                        domain={["auto", "auto"]}
                      />
                      <Tooltip
                        content={(props) => (
                          <PaperTooltip
                            active={props.active}
                            label={props.label}
                            payload={props.payload}
                            formatValue={(v) =>
                              `${v.toFixed(1)}${
                                selectedTracker.unit
                                  ? ` ${selectedTracker.unit}`
                                  : ""
                              }`
                            }
                          />
                        )}
                      />
                      {targetDisplayValue !== null && (
                        <ReferenceLine
                          y={targetDisplayValue}
                          stroke="var(--ink-green-deep)"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="rangeBand"
                        name="Min–Max Range"
                        stroke="none"
                        fill="var(--ink-accent)"
                        fillOpacity={0.14}
                      />
                      <Line
                        type="monotone"
                        dataKey="avgVal"
                        name="Weekly Avg"
                        stroke="var(--ink-accent)"
                        strokeWidth={2.2}
                        dot={{ r: 2.5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            )}

            {/* 4. TIME */}
            {selectedTracker.metric_type === "time" && (
              <div className="h-72 w-full">
                {range === "1M" ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={dailySeries.map((pt) => ({
                        ...pt,
                        label: pt.logDate.slice(5),
                      }))}
                    >
                      <CartesianGrid
                        stroke="var(--paper-rule)"
                        strokeDasharray="3 3"
                      />
                      <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
                      <YAxis
                        tick={AXIS_TICK_STYLE}
                        domain={["auto", "auto"]}
                        tickFormatter={(v) => formatRolloverAxisTick(Number(v))}
                      />
                      <Tooltip
                        content={(props) => (
                          <PaperTooltip
                            active={props.active}
                            label={props.label}
                            payload={props.payload}
                            formatValue={(v) => formatRolloverAxisTick(v)}
                          />
                        )}
                      />
                      {targetDisplayValue !== null && (
                        <ReferenceLine
                          y={targetDisplayValue}
                          stroke="var(--ink-green-deep)"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="value"
                        name="Logged Time"
                        stroke="transparent"
                        dot={{
                          r: 4,
                          fill: "var(--ink-accent)",
                          strokeWidth: 0,
                        }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={weeklyBandChartData}>
                      <CartesianGrid
                        stroke="var(--paper-rule)"
                        strokeDasharray="3 3"
                      />
                      <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
                      <YAxis
                        tick={AXIS_TICK_STYLE}
                        domain={["auto", "auto"]}
                        tickFormatter={(v) => formatRolloverAxisTick(Number(v))}
                      />
                      <Tooltip
                        content={(props) => (
                          <PaperTooltip
                            active={props.active}
                            label={props.label}
                            payload={props.payload}
                            formatValue={(v) => formatRolloverAxisTick(v)}
                          />
                        )}
                      />
                      {targetDisplayValue !== null && (
                        <ReferenceLine
                          y={targetDisplayValue}
                          stroke="var(--ink-green-deep)"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="rangeBand"
                        name="Variance"
                        stroke="none"
                        fill="var(--ink-accent)"
                        fillOpacity={0.14}
                      />
                      <Line
                        type="monotone"
                        dataKey="avgVal"
                        name="Weekly Avg"
                        stroke="var(--ink-accent)"
                        strokeWidth={2.2}
                        dot={{ r: 2.5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            )}

            {/* 5. DURATION */}
            {selectedTracker.metric_type === "duration" && (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={durationSeries}>
                    <CartesianGrid
                      stroke="var(--paper-rule)"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
                    <YAxis
                      tick={AXIS_TICK_STYLE}
                      tickFormatter={(v) => formatDuration(Number(v))}
                    />
                    <Tooltip
                      content={(props) => (
                        <PaperTooltip
                          active={props.active}
                          label={props.label}
                          payload={props.payload}
                          formatValue={(v) => formatDuration(v)}
                        />
                      )}
                    />
                    {range === "1M" && targetDisplayValue !== null && (
                      <ReferenceLine
                        y={targetDisplayValue}
                        stroke="var(--ink-green-deep)"
                        strokeDasharray="4 4"
                      />
                    )}
                    <Bar
                      dataKey="totalMinutes"
                      name="Total Duration"
                      fill="var(--ink-accent)"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* 6. STACK */}
            {selectedTracker.metric_type === "stack" && (
              <div className="space-y-6">
                {range === "1M" ? (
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
                                        ? "#FAF7F2"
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
                ) : (
                  <div className="space-y-6">
                    {/* Per-Item Adherence % Horizontal Bars */}
                    <div className="h-56 w-full">
                      <p
                        className="mb-2 text-xs font-medium"
                        style={{ color: "var(--ink-secondary)" }}
                      >
                        Per-Item Adherence %
                        {range === "1Y" ? " & Avg Time Taken" : ""}
                      </p>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={stackData.itemAdherence}
                          layout="vertical"
                          margin={{ left: 20, right: 20 }}
                        >
                          <CartesianGrid
                            stroke="var(--paper-rule)"
                            strokeDasharray="3 3"
                            horizontal={false}
                          />
                          <XAxis
                            type="number"
                            domain={[0, 100]}
                            unit="%"
                            tick={AXIS_TICK_STYLE}
                          />
                          <YAxis
                            type="category"
                            dataKey="itemKey"
                            tick={AXIS_TICK_STYLE}
                            width={80}
                          />
                          <Tooltip
                            content={(props) => (
                              <PaperTooltip
                                active={props.active}
                                label={props.label}
                                payload={props.payload}
                                formatValue={(v) => `${v}%`}
                              />
                            )}
                          />
                          <Bar
                            dataKey="adherencePercent"
                            name="Adherence"
                            fill="var(--ink-green-deep)"
                            radius={[0, 3, 3, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {range === "1Y" && stackData.itemAdherence.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {stackData.itemAdherence.map((item) => (
                          <span
                            key={item.itemKey}
                            className="rounded border px-2.5 py-1 font-mono text-xs"
                            style={{
                              backgroundColor: "var(--paper-surface)",
                              borderColor: "var(--paper-rule)",
                              color: "var(--ink-secondary)",
                            }}
                          >
                            {item.itemKey}:{" "}
                            {item.avgLoggedAt !== null
                              ? `avg ${formatMinutes(item.avgLoggedAt)}`
                              : "no time logs"}
                          </span>
                        ))}
                      </div>
                    )}

                    <HabitHeatmapGrid
                      tracker={selectedTracker}
                      range={range}
                      anchorDate={anchorDate}
                      dailyCells={[]}
                      stackSummaries={stackData.dailySummaries}
                    />
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Expanded Day Quality Heatmap Section (1M / 6M / 1Y synced) */}
        <DayQualityHeatmap
          anchorMonthKey={dayQualityAnchorMonth}
          range={range as HeatmapRange}
          onRangeChange={(next) => setRange(next as AnalyticsRange)}
          stats={dayQualityStats}
          onSelectDate={onSelectDate}
        />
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
