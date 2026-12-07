# Milestone 7 (Phase 2): Non-Blocking Weekly Google Drive Backup & Versioned Restore

## Goal
Implement automated, non-blocking weekly cloud backup to Google Drive (`drive.appdata` hidden app folder) using the `BackupProvider` interface from M6—overwriting a single clean `bujo-backup.db` file with zero Drive clutter while exposing Google Drive's built-in revision history for safe rollback if a corrupted snapshot ever overwrites the latest copy.

## 1. Prerequisites — Google Cloud Console Setup (User One-Time Step)
Before testing M7, create a free Google Cloud project:
1. Enable the **Google Drive API**.
2. Open **Google Auth Platform -> Audience**:
   - **Personal-only use:** Select **Personal** mode if available for a new app (no 7-day token expiry, restricted strictly to your own Google account; note Personal cannot be converted to External later).
   - **Preparing for future public sharing (Recommended):** Select **External**, fill out basic Branding fields, and click **Publish App (`In production`)**. Do NOT leave an External app in `Testing`, or Google expires refresh tokens every **7 days** (which breaks weekly backups). Wait a few hours after publishing if status propagation lags before doing your first sign-in.
   - Because this app ONLY requests the non-sensitive `https://www.googleapis.com/auth/drive.appdata` scope, it **avoids sensitive/restricted CASA security audits**. (For Phase 3 public release with clean app branding on the consent screen, add a homepage + privacy policy on a verified domain to pass lightweight brand verification.)
3. Open **Clients -> Create Client -> Desktop app**:
   - Copy `Client ID` and `Client Secret` into a gitignored `.env` file (`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`) loaded at build/runtime—**never commit credentials to Git**.
   - *(Note: Google's Desktop OAuth token endpoint still expects `client_secret` alongside PKCE `code_verifier` on token exchange.)*

## 2. New Dependencies
```powershell
npm run tauri add opener
```
In `src-tauri/Cargo.toml`:
- `reqwest = { version = "0.12", features = ["json", "rustls-tls"] }`
- `keyring = { version = "3", features = ["windows-native"] }` (stores refresh token in **Windows Credential Manager**)
- `sha2 = "0.10"`, `base64 = "0.22"`, `rand = "0.8"`, `url = "2"` (for PKCE S256 challenge & OAuth query building)

Update `src-tauri/capabilities/default.json` to include `"opener:default"`.

## 3. Rust Google Drive Module (`src-tauri/src/gdrive.rs`)
All OAuth, token refresh, snapshot generation, and Drive HTTP requests happen inside async Rust—never blocking the UI thread:

### A. OAuth2 Loopback + PKCE Flow (`gdrive_connect`)
1. Bind an ephemeral localhost listener on `127.0.0.1:0` (OS-assigned free port) with a 2-minute timeout.
2. Generate PKCE `code_verifier` (random 64-byte URL-safe string), `code_challenge = BASE64URL(SHA256(code_verifier))`, and random `state` token.
3. Open Google's auth URL in the user's system browser via `tauri-plugin-opener`:
   - `scope=https://www.googleapis.com/auth/drive.appdata`
   - `access_type=offline` + `prompt=consent`
   - `redirect_uri=http://127.0.0.1:{port}/callback`
4. Receive callback, validate `state`, return a clean HTML page (`"Connected to BuJo — you can close this tab."`), exchange `code` + `code_verifier` + `client_id` + `client_secret` at `https://oauth2.googleapis.com/token`.
5. Store `refresh_token` in **Windows Credential Manager** via `keyring::Entry::new("bujo-paper-journal", "gdrive_refresh_token")?.set_password(&token)`.
6. Return `{ connected: true }` (never send the raw refresh token to the WebView frontend).

### B. Disconnect (`gdrive_disconnect`)
- Revoke token via Google revoke endpoint (best-effort) and remove from Windows Credential Manager using `keyring` v3 `delete_credential()`.
- Clear `gdrive_file_id` and `gdrive_connected` in `app_settings`.

### C. Non-Blocking Weekly Backup (`gdrive_backup_now` + Startup Scheduler)
1. Reuse M6's `create_atomic_snapshot(app, temp_path)` inside `spawn_blocking` to write a clean WAL-safe snapshot into `app_cache_dir()/bujo-cloud-upload.db`.
2. Obtain a fresh access token using the `keyring` refresh token. (If Google returns `invalid_grant`, emit `backup-status: { state: 'auth_expired' }` so the UI prompts reconnect instead of silently failing.)
3. Check for existing `bujo-backup.db` inside `appDataFolder`:
   - `GET https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=name='bujo-backup.db' and trashed=false&fields=files(id,modifiedTime)`
4. **If file exists (single-file overwrite — zero folder clutter):**
   - `PATCH https://www.googleapis.com/upload/drive/v3/files/{fileId}?uploadType=media` with `Content-Type: application/x-sqlite3` and the raw temp file bytes.
   - Google Drive overwrites the active file in place AND automatically retains previous binary revisions (up to 30 days / 100 revisions) for rollback safety.
5. **If file does not exist (first backup):**
   - `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart` with metadata `{ "name": "bujo-backup.db", "parents": ["appDataFolder"] }` + binary body.
6. Delete `app_cache_dir()/bujo-cloud-upload.db` in a guaranteed cleanup step.
7. Return `{ fileId, timestamp }`; frontend updates `last_cloud_backup_at` and `gdrive_file_id` in `app_settings`.

### D. Startup 7-Day Background Trigger (Zero Slowdown)
- On `"main"` window startup, wait 5 seconds (so initial render + local SQLite load stay 100% instant), then check `app_settings`:
  - If `gdrive_connected === 'true'` and `gdrive_auto_weekly === 'true'` and (`last_cloud_backup_at` is missing or `>= 7 days` old):
  - Trigger `gdrive_backup_now` asynchronously in the background.
  - If offline / network unreachable: fail silently, log `state: 'offline_retry'`, and retry on next launch—never show intrusive error modals while working offline.

### E. Cloud Revision List & Safe Restore (`gdrive_list_revisions`, `gdrive_restore_revision`)
- `gdrive_list_revisions`: calls `GET https://www.googleapis.com/drive/v3/files/{fileId}/revisions?fields=revisions(id,modifiedTime,size)` so the user can pick either the latest weekly backup OR an earlier revision if they accidentally corrupted/deleted data before Sunday's overwrite.
- `gdrive_restore_revision(revisionId)`: downloads `GET https://www.googleapis.com/drive/v3/files/{fileId}/revisions/{revisionId}?alt=media` (or latest file `?alt=media`) to `app_cache_dir()/bujo-cloud-restore.db`, then delegates to M6's `validate_and_restore_snapshot` (which validates tables + saves a local pre-restore safety copy before swapping).

## 4. Frontend Integration (`src/services/backup/googleDriveBackup.ts`)
- Implement `BackupProvider` (`exportBackup`, `restoreBackup`, `listRevisions`) wrapping the Rust commands above.
- Upgrade the Top Bar Backup Paper Popover:
  - **Cloud Backup (Google Drive)** section:
    - Connect / Disconnect Google Drive button.
    - Toggle: **Auto-backup weekly in background** (default ON once connected).
    - Status line: `Last cloud backup: Dec 7, 10:30 AM` (or subtle `"Backing up..."` / `"Offline — will retry"` / `"Reconnect required"` ink pill).
    - **Back Up Now** button + **Restore from Cloud** drawer listing available Drive revisions with dates and file sizes.

## Done Criteria
- Clicking **Connect Google Drive** opens the system browser, completes loopback PKCE login, and saves the refresh token strictly in Windows Credential Manager (verified via Windows Credential Manager UI; zero tokens in `localStorage` or SQLite).
- App startup remains instant (<1s) even with Wi-Fi disabled—background backup detects offline state cleanly and retries next launch.
- Running backup twice overwrites the exact same `bujo-backup.db` in `appDataFolder` (zero duplicate files) while **Restore from Cloud** lists both revisions and restores either cleanly.
- Disconnecting removes the Windows Credential Manager entry via `delete_credential()`.
