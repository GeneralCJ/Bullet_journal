import { getDb } from "../client";
import { emitDbChanged } from "../events";
import type {
  PomodoroCompletedEvent,
  PomodoroDailyRollup,
  PomodoroDayStats,
  PomodoroSession,
} from "../types";

const SESSION_COLS =
  "id, log_date, mode, label, planned_seconds, actual_seconds, completed_full_round, started_at, ended_at, created_at, updated_at, deleted_at";

/**
 * Idempotently writes a completed or finished-early Pomodoro session using
 * the Rust-assigned sessionId as PRIMARY KEY so multiple live windows never
 * insert duplicate rows.
 */
export async function recordCompletedPomodoroSession(
  ev: PomodoroCompletedEvent
): Promise<boolean> {
  if (ev.actualSeconds <= 0 || ev.mode !== "focus") return false;
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.execute(
    `INSERT OR IGNORE INTO pomodoro_sessions
       (id, log_date, mode, label, planned_seconds, actual_seconds, completed_full_round, started_at, ended_at, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, NULL)`,
    [
      ev.sessionId,
      ev.logDate,
      ev.mode,
      ev.label,
      Math.max(0, Math.round(ev.plannedSeconds)),
      Math.max(0, Math.round(ev.actualSeconds)),
      ev.mode === "focus" && ev.completedFullRound ? 1 : 0,
      ev.startedAt,
      ev.endedAt,
      now,
    ]
  );

  if (res.rowsAffected > 0) {
    await emitDbChanged("pomodoro");
    return true;
  }
  return false;
}

export async function getPomodoroStatsForDate(
  logDate: string
): Promise<PomodoroDayStats> {
  const db = await getDb();
  const rows = await db.select<
    Array<{
      total_focus_seconds: number | null;
      completed_rounds: number | null;
      partial_sessions: number | null;
    }>
  >(
    `SELECT
       COALESCE(SUM(actual_seconds), 0) AS total_focus_seconds,
       COALESCE(SUM(CASE WHEN completed_full_round = 1 THEN 1 ELSE 0 END), 0) AS completed_rounds,
       COALESCE(SUM(CASE WHEN completed_full_round = 0 THEN 1 ELSE 0 END), 0) AS partial_sessions
     FROM pomodoro_sessions
     WHERE log_date = $1
       AND mode = 'focus'
       AND deleted_at IS NULL`,
    [logDate]
  );
  const row = rows[0];
  return {
    totalFocusSeconds: Number(row?.total_focus_seconds ?? 0),
    completedRounds: Number(row?.completed_rounds ?? 0),
    partialSessions: Number(row?.partial_sessions ?? 0),
  };
}

export async function listPomodoroSessionsForDate(
  logDate: string
): Promise<PomodoroSession[]> {
  const db = await getDb();
  return db.select<PomodoroSession[]>(
    `SELECT ${SESSION_COLS}
     FROM pomodoro_sessions
     WHERE log_date = $1
       AND mode = 'focus'
       AND deleted_at IS NULL
     ORDER BY started_at DESC`,
    [logDate]
  );
}

export async function getPomodoroStatsInRange(
  startDate: string,
  endDate: string
): Promise<PomodoroDailyRollup[]> {
  const db = await getDb();
  const rows = await db.select<
    Array<{
      log_date: string;
      focus_seconds: number | null;
      completed_rounds: number | null;
      session_count: number | null;
      partial_sessions: number | null;
    }>
  >(
    `SELECT
       log_date,
       COALESCE(SUM(actual_seconds), 0) AS focus_seconds,
       COALESCE(SUM(CASE WHEN completed_full_round = 1 THEN 1 ELSE 0 END), 0) AS completed_rounds,
       COUNT(*) AS session_count,
       COALESCE(SUM(CASE WHEN completed_full_round = 0 THEN 1 ELSE 0 END), 0) AS partial_sessions
     FROM pomodoro_sessions
     WHERE mode = 'focus'
       AND log_date >= $1
       AND log_date <= $2
       AND deleted_at IS NULL
     GROUP BY log_date
     ORDER BY log_date ASC`,
    [startDate, endDate]
  );

  return rows.map((r) => ({
    logDate: r.log_date,
    focusSeconds: Number(r.focus_seconds ?? 0),
    completedRounds: Number(r.completed_rounds ?? 0),
    sessionCount: Number(r.session_count ?? 0),
    partialSessions: Number(r.partial_sessions ?? 0),
  }));
}

export async function softDeletePomodoroSession(id: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE pomodoro_sessions
     SET deleted_at = $1, updated_at = $1
     WHERE id = $2`,
    [now, id]
  );
  await emitDbChanged("pomodoro");
}
