import { getDb } from "../client";
import { emitDbChanged } from "../events";
import { addDaysToDateKey } from "../../shared/dateUtils";
import { stringifyTrackerConfig } from "../../shared/trackerUtils";
import type {
  MetricType,
  Tracker,
  TrackerConfig,
  TrackerLog,
  TrackerStackEvent,
} from "../types";

const TRACKER_COLS = `
  id, name, metric_type, target_value, unit, config_json,
  show_in_widget, archived, sort_order, created_at, updated_at, deleted_at
`;

const TRACKER_LOG_COLS =
  "id, tracker_id, log_date, value, note, created_at, updated_at, deleted_at";

const STACK_EVENT_COLS =
  "id, tracker_id, log_date, item_key, logged_at, note, created_at, updated_at, deleted_at";

export interface CreateTrackerInput {
  name: string;
  metricType: MetricType;
  targetValue?: number | null;
  unit?: string;
  config?: TrackerConfig;
  showInWidget?: boolean;
}

export interface UpdateTrackerPatch {
  name?: string;
  metricType?: MetricType;
  targetValue?: number | null;
  unit?: string;
  config?: TrackerConfig;
  showInWidget?: boolean;
  archived?: number;
}

export async function listTrackers(
  includeArchived = false
): Promise<Tracker[]> {
  const db = await getDb();
  const whereClause = includeArchived
    ? "WHERE deleted_at IS NULL"
    : "WHERE deleted_at IS NULL AND archived = 0";

  return db.select<Tracker[]>(
    `SELECT ${TRACKER_COLS}
     FROM trackers
     ${whereClause}
     ORDER BY archived ASC, sort_order ASC, created_at ASC`
  );
}

type Db = Awaited<ReturnType<typeof getDb>>;

/** Throws on active (case-insensitive) duplicates; renames a soft-deleted tombstone holding the exact name. */
async function ensureTrackerNameFree(
  db: Db,
  name: string,
  excludeId: string | null
): Promise<void> {
  const dup = await db.select<Array<{ id: string }>>(
    `SELECT id FROM trackers
     WHERE LOWER(name) = LOWER($1) AND deleted_at IS NULL
       AND ($2 IS NULL OR id != $2)
     LIMIT 1`,
    [name, excludeId]
  );
  if (dup[0]) throw new Error("UNIQUE constraint failed: trackers.name");

  const tomb = await db.select<Array<{ id: string; name: string }>>(
    `SELECT id, name FROM trackers
     WHERE name = $1 AND deleted_at IS NOT NULL
     LIMIT 1`,
    [name]
  );
  const row = tomb[0];
  if (!row) return;

  let renamed = `${row.name}__deleted_${row.id.slice(0, 8)}`;
  const clash = await db.select<Array<{ id: string }>>(
    `SELECT id FROM trackers WHERE name = $1 LIMIT 1`,
    [renamed]
  );
  if (clash[0]) renamed = `${row.name}__deleted_${row.id}`;
  await db.execute(
    `UPDATE trackers SET name = $1, updated_at = $2 WHERE id = $3`,
    [renamed, new Date().toISOString(), row.id]
  );
}

export async function createTracker(
  input: CreateTrackerInput
): Promise<Tracker> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const trimmedName = input.name.trim();
  await ensureTrackerNameFree(db, trimmedName, null);
  const targetValue = input.targetValue ?? null;
  const unit = (input.unit ?? "").trim();
  const configJson = stringifyTrackerConfig(input.config ?? {});
  const showInWidget = input.showInWidget === false ? 0 : 1;

  const orderRows = await db.select<Array<{ next_order: number }>>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM trackers
     WHERE deleted_at IS NULL`
  );
  const sortOrder = orderRows[0]?.next_order ?? 0;

  await db.execute(
    `INSERT INTO trackers (
       id, name, metric_type, target_value, unit, config_json,
       show_in_widget, archived, sort_order, created_at, updated_at, deleted_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, $9, $9, NULL)`,
    [
      id,
      trimmedName,
      input.metricType,
      targetValue,
      unit,
      configJson,
      showInWidget,
      sortOrder,
      now,
    ]
  );

  await emitDbChanged("habits");

  return {
    id,
    name: trimmedName,
    metric_type: input.metricType,
    target_value: targetValue,
    unit,
    config_json: configJson,
    show_in_widget: showInWidget,
    archived: 0,
    sort_order: sortOrder,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
}

export async function updateTracker(
  id: string,
  patch: UpdateTrackerPatch
): Promise<void> {
  const db = await getDb();
  const rows = await db.select<Tracker[]>(
    `SELECT ${TRACKER_COLS}
     FROM trackers
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [id]
  );
  const existing = rows[0];
  if (!existing) return;

  const now = new Date().toISOString();
  const nextName =
    patch.name !== undefined ? patch.name.trim() : existing.name;
  const nextMetricType =
    patch.metricType !== undefined ? patch.metricType : existing.metric_type;
  const nextTargetValue =
    patch.targetValue !== undefined ? patch.targetValue : existing.target_value;
  const nextUnit =
    patch.unit !== undefined ? patch.unit.trim() : existing.unit;
  const nextConfigJson =
    patch.config !== undefined
      ? stringifyTrackerConfig(patch.config)
      : existing.config_json;
  const nextShowInWidget =
    patch.showInWidget !== undefined
      ? patch.showInWidget
        ? 1
        : 0
      : existing.show_in_widget;
  const nextArchived =
    patch.archived !== undefined ? patch.archived : existing.archived;

  if (nextName !== existing.name) await ensureTrackerNameFree(db, nextName, id);

  await db.execute(
    `UPDATE trackers
     SET name = $1, metric_type = $2, target_value = $3, unit = $4,
         config_json = $5, show_in_widget = $6, archived = $7, updated_at = $8
     WHERE id = $9 AND deleted_at IS NULL`,
    [
      nextName,
      nextMetricType,
      nextTargetValue,
      nextUnit,
      nextConfigJson,
      nextShowInWidget,
      nextArchived,
      now,
      id,
    ]
  );

  await emitDbChanged("habits");
}

export async function archiveTracker(
  id: string,
  archived = true
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE trackers
     SET archived = $1, updated_at = $2
     WHERE id = $3 AND deleted_at IS NULL`,
    [archived ? 1 : 0, now, id]
  );
  await emitDbChanged("habits");
}

export async function softDeleteTracker(id: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE trackers
     SET deleted_at = $1, updated_at = $1
     WHERE id = $2 AND deleted_at IS NULL`,
    [now, id]
  );
  await emitDbChanged("habits");
}

export async function reorderTrackers(orderedIds: string[]): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  for (let i = 0; i < orderedIds.length; i++) {
    await db.execute(
      `UPDATE trackers
       SET sort_order = $1, updated_at = $2
       WHERE id = $3 AND deleted_at IS NULL`,
      [i, now, orderedIds[i]]
    );
  }
  await emitDbChanged("habits");
}

export async function getTrackerLogsForDate(
  logDate: string
): Promise<TrackerLog[]> {
  const db = await getDb();
  return db.select<TrackerLog[]>(
    `SELECT ${TRACKER_LOG_COLS}
     FROM tracker_logs
     WHERE log_date = $1 AND deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM trackers t WHERE t.id = tracker_logs.tracker_id AND t.deleted_at IS NULL)`,
    [logDate]
  );
}

export async function getTrackerLogsForRange(
  trackerId: string,
  startDate: string,
  endDate: string
): Promise<TrackerLog[]> {
  const db = await getDb();
  return db.select<TrackerLog[]>(
    `SELECT ${TRACKER_LOG_COLS}
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND deleted_at IS NULL
     ORDER BY log_date ASC`,
    [trackerId, startDate, endDate]
  );
}

export async function getAllTrackerLogsInRange(
  startDate: string,
  endDate: string
): Promise<TrackerLog[]> {
  const db = await getDb();
  return db.select<TrackerLog[]>(
    `SELECT ${TRACKER_LOG_COLS}
     FROM tracker_logs
     WHERE log_date >= $1
       AND log_date <= $2
       AND deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM trackers t WHERE t.id = tracker_logs.tracker_id AND t.deleted_at IS NULL)
     ORDER BY log_date ASC`,
    [startDate, endDate]
  );
}

export async function upsertTrackerLog(
  trackerId: string,
  logDate: string,
  patch: { value?: number | null; note?: string }
): Promise<TrackerLog> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const hasValue = patch.value !== undefined ? 1 : 0;
  const valueParam = patch.value !== undefined ? patch.value : null;
  const hasNote = patch.note !== undefined ? 1 : 0;
  const noteParam = patch.note !== undefined ? patch.note : "";

  await db.execute(
    `INSERT INTO tracker_logs (
       id, tracker_id, log_date, value, note, created_at, updated_at, deleted_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $6, NULL)
     ON CONFLICT(tracker_id, log_date) DO UPDATE SET
       value = CASE WHEN $7 = 1 THEN $4
                    WHEN tracker_logs.deleted_at IS NOT NULL THEN NULL
                    ELSE tracker_logs.value END,
       note = CASE WHEN $8 = 1 THEN $5
                   WHEN tracker_logs.deleted_at IS NOT NULL THEN ''
                   ELSE tracker_logs.note END,
       updated_at = $6,
       deleted_at = NULL`,
    [id, trackerId, logDate, valueParam, noteParam, now, hasValue, hasNote]
  );

  await emitDbChanged("habits");
  return reloadTrackerLog(db, trackerId, logDate);
}

async function reloadTrackerLog(
  db: Db,
  trackerId: string,
  logDate: string
): Promise<TrackerLog> {
  const rows = await db.select<TrackerLog[]>(
    `SELECT ${TRACKER_LOG_COLS}
     FROM tracker_logs
     WHERE tracker_id = $1 AND log_date = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [trackerId, logDate]
  );
  if (!rows[0]) {
    throw new Error(`Failed to reload tracker_log for ${trackerId} on ${logDate}`);
  }
  return rows[0];
}

/** Atomic add of `delta` to a day's value; result is clamped to `minValue` (null = no clamp). */
export async function incrementTrackerLog(
  trackerId: string,
  logDate: string,
  delta: number,
  minValue: number | null = 0
): Promise<TrackerLog> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const initial = minValue !== null && delta < minValue ? minValue : delta;

  await db.execute(
    `INSERT INTO tracker_logs (
       id, tracker_id, log_date, value, note, created_at, updated_at, deleted_at
     ) VALUES ($1, $2, $3, $4, '', $5, $5, NULL)
     ON CONFLICT(tracker_id, log_date) DO UPDATE SET
       value = CASE
         WHEN $6 IS NOT NULL AND (COALESCE(CASE WHEN tracker_logs.deleted_at IS NULL THEN tracker_logs.value END, 0) + $7) < $6 THEN $6
         ELSE COALESCE(CASE WHEN tracker_logs.deleted_at IS NULL THEN tracker_logs.value END, 0) + $7
       END,
       note = CASE WHEN tracker_logs.deleted_at IS NOT NULL THEN '' ELSE tracker_logs.note END,
       updated_at = $5,
       deleted_at = NULL`,
    [id, trackerId, logDate, initial, now, minValue, delta]
  );

  await emitDbChanged("habits");
  return reloadTrackerLog(db, trackerId, logDate);
}

export async function getRollingAverage(
  trackerId: string,
  endDate: string,
  windowDays = 7
): Promise<number | null> {
  const db = await getDb();
  const startDate = addDaysToDateKey(endDate, -(windowDays - 1));
  const rows = await db.select<Array<{ avg_val: number | null }>>(
    `SELECT AVG(value) AS avg_val
     FROM tracker_logs
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND value IS NOT NULL
       AND deleted_at IS NULL`,
    [trackerId, startDate, endDate]
  );
  const avg = rows[0]?.avg_val;
  return typeof avg === "number" ? avg : null;
}

export async function getStackEventsForDate(
  logDate: string
): Promise<TrackerStackEvent[]> {
  const db = await getDb();
  return db.select<TrackerStackEvent[]>(
    `SELECT ${STACK_EVENT_COLS}
     FROM tracker_stack_events
     WHERE log_date = $1 AND deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM trackers t WHERE t.id = tracker_stack_events.tracker_id AND t.deleted_at IS NULL)
     ORDER BY logged_at ASC, created_at ASC`,
    [logDate]
  );
}

export async function getStackEventsForRange(
  trackerId: string,
  startDate: string,
  endDate: string
): Promise<TrackerStackEvent[]> {
  const db = await getDb();
  return db.select<TrackerStackEvent[]>(
    `SELECT ${STACK_EVENT_COLS}
     FROM tracker_stack_events
     WHERE tracker_id = $1
       AND log_date >= $2
       AND log_date <= $3
       AND deleted_at IS NULL
     ORDER BY log_date ASC, logged_at ASC, created_at ASC`,
    [trackerId, startDate, endDate]
  );
}

export async function addStackEvent(
  trackerId: string,
  logDate: string,
  itemKey: string,
  loggedAtMinutes: number,
  note = ""
): Promise<TrackerStackEvent> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO tracker_stack_events (
       id, tracker_id, log_date, item_key, logged_at, note,
       created_at, updated_at, deleted_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7, NULL)`,
    [id, trackerId, logDate, itemKey, loggedAtMinutes, note, now]
  );

  await emitDbChanged("habits");

  return {
    id,
    tracker_id: trackerId,
    log_date: logDate,
    item_key: itemKey,
    logged_at: loggedAtMinutes,
    note,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
}

export async function updateStackEventTime(
  eventId: string,
  loggedAtMinutes: number
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE tracker_stack_events
     SET logged_at = $1, updated_at = $2
     WHERE id = $3 AND deleted_at IS NULL`,
    [loggedAtMinutes, now, eventId]
  );
  await emitDbChanged("habits");
}

export async function softDeleteStackEvent(eventId: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE tracker_stack_events
     SET deleted_at = $1, updated_at = $1
     WHERE id = $2 AND deleted_at IS NULL`,
    [now, eventId]
  );
  await emitDbChanged("habits");
}
