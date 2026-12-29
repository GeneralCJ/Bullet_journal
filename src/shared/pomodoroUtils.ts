import type {
  PomodoroDailyRollup,
  PomodoroRuntimeState,
  PomodoroSoundStyle,
} from "../db/types";

export const POMODORO_MIN_FINISH_EARLY_SECONDS = 60;

export const POMODORO_SETTINGS_KEYS = {
  FOCUS_MINUTES: "pomodoro_focus_minutes",
  BREAK_MINUTES: "pomodoro_break_minutes",
  AUTO_SWITCH: "pomodoro_auto_switch",
  SOUND_ENABLED: "pomodoro_sound_enabled",
  SOUND_STYLE: "pomodoro_sound_style",
  LABEL: "pomodoro_label",
} as const;

export const POMODORO_SOUND_STYLE_OPTIONS: Array<{
  id: PomodoroSoundStyle;
  label: string;
}> = [
  { id: "desk-bell", label: "Desk Bell" },
  { id: "singing-bowl", label: "Singing Bowl" },
  { id: "zen-chime", label: "Zen Chime" },
  { id: "gentle-bell", label: "Gentle Bell" },
];

export function normalizePomodoroSoundStyle(
  raw: string | null | undefined
): PomodoroSoundStyle {
  if (
    raw === "desk-bell" ||
    raw === "singing-bowl" ||
    raw === "zen-chime" ||
    raw === "gentle-bell"
  ) {
    return raw;
  }
  return "desk-bell";
}

export function clampPomodoroMinutes(
  raw: number,
  fallback: number,
  min = 1,
  max = 180
): number {
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

export function computeRemainingSeconds(
  state: PomodoroRuntimeState,
  nowMs = Date.now()
): number {
  if (state.status === "running" && state.targetEndEpochMs !== null) {
    const remainingMs = state.targetEndEpochMs - nowMs;
    if (remainingMs <= 0) return 0;
    const secs = Math.ceil(remainingMs / 1000);
    return state.plannedSeconds > 0 ? Math.min(secs, state.plannedSeconds) : secs;
  }
  if (state.status === "paused" && state.pausedRemainingSec !== null) {
    const secs = Math.max(0, Math.round(state.pausedRemainingSec));
    return state.plannedSeconds > 0 ? Math.min(secs, state.plannedSeconds) : secs;
  }
  const mins =
    state.phase === "focus" ? state.focusMinutes : state.breakMinutes;
  return Math.max(60, Math.round(mins) * 60);
}

export function computeElapsedFocusSeconds(
  state: PomodoroRuntimeState,
  nowMs = Date.now()
): number {
  if (state.phase !== "focus" || state.status === "idle") return 0;
  const remaining = computeRemainingSeconds(state, nowMs);
  return Math.max(0, state.plannedSeconds - remaining);
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatStudyDuration(totalSeconds: number): string {
  const totalMinutes = Math.floor(Math.max(0, totalSeconds) / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatCompactStudyBadge(
  totalSeconds: number,
  completedRounds: number
): string {
  const dur = formatStudyDuration(totalSeconds);
  const rndUnit = completedRounds === 1 ? "rnd" : "rnds";
  return `${dur} · ${completedRounds} ${rndUnit}`;
}

export function summarizePomodoroRollups(
  rollups: ReadonlyArray<PomodoroDailyRollup>
): { totalFocusSeconds: number; totalCompletedRounds: number } {
  let totalFocusSeconds = 0;
  let totalCompletedRounds = 0;
  for (const r of rollups) {
    totalFocusSeconds += r.focusSeconds;
    totalCompletedRounds += r.completedRounds;
  }
  return { totalFocusSeconds, totalCompletedRounds };
}
