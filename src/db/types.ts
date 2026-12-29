export type EntryScope = "future" | "monthly" | "daily" | "weekly_goal";

export type EntryType = "task" | "event" | "note";

export type EntryStatus = "open" | "done" | "migrated" | "dropped";

export type DayScoreValue = -2 | -1 | 0 | 1 | 2;

export type MetricType =
  | "boolean"
  | "count"
  | "number"
  | "time"
  | "duration"
  | "stack";

export type HabitPolarity = "build" | "avoid";

export type PaperTheme = "light" | "dark";

export type DbChangeDomain =
  | "collections"
  | "entries"
  | "day_logs"
  | "monthly_meta"
  | "weekly_reviews"
  | "habits"
  | "settings"
  | "pomodoro"
  | "reminders"
  | "all";

export type ReminderRuleType =
  | "monthly_day"
  | "monthly_last_day"
  | "monthly_anytime"
  | "weekly_dow";

export type ReminderLogStatus = "done" | "skipped";

export interface RecurringReminder {
  id: string;
  title: string;
  rule_type: ReminderRuleType;
  day_of_month: number | null;
  day_of_week: number | null;
  starts_on: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface RecurringReminderLog {
  id: string;
  reminder_id: string;
  period_key: string;
  status: ReminderLogStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Collection {
  id: string;
  name: string;
  color: string;
  archived: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Entry {
  id: string;
  collection_id: string | null;
  scope: EntryScope;
  log_date: string;
  original_date: string;
  entry_type: EntryType;
  status: EntryStatus;
  migrated_count: number;
  start_time: number | null;
  end_time: number | null;
  content: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface DayLog {
  id: string;
  log_date: string;
  wnd_note: string;
  override_score: DayScoreValue | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface MonthlyMeta {
  id: string;
  month_key: string;
  future_theme: string;
  monthly_focus: string;
  problems_solutions: string;
  recurring_reminders: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface WeeklyReview {
  id: string;
  week_start_date: string;
  achieved_notes: string;
  missed_next_week_notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TrackerStackItem {
  key: string;
  label: string;
  cadence: "daily" | "periodic";
}

export interface TrackerConfig {
  habitPolarity?: HabitPolarity;
  targetDirection?: "gte" | "lte";
  isEveningRollover?: boolean;
  countdownDate?: string | null;
  countdownLabel?: string;
  stackItems?: TrackerStackItem[];
}

export interface Tracker {
  id: string;
  name: string;
  metric_type: MetricType;
  target_value: number | null;
  unit: string;
  config_json: string;
  show_in_widget: number;
  archived: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TrackerLog {
  id: string;
  tracker_id: string;
  log_date: string;
  value: number | null;
  note: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TrackerStackEvent {
  id: string;
  tracker_id: string;
  log_date: string;
  item_key: string;
  logged_at: number;
  note: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface AppSetting {
  key: string;
  value: string;
  updated_at: string;
}

export interface DayScoreResult {
  score: DayScoreValue;
  source: "auto" | "manual";
  percent: number | null;
  completedTasks: number;
  totalTasks: number;
}

export interface ParsedRapidInput {
  entryType: EntryType;
  startTime: number | null;
  endTime: number | null;
  content: string;
}

export type PomodoroMode = "focus" | "break";

export type PomodoroStatus = "idle" | "running" | "paused";

export type PomodoroSoundStyle =
  | "desk-bell"
  | "singing-bowl"
  | "zen-chime"
  | "gentle-bell";

export interface PomodoroSession {
  id: string;
  log_date: string;
  mode: PomodoroMode;
  label: string;
  planned_seconds: number;
  actual_seconds: number;
  completed_full_round: number;
  started_at: string;
  ended_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface PomodoroRuntimeState {
  status: PomodoroStatus;
  phase: PomodoroMode;
  focusMinutes: number;
  breakMinutes: number;
  autoSwitch: boolean;
  soundEnabled: boolean;
  soundStyle: PomodoroSoundStyle;
  label: string;
  plannedSeconds: number;
  phaseStartedEpochMs: number | null;
  targetEndEpochMs: number | null;
  pausedRemainingSec: number | null;
  startedAtIso: string | null;
}

export interface PomodoroCompletedEvent {
  sessionId: string;
  logDate: string;
  mode: PomodoroMode;
  label: string;
  plannedSeconds: number;
  actualSeconds: number;
  completedFullRound: boolean;
  startedAt: string;
  endedAt: string;
  nextPhaseStarted: boolean;
  soundEnabled: boolean;
  soundStyle: PomodoroSoundStyle;
  playedNative: boolean;
}

export interface PomodoroDayStats {
  totalFocusSeconds: number;
  completedRounds: number;
  partialSessions: number;
}

export interface PomodoroDailyRollup {
  logDate: string;
  focusSeconds: number;
  completedRounds: number;
  sessionCount?: number;
  partialSessions?: number;
}
