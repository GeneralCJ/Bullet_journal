import { describe, expect, it } from "vitest";
import type { PomodoroRuntimeState } from "../db/types";
import {
  clampPomodoroMinutes,
  computeElapsedFocusSeconds,
  computeRemainingSeconds,
  formatCountdownMMSS,
  formatStudyDuration,
  formatCompactStudyBadge,
  normalizePomodoroSoundStyle,
  summarizePomodoroRollups,
} from "./pomodoroUtils";

function makeState(
  overrides: Partial<PomodoroRuntimeState> = {}
): PomodoroRuntimeState {
  return {
    status: "idle",
    phase: "focus",
    focusMinutes: 25,
    breakMinutes: 5,
    autoSwitch: true,
    soundEnabled: true,
    soundStyle: "desk-bell",
    label: "",
    plannedSeconds: 1500,
    phaseStartedEpochMs: null,
    targetEndEpochMs: null,
    pausedRemainingSec: null,
    startedAtIso: null,
    ...overrides,
  };
}

describe("pomodoroUtils", () => {
  it("clamps focus and break minutes cleanly to valid bounds", () => {
    expect(clampPomodoroMinutes(0, 25)).toBe(1);
    expect(clampPomodoroMinutes(240, 25)).toBe(180);
    expect(clampPomodoroMinutes(Number.NaN, 25)).toBe(25);
    expect(clampPomodoroMinutes(45.6, 25)).toBe(46);
  });

  it("computes remaining seconds from wall-clock timestamp when running, paused, or idle", () => {
    const idleState = makeState({ status: "idle", phase: "focus", focusMinutes: 40 });
    expect(computeRemainingSeconds(idleState, 1_000_000)).toBe(2400);

    const pausedState = makeState({ status: "paused", pausedRemainingSec: 715 });
    expect(computeRemainingSeconds(pausedState, 1_000_000)).toBe(715);

    const runningState = makeState({
      status: "running",
      targetEndEpochMs: 1_000_000 + 95_200,
    });
    expect(computeRemainingSeconds(runningState, 1_000_000)).toBe(96);
    expect(computeRemainingSeconds(runningState, 1_200_000)).toBe(0);
  });

  it("clamps active remaining seconds to plannedSeconds", () => {
    const running = makeState({
      status: "running",
      plannedSeconds: 1500,
      targetEndEpochMs: 1_000_000 + 5_000_000,
    });
    expect(computeRemainingSeconds(running, 1_000_000)).toBe(1500);
    const paused = makeState({
      status: "paused",
      plannedSeconds: 1500,
      pausedRemainingSec: 9000,
    });
    expect(computeRemainingSeconds(paused, 1_000_000)).toBe(1500);
  });

  it("computes elapsed focus seconds accurately for Finish Early logging", () => {
    const running = makeState({
      status: "running",
      phase: "focus",
      plannedSeconds: 3000,
      targetEndEpochMs: 1_000_000 + 1_080_000, // 18m left -> 32m elapsed
    });
    expect(computeElapsedFocusSeconds(running, 1_000_000)).toBe(1920);

    const paused = makeState({
      status: "paused",
      phase: "focus",
      plannedSeconds: 1500,
      pausedRemainingSec: 900,
    });
    expect(computeElapsedFocusSeconds(paused, 1_000_000)).toBe(600);

    const breakPhase = makeState({ status: "running", phase: "break" });
    expect(computeElapsedFocusSeconds(breakPhase, 1_000_000)).toBe(0);
  });

  it("formats MM:SS countdowns, Xh Ym study durations, and compact badges", () => {
    expect(formatCountdownMMSS(0)).toBe("00:00");
    expect(formatCountdownMMSS(65)).toBe("01:05");
    expect(formatCountdownMMSS(3600)).toBe("60:00");

    expect(formatStudyDuration(0)).toBe("0m");
    expect(formatStudyDuration(1800)).toBe("30m");
    expect(formatStudyDuration(5400)).toBe("1h 30m");
    expect(formatStudyDuration(7200)).toBe("2h");

    expect(formatCompactStudyBadge(5400, 3)).toBe("1h 30m · 3 rnds");
    expect(formatCompactStudyBadge(1500, 1)).toBe("25m · 1 rnd");
  });

  it("summarizes multi-day pomodoro rollups cleanly", () => {
    const summary = summarizePomodoroRollups([
      { logDate: "2026-12-08", focusSeconds: 3000, completedRounds: 2 },
      { logDate: "2026-12-09", focusSeconds: 1920, completedRounds: 0 },
    ]);
    expect(summary).toEqual({
      totalFocusSeconds: 4920,
      totalCompletedRounds: 2,
    });
  });

  it("normalizes bell sound styles cleanly with desk-bell default", () => {
    expect(normalizePomodoroSoundStyle("singing-bowl")).toBe("singing-bowl");
    expect(normalizePomodoroSoundStyle("zen-chime")).toBe("zen-chime");
    expect(normalizePomodoroSoundStyle("gentle-bell")).toBe("gentle-bell");
    expect(normalizePomodoroSoundStyle("unknown")).toBe("desk-bell");
    expect(normalizePomodoroSoundStyle(null)).toBe("desk-bell");
  });
});
