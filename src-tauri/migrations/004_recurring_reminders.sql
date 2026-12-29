CREATE TABLE IF NOT EXISTS recurring_reminders (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('monthly_day', 'monthly_last_day', 'monthly_anytime', 'weekly_dow')),
  day_of_month INTEGER CHECK (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31),
  day_of_week INTEGER CHECK (day_of_week IS NULL OR day_of_week BETWEEN 0 AND 6),
  starts_on TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  CHECK (
    (rule_type = 'monthly_day' AND day_of_month IS NOT NULL AND day_of_week IS NULL) OR
    (rule_type = 'weekly_dow' AND day_of_week IS NOT NULL AND day_of_month IS NULL) OR
    (rule_type IN ('monthly_last_day', 'monthly_anytime') AND day_of_month IS NULL AND day_of_week IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS recurring_reminder_logs (
  id TEXT PRIMARY KEY,
  reminder_id TEXT NOT NULL REFERENCES recurring_reminders(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('done', 'skipped')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(reminder_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_recurring_reminders_active
  ON recurring_reminders(sort_order) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_recurring_reminder_logs_period
  ON recurring_reminder_logs(period_key) WHERE deleted_at IS NULL;
