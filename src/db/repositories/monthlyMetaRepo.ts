import { getDb } from "../client";
import { emitDbChanged } from "../events";
import type { MonthlyMeta } from "../types";

export interface MonthlyMetaPatch {
  future_theme?: string;
  monthly_focus?: string;
  problems_solutions?: string;
  recurring_reminders?: string;
}

const MONTHLY_META_COLS = `
  id, month_key, future_theme, monthly_focus, problems_solutions,
  recurring_reminders, created_at, updated_at, deleted_at
`;

export async function getMonthlyMeta(
  monthKey: string
): Promise<MonthlyMeta | null> {
  const db = await getDb();
  const rows = await db.select<MonthlyMeta[]>(
    `SELECT ${MONTHLY_META_COLS}
     FROM monthly_meta
     WHERE month_key = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [monthKey]
  );
  return rows[0] ?? null;
}

export async function getYearlyMeta(year: number): Promise<MonthlyMeta[]> {
  const db = await getDb();
  return db.select<MonthlyMeta[]>(
    `SELECT ${MONTHLY_META_COLS}
     FROM monthly_meta
     WHERE month_key LIKE $1 AND deleted_at IS NULL
     ORDER BY month_key ASC`,
    [`${year}-%`]
  );
}

export async function upsertMonthlyMeta(
  monthKey: string,
  patch: MonthlyMetaPatch
): Promise<MonthlyMeta> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO monthly_meta (
       id, month_key, future_theme, monthly_focus, problems_solutions,
       recurring_reminders, created_at, updated_at, deleted_at
     ) VALUES (
       $1, $2,
       COALESCE($3, ''), COALESCE($4, ''), COALESCE($5, ''), COALESCE($6, ''),
       $7, $7, NULL
     )
     ON CONFLICT(month_key) DO UPDATE SET
       future_theme = COALESCE($3, monthly_meta.future_theme),
       monthly_focus = COALESCE($4, monthly_meta.monthly_focus),
       problems_solutions = COALESCE($5, monthly_meta.problems_solutions),
       recurring_reminders = COALESCE($6, monthly_meta.recurring_reminders),
       updated_at = $7,
       deleted_at = NULL`,
    [
      id,
      monthKey,
      patch.future_theme ?? null,
      patch.monthly_focus ?? null,
      patch.problems_solutions ?? null,
      patch.recurring_reminders ?? null,
      now,
    ]
  );

  await emitDbChanged("monthly_meta");
  const saved = await getMonthlyMeta(monthKey);
  if (!saved) {
    throw new Error(`Failed to reload monthly_meta for ${monthKey}`);
  }
  return saved;
}
