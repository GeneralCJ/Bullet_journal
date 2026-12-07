---
trigger: glob
globs: "**/src/db/**, **/src/services/**, **/src-tauri/**"
description: Sync-ready SQLite schema rules, WAL initialization, Tauri v2 capabilities, cross-window reactivity, and non-blocking backup/OAuth invariants.
---

# Database, Sync-Readiness & Tauri v2 Rules

## 1. SQLite Initialization (Critical Gotcha)
- NEVER place `PRAGMA journal_mode = WAL;` inside `src-tauri/migrations/*.sql`. `tauri-plugin-sql` executes migrations inside transactions, and SQLite throws an error if WAL mode is toggled inside a transaction.
- Instead, in `src/db/client.ts`, immediately after `Database.load("sqlite:bujo.db")`, execute sequentially:
  1. `PRAGMA journal_mode = WAL;`
  2. `PRAGMA foreign_keys = ON;`
  3. `PRAGMA busy_timeout = 5000;`
- Cache the singleton database promise in `client.ts` so concurrent hook mounts do not re-initialize pragmas.

## 2. Sync-Ready Schema Conventions
- Primary keys: `id TEXT PRIMARY KEY` generated via `crypto.randomUUID()`. Never use `INTEGER PRIMARY KEY AUTOINCREMENT`.
- Timestamps: `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL` in UTC ISO-8601 (`new Date().toISOString()`).
- Tombstones: `deleted_at TEXT` (nullable). Soft-delete via `UPDATE ... SET deleted_at = $1, updated_at = $1 WHERE id = $2`. Never hard-delete user records except inside explicit DB restore/reset routines.
- Parameter binding: Use `$1, $2, ...` exclusively.
- Migrations: Strictly append-only (`002_*.sql`, `003_*.sql`, registered with incrementing `version: 2`, `3`, ... in `src-tauri/src/lib.rs`). Never modify an already-shipped migration file.

## 3. Repository & Cross-Window Reactivity
- Every mutating repository function (`create*`, `update*`, `softDelete*`, `upsert*`) MUST call `emitDbChanged(domain)` from `src/db/events.ts` after the SQLite write succeeds.
- `emitDbChanged` uses `@tauri-apps/api/event` `emit("db-changed", { domain, timestamp })`.
- Both `"main"` and `"widget"` windows subscribe via `listen("db-changed", ...)` inside a shared hook `useDbSubscription(domains, refetch)` so any edit in the widget immediately updates the main app and vice versa.

## 4. Tauri v2 Windows & Capabilities (`src-tauri/capabilities/default.json`)
- `"windows"` MUST include both `"main"` and `"widget"`.
- Required permissions:
  - `core:default`, `core:event:default`
  - `core:window:allow-show`, `core:window:allow-hide`, `core:window:allow-set-focus`, `core:window:allow-set-always-on-top`, `core:window:allow-start-dragging`, `core:window:allow-close`
  - `sql:default`, `sql:allow-load`, `sql:allow-execute`, `sql:allow-select`
  - `dialog:default`, `global-shortcut:default`
  - `opener:default` (M7 OAuth browser launch)
- Guard desktop-only plugins (`tauri-plugin-global-shortcut`, tray icon) with `#[cfg(desktop)]` in `src-tauri/src/lib.rs` so future mobile targets compile cleanly.

## 5. Non-Blocking Backup & OAuth Token Security Rules
- `VACUUM main INTO` fails if the destination file already exists. Always write to a clean temporary path first, then atomically replace/rename or upload and delete the temp file.
- Run `VACUUM INTO` inside `tauri::async_runtime::spawn_blocking` and network uploads inside `tauri::async_runtime::spawn` so the UI thread never stutters.
- Store Google OAuth refresh tokens exclusively in the OS credential store via the Rust `keyring` v3 crate (`windows-native` feature -> Windows Credential Manager; use `delete_credential` on sign-out). Never store refresh tokens in `localStorage` or plaintext SQLite.
- Restrict Google Drive OAuth strictly to the non-sensitive `https://www.googleapis.com/auth/drive.appdata` scope.
