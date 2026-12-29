import type { DayScoreResult, DayScoreValue } from "../db/types";

export const DAY_SCORE_COLORS: Record<DayScoreValue, string> = {
  [-2]: "var(--ink-red-deep)",
  [-1]: "var(--ink-red-soft)",
  [0]: "var(--ink-neutral)",
  [1]: "var(--ink-green-soft)",
  [2]: "var(--ink-green-deep)",
};

export interface DayScoreInput {
  completedTasks: number;
  totalTasks: number;
  overrideScore: DayScoreValue | null;
}

/**
 * Computes the Bullet Journal Red/Green Day Quality score.
 * Manual overrides take precedence while preserving task completion percentage.
 */
export function calculateDayScore({
  completedTasks,
  totalTasks,
  overrideScore,
}: DayScoreInput): DayScoreResult {
  const safeTotal = Math.max(0, totalTasks);
  const safeCompleted = Math.min(Math.max(0, completedTasks), safeTotal);
  const rawPercent = safeTotal === 0 ? null : (safeCompleted / safeTotal) * 100;
  const percent = rawPercent === null ? null : Math.round(rawPercent);

  if (overrideScore !== null) {
    return {
      score: overrideScore,
      source: "manual",
      percent,
      completedTasks: safeCompleted,
      totalTasks: safeTotal,
    };
  }

  if (percent === null) {
    return {
      score: 0,
      source: "auto",
      percent: null,
      completedTasks: 0,
      totalTasks: 0,
    };
  }

  let score: DayScoreValue;
  if (percent <= 25) {
    score = -2;
  } else if (percent <= 50) {
    score = -1;
  } else if (percent <= 75) {
    score = 1;
  } else {
    score = 2;
  }

  return {
    score,
    source: "auto",
    percent,
    completedTasks: safeCompleted,
    totalTasks: safeTotal,
  };
}
