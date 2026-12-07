import type { DayScoreResult, DayScoreValue } from "../db/types";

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

  if (rawPercent === null) {
    return {
      score: 0,
      source: "auto",
      percent: null,
      completedTasks: 0,
      totalTasks: 0,
    };
  }

  let score: DayScoreValue;
  if (rawPercent <= 25) {
    score = -2;
  } else if (rawPercent <= 50) {
    score = -1;
  } else if (rawPercent <= 75) {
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
