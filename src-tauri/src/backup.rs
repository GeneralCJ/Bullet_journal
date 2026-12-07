use chrono::{Local, Utc};
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};
use std::collections::HashSet;
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_sql::{DbInstances, DbPool};

pub const LIVE_DB_URL: &str = "sqlite:bujo.db";
const LIVE_DB_FILENAME: &str = "bujo.db";
const REQUIRED_TABLES: &[&str] = &["entries", "trackers", "day_logs", "app_settings"];

#[derive(Clone, Serialize)]
struct DbChangedPayload {
    domain: &'static str,
    timestamp: String,
}

fn append_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut os = OsString::from(path.as_os_str());
    os.push(suffix);
    PathBuf::from(os)
}

fn paths_match(a: &Path, b: &Path) -> bool {
    if a == b {
        return true;
    }
    match (fs::canonicalize(a), fs::canonicalize(b)) {
        (Ok(ca), Ok(cb)) => ca == cb,
        _ => false,
    }
}

/// Resolves the live `bujo.db` path matching `tauri-plugin-sql`'s `app_config_dir()` mapping.
pub fn resolve_live_db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Could not resolve app config directory: {e}"))?;
    Ok(config_dir.join(LIVE_DB_FILENAME))
}

/// Resolves a unique pre-restore safety backup path inside `app_data_dir()/backups/`.
pub fn resolve_pre_restore_backup_path(app: &AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data directory: {e}"))?;
    let backups_dir = data_dir.join("backups");
    fs::create_dir_all(&backups_dir)
        .map_err(|e| format!("Could not create safety backups directory: {e}"))?;

    let stamp = Local::now().format("%Y%m%d-%H%M%S").to_string();
    let candidate = backups_dir.join(format!("bujo-pre-restore-{stamp}.db"));
    if !candidate.exists() {
        return Ok(candidate);
    }

    for idx in 2..=100 {
        let numbered = backups_dir.join(format!("bujo-pre-restore-{stamp}-{idx}.db"));
        if !numbered.exists() {
            return Ok(numbered);
        }
    }

    Err("Could not allocate unique pre-restore backup filename".to_string())
}

fn remove_file_if_exists(path: &Path) -> Result<(), String> {
    if path.exists() {
        if path.is_dir() {
            return Err(format!(
                "Expected file path but found directory: {}",
                path.display()
            ));
        }
        fs::remove_file(path)
            .map_err(|e| format!("Failed to remove existing file {}: {e}", path.display()))?;
    }
    Ok(())
}

fn remove_sqlite_sidecars(db_path: &Path) -> Result<(), String> {
    for suffix in ["-wal", "-shm", "-journal"] {
        let sidecar = append_suffix(db_path, suffix);
        remove_file_if_exists(&sidecar)?;
    }
    Ok(())
}

/// Runs `VACUUM main INTO` to write a consistent standalone snapshot of `live_db_path` to `dest_path`.
pub(crate) fn create_atomic_snapshot_from_path(
    live_db_path: &Path,
    dest_path: &Path,
) -> Result<(), String> {
    if !live_db_path.is_file() {
        return Err(format!(
            "Active database file not found at {}",
            live_db_path.display()
        ));
    }

    if paths_match(live_db_path, dest_path) {
        return Err("Cannot export a backup directly over the live database file.".to_string());
    }

    if let Some(parent) = dest_path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| {
                format!(
                    "Failed to create destination directory {}: {e}",
                    parent.display()
                )
            })?;
        }
    }

    let tmp_path = append_suffix(dest_path, ".tmp");
    remove_file_if_exists(&tmp_path)?;

    let tmp_str = tmp_path
        .to_str()
        .ok_or_else(|| "Destination path contains non-UTF-8 characters.".to_string())?
        .to_owned();

    let vacuum_result = (|| -> Result<(), String> {
        let conn = Connection::open_with_flags(live_db_path, OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(|e| format!("Failed to open live database for snapshot: {e}"))?;
        conn.busy_timeout(Duration::from_millis(5000))
            .map_err(|e| format!("Failed to set SQLite busy timeout: {e}"))?;
        conn.execute("VACUUM main INTO ?1", [&tmp_str])
            .map_err(|e| format!("SQLite VACUUM INTO failed: {e}"))?;
        Ok(())
    })();

    if let Err(err) = vacuum_result {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    // Windows fails std::fs::rename if destination already exists; remove after VACUUM succeeds.
    if let Err(err) = remove_file_if_exists(dest_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    fs::rename(&tmp_path, dest_path).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!(
            "Failed to finalize snapshot at {}: {e}",
            dest_path.display()
        )
    })?;

    Ok(())
}

/// Copies `src_path` to a staging file and verifies SQLite integrity + required BuJo tables.
pub(crate) fn stage_and_validate_snapshot(
    src_path: &Path,
    staging_path: &Path,
    live_db_path: Option<&Path>,
) -> Result<(), String> {
    if !src_path.is_file() {
        return Err(format!(
            "Backup file does not exist or is not a regular file: {}",
            src_path.display()
        ));
    }

    if let Some(live) = live_db_path {
        if paths_match(src_path, live) {
            return Err("Cannot restore directly from the active live database file.".to_string());
        }
    }

    let metadata = fs::metadata(src_path)
        .map_err(|e| format!("Could not read backup file metadata: {e}"))?;
    if metadata.len() == 0 {
        return Err("Selected backup file is empty.".to_string());
    }

    if let Some(parent) = staging_path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| {
                format!(
                    "Failed to create staging directory {}: {e}",
                    parent.display()
                )
            })?;
        }
    }

    remove_file_if_exists(staging_path)?;
    remove_sqlite_sidecars(staging_path)?;

    fs::copy(src_path, staging_path)
        .map_err(|e| format!("Failed to stage backup file for validation: {e}"))?;

    let validation_result = (|| -> Result<(), String> {
        let conn = Connection::open_with_flags(staging_path, OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(|e| format!("Selected file could not be opened as SQLite: {e}"))?;
        conn.busy_timeout(Duration::from_millis(5000))
            .map_err(|e| format!("Failed to configure validation timeout: {e}"))?;

        let integrity: String = conn
            .query_row("PRAGMA integrity_check;", [], |row| row.get(0))
            .map_err(|_| {
                "Selected file is not a valid SQLite database or is corrupted.".to_string()
            })?;
        if integrity.to_lowercase() != "ok" {
            return Err(format!("Backup integrity check failed: {integrity}"));
        }

        let mut stmt = conn
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
            .map_err(|e| format!("Failed to inspect backup schema: {e}"))?;
        let table_iter = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| format!("Failed to read backup tables: {e}"))?;

        let mut tables = HashSet::new();
        for name_res in table_iter {
            tables.insert(
                name_res.map_err(|e| format!("Failed to read table name from backup: {e}"))?,
            );
        }
        drop(stmt);

        let missing: Vec<&str> = REQUIRED_TABLES
            .iter()
            .copied()
            .filter(|required| !tables.contains(*required))
            .collect();
        if !missing.is_empty() {
            return Err(format!(
                "Selected file is not a valid BuJo backup (missing tables: {}).",
                missing.join(", ")
            ));
        }

        conn.query_row("SELECT COUNT(*) FROM app_settings", [], |row| {
            row.get::<_, i64>(0)
        })
        .map_err(|e| format!("Backup app_settings table is unreadable: {e}"))?;

        let _ = conn.pragma_update(None, "journal_mode", "DELETE");
        Ok(())
    })();

    if let Err(err) = validation_result {
        let _ = remove_sqlite_sidecars(staging_path);
        let _ = fs::remove_file(staging_path);
        return Err(err);
    }

    remove_sqlite_sidecars(staging_path)?;
    Ok(())
}

/// Replaces `live_db_path` with `staging_path` and deletes stale `-wal` / `-shm` sidecars.
pub(crate) fn swap_database_file(staging_path: &Path, live_db_path: &Path) -> Result<(), String> {
    remove_sqlite_sidecars(live_db_path)?;
    remove_file_if_exists(live_db_path)?;

    fs::rename(staging_path, live_db_path).map_err(|e| {
        format!(
            "Failed to replace live database at {}: {e}",
            live_db_path.display()
        )
    })?;

    Ok(())
}

async fn connect_wal_sqlite_pool(live_db_path: &Path) -> Result<sqlx::Pool<sqlx::Sqlite>, String> {
    let options = SqliteConnectOptions::new()
        .filename(live_db_path)
        .create_if_missing(false)
        .journal_mode(SqliteJournalMode::Wal)
        .foreign_keys(true)
        .busy_timeout(Duration::from_millis(5000));

    SqlitePoolOptions::new()
        .connect_with(options)
        .await
        .map_err(|e| format!("Failed to reopen SQLite pool after restore: {e}"))
}

/// Reusable async helper for M6 local export and M7 Google Drive upload.
pub async fn create_atomic_snapshot(app: &AppHandle, dest_path: PathBuf) -> Result<(), String> {
    let live_db_path = resolve_live_db_path(app)?;
    tauri::async_runtime::spawn_blocking(move || {
        create_atomic_snapshot_from_path(&live_db_path, &dest_path)
    })
    .await
    .map_err(|e| format!("Snapshot worker task failed: {e}"))?
}

/// Reusable async helper for M6 local restore and M7 Google Drive revision restore.
pub async fn validate_and_restore_snapshot(
    app: &AppHandle,
    src_path: PathBuf,
) -> Result<String, String> {
    let live_db_path = resolve_live_db_path(app)?;
    let safety_path = resolve_pre_restore_backup_path(app)?;
    let staging_path = append_suffix(&live_db_path, ".restore.tmp");

    let live_for_validate = live_db_path.clone();
    let staging_for_validate = staging_path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        stage_and_validate_snapshot(&src_path, &staging_for_validate, Some(&live_for_validate))
    })
    .await
    .map_err(|e| format!("Validation worker task failed: {e}"))??;

    if live_db_path.is_file() {
        if let Err(err) = create_atomic_snapshot(app, safety_path.clone()).await {
            let _ = fs::remove_file(&staging_path);
            return Err(format!(
                "Aborted restore because pre-restore safety copy failed: {err}"
            ));
        }
    }

    let instances = app.state::<DbInstances>();
    let mut map = instances.0.write().await;

    if let Some(DbPool::Sqlite(old_pool)) = map.remove(LIVE_DB_URL) {
        old_pool.close().await;
    }

    let live_for_swap = live_db_path.clone();
    let staging_for_swap = staging_path.clone();
    let swap_result = tauri::async_runtime::spawn_blocking(move || {
        swap_database_file(&staging_for_swap, &live_for_swap)
    })
    .await
    .map_err(|e| format!("Restore swap worker task failed: {e}"))?;

    if let Err(err) = swap_result {
        let _ = fs::remove_file(&staging_path);
        if live_db_path.is_file() {
            if let Ok(reopened) = connect_wal_sqlite_pool(&live_db_path).await {
                map.insert(LIVE_DB_URL.to_string(), DbPool::Sqlite(reopened));
            }
        }
        return Err(err);
    }

    let reopened_pool = connect_wal_sqlite_pool(&live_db_path).await?;
    map.insert(LIVE_DB_URL.to_string(), DbPool::Sqlite(reopened_pool));
    drop(map);

    let _ = app.emit(
        "db-changed",
        DbChangedPayload {
            domain: "all",
            timestamp: Utc::now().to_rfc3339(),
        },
    );

    Ok(safety_path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn export_database_snapshot(app: AppHandle, dest_path: String) -> Result<(), String> {
    let trimmed = dest_path.trim();
    if trimmed.is_empty() {
        return Err("Export destination path cannot be empty.".to_string());
    }
    create_atomic_snapshot(&app, PathBuf::from(trimmed)).await
}

#[tauri::command]
pub async fn restore_database_snapshot(app: AppHandle, src_path: String) -> Result<String, String> {
    let trimmed = src_path.trim();
    if trimmed.is_empty() {
        return Err("Restore source path cannot be empty.".to_string());
    }
    validate_and_restore_snapshot(&app, PathBuf::from(trimmed)).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_test_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "bujo-backup-test-{name}-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp test dir");
        dir
    }

    fn init_full_schema(conn: &Connection) {
        conn.execute_batch(include_str!("../migrations/001_init.sql"))
            .expect("apply 001_init.sql");
    }

    #[test]
    fn export_snapshot_captures_wal_rows_and_overwrites_existing_file() {
        let dir = temp_test_dir("wal-overwrite");
        let live_path = dir.join("bujo.db");
        let export_path = dir.join("bujo-backup.db");

        // Hold an open WAL connection while writing without checkpointing.
        let live_conn = Connection::open(&live_path).expect("open live db");
        live_conn
            .pragma_update(None, "journal_mode", "WAL")
            .expect("enable WAL");
        init_full_schema(&live_conn);
        live_conn
            .execute(
                "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3)",
                ["theme", "light", "2026-12-07T00:00:00Z"],
            )
            .expect("insert initial setting");

        create_atomic_snapshot_from_path(&live_path, &export_path)
            .expect("initial export succeeds");
        assert!(export_path.exists());
        assert!(!append_suffix(&export_path, ".tmp").exists());

        // Write a second row and overwrite the exact same destination file on Windows.
        live_conn
            .execute(
                "INSERT INTO entries (id, scope, log_date, original_date, entry_type, status, content, created_at, updated_at)
                 VALUES (?1, 'daily', '2026-12-07', '2026-12-07', 'task', 'open', 'Write Rust tests', '2026-12-07T00:00:00Z', '2026-12-07T00:00:00Z')",
                ["entry-1"],
            )
            .expect("insert second row in WAL");

        create_atomic_snapshot_from_path(&live_path, &export_path)
            .expect("overwrite export succeeds");
        assert!(!append_suffix(&export_path, ".tmp").exists());

        // Verify all 9 tables and the latest WAL entry exist in the exported snapshot.
        let snap_conn =
            Connection::open_with_flags(&export_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
                .expect("open exported snapshot");
        let table_count: i64 = snap_conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
                [],
                |row| row.get(0),
            )
            .expect("count exported tables");
        assert_eq!(table_count, 9);

        let content: String = snap_conn
            .query_row(
                "SELECT content FROM entries WHERE id = 'entry-1'",
                [],
                |row| row.get(0),
            )
            .expect("read WAL entry from snapshot");
        assert_eq!(content, "Write Rust tests");

        drop(snap_conn);
        drop(live_conn);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn validate_rejects_invalid_and_incomplete_files_without_touching_live_db() {
        let dir = temp_test_dir("invalid-restore");
        let live_path = dir.join("bujo.db");
        let staging_path = dir.join("bujo.db.restore.tmp");

        let live_conn = Connection::open(&live_path).expect("open live db");
        init_full_schema(&live_conn);
        live_conn
            .execute(
                "INSERT INTO app_settings (key, value, updated_at) VALUES ('sentinel', 'intact', '2026-12-07T00:00:00Z')",
                [],
            )
            .expect("insert sentinel");
        drop(live_conn);

        let text_file = dir.join("notes.txt");
        fs::write(&text_file, "not a sqlite file").expect("write text file");
        let err_text = stage_and_validate_snapshot(&text_file, &staging_path, Some(&live_path))
            .expect_err("non-sqlite file must fail");
        assert!(!err_text.is_empty());
        assert!(!staging_path.exists());

        let partial_db = dir.join("partial.db");
        let partial_conn = Connection::open(&partial_db).expect("open partial db");
        partial_conn
            .execute("CREATE TABLE unrelated (id TEXT PRIMARY KEY)", [])
            .expect("create unrelated table");
        drop(partial_conn);

        let err_schema =
            stage_and_validate_snapshot(&partial_db, &staging_path, Some(&live_path))
                .expect_err("missing tables must fail");
        assert!(err_schema.contains("missing tables"));
        assert!(!staging_path.exists());

        // Live database remained untouched.
        let check_conn = Connection::open(&live_path).expect("reopen live db");
        let sentinel: String = check_conn
            .query_row(
                "SELECT value FROM app_settings WHERE key = 'sentinel'",
                [],
                |row| row.get(0),
            )
            .expect("sentinel intact");
        assert_eq!(sentinel, "intact");

        drop(check_conn);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn swap_replaces_live_db_and_removes_stale_wal_sidecars() {
        let dir = temp_test_dir("swap-sidecars");
        let live_path = dir.join("bujo.db");
        let backup_path = dir.join("backup.db");
        let staging_path = dir.join("bujo.db.restore.tmp");

        let live_conn = Connection::open(&live_path).expect("open live db");
        live_conn
            .pragma_update(None, "journal_mode", "WAL")
            .expect("enable WAL");
        init_full_schema(&live_conn);
        live_conn
            .execute(
                "INSERT INTO app_settings (key, value, updated_at) VALUES ('version', 'old', '2026-12-07T00:00:00Z')",
                [],
            )
            .expect("insert old setting");
        create_atomic_snapshot_from_path(&live_path, &backup_path).expect("create backup");

        // Simulate newer live data in WAL + explicit sidecar files.
        live_conn
            .execute(
                "UPDATE app_settings SET value = 'new-unsaved' WHERE key = 'version'",
                [],
            )
            .expect("update live setting");
        drop(live_conn);
        fs::write(append_suffix(&live_path, "-wal"), b"stale wal bytes").expect("seed stale wal");
        fs::write(append_suffix(&live_path, "-shm"), b"stale shm bytes").expect("seed stale shm");

        stage_and_validate_snapshot(&backup_path, &staging_path, Some(&live_path))
            .expect("stage valid backup");
        swap_database_file(&staging_path, &live_path).expect("swap database");

        assert!(!append_suffix(&live_path, "-wal").exists());
        assert!(!append_suffix(&live_path, "-shm").exists());
        assert!(!staging_path.exists());

        let restored_conn = Connection::open(&live_path).expect("open restored db");
        let value: String = restored_conn
            .query_row(
                "SELECT value FROM app_settings WHERE key = 'version'",
                [],
                |row| row.get(0),
            )
            .expect("read restored value");
        assert_eq!(value, "old");

        drop(restored_conn);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn live_sqlx_wal_pool_snapshot_close_swap_and_reopen_smoke_test() {
        let dir = temp_test_dir("sqlx-pool-smoke");
        let live_path = dir.join("bujo.db");
        let export_path = dir.join("bujo-backup-2026-12-07.db");

        // Seed initial DB and open a live sqlx WAL pool just like tauri-plugin-sql does at runtime.
        let seed_conn = Connection::open(&live_path).expect("create seed db");
        init_full_schema(&seed_conn);
        seed_conn
            .execute(
                "INSERT INTO entries (id, scope, log_date, original_date, entry_type, status, content, created_at, updated_at)
                 VALUES ('e-1', 'daily', '2026-12-07', '2026-12-07', 'task', 'open', 'Baseline task', '2026-12-07T00:00:00Z', '2026-12-07T00:00:00Z')",
                [],
            )
            .expect("seed entry");
        drop(seed_conn);

        tauri::async_runtime::block_on(async {
            let pool = connect_wal_sqlite_pool(&live_path)
                .await
                .expect("connect live sqlx pool");

            // Export snapshot while pool is actively open in WAL mode.
            create_atomic_snapshot_from_path(&live_path, &export_path)
                .expect("export while sqlx pool open");

            // Mutate live DB via sqlx pool after snapshot.
            sqlx::query(
                "INSERT INTO entries (id, scope, log_date, original_date, entry_type, status, content, created_at, updated_at)
                 VALUES ('e-2', 'daily', '2026-12-07', '2026-12-07', 'task', 'open', 'Post-backup task', '2026-12-07T01:00:00Z', '2026-12-07T01:00:00Z')",
            )
            .execute(&pool)
            .await
            .expect("insert post-backup row via sqlx");

            let count_before: (i64,) =
                sqlx::query_as("SELECT COUNT(*) FROM entries WHERE deleted_at IS NULL")
                    .fetch_one(&pool)
                    .await
                    .expect("count before restore");
            assert_eq!(count_before.0, 2);

            // Validate exported snapshot into staging file while live pool is still open.
            let staging_path = append_suffix(&live_path, ".restore.tmp");
            stage_and_validate_snapshot(&export_path, &staging_path, Some(&live_path))
                .expect("validate snapshot");

            // Release Windows file locks by closing the sqlx pool before swapping & deleting sidecars.
            pool.close().await;
            swap_database_file(&staging_path, &live_path)
                .expect("swap database file after closing sqlx pool");

            // Reopen fresh pool and verify restored snapshot state.
            let reopened = connect_wal_sqlite_pool(&live_path)
                .await
                .expect("reopen sqlx pool");
            let count_after: (i64,) =
                sqlx::query_as("SELECT COUNT(*) FROM entries WHERE deleted_at IS NULL")
                    .fetch_one(&reopened)
                    .await
                    .expect("count after restore");
            assert_eq!(count_after.0, 1);

            let restored_content: (String,) =
                sqlx::query_as("SELECT content FROM entries WHERE id = 'e-1'")
                    .fetch_one(&reopened)
                    .await
                    .expect("fetch restored row");
            assert_eq!(restored_content.0, "Baseline task");

            reopened.close().await;
        });

        let _ = fs::remove_dir_all(&dir);
    }
}
