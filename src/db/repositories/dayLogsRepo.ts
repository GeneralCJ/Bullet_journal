import { getDb } from "../client";
import { emitDbChanged } from "../events";
import type { DayLog, DayScoreValue } from "../types";

export interface DailyCompletionStat {
  logDate: string;
  completedTasks: number;
  totalTasks: number;
  overrideScore: DayScoreValue | null;
  wndNote: string;
}

const DAY_LOG_COLS =
  "id, log_date, wnd_note, override_score, created_at, updated_at, deleted_at";

export async function getDayLog(logDate: string): Promise<DayLog | null> {
  const db = await getDb();
  const rows = await db.select<DayLog[]>(
    `SELECT ${DAY_LOG_COLS}
     FROM day_logs
     WHERE log_date = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [logDate]
  );
  return rows[0] ?? null;
}

export async function upsertWndNote(
  logDate: string,
  wndNote: string
): Promise<DayLog> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO day_logs (id, log_date, wnd_note, override_score, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, NULL, $4, $4, NULL)
     ON CONFLICT(log_date) DO UPDATE SET
       wnd_note = $3,
       updated_at = $4,
       deleted_at = NULL`,
    [id, logDate, wndNote, now]
  );

  await emitDbChanged("day_logs");
  const saved = await getDayLog(logDate);
  if (!saved) {
    throw new Error(`Failed to reload day_log for ${logDate}`);
  }
  return saved;
}

export async function setDayScoreOverride(
  logDate: string,
  overrideScore: DayScoreValue | null
): Promise<DayLog> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO day_logs (id, log_date, wnd_note, override_score, created_at, updated_at, deleted_at)
     VALUES ($1, $2, '', $3, $4, $4, NULL)
     ON CONFLICT(log_date) DO UPDATE SET
       override_score = $3,
       updated_at = $4,
       deleted_at = NULL`,
    [id, logDate, overrideScore, now]
  );

  await emitDbChanged("day_logs");
  const saved = await getDayLog(logDate);
  if (!saved) {
    throw new Error(`Failed to reload day_log for ${logDate}`);
  }
  return saved;
}

export async function getDailyCompletionStatsInRange(
  startDate: string,
  endDate: string
): Promise<DailyCompletionStat[]> {
  const db = await getDb();

  // Exclude 'dropped' tasks from the denominator so cancelling irrelevant tasks
  // does not penalize completion score, while preserving 'migrated' task history.
  const taskCounts = await db.select<
    Array<{ log_date: string; completed_tasks: number; total_tasks: number }>
  >(
    `SELECT
       log_date,
       SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS completed_tasks,
       COUNT(*) AS total_tasks
     FROM entries
     WHERE scope = 'daily'
       AND entry_type = 'task'
       AND status != 'dropped'
       AND deleted_at IS NULL
       AND log_date >= $1
       AND log_date <= $2
     GROUP BY log_date`,
    [startDate, endDate]
  );

  const dayLogs = await db.select<
    Array<{
      log_date: string;
      override_score: DayScoreValue | null;
      wnd_note: string;
    }>
  >(
    `SELECT log_date, override_score, wnd_note
     FROM day_logs
     WHERE deleted_at IS NULL
       AND log_date >= $1
       AND log_date <= $2`,
    [startDate, endDate]
  );

  const merged = new Map<string, DailyCompletionStat>();

  for (const row of taskCounts) {
    merged.set(row.log_date, {
      logDate: row.log_date,
      completedTasks: Number(row.completed_tasks ?? 0),
      totalTasks: Number(row.total_tasks ?? 0),
      overrideScore: null,
      wndNote: "",
    });
  }

  for (const log of dayLogs) {
    const existing = merged.get(log.log_date);
    if (existing) {
      existing.overrideScore = log.override_score;
      existing.wndNote = log.wnd_note;
    } else {
      merged.set(log.log_date, {
        logDate: log.log_date,
        completedTasks: 0,
        totalTasks: 0,
        overrideScore: log.override_score,
        wndNote: log.wnd_note,
      });
    }
  }

  return Array.from(merged.values()).sort((a, b) =>
    a.logDate.localeCompare(b.logDate)
  );
}
