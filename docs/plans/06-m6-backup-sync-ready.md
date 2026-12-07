# Milestone 6: Non-Blocking Local Backup, Safe Restore & Provider Interfaces

## Goal
Implement corruption-free local SQLite backup and restore on Windows behind a clean `BackupProvider` interface so Phase 1 manual exports work reliably today and Milestone 7 (Google Drive weekly background backup) + future multi-device sync plug in with zero UI rewrites.

## 1. Rust Async Backup & Restore Module (`src-tauri/src/backup.rs`)
Extract reusable internal Rust helpers (`create_atomic_snapshot(app, dest_path)` and `validate_and_restore_snapshot(app, src_path)`) so **M7 Google Drive backup can call the exact same snapshot & restore helpers**.

Expose two async Tauri commands:
1. **`export_database_snapshot(dest_path: String) -> Result<(), String>`**
   - Resolve the active `bujo.db` path matching `tauri-plugin-sql`'s actual path on Windows.
   - Inside `tauri::async_runtime::spawn_blocking`:
     - Create sibling temporary path `<dest_path>.tmp` (remove if stale).
     - Open a short-lived SQLite connection (`rusqlite` with `bundled` feature) and run `VACUUM main INTO ?1` targeting `<dest_path>.tmp`.
     - Remove any existing `dest_path` on Windows (since `std::fs::rename` fails when target exists on Windows), then rename `<dest_path>.tmp` -> `<dest_path>`.
2. **`restore_database_snapshot(src_path: String) -> Result<String, String>`**
   - Validate `src_path` is a readable SQLite DB containing required tables (`entries`, `trackers`, `day_logs`, `app_settings`) BEFORE touching the live database.
   - Save an automatic local safety copy of the current live DB (`bujo-pre-restore-YYYYMMDD-HHMMSS.db`) inside app data.
   - Replace the live `bujo.db` and delete stale `-wal` / `-shm` sidecar files so old WAL frames never corrupt the restored DB.
   - Frontend reloads cleanly so `tauri-plugin-sql` reopens the restored database.

## 2. Provider Interfaces (`src/services/`)
### `src/services/backup/types.ts`
```ts
export interface BackupResult {
  success: boolean;
  timestamp: string;
  destination: string;
  error?: string;
}

export interface CloudRevision {
  id: string;
  modifiedTime: string;
  sizeBytes?: number;
}

export interface BackupProvider {
  readonly id: string;
  readonly label: string;
  exportBackup(): Promise<BackupResult>;
  restoreBackup(revisionId?: string): Promise<BackupResult>;
  listRevisions?(): Promise<CloudRevision[]>;
}
```
- **`src/services/backup/localDiskBackup.ts` (M6):**
  - Uses `@tauri-apps/plugin-dialog` `save()` defaulting filename to `bujo-backup-YYYY-MM-DD.db`.
  - Invokes `export_database_snapshot`, records `last_local_backup_at` in `app_settings`.
  - Restore uses `open()` dialog + explicit confirmation modal warning that current local data will be replaced (with pre-restore safety copy preserved).
- **`src/services/sync/types.ts` (Reserved for Phase 3):**
  - `SyncProvider` interface (`status: 'offline' | 'syncing' | 'synced' | 'error'`, `syncNow()`, `onStatusChange()`), wired to `NoopSyncProvider`.

## 3. UI Integration (Top Bar Backup Menu)
- Compact paper popover in the top bar showing:
  - Last backup timestamp (or `"Never backed up"` in subtle terracotta ink if >7 days old).
  - **Export Local Backup (.db)** button (non-blocking spinner -> `"Saved"` toast).
  - **Restore from Local File (.db)** button (with confirmation modal).
  - Clean slot ready for M7's **Google Drive Weekly Backup** section.

## Done Criteria
- Exporting creates a standalone `.db` file while the app is actively running in WAL mode; opening it in a SQLite browser shows all 9 tables and latest entries cleanly.
- Exporting over an existing `.db` filename on Windows succeeds without `file already exists` errors.
- Restoring an invalid or unrelated file fails safely without modifying the live DB.
- Restoring a valid backup reloads the app with the restored data intact and leaves a pre-restore safety copy on disk.
