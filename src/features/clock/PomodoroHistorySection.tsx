import { useMemo, useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getTodayDateKey, shiftDateKeyByYears } from "../../shared/dateUtils";
import {
  formatPomodoroTooltipHeading,
  pickPomodoroTicks,
  type PomodoroGranularity,
  type PomodoroHistoryBucket,
  type PomodoroHistoryRange,
  type PomodoroTimeUnit,
} from "../../shared/pomodoroAnalyticsUtils";
import { formatStudyDuration } from "../../shared/pomodoroUtils";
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
  type LegendItem,
} from "../analytics/ChartShared";
import { usePomodoroHistory } from "./usePomodoroHistory";

const RANGE_OPTIONS: Array<{ value: PomodoroHistoryRange; label: string }> = [
  { value: "1M", label: "1M" },
  { value: "3M", label: "3M" },
  { value: "6M", label: "6M" },
  { value: "1Y", label: "1Y" },
];

const UNIT_OPTIONS: Array<{ value: PomodoroTimeUnit; label: string }> = [
  { value: "min", label: "Min" },
  { value: "hr", label: "Hr" },
];

const GRANULARITY_LABEL: Record<PomodoroGranularity, string> = {
  day: "Daily bars",
  week: "Weekly totals",
  month: "Monthly totals",
};

const SYNC_ID = "pomodoro-history";

interface TipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}

function TipShell({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <div
      className="max-w-xs rounded-md border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule-strong)",
        color: "var(--ink-primary)",
      }}
    >
      <p
        className="mb-1 border-b pb-1 font-serif text-xs font-semibold"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        {heading}
      </p>
      <div className="space-y-0.5 font-mono text-[11px]">{children}</div>
    </div>
  );
}

function TipRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span style={{ color: "var(--ink-secondary)" }}>{label}:</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function sessionBreakdown(b: PomodoroHistoryBucket): string {
  return b.partialSessions > 0
    ? `${b.sessionCount} (${b.completedRounds} full · ${b.partialSessions} early)`
    : `${b.sessionCount}`;
}

function StatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div
      className="rounded-lg border p-3"
      style={{
        backgroundColor: "var(--paper-bg)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div
        className="font-mono text-[10px] uppercase tracking-wider"
        style={{ color: "var(--ink-muted)" }}
      >
        {label}
      </div>
      <div
        className="mt-0.5 font-mono text-xl font-semibold tabular-nums"
        style={{ color: "var(--ink-primary)" }}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px]" style={{ color: "var(--ink-secondary)" }}>
        {sub}
      </div>
    </div>
  );
}

export function PomodoroHistorySection() {
  const [range, setRange] = useState<PomodoroHistoryRange>("1M");
  const [unit, setUnit] = useState<PomodoroTimeUnit>("min");
  const [anchorDate, setAnchorDate] = useState(() => getTodayDateKey());

  const { bounds, series, summary, loading, error } = usePomodoroHistory(
    range,
    anchorDate
  );

  const today = getTodayDateKey();
  const anchorYear = Number(anchorDate.slice(0, 4));
  const canStepForward = anchorYear < Number(today.slice(0, 4));

  const stepYear = (delta: number) => {
    const next = shiftDateKeyByYears(anchorDate, delta);
    setAnchorDate(next > today ? today : next);
  };

  const keys = useMemo(() => series.map((b) => b.bucketKey), [series]);
  const xTicks = useMemo(() => pickPomodoroTicks(keys, range), [keys, range]);
  const hasPartialBucket = series.some((b) => b.isPartial);
  const hasEarly = summary.totalPartialSessions > 0;

  const focusLegend: LegendItem[] = [
    { label: "Focus time (actual duration)", color: "var(--ink-accent)", kind: "bar" },
    ...(hasPartialBucket
      ? [
          {
            label: "Partial period",
            color: "var(--ink-accent)",
            kind: "hatched",
          } as LegendItem,
        ]
      : []),
  ];
  const sessionLegend: LegendItem[] = [
    { label: "Full rounds", color: "var(--ink-green-deep)", kind: "bar" },
    { label: "Finished early", color: "var(--ink-neutral)", kind: "bar" },
  ];

  const totalValue =
    unit === "min"
      ? `${Math.round(summary.totalFocusSeconds / 60)}m`
      : `${(summary.totalFocusSeconds / 3600).toFixed(1)}h`;

  const sessionsSub =
    summary.totalSessions === 0
      ? "None yet"
      : hasEarly
        ? `${summary.totalCompletedRounds} full · ${summary.totalPartialSessions} early`
        : `${summary.totalCompletedRounds} full rounds`;

  const FocusTooltip = ({ active, payload }: TipProps) => {
    const b = payload?.[0]?.payload as PomodoroHistoryBucket | undefined;
    if (!active || !b) return null;
    return (
      <TipShell heading={formatPomodoroTooltipHeading(b.bucketKey, bounds.granularity)}>
        <TipRow
          label="Focus time"
          value={`${formatStudyDuration(b.focusSeconds)} (${
            unit === "min"
              ? `${Math.round(b.focusMinutes)} min`
              : `${b.focusHours.toFixed(2)} hr`
          })`}
        />
        <TipRow label="Sessions" value={sessionBreakdown(b)} />
        {b.avgSessionMinutes !== null && (
          <TipRow label="Avg / session" value={`${Math.round(b.avgSessionMinutes)}m`} />
        )}
        {b.isPartial && (
          <p className="text-[10px]" style={{ color: "var(--ink-muted)" }}>
            Partial period
          </p>
        )}
      </TipShell>
    );
  };

  const SessionsTooltip = ({ active, payload }: TipProps) => {
    const b = payload?.[0]?.payload as PomodoroHistoryBucket | undefined;
    if (!active || !b) return null;
    return (
      <TipShell heading={formatPomodoroTooltipHeading(b.bucketKey, bounds.granularity)}>
        <TipRow label="Sessions" value={String(b.sessionCount)} />
        <TipRow label="Full rounds" value={String(b.completedRounds)} />
        <TipRow label="Finished early" value={String(b.partialSessions)} />
        <TipRow label="Focus time" value={formatStudyDuration(b.focusSeconds)} />
      </TipShell>
    );
  };

  const empty = !loading && summary.totalSessions === 0;

  return (
    <section
      className="space-y-4 rounded-lg border p-5"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            className="font-serif text-lg font-medium"
            style={{ color: "var(--ink-primary)" }}
          >
            Focus History
          </h2>
          <p className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {bounds.startDate} to {bounds.endDate} · {GRANULARITY_LABEL[bounds.granularity]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 rounded-md border px-1 py-0.5 font-mono text-[11px]"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            <button
              type="button"
              aria-label="Previous year"
              onClick={() => stepYear(-1)}
              className="rounded px-1.5 hover:opacity-80"
            >
              ‹
            </button>
            <span className="tabular-nums">{anchorYear}</span>
            <button
              type="button"
              aria-label="Next year"
              disabled={!canStepForward}
              onClick={() => stepYear(1)}
              className="rounded px-1.5 hover:enabled:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ›
            </button>
          </div>
          <SegmentedToggle
            value={range}
            options={RANGE_OPTIONS}
            onChange={setRange}
            ariaLabel="History range"
          />
          <SegmentedToggle
            value={unit}
            options={UNIT_OPTIONS}
            onChange={setUnit}
            ariaLabel="Focus time unit"
          />
        </div>
      </div>

      {error && (
        <p className="text-xs" style={{ color: "var(--ink-red-deep)" }}>
          Could not load focus history: {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          label="Total Focus"
          value={totalValue}
          sub={`${formatStudyDuration(summary.totalFocusSeconds)} total`}
        />
        <StatTile
          label="Sessions"
          value={String(summary.totalSessions)}
          sub={sessionsSub}
        />
        <StatTile
          label="Avg / Session"
          value={formatStudyDuration(summary.avgSessionSeconds)}
          sub="from actual durations"
        />
        <StatTile
          label="Active Days"
          value={`${summary.activeDays}d`}
          sub={
            summary.activeDays > 0
              ? `avg ${formatStudyDuration(summary.avgPerActiveDaySeconds)}/day`
              : "no active days"
          }
        />
      </div>

      {empty ? (
        <NoDataNote>No focus sessions recorded in this period yet.</NoDataNote>
      ) : (
        <div className="space-y-5">
          <ChartCard
            title={unit === "min" ? "Focus time (minutes)" : "Focus time (hours)"}
            subtitle="Summed from each session's actual duration"
            legend={focusLegend}
            heightClass="h-64"
          >
            <BarChart data={series} margin={DEFAULT_CHART_MARGIN} syncId={SYNC_ID}>
              <HatchPatternDefs />
              <CartesianGrid {...RULED_GRID_PROPS} />
              <XAxis
                dataKey="bucketKey"
                ticks={xTicks}
                {...DATE_XAXIS_PROPS}
                tick={<DateAxisTick ticks={xTicks} />}
              />
              <YAxis
                tick={AXIS_TICK_STYLE}
                allowDecimals={unit === "hr"}
                tickFormatter={(v: number) =>
                  unit === "min" ? `${Math.round(v)}m` : `${v}h`
                }
              />
              <Tooltip content={FocusTooltip} cursor={{ fill: "var(--paper-rule)", opacity: 0.4 }} />
              <Bar
                dataKey={unit === "min" ? "focusMinutes" : "focusHours"}
                name="Focus time"
                fill="var(--ink-accent)"
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              >
                {series.map((b) => (
                  <Cell
                    key={b.bucketKey}
                    fill={b.isPartial ? HATCH_FILL : "var(--ink-accent)"}
                    stroke={b.isPartial ? "var(--ink-accent)" : undefined}
                    strokeWidth={b.isPartial ? 1 : 0}
                  />
                ))}
              </Bar>
            </BarChart>
          </ChartCard>

          <ChartCard
            title="Sessions"
            subtitle="Full rounds vs finished early"
            legend={sessionLegend}
            heightClass="h-48"
          >
            <BarChart data={series} margin={DEFAULT_CHART_MARGIN} syncId={SYNC_ID}>
              <CartesianGrid {...RULED_GRID_PROPS} />
              <XAxis
                dataKey="bucketKey"
                ticks={xTicks}
                {...DATE_XAXIS_PROPS}
                tick={<DateAxisTick ticks={xTicks} />}
              />
              <YAxis tick={AXIS_TICK_STYLE} allowDecimals={false} />
              <Tooltip content={SessionsTooltip} cursor={{ fill: "var(--paper-rule)", opacity: 0.4 }} />
              <Bar
                dataKey="completedRounds"
                name="Full rounds"
                stackId="sessions"
                fill="var(--ink-green-deep)"
                isAnimationActive={false}
              />
              <Bar
                dataKey="partialSessions"
                name="Finished early"
                stackId="sessions"
                fill="var(--ink-neutral)"
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartCard>
        </div>
      )}
    </section>
  );
}
