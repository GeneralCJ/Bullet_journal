import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceDot,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  AvoidStreakPoint,
  BooleanTrendPoint,
  WeekdayBreakdownPoint,
} from "../../db/repositories/analyticsRepo";
import type { AnalyticsRange } from "../../shared/analyticsUtils";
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
  paperTooltip,
  pickDateTicks,
  type LegendItem,
} from "./ChartShared";

const pct = (v: number) => `${v}%`;

/* ------------------------------------------------------------------ */
/* Weekday breakdown (boolean / count / duration)                      */
/* ------------------------------------------------------------------ */

interface WeekdayChartProps {
  points: WeekdayBreakdownPoint[];
  /** percent = met %, value = avg on logged days, slips = slip histogram. */
  mode: "percent" | "value" | "slips";
  title?: string;
  formatValue?: (v: number) => string;
}

export function WeekdayBreakdownChart({
  points,
  mode,
  title,
  formatValue,
}: WeekdayChartProps) {
  const hasData = points.some((p) => p.loggedDays > 0);
  if (!hasData) return <NoDataNote>No weekday data yet.</NoDataNote>;

  const key =
    mode === "percent" ? "metPercent" : mode === "value" ? "avgValue" : "slipCount";
  const data = points.map((p) => ({
    ...p,
    meta:
      mode === "slips"
        ? `${p.slipCount} slips / ${p.loggedDays} logged`
        : `${p.metDays} / ${p.totalDays} days met · ${p.loggedDays} logged`,
  }));
  const fmt =
    mode === "percent" ? pct : mode === "slips" ? (v: number) => `${v}` : formatValue;

  const legend: LegendItem[] =
    mode === "slips"
      ? [{ kind: "bar", color: "var(--ink-red-deep)", label: "Slip count" }]
      : mode === "percent"
        ? [{ kind: "bar", color: "var(--ink-green-deep)", label: "Days goal met %" }]
        : [{ kind: "bar", color: "var(--ink-accent)", label: "Average on logged days" }];

  return (
    <ChartCard
      title={
        title ??
        (mode === "slips"
          ? "Slips by weekday"
          : mode === "percent"
            ? "Goal met by weekday"
            : "Average on logged days by weekday")
      }
      legend={legend}
      heightClass="h-48"
    >
      <BarChart data={data} margin={DEFAULT_CHART_MARGIN}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} tickLine={false} />
        <YAxis
          tick={AXIS_TICK_STYLE}
          allowDecimals={mode === "value"}
          domain={mode === "percent" ? [0, 100] : [0, "auto"]}
          unit={mode === "percent" ? "%" : undefined}
        />
        <Tooltip content={paperTooltip(fmt)} />
        <Bar
          dataKey={key}
          name={mode === "slips" ? "Slips" : mode === "percent" ? "Met" : "Avg"}
          radius={[3, 3, 0, 0]}
          isAnimationActive={false}
        >
          {data.map((d) => (
            <Cell
              key={d.dow}
              fill={
                mode === "slips"
                  ? "var(--ink-red-deep)"
                  : mode === "percent"
                    ? "var(--ink-green-deep)"
                    : "var(--ink-accent)"
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* Build habits                                                        */
/* ------------------------------------------------------------------ */

function BuildTrend({
  range,
  points,
}: {
  range: AnalyticsRange;
  points: BooleanTrendPoint[];
}) {
  const is1M = range === "1M";
  const data = points.map((p) => ({
    ...p,
    dailyBar: p.value === 1 ? 100 : p.value === 0 ? 6 : null,
    meta: is1M
      ? p.value === 1
        ? "Completed"
        : p.value === 0
          ? "Missed"
          : "Not logged"
      : p.isPartial
        ? `${p.metDays} / ${p.totalDays} days tracked · partial`
        : `${p.metDays} / ${p.totalDays} days tracked`,
  }));
  if (!data.some((p) => (is1M ? p.dailyBar !== null : p.adherencePercent !== null))) {
    return <NoDataNote />;
  }

  const xTicks = pickDateTicks(
    data.map((p) => p.periodKey),
    range
  );
  const hasPartial = !is1M && data.some((p) => p.isPartial);

  const legend: LegendItem[] = [
    ...(is1M
      ? [
          { kind: "bar" as const, color: "var(--ink-green-deep)", label: "Completed" },
          { kind: "bar" as const, color: "var(--ink-red-soft)", label: "Missed" },
        ]
      : [
          {
            kind: "bar" as const,
            color: "var(--ink-green-soft)",
            label: range === "6M" ? "Weekly completion %" : "Monthly completion %",
          },
        ]),
    ...(hasPartial
      ? [{ kind: "hatched" as const, color: "var(--ink-green-deep)", label: "Partial period" }]
      : []),
    { kind: "gap", color: "var(--paper-rule-strong)", label: "Not tracked yet" },
  ];

  return (
    <ChartCard
      title="Completion %"
      subtitle="Unlogged tracked days count as missed."
      legend={legend}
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
        <YAxis domain={[0, 100]} tick={AXIS_TICK_STYLE} unit="%" />
        <Tooltip
          content={paperTooltip(is1M ? (v: number) => (v >= 100 ? "Done" : "Missed") : pct)}
        />
        {is1M && (
          <Bar
            dataKey="dailyBar"
            name="Day"
            radius={[3, 3, 0, 0]}
            isAnimationActive={false}
          >
            {data.map((p) => (
              <Cell
                key={p.periodKey}
                fill={p.value === 1 ? "var(--ink-green-deep)" : "var(--ink-red-soft)"}
              />
            ))}
          </Bar>
        )}
        {!is1M && (
          <Bar
            dataKey="adherencePercent"
            name="Period completion"
            radius={[3, 3, 0, 0]}
            isAnimationActive={false}
          >
            {data.map((p) => (
              <Cell
                key={p.periodKey}
                fill={p.isPartial ? HATCH_FILL : "var(--ink-green-soft)"}
                stroke={p.isPartial ? "var(--ink-green-deep)" : "none"}
              />
            ))}
          </Bar>
        )}
      </ComposedChart>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* Avoid habits                                                        */
/* ------------------------------------------------------------------ */

function AvoidSawtooth({
  range,
  streak,
}: {
  range: AnalyticsRange;
  streak: AvoidStreakPoint[];
}) {
  const logged = streak.some((s) => s.status !== "unlogged");
  if (!logged) return <NoDataNote>No check-ins in this window yet.</NoDataNote>;
  const slips = streak.filter((s) => s.status === "slipped");
  const data = streak.map((s) => ({
    ...s,
    meta:
      s.status === "slipped"
        ? "Slipped"
        : s.status === "clean"
          ? "Stayed clean"
          : "No check-in",
  }));

  const xTicks = pickDateTicks(
    data.map((s) => s.logDate),
    range
  );

  const legend: LegendItem[] = [
    { kind: "line", color: "var(--ink-green-deep)", label: "Clean streak (days)" },
    { kind: "cross", color: "var(--ink-red-deep)", label: "Slipped (resets to 0)" },
    { kind: "gap", color: "var(--paper-rule-strong)", label: "No check-in (gap)" },
  ];

  return (
    <ChartCard
      title="Clean streak (days)"
      subtitle="Climbs on each clean check-in and resets to 0 on a slip."
      legend={legend}
      heightClass="h-72"
    >
      <AreaChart data={data} margin={DEFAULT_CHART_MARGIN}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis
          dataKey="logDate"
          ticks={xTicks}
          {...DATE_XAXIS_PROPS}
          tick={<DateAxisTick ticks={xTicks} />}
        />
        <YAxis tick={AXIS_TICK_STYLE} allowDecimals={false} domain={[0, "auto"]} />
        <Tooltip content={paperTooltip((v) => `${v}d`)} />
        <Area
          type="stepAfter"
          dataKey="cleanStreak"
          name="Clean streak"
          stroke="var(--ink-green-deep)"
          strokeWidth={2}
          fill="var(--ink-green-deep)"
          fillOpacity={0.16}
          connectNulls={false}
          dot={false}
          isAnimationActive={false}
        />
        {slips.map((s) => (
          <ReferenceDot
            key={s.logDate}
            x={s.logDate}
            y={0}
            r={0}
            fill="none"
            stroke="none"
            ifOverflow="visible"
            label={{
              value: "✕",
              position: "top",
              dy: -2,
              fill: "var(--ink-red-deep)",
              fontSize: 12,
              fontWeight: 700,
            }}
          />
        ))}
      </AreaChart>
    </ChartCard>
  );
}

function AvoidRates({
  range,
  points,
}: {
  range: AnalyticsRange;
  points: BooleanTrendPoint[];
}) {
  if (!points.some((p) => p.cleanRatePercent !== null || p.checkInRatePercent !== null)) {
    return <NoDataNote />;
  }
  const data = points.map((p) => ({
    ...p,
    meta: `${p.metDays} clean / ${p.loggedDays} logged / ${p.totalDays} days${
      p.isPartial ? " · partial" : ""
    }`,
  }));

  const xTicks = pickDateTicks(
    data.map((p) => p.periodKey),
    range
  );

  const legend: LegendItem[] = [
    { kind: "line", color: "var(--ink-green-deep)", label: "Clean rate (clean ÷ logged)" },
    { kind: "dashed", color: "var(--ink-accent)", label: "Check-in rate (logged ÷ tracked)" },
  ];

  return (
    <ChartCard
      title="Clean rate vs check-in rate"
      subtitle="Shows whether a high clean rate comes from skipping check-ins."
      legend={legend}
    >
      <LineChart data={data} margin={DEFAULT_CHART_MARGIN}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis
          dataKey="periodKey"
          ticks={xTicks}
          {...DATE_XAXIS_PROPS}
          tick={<DateAxisTick ticks={xTicks} />}
        />
        <YAxis domain={[0, 100]} tick={AXIS_TICK_STYLE} unit="%" />
        <Tooltip content={paperTooltip(pct)} />
        <Line
          type="monotone"
          dataKey="cleanRatePercent"
          name="Clean rate"
          stroke="var(--ink-green-deep)"
          strokeWidth={2.2}
          dot={{ r: 2.5, fill: "var(--ink-green-deep)" }}
          connectNulls={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="checkInRatePercent"
          name="Check-in rate"
          stroke="var(--ink-accent)"
          strokeWidth={1.8}
          strokeDasharray="4 3"
          dot={{ r: 2, fill: "var(--ink-accent)" }}
          connectNulls={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

interface BooleanChartsProps {
  isAvoid: boolean;
  range: AnalyticsRange;
  points: BooleanTrendPoint[];
  avoidStreak: AvoidStreakPoint[];
  weekday: WeekdayBreakdownPoint[];
}

export function BooleanCharts({
  isAvoid,
  range,
  points,
  avoidStreak,
  weekday,
}: BooleanChartsProps) {
  return (
    <div className="space-y-6">
      {isAvoid ? (
        <>
          <AvoidSawtooth range={range} streak={avoidStreak} />
          {range !== "1M" && <AvoidRates range={range} points={points} />}
          <WeekdayBreakdownChart points={weekday} mode="slips" />
        </>
      ) : (
        <>
          <BuildTrend range={range} points={points} />
          <WeekdayBreakdownChart points={weekday} mode="percent" />
        </>
      )}
    </div>
  );
}
