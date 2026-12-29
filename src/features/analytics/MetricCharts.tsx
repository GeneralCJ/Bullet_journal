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
  DATE_XAXIS_PROPS,
  DEFAULT_CHART_MARGIN,
  DateAxisTick,
  HATCH_FILL,
  HatchPatternDefs,
  NoDataNote,
  RULED_GRID_PROPS,
  SegmentedToggle,
  goalColor,
  paperTooltip,
  pickDateTicks,
  targetLineLabel,
  type LegendItem,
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
  strokeWidth: 1.5,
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
  const goalText =
    target !== null ? `${dir === "lte" ? "Goal ≤" : "Goal ≥"} ${fmt(target)}` : null;

  const dailyData = useMemo(
    () =>
      daily.map((p) => ({
        ...p,
        meta: p.value === null ? "Not logged" : "Logged",
      })),
    [daily]
  );
  const weeklyData = useMemo(
    () =>
      weekly.map((p) => ({
        ...p,
        meta: `${p.sampleCount} samples${p.isPartial ? " · partial week" : ""}`,
      })),
    [weekly]
  );

  if (range === "1M") {
    if (!daily.some((p) => p.value !== null)) return <NoDataNote />;
    const domain = padDomain([...daily.map((p) => p.value), target]);
    const xTicks = pickDateTicks(
      dailyData.map((p) => p.logDate),
      range
    );
    const legend: LegendItem[] = [
      { kind: "line", color: "var(--ink-accent)", label: "Daily value" },
      ...(goalText
        ? [
            { kind: "dashed" as const, color: "var(--ink-green-deep)", label: goalText },
            { kind: "band" as const, color: "var(--ink-green-soft)", label: "On-target zone" },
          ]
        : []),
    ];
    return (
      <ChartCard
        title="Daily value"
        legend={legend}
        heightClass="h-72"
      >
        <ComposedChart data={dailyData} margin={DEFAULT_CHART_MARGIN}>
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis
            dataKey="logDate"
            ticks={xTicks}
            {...DATE_XAXIS_PROPS}
            tick={<DateAxisTick ticks={xTicks} />}
          />
          <YAxis
            tick={AXIS_TICK_STYLE}
            domain={domain ?? ["auto", "auto"]}
            tickFormatter={(v) => formatSmartNumber(Number(v))}
          />
          <Tooltip content={paperTooltip(fmt)} />
          {goalZone(target, dir, domain)}
          {target !== null && goalText && (
            <ReferenceLine
              y={target}
              {...TARGET_LINE}
              label={targetLineLabel(goalText)}
            />
          )}
          <Line
            type="monotone"
            dataKey="value"
            name="Daily value"
            stroke="var(--ink-accent)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--ink-accent)", strokeWidth: 0 }}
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
  const xTicks = pickDateTicks(
    weeklyData.map((p) => p.weekStart),
    range
  );
  const legend: LegendItem[] = [
    { kind: "line", color: "var(--ink-accent)", label: "Weekly average" },
    { kind: "band", color: "var(--ink-accent)", label: "Min–max range" },
    { kind: "dashed", color: "var(--ink-secondary)", label: "Linear trend" },
    ...(goalText
      ? [{ kind: "dashed" as const, color: "var(--ink-green-deep)", label: goalText }]
      : []),
  ];
  return (
    <ChartCard
      title="Weekly average, range & trend"
      subtitle="Gaps represent weeks with no logged entries."
      legend={legend}
      heightClass="h-72"
    >
      <ComposedChart data={weeklyData} margin={DEFAULT_CHART_MARGIN}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis
          dataKey="weekStart"
          ticks={xTicks}
          {...DATE_XAXIS_PROPS}
          tick={<DateAxisTick ticks={xTicks} />}
        />
        <YAxis
          tick={AXIS_TICK_STYLE}
          domain={domain ?? ["auto", "auto"]}
          tickFormatter={(v) => formatSmartNumber(Number(v))}
        />
        <Tooltip content={paperTooltip(fmt)} />
        {target !== null && goalText && (
          <ReferenceLine
            y={target}
            {...TARGET_LINE}
            label={targetLineLabel(goalText)}
          />
        )}
        <Area
          type="monotone"
          dataKey="rangeBand"
          name="Min–max range"
          stroke="none"
          fill="var(--ink-accent)"
          fillOpacity={0.14}
          connectNulls={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="avgVal"
          name="Weekly average"
          stroke="var(--ink-accent)"
          strokeWidth={2.3}
          dot={{ r: 2.5, fill: "var(--ink-accent)" }}
          connectNulls={false}
          isAnimationActive={false}
        />
        <Line
          type="linear"
          dataKey="trendVal"
          name="Linear trend"
          stroke="var(--ink-secondary)"
          strokeWidth={1.5}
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
  const reversed = dir === "lte";
  const goalText =
    target !== null
      ? `${dir === "lte" ? "Goal ≤" : "Goal ≥"} ${formatRolloverAxisTick(target)}`
      : null;

  const dailyData = useMemo(
    () =>
      daily.map((p) => ({
        ...p,
        meta: p.value === null ? "Not logged" : "Logged",
      })),
    [daily]
  );
  const weeklyData = useMemo(
    () =>
      weekly.map((p) => ({
        ...p,
        meta: `${p.sampleCount} samples${p.isPartial ? " · partial week" : ""}`,
      })),
    [weekly]
  );

  const values =
    range === "1M"
      ? daily.map((p) => p.value)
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
    const xTicks = pickDateTicks(
      dailyData.map((p) => p.logDate),
      range
    );
    const legend: LegendItem[] = [
      { kind: "line", color: "var(--ink-accent)", label: "Daily logged" },
      ...(goalText
        ? [
            { kind: "dashed" as const, color: "var(--ink-green-deep)", label: goalText },
            { kind: "band" as const, color: "var(--ink-green-soft)", label: "On-target zone" },
          ]
        : []),
    ];
    return (
      <ChartCard
        title="Daily logged time"
        subtitle={reversed ? "Axis flipped: earlier is higher (better)." : undefined}
        legend={legend}
        heightClass="h-72"
      >
        <ComposedChart data={dailyData} margin={DEFAULT_CHART_MARGIN}>
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis
            dataKey="logDate"
            ticks={xTicks}
            {...DATE_XAXIS_PROPS}
            tick={<DateAxisTick ticks={xTicks} />}
          />
          {yAxis}
          {tooltip}
          {goalZone(target, dir, domain)}
          {target !== null && goalText && (
            <ReferenceLine
              y={target}
              {...TARGET_LINE}
              label={targetLineLabel(goalText)}
            />
          )}
          <Line
            type="monotone"
            dataKey="value"
            name="Daily logged"
            stroke="var(--ink-accent)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--ink-accent)", strokeWidth: 0 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartCard>
    );
  }

  const xTicks = pickDateTicks(
    weeklyData.map((p) => p.weekStart),
    range
  );
  const legend: LegendItem[] = [
    { kind: "line", color: "var(--ink-accent)", label: "Weekly median" },
    { kind: "band", color: "var(--ink-accent)", label: "Middle 50% (IQR)" },
    ...(goalText
      ? [{ kind: "dashed" as const, color: "var(--ink-green-deep)", label: goalText }]
      : []),
  ];
  return (
    <ChartCard
      title="Weekly median & IQR"
      subtitle={reversed ? "Axis flipped: earlier is higher (better)." : undefined}
      legend={legend}
      heightClass="h-72"
    >
      <ComposedChart data={weeklyData} margin={DEFAULT_CHART_MARGIN}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis
          dataKey="weekStart"
          ticks={xTicks}
          {...DATE_XAXIS_PROPS}
          tick={<DateAxisTick ticks={xTicks} />}
        />
        {yAxis}
        {tooltip}
        {target !== null && goalText && (
          <ReferenceLine
            y={target}
            {...TARGET_LINE}
            label={targetLineLabel(goalText)}
          />
        )}
        <Area
          type="monotone"
          dataKey="iqrBand"
          name="Middle 50% (IQR)"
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
          strokeWidth={2.3}
          dot={{ r: 2.5, fill: "var(--ink-accent)" }}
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
  const isAvoid = config.habitPolarity === "avoid";
  const dir = directionOf(config);
  const fmt = withUnit(tracker);
  const metric: Aggregate = range === "6M" ? aggregate : "avg";
  const goalText =
    target !== null
      ? `${isAvoid || dir === "lte" ? "Limit ≤" : "Goal ≥"} ${fmt(target)}`
      : null;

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
      })),
    [series, range]
  );

  if (!series.some((p) => p.sampleCount > 0)) return <NoDataNote />;

  const xTicks = pickDateTicks(
    data.map((p) => p.periodKey),
    range
  );

  if (range === "1M") {
    const legend: LegendItem[] = [
      { kind: "bar", color: "var(--ink-green-deep)", label: isAvoid ? "Within limit" : "Met goal" },
      ...(isAvoid
        ? [{ kind: "bar" as const, color: "var(--ink-red-deep)", label: "Over limit" }]
        : [
            { kind: "bar" as const, color: "var(--ink-green-soft)", label: "50–99%" },
            { kind: "bar" as const, color: "var(--ink-red-soft)", label: "Below 50%" },
          ]),
      ...(goalText
        ? [{ kind: "dashed" as const, color: "var(--ink-green-deep)", label: goalText }]
        : []),
    ];
    return (
      <ChartCard
        title="Daily count"
        legend={legend}
        heightClass="h-72"
      >
        <ComposedChart data={data} margin={DEFAULT_CHART_MARGIN}>
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis
            dataKey="periodKey"
            ticks={xTicks}
            {...DATE_XAXIS_PROPS}
            tick={<DateAxisTick ticks={xTicks} />}
          />
          <YAxis tick={AXIS_TICK_STYLE} allowDecimals={false} />
          <Tooltip content={paperTooltip(fmt)} />
          {target !== null && goalText && (
            <ReferenceLine
              y={target}
              {...TARGET_LINE}
              label={targetLineLabel(goalText)}
            />
          )}
          <Bar dataKey="value" name={tracker.name} radius={[3, 3, 0, 0]} isAnimationActive={false}>
            {data.map((p) => (
              <Cell
                key={p.periodKey}
                fill={getHeatmapCellAppearance(tracker, config, p.value).bgColor}
              />
            ))}
          </Bar>
        </ComposedChart>
      </ChartCard>
    );
  }

  const hasPartial = data.some((p) => p.isPartial);
  const legend: LegendItem[] = [
    { kind: "bar", color: "var(--ink-green-deep)", label: isAvoid ? "Within limit" : "Met goal" },
    { kind: "bar", color: "var(--ink-red-soft)", label: isAvoid ? "Over limit" : "Below goal" },
    ...(hasPartial
      ? [{ kind: "hatched" as const, color: "var(--paper-rule-strong)", label: "Partial period" }]
      : []),
    ...(metric === "avg" && goalText
      ? [{ kind: "dashed" as const, color: "var(--ink-green-deep)", label: goalText }]
      : []),
  ];

  return (
    <ChartCard
      title={metric === "total" ? "Weekly total" : "Average per day"}
      legend={legend}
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
      <ComposedChart data={data} margin={DEFAULT_CHART_MARGIN}>
        <HatchPatternDefs />
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis
          dataKey="periodKey"
          ticks={xTicks}
          {...DATE_XAXIS_PROPS}
          tick={<DateAxisTick ticks={xTicks} />}
        />
        <YAxis
          tick={AXIS_TICK_STYLE}
          tickFormatter={(v) => formatSmartNumber(Number(v))}
        />
        <Tooltip content={paperTooltip(fmt)} />
        {metric === "avg" && target !== null && goalText && (
          <ReferenceLine
            y={target}
            {...TARGET_LINE}
            label={targetLineLabel(goalText)}
          />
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
  config,
  range,
  target,
  series,
}: BaseProps & { series: DurationAggregatePoint[] }) {
  const [aggregate, setAggregate] = useState<Aggregate>("total");
  const isAvoid = config.habitPolarity === "avoid";
  const dir = directionOf(config);
  const metric: Aggregate = range === "1M" ? "total" : aggregate;
  const goalText =
    target !== null
      ? `${isAvoid || dir === "lte" ? "Limit ≤" : "Goal ≥"} ${formatDuration(target)}`
      : null;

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

  const xTicks = pickDateTicks(
    data.map((p) => p.periodKey),
    range
  );
  const showTarget = target !== null && (range === "1M" || metric === "avg");
  const hasPartial = range !== "1M" && data.some((p) => p.isPartial);

  const legend: LegendItem[] = [
    { kind: "bar", color: "var(--ink-green-deep)", label: isAvoid ? "Within limit" : "Met goal" },
    { kind: "bar", color: "var(--ink-red-soft)", label: isAvoid ? "Over limit" : "Below goal" },
    ...(hasPartial
      ? [{ kind: "hatched" as const, color: "var(--paper-rule-strong)", label: "Partial period" }]
      : []),
    ...(showTarget && goalText
      ? [{ kind: "dashed" as const, color: "var(--ink-green-deep)", label: goalText }]
      : []),
  ];

  const paceLegend: LegendItem[] = [
    { kind: "line", color: "var(--ink-accent)", label: "Actual hours" },
    ...(target !== null
      ? [{ kind: "dashed" as const, color: "var(--ink-green-deep)", label: "Target pace" }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <ChartCard
        title={
          range === "1M"
            ? "Daily duration"
            : metric === "total"
              ? "Total duration"
              : "Average per day"
        }
        legend={legend}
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
        <ComposedChart data={data} margin={DEFAULT_CHART_MARGIN}>
          <HatchPatternDefs />
          <CartesianGrid {...RULED_GRID_PROPS} />
          <XAxis
            dataKey="periodKey"
            ticks={xTicks}
            {...DATE_XAXIS_PROPS}
            tick={<DateAxisTick ticks={xTicks} />}
          />
          <YAxis
            tick={AXIS_TICK_STYLE}
            tickFormatter={(v) => formatDuration(Number(v))}
          />
          <Tooltip content={paperTooltip((v) => formatDuration(Math.round(v)))} />
          {showTarget && goalText && (
            <ReferenceLine
              y={target ?? 0}
              {...TARGET_LINE}
              label={targetLineLabel(goalText)}
            />
          )}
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
        </ComposedChart>
      </ChartCard>

      {range === "1M" && (
        <ChartCard
          title="Cumulative pace (hours)"
          legend={paceLegend}
          heightClass="h-48"
        >
          <AreaChart data={data} margin={DEFAULT_CHART_MARGIN}>
            <CartesianGrid {...RULED_GRID_PROPS} />
            <XAxis
              dataKey="periodKey"
              ticks={xTicks}
              {...DATE_XAXIS_PROPS}
              tick={<DateAxisTick ticks={xTicks} />}
            />
            <YAxis
              tick={AXIS_TICK_STYLE}
              tickFormatter={(v) => `${formatSmartNumber(Number(v))}h`}
            />
            <Tooltip content={paperTooltip((v) => `${formatSmartNumber(v)}h`)} />
            <Area
              type="monotone"
              dataKey="cumulativeHours"
              name="Actual hours"
              stroke="var(--ink-accent)"
              strokeWidth={2.2}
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
                strokeWidth={1.6}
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
