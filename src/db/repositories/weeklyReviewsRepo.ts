import { getDb } from "../client";
import { emitDbChanged } from "../events";
import type { WeeklyReview } from "../types";

export interface WeeklyReviewPatch {
  achieved_notes?: string;
  missed_next_week_notes?: string;
}

const WEEKLY_REVIEW_COLS =
  "id, week_start_date, achieved_notes, missed_next_week_notes, created_at, updated_at, deleted_at";

export async function getWeeklyReview(
  weekStartDate: string
): Promise<WeeklyReview | null> {
  const db = await getDb();
  const rows = await db.select<WeeklyReview[]>(
    `SELECT ${WEEKLY_REVIEW_COLS}
     FROM weekly_reviews
     WHERE week_start_date = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [weekStartDate]
  );
  return rows[0] ?? null;
}

export async function upsertWeeklyReview(
  weekStartDate: string,
  patch: WeeklyReviewPatch
): Promise<WeeklyReview> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO weekly_reviews (
       id, week_start_date, achieved_notes, missed_next_week_notes,
       created_at, updated_at, deleted_at
     ) VALUES ($1, $2, COALESCE($3, ''), COALESCE($4, ''), $5, $5, NULL)
     ON CONFLICT(week_start_date) DO UPDATE SET
       achieved_notes = COALESCE($3, weekly_reviews.achieved_notes),
       missed_next_week_notes = COALESCE($4, weekly_reviews.missed_next_week_notes),
       updated_at = $5,
       deleted_at = NULL`,
    [
      id,
      weekStartDate,
      patch.achieved_notes ?? null,
      patch.missed_next_week_notes ?? null,
      now,
    ]
  );

  await emitDbChanged("weekly_reviews");
  const saved = await getWeeklyReview(weekStartDate);
  if (!saved) {
    throw new Error(`Failed to reload weekly_review for ${weekStartDate}`);
  }
  return saved;
}
