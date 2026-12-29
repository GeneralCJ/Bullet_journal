import { getDb } from "../client";
import { emitDbChanged } from "../events";
import { getTodayDateKey } from "../../shared/dateUtils";
import { isValidDateKey } from "../../shared/deadlineUtils";
import {
  normalizeReminderInput,
  type ReminderInput,
} from "../../shared/recurringUtils";
import type {
  RecurringReminder,
  RecurringReminderLog,
  ReminderLogStatus,
} from "../types";

const RULE_COLS =
  "id, title, rule_type, day_of_month, day_of_week, starts_on, sort_order, created_at, updated_at, deleted_at";
const LOG_COLS =
  "id, reminder_id, period_key, status, created_at, updated_at, deleted_at";

export async function listActiveReminders(): Promise<RecurringReminder[]> {
  const db = await getDb();
  return db.select<RecurringReminder[]>(
    `SELECT ${RULE_COLS}
     FROM recurring_reminders
     WHERE deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`
  );
}

export async function getReminderLogsInRange(
  startKey: string,
  endKey: string
): Promise<RecurringReminderLog[]> {
  const db = await getDb();
  return db.select<RecurringReminderLog[]>(
    `SELECT ${LOG_COLS}
     FROM recurring_reminder_logs
     WHERE deleted_at IS NULL
       AND period_key >= $1
       AND period_key <= $2
       AND EXISTS (
         SELECT 1 FROM recurring_reminders r
         WHERE r.id = recurring_reminder_logs.reminder_id
           AND r.deleted_at IS NULL
       )`,
    [startKey, endKey]
  );
}

export async function createReminder(
  input: ReminderInput & { startsOn?: string }
): Promise<RecurringReminder> {
  const normalized = normalizeReminderInput(input);
  const startsOn = isValidDateKey(input.startsOn)
    ? input.startsOn
    : getTodayDateKey();
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const orderRows = await db.select<Array<{ next_order: number }>>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM recurring_reminders
     WHERE deleted_at IS NULL`
  );
  const sortOrder = orderRows[0]?.next_order ?? 0;

  await db.execute(
    `INSERT INTO recurring_reminders (
       id, title, rule_type, day_of_month, day_of_week, starts_on,
       sort_order, created_at, updated_at, deleted_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, NULL)`,
    [
      id,
      normalized.title,
      normalized.ruleType,
      normalized.dayOfMonth,
      normalized.dayOfWeek,
      startsOn,
      sortOrder,
      now,
    ]
  );

  await emitDbChanged("reminders");

  return {
    id,
    title: normalized.title,
    rule_type: normalized.ruleType,
    day_of_month: normalized.dayOfMonth,
    day_of_week: normalized.dayOfWeek,
    starts_on: startsOn,
    sort_order: sortOrder,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
}

export async function updateReminder(
  id: string,
  patch: Partial<ReminderInput>
): Promise<void> {
  const db = await getDb();
  const rows = await db.select<RecurringReminder[]>(
    `SELECT ${RULE_COLS}
     FROM recurring_reminders
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [id]
  );
  const existing = rows[0];
  if (!existing) return;

  const normalized = normalizeReminderInput({
    title: patch.title ?? existing.title,
    ruleType: patch.ruleType ?? existing.rule_type,
    dayOfMonth:
      patch.dayOfMonth !== undefined ? patch.dayOfMonth : existing.day_of_month,
    dayOfWeek:
      patch.dayOfWeek !== undefined ? patch.dayOfWeek : existing.day_of_week,
  });

  const now = new Date().toISOString();
  await db.execute(
    `UPDATE recurring_reminders
     SET title = $1, rule_type = $2, day_of_month = $3, day_of_week = $4, updated_at = $5
     WHERE id = $6 AND deleted_at IS NULL`,
    [
      normalized.title,
      normalized.ruleType,
      normalized.dayOfMonth,
      normalized.dayOfWeek,
      now,
      id,
    ]
  );

  await emitDbChanged("reminders");
}

export async function softDeleteReminder(id: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE recurring_reminders
     SET deleted_at = $1, updated_at = $1
     WHERE id = $2 AND deleted_at IS NULL`,
    [now, id]
  );
  await db.execute(
    `UPDATE recurring_reminder_logs
     SET deleted_at = $1, updated_at = $1
     WHERE reminder_id = $2 AND deleted_at IS NULL`,
    [now, id]
  );
  await emitDbChanged("reminders");
}

export async function setReminderLogStatus(
  reminderId: string,
  periodKey: string,
  status: ReminderLogStatus
): Promise<void> {
  const db = await getDb();
  const exists = await db.select<Array<{ id: string }>>(
    `SELECT id FROM recurring_reminders
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [reminderId]
  );
  if (!exists[0]) return;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO recurring_reminder_logs (
       id, reminder_id, period_key, status, created_at, updated_at, deleted_at
     ) VALUES ($1, $2, $3, $4, $5, $5, NULL)
     ON CONFLICT(reminder_id, period_key) DO UPDATE SET
       status = $4,
       updated_at = $5,
       deleted_at = NULL`,
    [id, reminderId, periodKey, status, now]
  );
  await emitDbChanged("reminders");
}

export async function clearReminderLog(
  reminderId: string,
  periodKey: string
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE recurring_reminder_logs
     SET deleted_at = $1, updated_at = $1
     WHERE reminder_id = $2 AND period_key = $3 AND deleted_at IS NULL`,
    [now, reminderId, periodKey]
  );
  await emitDbChanged("reminders");
}
