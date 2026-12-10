CREATE TABLE IF NOT EXISTS pomodoro_sessions (
  id TEXT PRIMARY KEY,
  log_date TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('focus', 'break')),
  label TEXT NOT NULL DEFAULT '',
  planned_seconds INTEGER NOT NULL,
  actual_seconds INTEGER NOT NULL,
  completed_full_round INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pomodoro_sessions_date
  ON pomodoro_sessions(log_date, mode)
  WHERE deleted_at IS NULL;
