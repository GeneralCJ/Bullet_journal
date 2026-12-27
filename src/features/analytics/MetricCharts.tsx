import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CountSeriesPoint,
  DailyMetricPoint,
  DurationAggregatePoint,
  WeeklyBandPoint,
} from "../../db/repositories/analyticsRepo";
import type { Tracker, TrackerConfig } from "../../db/types";
import {
  buildTimeAxisTicks,
  formatRolloverAxisTick,
  formatSmartNumber,
  getHeatmapCellAppearance,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import { formatDuration } from "../../shared/trackerUtils";
import {
  AXIS_TICK_STYLE,
  ChartCard,
  HATCH_FILL,
  HatchPatternDefs,
  NoDataNote,
  RULED_GRID_PROPS,
  SegmentedToggle,
  goalColor,
  paperTooltip,
} from "./ChartShared";

interface BaseProps {
  tracker: Tracker;
  config: TrackerConfig;
  range: AnalyticsRange;
  /** Target in chart units (rollover-normalised for time). */
  target: number | null;
}

type Domain = [number, number];

function directionOf(config: TrackerConfig): "gte" | "lte" {
  return config.targetDirection ?? (config.habitPolarity === "avoid" ? "lte" : "gte");
}

function padDomain(values: Array<number | null | undefined>): Domain | null {
  const v = values.filter((x): x is number => typeof x === "number");
  if (v.length === 0) return null;
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const pad = (hi - lo) * 0.08 || Math.max(1, Math.abs(hi) * 0.05);
  return [lo - pad, hi + pad];
}

const withUnit = (tracker: Tracker) => (v: number) =>
  `${formatSmartNumber(v)}${tracker.unit ? ` ${tracker.unit}` : ""}`;

/** Light green band covering the on-target side of the goal. */
function goalZone(
  target: number | null,
  dir: "gte" | "lte",
  domain: Domain | null
) {
  if (target === null || domain === null) return null;
  const [lo, hi] = domain;
  return (
    <ReferenceArea
      y1={dir === "gte" ? target : lo}
      y2={dir === "gte" ? hi : target}
      fill="var(--ink-green-soft)"
      fillOpacity={0.18}
      stroke="none"
      ifOverflow="hidden"
    />
  );
}

const TARGET_LINE = {
  stroke: "var(--ink-green-deep)",
  strokeDasharray: "4 4",
} as const;

/* ------------------------------------------------------------------ */
/* NUMBER                                                              */
/* ------------------------------------------------------------------ */

export function NumberChart({
  tracker,
  config,
  range,
  target,
  daily,
  weekly,
}: BaseProps & { daily: DailyMetricPoint[]; weekly: WeeklyBandPoint[] }) {
  const dir = directionOf(config);
  const fmt = withUnit(tracker);

  const dailyData = useMemo(
    () =>
      daily.map((p) => ({
        ...p,
        label: p.logDate.slice(5),
        meta: `${p.rollingSamples} samples in 7d window`,
      })),
    [daily]
  );
  const weeklyData = useMemo(
    () =>
      weekly.map((p) => ({
        ...p,
        label: p.weekStart.slice(5),
        meta: `${p.sampleCount} samples${p.isPartial ? " · partial week" : ""}`,
      })),
    [weekly]
  );

  if (range === "1M") {
    if (!daily.some((p) => p.value !== null)) return <NoDataNote />;
    const domain = padDomain([
      ...daily.flatMap((p) => [p.value, p.rollingAvg]),
      target,
    ]);
    return (
      <ChartCard title="Daily value & 7-day average" heightClass="h-72">
        <ComposedChart data={dailyData}>
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
          <YAxis
            tick={AXIS_TICK_STYLE}
            domain={domain ?? ["auto", "auto"]}
            tickFormatter={(v) => formatSmartNumber(Number(v))}
          />
          <Tooltip content={paperTooltip(fmt)} />
          {goalZone(target, dir, domain)}
          {target !== null && <ReferenceLine y={target} {...TARGET_LINE} />}
          <Line
            type="monotone"
            dataKey="value"
            name="Daily"
            stroke="var(--ink-muted)"
            strokeWidth={1}
            dot={{ r: 3, fill: "var(--ink-muted)", strokeWidth: 0 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="rollingAvg"
            name="7d avg"
            stroke="var(--ink-accent)"
            strokeWidth={2.4}
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartCard>
    );
  }

  if (!weekly.some((p) => p.sampleCount > 0)) return <NoDataNote />;
  const domain = padDomain([
    ...weekly.flatMap((p) => [p.minVal, p.maxVal]),
    target,
  ]);
  return (
    <ChartCard
      title="Weekly average, range & trend"
      subtitle="Shaded band = weekly min–max; dashed line = linear trend."
      heightClass="h-72"
    >
      <ComposedChart data={weeklyData}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
        <YAxis
          tick={AXIS_TICK_STYLE}
          domain={domain ?? ["auto", "auto"]}
          tickFormatter={(v) => formatSmartNumber(Number(v))}
        />
        <Tooltip content={paperTooltip(fmt)} />
        {target !== null && <ReferenceLine y={target} {...TARGET_LINE} />}
        <Area
          type="monotone"
          dataKey="rangeBand"
          name="Min–Max"
          stroke="none"
          fill="var(--ink-accent)"
          fillOpacity={0.14}
          connectNulls={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="avgVal"
          name="Weekly avg"
          stroke="var(--ink-accent)"
          strokeWidth={2.2}
          dot={{ r: 2.5 }}
          connectNulls={false}
          isAnimationActive={false}
        />
        <Line
          type="linear"
          dataKey="trendVal"
          name="Trend"
          stroke="var(--ink-secondary)"
          strokeWidth={1.4}
          strokeDasharray="5 4"
          dot={false}
          connectNulls={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* TIME                                                                */
/* ------------------------------------------------------------------ */

export function TimeChart({
  config,
  range,
  target,
  daily,
  weekly,
}: BaseProps & { daily: DailyMetricPoint[]; weekly: WeeklyBandPoint[] }) {
  const dir = directionOf(config);
  // Earlier is "better" for lte (e.g. bedtime): flip so up = better.
  const reversed = dir === "lte";

  const dailyData = useMemo(
    () =>
      daily.map((p) => ({
        ...p,
        label: p.logDate.slice(5),
        meta: `${p.rollingSamples} samples in 7d window`,
      })),
    [daily]
  );
  const weeklyData = useMemo(
    () =>
      weekly.map((p) => ({
        ...p,
        label: p.weekStart.slice(5),
        meta: `${p.sampleCount} samples${p.isPartial ? " · partial week" : ""}`,
      })),
    [weekly]
  );

  const values =
    range === "1M"
      ? daily.flatMap((p) => [p.value, p.rollingAvg, p.rollingMedian])
      : weekly.flatMap((p) => [p.minVal, p.maxVal, p.medianVal]);
  const nums = [...values, target].filter((x): x is number => typeof x === "number");
  const hasData =
    range === "1M"
      ? daily.some((p) => p.value !== null)
      : weekly.some((p) => p.sampleCount > 0);
  if (!hasData || nums.length === 0) return <NoDataNote />;

  const ticks = buildTimeAxisTicks(Math.min(...nums), Math.max(...nums));
  const domain: Domain = [ticks[0], ticks[ticks.length - 1]];
  const yAxis = (
    <YAxis
      tick={AXIS_TICK_STYLE}
      domain={domain}
      ticks={ticks}
      reversed={reversed}
      tickFormatter={(v) => formatRolloverAxisTick(Number(v))}
    />
  );
  const tooltip = <Tooltip content={paperTooltip((v) => formatRolloverAxisTick(v))} />;

  if (range === "1M") {
    return (
      <ChartCard
        title="Daily time & 7-day rolling mean"
        subtitle={reversed ? "Axis flipped: earlier is higher." : undefined}
        heightClass="h-72"
      >
        <ComposedChart data={dailyData}>
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
          {yAxis}
          {tooltip}
          {goalZone(target, dir, domain)}
          {target !== null && <ReferenceLine y={target} {...TARGET_LINE} />}
          <Line
            type="monotone"
            dataKey="value"
            name="Logged"
            stroke="var(--ink-muted)"
            strokeWidth={1}
            dot={{ r: 3.5, fill: "var(--ink-accent)", strokeWidth: 0 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="rollingAvg"
            name="7d mean"
            stroke="var(--ink-accent)"
            strokeWidth={2.4}
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="rollingMedian"
            name="7d median"
            stroke="var(--ink-secondary)"
            strokeWidth={1.4}
            strokeDasharray="4 3"
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartCard>
    );
  }

  return (
    <ChartCard
      title="Weekly median & IQR"
      subtitle="Shaded band = middle 50% of logs that week."
      heightClass="h-72"
    >
      <ComposedChart data={weeklyData}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
        {yAxis}
        {tooltip}
        {target !== null && <ReferenceLine y={target} {...TARGET_LINE} />}
        <Area
          type="monotone"
          dataKey="iqrBand"
          name="IQR"
          stroke="none"
          fill="var(--ink-accent)"
          fillOpacity={0.14}
          connectNulls={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="medianVal"
          name="Weekly median"
          stroke="var(--ink-accent)"
          strokeWidth={2.2}
          dot={{ r: 2.5 }}
          connectNulls={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* COUNT                                                               */
/* ------------------------------------------------------------------ */

type Aggregate = "total" | "avg";

const AGGREGATE_OPTIONS: Array<{ value: Aggregate; label: string }> = [
  { value: "total", label: "Total" },
  { value: "avg", label: "Avg/day" },
];

export function CountChart({
  tracker,
  config,
  range,
  target,
  series,
}: BaseProps & { series: CountSeriesPoint[] }) {
  const [aggregate, setAggregate] = useState<Aggregate>("total");
  const fmt = withUnit(tracker);
  const metric: Aggregate = range === "6M" ? aggregate : "avg";

  const data = useMemo(
    () =>
      series.map((p) => ({
        ...p,
        meta:
          range === "1M"
            ? `${p.rollingSamples} samples in 7d window`
            : `${p.sampleCount} logged / ${p.elapsedDays} days${
                p.isPartial ? " · partial" : ""
              }`,
      })),
    [series, range]
  );

  if (!series.some((p) => p.sampleCount > 0)) return <NoDataNote />;

  if (range === "1M") {
    return (
      <ChartCard title="Daily count & 7-day average" heightClass="h-72">
        <ComposedChart data={data}>
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
          <YAxis tick={AXIS_TICK_STYLE} allowDecimals={false} />
          <Tooltip content={paperTooltip(fmt)} />
          {target !== null && <ReferenceLine y={target} {...TARGET_LINE} />}
          <Bar dataKey="value" name={tracker.name} radius={[3, 3, 0, 0]} isAnimationActive={false}>
            {data.map((p) => (
              <Cell
                key={p.periodKey}
                fill={getHeatmapCellAppearance(tracker, config, p.value).bgColor}
              />
            ))}
          </Bar>
          <Line
            type="monotone"
            dataKey="rollingAvg"
            name="7d avg"
            stroke="var(--ink-accent)"
            strokeWidth={2.2}
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartCard>
    );
  }

  return (
    <ChartCard
      title={metric === "total" ? "Weekly total" : "Average per day"}
      subtitle="Hatched bars are partial periods."
      heightClass="h-72"
      actions={
        range === "6M" ? (
          <SegmentedToggle
            ariaLabel="Aggregate"
            value={aggregate}
            options={AGGREGATE_OPTIONS}
            onChange={setAggregate}
          />
        ) : undefined
      }
    >
      <ComposedChart data={data}>
        <HatchPatternDefs />
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
        <YAxis
          tick={AXIS_TICK_STYLE}
          tickFormatter={(v) => formatSmartNumber(Number(v))}
        />
        <Tooltip content={paperTooltip(fmt)} />
        {metric === "avg" && target !== null && (
          <ReferenceLine y={target} {...TARGET_LINE} />
        )}
        <Bar
          dataKey={metric === "total" ? "totalCount" : "avgPerDay"}
          name={metric === "total" ? "Total" : "Avg/day"}
          radius={[3, 3, 0, 0]}
          isAnimationActive={false}
        >
          {data.map((p) => {
            const color = goalColor(p.goalMet);
            return (
              <Cell
                key={p.periodKey}
                fill={p.isPartial ? HATCH_FILL : color}
                stroke={p.isPartial ? color : "none"}
              />
            );
          })}
        </Bar>
      </ComposedChart>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* DURATION                                                            */
/* ------------------------------------------------------------------ */

export function DurationChart({
  range,
  target,
  series,
}: BaseProps & { series: DurationAggregatePoint[] }) {
  const [aggregate, setAggregate] = useState<Aggregate>("total");
  const metric: Aggregate = range === "1M" ? "total" : aggregate;

  const data = useMemo(
    () =>
      series.map((p) => ({
        ...p,
        meta:
          range === "1M"
            ? p.sampleCount > 0
              ? "Logged"
              : "No log"
            : `${p.sampleCount} logged / ${p.elapsedDays} days${
                p.isPartial ? " · partial" : ""
              }`,
        cumulativeHours:
          p.cumulativeMinutes === null ? null : round(p.cumulativeMinutes / 60),
        paceHours:
          p.targetPaceMinutes === null ? null : round(p.targetPaceMinutes / 60),
      })),
    [series, range]
  );

  if (!series.some((p) => p.sampleCount > 0)) return <NoDataNote />;

  const showTarget = target !== null && (range === "1M" || metric === "avg");
  return (
    <div className="space-y-6">
      <ChartCard
        title={
          range === "1M"
            ? "Daily duration & 7-day average"
            : metric === "total"
              ? "Total duration"
              : "Average per day"
        }
        subtitle={
          range === "1M"
            ? "7d average counts unlogged days as 0 (since tracking began)."
            : "Hatched bars are partial periods."
        }
        heightClass="h-72"
        actions={
          range !== "1M" ? (
            <SegmentedToggle
              ariaLabel="Aggregate"
              value={aggregate}
              options={AGGREGATE_OPTIONS}
              onChange={setAggregate}
            />
          ) : undefined
        }
      >
        <ComposedChart data={data}>
          <HatchPatternDefs />
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
          <YAxis
            tick={AXIS_TICK_STYLE}
            tickFormatter={(v) => formatDuration(Number(v))}
          />
          <Tooltip content={paperTooltip((v) => formatDuration(Math.round(v)))} />
          {showTarget && <ReferenceLine y={target ?? 0} {...TARGET_LINE} />}
          <Bar
            dataKey={metric === "total" ? "totalMinutes" : "avgPerDay"}
            name={metric === "total" ? "Total" : "Avg/day"}
            radius={[3, 3, 0, 0]}
            isAnimationActive={false}
          >
            {data.map((p) => {
              const color = goalColor(p.goalMet);
              return (
                <Cell
                  key={p.periodKey}
                  fill={p.isPartial ? HATCH_FILL : color}
                  stroke={p.isPartial ? color : "none"}
                />
              );
            })}
          </Bar>
          {range === "1M" && (
            <Line
              type="monotone"
              dataKey="rollingAvg7d"
              name="7d avg"
              stroke="var(--ink-accent)"
              strokeWidth={2.2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ChartCard>

      {range === "1M" && (
        <ChartCard
          title="Cumulative pace (hours)"
          subtitle={
            target !== null
              ? "Actual running total vs. target pace."
              : "Running total this month."
          }
          heightClass="h-44"
        >
          <AreaChart data={data}>
            <CartesianGrid {...RULED_GRID_PROPS} />
            <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
            <YAxis
              tick={AXIS_TICK_STYLE}
              tickFormatter={(v) => `${formatSmartNumber(Number(v))}h`}
            />
            <Tooltip content={paperTooltip((v) => `${formatSmartNumber(v)}h`)} />
            <Area
              type="monotone"
              dataKey="cumulativeHours"
              name="Actual"
              stroke="var(--ink-accent)"
              strokeWidth={2}
              fill="var(--ink-accent)"
              fillOpacity={0.14}
              connectNulls={false}
              isAnimationActive={false}
            />
            {target !== null && (
              <Area
                type="linear"
                dataKey="paceHours"
                name="Target pace"
                stroke="var(--ink-green-deep)"
                strokeWidth={1.4}
                strokeDasharray="5 4"
                fill="none"
                connectNulls={false}
                isAnimationActive={false}
              />
            )}
          </AreaChart>
        </ChartCard>
      )}
    </div>
  );
}

function round(n: number): number {
  return Number(n.toFixed(2));
}
