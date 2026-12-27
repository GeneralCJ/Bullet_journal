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
  HATCH_FILL,
  HatchPatternDefs,
  NoDataNote,
  RULED_GRID_PROPS,
  paperTooltip,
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
      heightClass="h-48"
    >
      <BarChart data={data}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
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
  const rollingKey =
    range === "1M"
      ? "rolling7dPercent"
      : range === "6M"
        ? "rolling4wPercent"
        : "rolling3mPercent";
  const rollingName =
    range === "1M" ? "7d rolling" : range === "6M" ? "4w rolling" : "3m rolling";
  const data = points.map((p) => ({
    ...p,
    meta: p.isPartial
      ? `${p.metDays} / ${p.totalDays} days tracked · partial`
      : `${p.metDays} / ${p.totalDays} days tracked`,
  }));
  if (!data.some((p) => p[rollingKey] !== null || p.adherencePercent !== null)) {
    return <NoDataNote />;
  }

  return (
    <ChartCard
      title={`Completion % (${rollingName})`}
      subtitle="Unlogged tracked days count as missed; gaps mean nothing was tracked yet."
    >
      <ComposedChart data={data}>
        <HatchPatternDefs />
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
        <YAxis domain={[0, 100]} tick={AXIS_TICK_STYLE} unit="%" />
        <Tooltip content={paperTooltip(pct)} />
        {range !== "1M" && (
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
        <Line
          type="monotone"
          dataKey={rollingKey}
          name={rollingName}
          stroke="var(--ink-green-deep)"
          strokeWidth={2.2}
          dot={range === "1M" ? false : { r: 2.5 }}
          connectNulls={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* Avoid habits                                                        */
/* ------------------------------------------------------------------ */

function AvoidSawtooth({ streak }: { streak: AvoidStreakPoint[] }) {
  const logged = streak.some((s) => s.status !== "unlogged");
  if (!logged) return <NoDataNote>No check-ins in this window yet.</NoDataNote>;
  const slips = streak.filter((s) => s.status === "slipped");
  const data = streak.map((s) => ({
    ...s,
    meta: s.status === "slipped" ? "Slipped" : s.status === "clean" ? "Stayed clean" : "No check-in",
  }));

  return (
    <ChartCard
      title="Clean streak (days)"
      subtitle="Climbs on each clean day, drops to 0 on a slip (✕); gaps are unlogged days."
    >
      <AreaChart data={data}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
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
            x={s.label}
            y={0}
            r={4}
            fill="var(--ink-red-deep)"
            stroke="none"
            ifOverflow="visible"
            label={{
              value: "✕",
              position: "top",
              fill: "var(--ink-red-deep)",
              fontSize: 12,
            }}
          />
        ))}
      </AreaChart>
    </ChartCard>
  );
}

function AvoidRates({ points }: { points: BooleanTrendPoint[] }) {
  if (!points.some((p) => p.cleanRatePercent !== null || p.checkInRatePercent !== null)) {
    return <NoDataNote />;
  }
  const data = points.map((p) => ({
    ...p,
    meta: `${p.metDays} clean / ${p.loggedDays} logged / ${p.totalDays} days${
      p.isPartial ? " · partial" : ""
    }`,
  }));
  return (
    <ChartCard
      title="Clean rate vs check-in rate"
      subtitle="Clean rate = clean ÷ logged days. Check-in rate = logged ÷ tracked days."
    >
      <LineChart data={data}>
        <CartesianGrid {...RULED_GRID_PROPS} />
        <XAxis dataKey="label" tick={AXIS_TICK_STYLE} />
        <YAxis domain={[0, 100]} tick={AXIS_TICK_STYLE} unit="%" />
        <Tooltip content={paperTooltip(pct)} />
        <Line
          type="monotone"
          dataKey="cleanRatePercent"
          name="Clean rate"
          stroke="var(--ink-green-deep)"
          strokeWidth={2.2}
          dot={{ r: 2.5 }}
          connectNulls={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="checkInRatePercent"
          name="Check-in rate"
          stroke="var(--ink-accent)"
          strokeWidth={1.6}
          strokeDasharray="4 3"
          dot={{ r: 2 }}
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
          <AvoidSawtooth streak={avoidStreak} />
          {range !== "1M" && <AvoidRates points={points} />}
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
