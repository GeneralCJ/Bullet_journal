import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  StackAnalytics,
  StackScatterEvent,
} from "../../db/repositories/analyticsRepo";
import {
  buildTimeAxisTicks,
  getAnalyticsDateBounds,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import { addDaysToDateKey } from "../../shared/dateUtils";
import { formatMinutes } from "../../shared/timeParser";
import {
  AXIS_TICK_STYLE,
  ChartCard,
  NoDataNote,
  RULED_GRID_PROPS,
  paperTooltip,
} from "./ChartShared";
import { PaperTooltip } from "./PaperTooltip";

const SERIES_COLORS = [
  "var(--ink-accent)",
  "var(--ink-green-deep)",
  "var(--ink-red-deep)",
  "var(--ink-secondary)",
  "var(--ink-green-soft)",
  "var(--ink-red-soft)",
];

const pct = (v: number) => `${v}%`;

interface StackChartsProps {
  range: AnalyticsRange;
  anchorDate: string;
  data: StackAnalytics;
}

export function StackCharts({ range, anchorDate, data }: StackChartsProps) {
  const bounds = useMemo(
    () => getAnalyticsDateBounds(range, anchorDate),
    [range, anchorDate]
  );

  const completion = data.dailyCompletionSeries;
  const hasCompletion = completion.some(
    (p) => p.ratioPercent !== null || p.rolling7dPercent !== null
  );

  const daily = data.itemAdherence.filter((i) => i.cadence === "daily");
  const periodic = data.itemAdherence.filter((i) => i.cadence === "periodic");

  const itemKeys = useMemo(
    () => Array.from(new Set(data.timeScatterEvents.map((e) => e.itemKey))),
    [data.timeScatterEvents]
  );
  const scatterTicks = useMemo(() => {
    const times = data.timeScatterEvents.map((e) => e.loggedAt);
    if (times.length === 0) return [];
    return buildTimeAxisTicks(Math.min(...times), Math.max(...times));
  }, [data.timeScatterEvents]);

  return (
    <div className="space-y-6">
      {hasCompletion ? (
        <ChartCard
          title="Daily completion %"
          subtitle="Share of daily items logged each day; bold line is the 7-day rolling average."
        >
          <LineChart data={completion}>
            <CartesianGrid {...RULED_GRID_PROPS} />
            <XAxis dataKey="label" tick={AXIS_TICK_STYLE} interval="preserveStartEnd" />
            <YAxis domain={[0, 100]} tick={AXIS_TICK_STYLE} unit="%" />
            <Tooltip content={paperTooltip(pct)} />
            <Line
              type="monotone"
              dataKey="ratioPercent"
              name="Daily"
              stroke="var(--ink-muted)"
              strokeWidth={1}
              dot={range === "1M" ? { r: 2.5, fill: "var(--ink-muted)" } : false}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="rolling7dPercent"
              name="7d rolling"
              stroke="var(--ink-accent)"
              strokeWidth={2.2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartCard>
      ) : (
        <NoDataNote />
      )}

      {daily.length > 0 && (
        <ChartCard
          title="Daily items · adherence %"
          subtitle="Days logged ÷ tracked days."
          heightClass={daily.length > 5 ? "h-72" : "h-56"}
        >
          <BarChart
            data={daily.map((i) => ({
              ...i,
              meta: `${i.daysLogged} days logged`,
            }))}
            layout="vertical"
            margin={{ left: 20, right: 20 }}
          >
            <CartesianGrid
              stroke="var(--paper-rule)"
              strokeDasharray="3 3"
              horizontal={false}
            />
            <XAxis type="number" domain={[0, 100]} unit="%" tick={AXIS_TICK_STYLE} />
            <YAxis
              type="category"
              dataKey="itemKey"
              tick={AXIS_TICK_STYLE}
              width={80}
            />
            <Tooltip content={paperTooltip(pct)} />
            <Bar
              dataKey="adherencePercent"
              name="Adherence"
              fill="var(--ink-green-deep)"
              radius={[0, 3, 3, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ChartCard>
      )}

      {periodic.length > 0 && (
        <div>
          <p
            className="mb-2 text-xs font-medium"
            style={{ color: "var(--ink-secondary)" }}
          >
            Periodic items · frequency
          </p>
          <div className="flex flex-wrap gap-2">
            {periodic.map((item) => (
              <span
                key={item.itemKey}
                className="rounded border px-2.5 py-1 font-mono text-xs"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-secondary)",
                }}
              >
                {item.itemKey}: {item.perWeekRate}× / wk
                <span style={{ color: "var(--ink-muted)" }}>
                  {" "}
                  ({item.daysLogged}d)
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {data.timeScatterEvents.length > 0 && (
        <ChartCard
          title="Time of day"
          subtitle="Each dot is one tap; colours are items."
          heightClass="h-64"
          actions={
            <div className="flex flex-wrap gap-2 font-mono text-[10px]">
              {itemKeys.map((k, i) => (
                <span key={k} style={{ color: SERIES_COLORS[i % SERIES_COLORS.length] }}>
                  ● {k}
                </span>
              ))}
            </div>
          }
        >
          <ScatterChart margin={{ left: 8, right: 16, top: 8 }}>
            <CartesianGrid {...RULED_GRID_PROPS} />
            <XAxis
              type="number"
              dataKey="dayIndex"
              domain={[0, Math.max(1, bounds.totalDays - 1)]}
              tick={AXIS_TICK_STYLE}
              tickFormatter={(v) =>
                addDaysToDateKey(bounds.startDate, Number(v)).slice(5)
              }
            />
            <YAxis
              type="number"
              dataKey="loggedAt"
              domain={[scatterTicks[0] ?? 0, scatterTicks[scatterTicks.length - 1] ?? 1440]}
              ticks={scatterTicks}
              tick={AXIS_TICK_STYLE}
              tickFormatter={(v) => formatMinutes(((Number(v) % 1440) + 1440) % 1440)}
            />
            <Tooltip
              content={(props) => {
                const ev = props.payload?.[0]?.payload as
                  | StackScatterEvent
                  | undefined;
                if (!props.active || !ev) return null;
                return (
                  <PaperTooltip
                    active
                    label={ev.dateKey}
                    payload={[
                      {
                        name: ev.itemKey,
                        value: ev.loggedAt,
                        payload: { note: ev.note },
                      },
                    ]}
                    formatValue={(v) => formatMinutes(v)}
                  />
                );
              }}
            />
            {itemKeys.map((k, i) => (
              <Scatter
                key={k}
                name={k}
                data={data.timeScatterEvents.filter((e) => e.itemKey === k)}
                fill={SERIES_COLORS[i % SERIES_COLORS.length]}
                isAnimationActive={false}
              />
            ))}
          </ScatterChart>
        </ChartCard>
      )}
    </div>
  );
}
