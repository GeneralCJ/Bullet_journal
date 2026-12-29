import type { ReactElement, ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import type { AnalyticsRange } from "../../shared/analyticsUtils";
import { MONTH_SHORT_NAMES } from "../../shared/calendarUtils";
import { PaperTooltip, type TooltipPayloadItem } from "./PaperTooltip";

export const AXIS_TICK_STYLE = {
  fontFamily: "var(--font-mono)",
  fontSize: 11,
  fill: "var(--ink-secondary)",
};

export const DEFAULT_CHART_MARGIN = {
  top: 16,
  right: 22,
  left: 6,
  bottom: 4,
} as const;

export const DATE_XAXIS_PROPS = {
  height: 40,
  tickLine: false,
  interval: 0 as const,
  axisLine: { stroke: "var(--paper-rule-strong)" },
} as const;

/** Ruled-paper grid: horizontal rules only. Spread onto <CartesianGrid />. */
export const RULED_GRID_PROPS = {
  stroke: "var(--paper-rule)",
  strokeDasharray: "3 3",
  vertical: false,
} as const;

export const HATCH_FILL = "url(#bujo-hatch)";

/** Place once inside a chart; partial buckets use fill={HATCH_FILL}. */
export function HatchPatternDefs() {
  return (
    <defs>
      <pattern
        id="bujo-hatch"
        patternUnits="userSpaceOnUse"
        width="6"
        height="6"
        patternTransform="rotate(45)"
      >
        <line
          x1="0"
          y1="0"
          x2="0"
          y2="6"
          stroke="var(--paper-rule-strong)"
          strokeWidth="2.5"
        />
      </pattern>
    </defs>
  );
}

/** Semantic cell colour for a goal result; null = no verdict. */
export function goalColor(
  goalMet: boolean | null,
  neutral = "var(--ink-accent)"
): string {
  if (goalMet === null) return neutral;
  return goalMet ? "var(--ink-green-deep)" : "var(--ink-red-soft)";
}

/** Splits YYYY-MM-DD into day over month ("2" / "Nov"), or YYYY-MM into month over year. */
export function formatStackedDateParts(
  key: string,
  prevKey?: string | null
): { top: string; bottom: string } {
  const fullMatch = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (fullMatch) {
    const year = fullMatch[1];
    const monthIdx = Number(fullMatch[2]) - 1;
    const day = String(Number(fullMatch[3]));
    const month = MONTH_SHORT_NAMES[monthIdx] ?? fullMatch[2];
    const prevYear = prevKey?.slice(0, 4);
    const showYear = Boolean(prevYear && prevYear !== year);
    return {
      top: day,
      bottom: showYear ? `${month} '${year.slice(2)}` : month,
    };
  }

  const monthMatch = key.match(/^(\d{4})-(\d{2})$/);
  if (monthMatch) {
    const year = monthMatch[1];
    const monthIdx = Number(monthMatch[2]) - 1;
    const month = MONTH_SHORT_NAMES[monthIdx] ?? monthMatch[2];
    const prevYear = prevKey?.slice(0, 4);
    const showYear = !prevKey || prevYear !== year || monthIdx === 0;
    return {
      top: month,
      bottom: showYear ? year : "",
    };
  }

  return { top: key, bottom: "" };
}

/** Friendly tooltip heading for YYYY-MM-DD ("2 Nov 2026") or YYYY-MM ("Nov 2026"). */
export function formatTooltipDateLabel(
  label: string | number | undefined
): string {
  const raw = String(label ?? "");
  const fullMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (fullMatch) {
    const month = MONTH_SHORT_NAMES[Number(fullMatch[2]) - 1] ?? fullMatch[2];
    return `${Number(fullMatch[3])} ${month} ${fullMatch[1]}`;
  }
  const monthMatch = raw.match(/^(\d{4})-(\d{2})$/);
  if (monthMatch) {
    const month = MONTH_SHORT_NAMES[Number(monthMatch[2]) - 1] ?? monthMatch[2];
    return `${month} ${monthMatch[1]}`;
  }
  return raw;
}

/** Selects airy, non-overlapping X-axis tick keys for 1M / 6M / 1Y series. */
export function pickDateTicks(keys: string[], range: AnalyticsRange): string[] {
  const n = keys.length;
  if (n === 0) return [];
  if (n <= 12) return keys;

  if (range === "1M") {
    const targetTicks = 7;
    const step = Math.max(1, Math.ceil((n - 1) / (targetTicks - 1)));
    const result: string[] = [];
    for (let i = 0; i < n; i += step) {
      result.push(keys[i]);
    }
    const lastIdx = n - 1;
    const prevIdx = keys.indexOf(result[result.length - 1]);
    if (lastIdx - prevIdx >= Math.max(2, Math.floor(step / 2))) {
      result.push(keys[lastIdx]);
    }
    return result;
  }

  // 6M / 1Y: prefer the first point inside each distinct calendar month.
  const monthStarts: string[] = [];
  let prevMonth = "";
  for (const key of keys) {
    const mk = key.slice(0, 7);
    if (mk !== prevMonth) {
      monthStarts.push(key);
      prevMonth = mk;
    }
  }

  const maxTicks = range === "6M" ? 8 : 12;
  if (monthStarts.length <= maxTicks) {
    return monthStarts;
  }

  const step = Math.ceil(monthStarts.length / maxTicks);
  return monthStarts.filter((_, idx) => idx % step === 0);
}

interface DateAxisTickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value?: string | number };
  ticks?: string[];
  formatKey?: (value: string | number) => string;
}

/** Two-line stacked SVG tick: day number ("2") above short month ("Nov"). */
export function DateAxisTick({
  x = 0,
  y = 0,
  payload,
  ticks,
  formatKey,
}: DateAxisTickProps) {
  const rawVal = payload?.value;
  if (rawVal === undefined || rawVal === null) return null;
  const key = formatKey ? formatKey(rawVal) : String(rawVal);
  const idx = ticks ? ticks.indexOf(key) : -1;
  const prevKey = idx > 0 ? ticks?.[idx - 1] ?? null : null;
  const { top, bottom } = formatStackedDateParts(key, prevKey);

  return (
    <g transform={`translate(${Number(x)},${Number(y)})`}>
      <text
        x={0}
        y={0}
        dy={13}
        textAnchor="middle"
        fill="var(--ink-primary)"
        fontFamily="var(--font-mono)"
        fontSize={11}
        fontWeight={500}
      >
        {top}
      </text>
      {bottom && (
        <text
          x={0}
          y={0}
          dy={26}
          textAnchor="middle"
          fill="var(--ink-muted)"
          fontFamily="var(--font-mono)"
          fontSize={10}
        >
          {bottom}
        </text>
      )}
    </g>
  );
}

export function targetLineLabel(text: string) {
  return {
    value: text,
    position: "insideTopRight" as const,
    fill: "var(--ink-green-deep)",
    fontSize: 10,
    fontFamily: "var(--font-mono)",
    dy: -14,
  };
}

export interface LegendItem {
  label: string;
  color: string;
  kind: "line" | "dashed" | "dot" | "bar" | "hatched" | "band" | "cross" | "gap";
}

export function ChartLegend({ items }: { items: LegendItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul
      aria-label="Chart legend"
      className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[10px]"
      style={{ color: "var(--ink-secondary)" }}
    >
      {items.map((item) => (
        <li key={`${item.kind}-${item.label}`} className="inline-flex items-center gap-1.5">
          {item.kind === "line" && (
            <span
              className="inline-block h-[2.5px] w-4 rounded-full"
              style={{ backgroundColor: item.color }}
            />
          )}
          {item.kind === "dashed" && (
            <span
              className="inline-block w-4 border-t-2 border-dashed"
              style={{ borderColor: item.color }}
            />
          )}
          {item.kind === "dot" && (
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: item.color }}
            />
          )}
          {item.kind === "bar" && (
            <span
              className="inline-block h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: item.color }}
            />
          )}
          {item.kind === "hatched" && (
            <span
              className="inline-block h-2.5 w-2.5 rounded-[2px] border"
              style={{
                borderColor: item.color,
                backgroundImage:
                  "repeating-linear-gradient(45deg, var(--paper-rule-strong) 0, var(--paper-rule-strong) 1.5px, transparent 1.5px, transparent 3.5px)",
              }}
            />
          )}
          {item.kind === "band" && (
            <span
              className="inline-block h-2.5 w-4 rounded-[2px]"
              style={{ backgroundColor: item.color, opacity: 0.25 }}
            />
          )}
          {item.kind === "cross" && (
            <span
              className="inline-block text-[11px] leading-none font-bold"
              style={{ color: item.color }}
            >
              ✕
            </span>
          )}
          {item.kind === "gap" && (
            <span
              className="inline-block h-2.5 w-3 rounded-[2px] border border-dashed"
              style={{ borderColor: item.color }}
            />
          )}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function paperTooltip(
  formatValue?: (val: number, name?: string) => string
) {
  return function PaperTooltipContent(props: {
    active?: boolean;
    label?: string | number;
    payload?: readonly TooltipPayloadItem[];
  }) {
    return (
      <PaperTooltip
        active={props.active}
        label={formatTooltipDateLabel(props.label)}
        payload={props.payload}
        formatValue={formatValue}
      />
    );
  };
}

export function NoDataNote({ children }: { children?: ReactNode }) {
  return (
    <div
      className="rounded border border-dashed px-3 py-6 text-center text-xs"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule-strong)",
        color: "var(--ink-muted)",
      }}
    >
      {children ?? "Not enough logs in this period to draw a chart yet."}
    </div>
  );
}

interface ChartCardProps {
  title: string;
  subtitle?: string;
  legend?: LegendItem[];
  heightClass?: string;
  actions?: ReactNode;
  children: ReactElement;
}

/** Titled, fixed-height chart slot so every chart shares the same paper chrome. */
export function ChartCard({
  title,
  subtitle,
  legend,
  heightClass = "h-64",
  actions,
  children,
}: ChartCardProps) {
  return (
    <div className="w-full">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p
            className="text-xs font-medium"
            style={{ color: "var(--ink-secondary)" }}
          >
            {title}
          </p>
          {subtitle && (
            <p
              className="font-mono text-[10px]"
              style={{ color: "var(--ink-muted)" }}
            >
              {subtitle}
            </p>
          )}
          {legend && <ChartLegend items={legend} />}
        </div>
        {actions}
      </div>
      <div className={`${heightClass} w-full`}>
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface ToggleProps<T extends string> {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function SegmentedToggle<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: ToggleProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex rounded-md border p-0.5"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className="rounded px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors"
          style={{
            backgroundColor:
              value === o.value ? "var(--btn-primary-bg)" : "transparent",
            color:
              value === o.value ? "var(--btn-primary-fg)" : "var(--ink-muted)",
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
