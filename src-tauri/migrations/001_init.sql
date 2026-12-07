CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#2B4C7E',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  collection_id TEXT REFERENCES collections(id) ON DELETE SET NULL,
  scope TEXT NOT NULL CHECK (scope IN ('future', 'monthly', 'daily', 'weekly_goal')),
  log_date TEXT NOT NULL,
  original_date TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('task', 'event', 'note')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'migrated', 'dropped')),
  migrated_count INTEGER NOT NULL DEFAULT 0,
  start_time INTEGER,
  end_time INTEGER,
  content TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS day_logs (
  id TEXT PRIMARY KEY,
  log_date TEXT NOT NULL UNIQUE,
  wnd_note TEXT NOT NULL DEFAULT '',
  override_score INTEGER CHECK (override_score IS NULL OR override_score BETWEEN -2 AND 2),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS monthly_meta (
  id TEXT PRIMARY KEY,
  month_key TEXT NOT NULL UNIQUE,
  future_theme TEXT NOT NULL DEFAULT '',
  monthly_focus TEXT NOT NULL DEFAULT '',
  problems_solutions TEXT NOT NULL DEFAULT '',
  recurring_reminders TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS weekly_reviews (
  id TEXT PRIMARY KEY,
  week_start_date TEXT NOT NULL UNIQUE,
  achieved_notes TEXT NOT NULL DEFAULT '',
  missed_next_week_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS trackers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  metric_type TEXT NOT NULL CHECK (metric_type IN ('boolean', 'count', 'number', 'time', 'duration', 'stack')),
  target_value REAL,
  unit TEXT NOT NULL DEFAULT '',
  config_json TEXT NOT NULL DEFAULT '{}',
  show_in_widget INTEGER NOT NULL DEFAULT 1,
  archived INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS tracker_logs (
  id TEXT PRIMARY KEY,
  tracker_id TEXT NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  value REAL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(tracker_id, log_date)
);

CREATE TABLE IF NOT EXISTS tracker_stack_events (
  id TEXT PRIMARY KEY,
  tracker_id TEXT NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  item_key TEXT NOT NULL,
  logged_at INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entries_scope_date ON entries(scope, log_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_entries_status ON entries(status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tracker_logs_tracker_date ON tracker_logs(tracker_id, log_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_stack_events_tracker_date ON tracker_stack_events(tracker_id, log_date) WHERE deleted_at IS NULL;
