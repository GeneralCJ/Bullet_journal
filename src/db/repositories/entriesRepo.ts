import { getDb } from "../client";
import { emitDbChanged } from "../events";
import { addDaysToDateKey } from "../../shared/dateUtils";
import type { Entry, EntryScope, EntryStatus, EntryType } from "../types";

export interface CreateEntryInput {
  scope: EntryScope;
  logDate: string;
  entryType: EntryType;
  content: string;
  startTime?: number | null;
  endTime?: number | null;
  collectionId?: string | null;
  originalDate?: string;
}

export interface UpdateEntryPatch {
  content?: string;
  entryType?: EntryType;
  startTime?: number | null;
  endTime?: number | null;
  collectionId?: string | null;
}

const ENTRY_SELECT_COLS = `
  id, collection_id, scope, log_date, original_date, entry_type, status,
  migrated_count, start_time, end_time, content, sort_order,
  created_at, updated_at, deleted_at
`;

export async function getEntriesByScopeAndDate(
  scope: EntryScope,
  logDate: string
): Promise<Entry[]> {
  const db = await getDb();
  return db.select<Entry[]>(
    `SELECT ${ENTRY_SELECT_COLS}
     FROM entries
     WHERE scope = $1 AND log_date = $2 AND deleted_at IS NULL
     ORDER BY
       CASE WHEN start_time IS NULL THEN 1 ELSE 0 END ASC,
       start_time ASC,
       end_time ASC,
       sort_order ASC,
       created_at ASC`,
    [scope, logDate]
  );
}

export async function getEntriesByScopePrefix(
  scope: EntryScope,
  datePrefix: string
): Promise<Entry[]> {
  const db = await getDb();
  return db.select<Entry[]>(
    `SELECT ${ENTRY_SELECT_COLS}
     FROM entries
     WHERE scope = $1 AND log_date LIKE $2 AND deleted_at IS NULL
     ORDER BY
       log_date ASC,
       CASE WHEN start_time IS NULL THEN 1 ELSE 0 END ASC,
       start_time ASC,
       sort_order ASC,
       created_at ASC`,
    [scope, `${datePrefix}%`]
  );
}

export async function getEntriesForDateRange(
  startDate: string,
  endDate: string,
  scope: EntryScope = "daily"
): Promise<Entry[]> {
  const db = await getDb();
  return db.select<Entry[]>(
    `SELECT ${ENTRY_SELECT_COLS}
     FROM entries
     WHERE scope = $1
       AND log_date >= $2
       AND log_date <= $3
       AND deleted_at IS NULL
     ORDER BY
       log_date ASC,
       CASE WHEN start_time IS NULL THEN 1 ELSE 0 END ASC,
       start_time ASC,
       end_time ASC,
       sort_order ASC,
       created_at ASC`,
    [scope, startDate, endDate]
  );
}

export async function getOpenDeadlineEntriesInRange(
  startDate: string,
  endDate: string
): Promise<Entry[]> {
  const db = await getDb();
  return db.select<Entry[]>(
    `SELECT ${ENTRY_SELECT_COLS}
     FROM entries
     WHERE scope = 'monthly'
       AND entry_type = 'event'
       AND status = 'open'
       AND deleted_at IS NULL
       AND length(log_date) = 10
       AND log_date >= $1
       AND log_date <= $2
     ORDER BY
       log_date ASC,
       CASE WHEN start_time IS NULL THEN 1 ELSE 0 END ASC,
       start_time ASC,
       sort_order ASC,
       created_at ASC`,
    [startDate, endDate]
  );
}

export async function getUnfinishedTasksBefore(
  targetDate: string
): Promise<Entry[]> {
  const db = await getDb();
  const thirtyDaysAgo = addDaysToDateKey(targetDate, -30);
  const monthKey = targetDate.slice(0, 7);

  return db.select<Entry[]>(
    `SELECT ${ENTRY_SELECT_COLS}
     FROM entries
     WHERE deleted_at IS NULL
       AND entry_type = 'task'
       AND status = 'open'
       AND (
         (scope = 'daily' AND log_date >= $1 AND log_date < $2)
         OR
         (scope = 'monthly' AND log_date = $3)
       )
     ORDER BY
       CASE WHEN scope = 'daily' THEN 0 ELSE 1 END ASC,
       log_date DESC,
       sort_order ASC,
       created_at ASC`,
    [thirtyDaysAgo, targetDate, monthKey]
  );
}

export async function createEntry(input: CreateEntryInput): Promise<Entry> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const originalDate = input.originalDate ?? input.logDate;
  const startTime = input.startTime ?? null;
  const endTime = input.endTime ?? null;
  const collectionId = input.collectionId ?? null;

  const orderRows = await db.select<Array<{ next_order: number }>>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM entries
     WHERE scope = $1 AND log_date = $2 AND deleted_at IS NULL`,
    [input.scope, input.logDate]
  );
  const sortOrder = orderRows[0]?.next_order ?? 0;

  await db.execute(
    `INSERT INTO entries (
       id, collection_id, scope, log_date, original_date, entry_type,
       status, migrated_count, start_time, end_time, content, sort_order,
       created_at, updated_at, deleted_at
     ) VALUES ($1, $2, $3, $4, $5, $6, 'open', 0, $7, $8, $9, $10, $11, $11, NULL)`,
    [
      id,
      collectionId,
      input.scope,
      input.logDate,
      originalDate,
      input.entryType,
      startTime,
      endTime,
      input.content,
      sortOrder,
      now,
    ]
  );

  await emitDbChanged("entries");

  return {
    id,
    collection_id: collectionId,
    scope: input.scope,
    log_date: input.logDate,
    original_date: originalDate,
    entry_type: input.entryType,
    status: "open",
    migrated_count: 0,
    start_time: startTime,
    end_time: endTime,
    content: input.content,
    sort_order: sortOrder,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
}

export async function migrateEntryToDate(
  entryId: string,
  targetDate: string
): Promise<Entry | null> {
  const db = await getDb();
  const rows = await db.select<Entry[]>(
    `SELECT ${ENTRY_SELECT_COLS}
     FROM entries
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [entryId]
  );
  const source = rows[0];
  if (!source) return null;

  const now = new Date().toISOString();
  const newId = crypto.randomUUID();
  const nextMigratedCount = source.migrated_count + 1;

  const orderRows = await db.select<Array<{ next_order: number }>>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM entries
     WHERE scope = 'daily' AND log_date = $1 AND deleted_at IS NULL`,
    [targetDate]
  );
  const sortOrder = orderRows[0]?.next_order ?? 0;

  await db.execute(
    `UPDATE entries
     SET status = 'migrated', updated_at = $1
     WHERE id = $2 AND deleted_at IS NULL`,
    [now, entryId]
  );

  await db.execute(
    `INSERT INTO entries (
       id, collection_id, scope, log_date, original_date, entry_type,
       status, migrated_count, start_time, end_time, content, sort_order,
       created_at, updated_at, deleted_at
     ) VALUES ($1, $2, 'daily', $3, $4, $5, 'open', $6, $7, $8, $9, $10, $11, $11, NULL)`,
    [
      newId,
      source.collection_id,
      targetDate,
      source.original_date,
      source.entry_type,
      nextMigratedCount,
      source.start_time,
      source.end_time,
      source.content,
      sortOrder,
      now,
    ]
  );

  await emitDbChanged("entries");

  return {
    id: newId,
    collection_id: source.collection_id,
    scope: "daily",
    log_date: targetDate,
    original_date: source.original_date,
    entry_type: source.entry_type,
    status: "open",
    migrated_count: nextMigratedCount,
    start_time: source.start_time,
    end_time: source.end_time,
    content: source.content,
    sort_order: sortOrder,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
}

export async function updateEntryStatus(
  id: string,
  status: EntryStatus
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE entries
     SET status = $1, updated_at = $2
     WHERE id = $3 AND deleted_at IS NULL`,
    [status, now, id]
  );
  await emitDbChanged("entries");
}

export async function updateEntryContentAndTime(
  id: string,
  patch: UpdateEntryPatch
): Promise<void> {
  const db = await getDb();
  const existingRows = await db.select<Entry[]>(
    `SELECT ${ENTRY_SELECT_COLS}
     FROM entries
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [id]
  );
  const existing = existingRows[0];
  if (!existing) return;

  const now = new Date().toISOString();
  const nextContent =
    patch.content !== undefined ? patch.content : existing.content;
  const nextEntryType =
    patch.entryType !== undefined ? patch.entryType : existing.entry_type;
  const nextStartTime =
    patch.startTime !== undefined ? patch.startTime : existing.start_time;
  const nextEndTime =
    patch.endTime !== undefined ? patch.endTime : existing.end_time;
  const nextCollectionId =
    patch.collectionId !== undefined
      ? patch.collectionId
      : existing.collection_id;

  await db.execute(
    `UPDATE entries
     SET content = $1, entry_type = $2, start_time = $3, end_time = $4,
         collection_id = $5, updated_at = $6
     WHERE id = $7 AND deleted_at IS NULL`,
    [
      nextContent,
      nextEntryType,
      nextStartTime,
      nextEndTime,
      nextCollectionId,
      now,
      id,
    ]
  );
  await emitDbChanged("entries");
}

export async function softDeleteEntry(id: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE entries
     SET deleted_at = $1, updated_at = $1
     WHERE id = $2 AND deleted_at IS NULL`,
    [now, id]
  );
  await emitDbChanged("entries");
}
