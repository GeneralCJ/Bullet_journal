# Project: Paper-First Bullet Journal, Habit Engine & Desktop Companion

## 1. Mission & Product Summary
A fast, local-first Windows desktop application (with built-in paths to weekly cloud backup, multi-device sync, and public release) combining:
1. **Future Log** (12-month `Su-Sa` mini calendars, week numbers, milestones, monthly theme notes)
2. **Monthly Log** (`1-31` vertical date strip, monthly focus, Problems -> Solution, recurring reminders) + **GitHub-style Red/Green Day Quality Heatmap** directly below it
3. **Daily Log + 7th-Day Weekly Review** (Today split view + 8-box Weekly Spread, time-blocked rapid tasks like `2pm-4pm Read book`, WND reflections, Unfinished Tasks carry-forward prompt)
4. **6-Type Habit, Metric & Supplement Engine** (`boolean`, `count`, `number`, `time`, `duration`, `stack` with exact timestamps) + **1M / 6M / 1Y Visual Analytics**
5. **Compact Desktop Mini-Widget** (`340x520` always-on-top window toggled via System Tray or `Alt+Shift+B`) for zero-friction task completion and habit/supplement logging
6. **Non-Blocking Backup Architecture** (`BackupProvider` interface; M6 local atomic `VACUUM INTO`, M7 background weekly Google Drive `appDataFolder` backup with revision rollback)

## 2. Locked Tech Stack
- **Shell:** Tauri v2 (Windows primary target; `tauri` with `tray-icon` feature)
- **Frontend:** React + TypeScript + Vite + Tailwind CSS v4 (`@tailwindcss/vite`)
- **Offline Fonts:** `@fontsource-variable/newsreader` (serif headings), `@fontsource-variable/inter` (UI/tasks), `@fontsource-variable/jetbrains-mono` (times/numbers)
- **Charts & Heatmaps:** `recharts` + custom Tailwind CSS Grid (Day Quality & Habit heatmaps)
- **Local DB:** SQLite via `@tauri-apps/plugin-sql` (`tauri-plugin-sql` with `sqlite` feature)
- **Native Plugins & Rust Crates:** `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-global-shortcut`, and (in M7) `@tauri-apps/plugin-opener`, `reqwest`, `keyring` (v3, Windows Credential Manager)

## 3. Hard Invariants (Never Violate)
1. **Strict 4-layer separation:** `UI Components` -> `Feature Hooks` -> `Repositories (src/db/repositories/)` -> `DB Client (src/db/client.ts)`. UI components NEVER import SQL or write queries.
2. **Zero browser storage for user data or tokens:** Never use `localStorage` or IndexedDB for journal entries, habits, settings, or OAuth tokens. Persist app data in `sqlite:bujo.db` and OAuth refresh tokens in the OS credential store (`keyring` -> Windows Credential Manager).
3. **Sync-ready SQLite schema:** Every synced table uses `id TEXT PRIMARY KEY` (UUIDv4 via `crypto.randomUUID()`), `created_at`, `updated_at` (UTC ISO-8601), and `deleted_at` (soft-delete tombstone). Filter `WHERE deleted_at IS NULL` on all active reads.
4. **Parameterized queries only:** Always use `$1, $2` bindings. Never interpolate strings into SQL.
5. **Immutable migrations:** Never edit an existing migration file once created. Append `002_*.sql`, `003_*.sql`, etc. Do NOT put `PRAGMA journal_mode = WAL` inside SQL migrations (execute it in `db/client.ts` outside a transaction).
6. **Multi-window sync:** Both `"main"` and `"widget"` windows must be listed in `src-tauri/capabilities/default.json`. Every repository write emits Tauri event `db-changed` with `{ domain }` so both windows stay live-synced.
7. **Non-blocking I/O:** All live reads/writes hit local SQLite only. Local and Google Drive backups run asynchronously in Rust background tasks using `VACUUM main INTO`—never copy an open `.db` file directly or block the UI thread on network calls.
8. **Paper-First Aesthetic:** Follow `.agents/rules/paper-design-system.md` strictly. Warm cotton-paper surfaces, muted ink semantics, hairline rules—never neon SaaS colors, heavy raster paper textures, or cursive fonts.

## 4. Folder Layout
```text
src/
  db/
    client.ts              # Thin SQLite adapter (swap point for future multi-device sync)
    types.ts               # Shared domain types
    events.ts              # Cross-window `db-changed` emitter/listener
    repositories/          # collectionsRepo, entriesRepo, dayLogsRepo, monthlyMetaRepo, weeklyReviewsRepo, trackersRepo, analyticsRepo, settingsRepo
  services/
    backup/                # BackupProvider interface + LocalDiskBackup (M6) + GoogleDriveBackup (M7)
    sync/                  # SyncProvider no-op interface reserved for future multi-device sync
  features/
    future-log/
    monthly-log/
    daily-log/
    habits/
    analytics/
    widget/
  shared/                  # Paper UI primitives, time parser, day-score engine, CSS Grid heatmap
src-tauri/
  migrations/001_init.sql  # Append 002_*.sql, 003_*.sql for future features; never edit shipped migrations
  src/                     # lib.rs (migrations, tray, global hotkey), backup.rs (M6), gdrive.rs (M7)
docs/
  plans/                   # Milestone specs 00 through 07 (plus future 08+ generated via /plan-new-feature)
```

## 5. Self-Serve Skills & Workflow
- **Build an existing milestone:** `/plan /execute-milestone @docs/plans/<file>.md` (one fresh chat per milestone).
- **Design & plan ANY future idea without breaking the app:** `/plan-new-feature <describe your idea>` (critiques the idea, asks clarifying questions, checks DB/sync/paper invariants, writes `docs/plans/08-m8-<slug>.md`, updates roadmap, and stops before coding).
- **Check codebase health after adding features:** `/audit-architecture` (scans for SQL-in-UI leaks, `localStorage` leaks, mutated migrations, missing `db-changed` events, and theme drift).
