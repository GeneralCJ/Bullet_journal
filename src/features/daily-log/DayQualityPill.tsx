import { useEffect, useRef, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import type { DayScoreResult, DayScoreValue } from "../../db/types";

interface DayQualityPillProps {
  dayScore: DayScoreResult;
  onSelectOverride: (score: DayScoreValue | null) => Promise<void>;
}

const SCORE_COLORS: Record<DayScoreValue, string> = {
  [-2]: "var(--ink-red-deep)",
  [-1]: "var(--ink-red-soft)",
  [0]: "var(--ink-neutral)",
  [1]: "var(--ink-green-soft)",
  [2]: "var(--ink-green-deep)",
};

const SCORE_OPTIONS: Array<{
  value: DayScoreValue;
  label: string;
  hint: string;
}> = [
  { value: 2, label: "Strong (+2)", hint: "76–100%" },
  { value: 1, label: "Decent (+1)", hint: "51–75%" },
  { value: 0, label: "Rest / Neutral (0)", hint: "No penalty" },
  { value: -1, label: "Off-track (-1)", hint: "26–50%" },
  { value: -2, label: "Wasted (-2)", hint: "0–25%" },
];

export function DayQualityPill({
  dayScore,
  onSelectOverride,
}: DayQualityPillProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const summaryText =
    dayScore.totalTasks > 0 && dayScore.percent !== null
      ? `${dayScore.completedTasks}/${dayScore.totalTasks} · ${dayScore.percent}%`
      : "0 tasks";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors hover:opacity-90"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
          color: "var(--ink-primary)",
        }}
      >
        <span
          className="inline-block h-2.5 w-2.5 rounded-full border"
          style={{
            backgroundColor: SCORE_COLORS[dayScore.score],
            borderColor: "var(--paper-rule-strong)",
          }}
        />
        <span className="font-mono tabular-nums">{summaryText}</span>
        {dayScore.source === "manual" && (
          <span
            className="rounded px-1.5 py-0.5 text-[10px] tracking-wide uppercase"
            style={{
              backgroundColor: "var(--paper-surface)",
              color: "var(--ink-secondary)",
            }}
          >
            {dayScore.score === 0 ? "Rest" : "Manual"}
          </span>
        )}
        <SlidersHorizontal
          className="h-3 w-3"
          style={{ color: "var(--ink-muted)" }}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Day Quality Override"
          className="absolute right-0 z-30 mt-2 w-64 rounded-lg border p-3 shadow-md"
          style={{
            backgroundColor: "var(--paper-elevated)",
            borderColor: "var(--paper-rule-strong)",
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span
              className="text-xs font-semibold tracking-wide uppercase"
              style={{ color: "var(--ink-secondary)" }}
            >
              Day Quality Score
            </span>
            {dayScore.source === "manual" && (
              <button
                type="button"
                onClick={async () => {
                  await onSelectOverride(null);
                  setOpen(false);
                }}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-80"
                style={{ color: "var(--ink-accent)" }}
              >
                <RotateCcw className="h-3 w-3" />
                Auto
              </button>
            )}
          </div>

          <div className="space-y-1">
            {SCORE_OPTIONS.map((option) => {
              const isSelected =
                dayScore.source === "manual" && dayScore.score === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={async () => {
                    await onSelectOverride(option.value);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--paper-surface)"
                      : "transparent",
                    borderColor: isSelected
                      ? "var(--ink-accent)"
                      : "transparent",
                    color: "var(--ink-primary)",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full border"
                      style={{
                        backgroundColor: SCORE_COLORS[option.value],
                        borderColor: "var(--paper-rule-strong)",
                      }}
                    />
                    <span>{option.label}</span>
                  </span>
                  <span
                    className="font-mono text-[11px]"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {option.hint}
                  </span>
                </button>
              );
            })}
          </div>

          <p
            className="mt-2.5 border-t pt-2 text-[11px] leading-snug"
            style={{
              borderColor: "var(--paper-rule)",
              color: "var(--ink-muted)",
            }}
          >
            Auto flips green above 50% tasks completed. Manual override keeps
            your task counts intact.
          </p>
        </div>
      )}
    </div>
  );
}
