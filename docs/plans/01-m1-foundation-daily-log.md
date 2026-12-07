# Milestone 1: Foundation, Sync-Ready SQLite, Paper Theme & Time-Blocked Daily Log

## Goal
Scaffold the Tauri v2 Windows app, lock in the 9-table sync-ready SQLite schema and repository architecture, establish the Fine Stationery Paper design system, and ship a working Daily Log with time-blocked rapid input, WND reflections, and the `>50%` Red/Green day score engine.

## 1. Project Scaffold & Dependencies
If the repo is empty, initialize Tauri v2 + React + TypeScript + Vite:
```powershell
npm create tauri-app@latest . -- --template react-ts --manager npm
npm install tailwindcss @tailwindcss/vite lucide-react
npm install @fontsource-variable/newsreader @fontsource-variable/inter @fontsource-variable/jetbrains-mono
npm run tauri add sql
npm run tauri add dialog
npm run tauri add global-shortcut
```
In `src-tauri/Cargo.toml`:
- Ensure `tauri` has feature `"tray-icon"`.
- Ensure `tauri-plugin-sql` has feature `"sqlite"`.

Configure `vite.config.ts` with `@tailwindcss/vite` (`tailwindcss()` plugin).

## 2. Complete Sync-Ready Schema (`src-tauri/migrations/001_init.sql`)
Create `src-tauri/migrations/001_init.sql` (NO `PRAGMA journal_mode = WAL` inside this file):

```sql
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
```

## 3. Tauri v2 Configuration
- Register migration `version: 1` in `src-tauri/src/lib.rs` via `tauri_plugin_sql::Builder::default().add_migrations("sqlite:bujo.db", migrations).build()`.
- Preload `sqlite:bujo.db` in `src-tauri/tauri.conf.json` under `plugins.sql.preload`.
- Configure `src-tauri/capabilities/default.json` targeting `["main", "widget"]` with all permissions listed in `.agents/rules/architecture-db.md`.

## 4. Data Layer (`src/db/`)
- `src/db/client.ts`: Singleton `getDb()` that loads `"sqlite:bujo.db"` and runs `PRAGMA journal_mode = WAL;`, `PRAGMA foreign_keys = ON;`, `PRAGMA busy_timeout = 5000;`.
- `src/db/types.ts`: Strict TypeScript interfaces for all 9 tables + `DayScoreResult` + `ParsedRapidInput`.
- `src/db/events.ts`: `emitDbChanged(domain)` and `useDbSubscription(domains, callback)`.
- `src/db/repositories/entriesRepo.ts`: `getEntriesByScopeAndDate`, `createEntry`, `updateEntryStatus`, `updateEntryContentAndTime`, `softDeleteEntry`.
- `src/db/repositories/dayLogsRepo.ts`: `getDayLog`, `upsertWndNote`, `setDayScoreOverride`, `getDailyCompletionStatsInRange`.
- `src/db/repositories/settingsRepo.ts`: `getSetting`, `setSetting` (used for Light/Dark paper theme toggle).

## 5. Shared Utilities (`src/shared/`)
- **Time-Block Parser (`src/shared/timeParser.ts`):**
  Parses rapid input strings cleanly:
  - Optional type prefix: `t:` (task), `e:` (event), `n:` (note) — defaults to `task`.
  - Optional time range or point:
    - `2pm-4pm Read book` -> `start_time: 840`, `end_time: 960`, `content: "Read book"`
    - `2:30pm-4:15pm Study DSA` -> `start_time: 870`, `end_time: 975`, `content: "Study DSA"`
    - `14:00-16:00 Deep work` -> `start_time: 840`, `end_time: 960`, `content: "Deep work"`
    - `@18:30 Submit form` or `6:30pm Submit form` -> `start_time: 1110`, `end_time: null`, `content: "Submit form"`
  - Helper `formatMinutes(mins: number): string` -> `"14:00"` or `"2:00 PM"`.
- **Day Score Calculator (`src/shared/dayScore.ts`):**
  - Takes `{ completedTasks, totalTasks, overrideScore }`.
  - If `overrideScore !== null`, returns `{ score: overrideScore, source: 'manual', percent }`.
  - If `totalTasks === 0`, returns `{ score: 0, source: 'auto', percent: null }` (Neutral Gray).
  - Else computes `percent = (completedTasks / totalTasks) * 100`:
    - `0–25%` -> `-2` (Deep Red)
    - `26–50%` -> `-1` (Soft Red)
    - `51–75%` -> `1` (Soft Green)
    - `76–100%` -> `2` (Deep Green)

## 6. Paper Design System & Daily Log UI
- Implement all Light/Dark Fine Stationery CSS variables and offline font imports in `src/index.css`.
- Build top paper header bar: App Title (serif), Date Switcher (`<` Prev | `Today` | Next `>` + date picker), Paper Theme Toggle (Light Cotton / Night Desk), and placeholder nav slots for Future / Monthly / Daily.
- Build **Daily Log (Today Split View)**:
  - **Left Pane (60%):**
    - Day header in Newsreader serif (`Monday, Dec 7`) + interactive **Day Quality Ink Pill** showing auto percentage (e.g., `3/5 · 60%`) with one-click popover to set Rest (`0`) or manual override (`-2..+2`) or reset to Auto.
    - Keyboard-first rapid input bar (auto-focused on load) with subtle hint: `e.g. 2pm-4pm Read book · t: task · e: event · n: note`.
    - Ruled paper list: Timed items sorted chronologically at top with monospace time badges (`14:00–16:00`), followed by untimed bullets. Clicking bullet cycles `•` -> `×` (with smooth ink strikethrough); inline action to Drop (`—`) or Edit time/text.
    - Bottom lined **WND ("Why Not Done") / Daily Reflection** box that auto-saves (debounced 400ms) into `day_logs.wnd_note`.
  - **Right Pane (40%):** Clean paper card shell labeled "Today's Habits & Trackers" (ready for M3).

## Done Criteria
- `npm run tauri dev` launches cleanly on Windows with zero console/Rust errors.
- Typing `2pm-4pm Read book` creates a timed task in SQLite (`start_time=840, end_time=960`) that persists across app restarts.
- Checking off >50% of today's tasks flips the Day Quality Pill from Red to Green automatically; manual override persists and can be cleared back to Auto.
- WND reflection persists per date.
