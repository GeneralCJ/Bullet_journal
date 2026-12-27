import type { SparklinePoint } from "../../db/repositories/analyticsRepo";

const W = 56;
const H = 18;

interface HabitSparklineProps {
  points: SparklinePoint[];
  /** Tick style for boolean / avoid habits, polyline for everything else. */
  variant: "ticks" | "line";
  isAvoid: boolean;
  label: string;
}

/** Pure-SVG 30-day sparkline: no chart library, so it is cheap to render on every card. */
export function HabitSparkline({
  points,
  variant,
  isAvoid,
  label,
}: HabitSparklineProps) {
  if (points.every((p) => p.value === null)) return null;
  const n = Math.max(1, points.length);
  const step = W / n;

  return (
    <svg
      role="img"
      aria-label={label}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      className="shrink-0"
    >
      {variant === "ticks" ? (
        points.map((p, i) => {
          const logged = p.value !== null;
          const color =
            p.met === true
              ? "var(--ink-green-deep)"
              : p.met === false && isAvoid
                ? "var(--ink-red-deep)"
                : "var(--paper-rule)";
          const h = logged && (p.met === true || isAvoid) ? H - 2 : 4;
          return (
            <rect
              key={p.date}
              x={i * step + step * 0.15}
              y={H - h}
              width={Math.max(1, step * 0.7)}
              height={h}
              fill={color}
            />
          );
        })
      ) : (
        <LineBody points={points} step={step} />
      )}
    </svg>
  );
}

function LineBody({
  points,
  step,
}: {
  points: SparklinePoint[];
  step: number;
}) {
  const vals = points
    .map((p) => p.value)
    .filter((v): v is number => v !== null);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo;
  const pad = 2;
  const y = (v: number) =>
    span === 0 ? H / 2 : H - pad - ((v - lo) / span) * (H - pad * 2);

  let d = "";
  let pen = false; // false = next point starts a new subpath (gap on null)
  let last: { x: number; y: number } | null = null;
  points.forEach((p, i) => {
    if (p.value === null) {
      pen = false;
      return;
    }
    const x = i * step + step / 2;
    const yy = y(p.value);
    d += `${pen ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)}`;
    pen = true;
    last = { x, y: yy };
  });
  const dot = last as { x: number; y: number } | null;

  return (
    <>
      <path
        d={d}
        fill="none"
        stroke="var(--ink-accent)"
        strokeWidth={1.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {dot && <circle cx={dot.x} cy={dot.y} r={1.8} fill="var(--ink-accent)" />}
    </>
  );
}
