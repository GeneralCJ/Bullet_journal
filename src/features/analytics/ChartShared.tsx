import type { ReactElement, ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import { PaperTooltip, type TooltipPayloadItem } from "./PaperTooltip";

export const AXIS_TICK_STYLE = {
  fontFamily: "var(--font-mono)",
  fontSize: 11,
  fill: "var(--ink-secondary)",
};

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
        label={props.label}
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
  heightClass?: string;
  actions?: ReactNode;
  children: ReactElement;
}

/** Titled, fixed-height chart slot so every chart shares the same paper chrome. */
export function ChartCard({
  title,
  subtitle,
  heightClass = "h-64",
  actions,
  children,
}: ChartCardProps) {
  return (
    <div className="w-full">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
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
