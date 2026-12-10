# Milestone 8: Pomodoro Focus Clock & Pin-Bar Background Timer

## Goal
Add a calm, stationery-styled **Clock** page (`PaperHeader` tab) paired with a compact live Pomodoro bar inside the **`340x520` Desktop Mini-Widget (Pin Bar)**—supporting fixed custom focus/break durations, **Auto Loop (Focus ↔ Break)** vs. **Timer Only (Focus stops when finished)** modes, start/end sound chimes, reliable background countdown across hidden/minimized windows, **Finish Early & Log** preservation for partial focus sessions, **Hours Studied + Rounds Completed** tracking, and Pomodoro time visibility inside **Day Quality**.

## Non-Goals (Scope Guard)
- **No Daily Task (`entries`) linking in M8:** Tasks and habits stay completely decoupled in v1 to avoid UI clutter (`entries` / `EntryRow` untouched). Users can type an optional plain text focus label (e.g., `"Reasoning"`) directly on the timer.
- **No automatic habit/Daily Log injection:** Study minutes stay inside the Clock ledger & Pin Bar stats (can be bridged in a future milestone if desired).
- **No network audio files or cloud timer sync:** Sounds are synthesized 100% offline.

## 1. Dependencies & Tauri v2 Capabilities
- **npm packages:** None (uses offline Web Audio API for chimes and existing `@tauri-apps/api` + `lucide-react`).
- **Cargo crates / Tauri plugins:** None required beyond existing `tauri`, `serde`, `serde_json`, `chrono`. Any OS-level desktop background ticker/hooks in `src-tauri/src/pomodoro.rs` must compile cleanly under desktop targets (and be guarded with `#[cfg(desktop)]` where desktop window/app handle features apply).
- **Capabilities (`src-tauri/capabilities/default.json`):** Keep `"windows": ["main", "widget"]`. No new plugin permissions needed (`core:event:default` already permits emitting/listening to custom `pomodoro-state` and `pomodoro-completed` events).

## 2. Database Changes (Sync-Ready & Append-Only)
- **Migration:** `src-tauri/migrations/002_pomodoro.sql` registered as `version: 2` (`MigrationKind::Up`) in `src-tauri/src/lib.rs`. Never edit `001_init.sql` and never put `PRAGMA journal_mode = WAL` inside the SQL file.
```sql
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
```
- **Fixed Custom Settings in Existing `app_settings` (`settingsRepo.ts`):**
  - `pomodoro_focus_minutes` (default `"25"`, user custom fixed integer minutes)
  - `pomodoro_break_minutes` (default `"5"`, user custom fixed integer minutes)
  - `pomodoro_auto_switch` (`"true"` = Auto Loop Focus ↔ Break, `"false"` = Timer Only)
  - `pomodoro_sound_enabled` (`"true"` | `"false"`)
  - `pomodoro_label` (last optional focus label, e.g. `"Reasoning"`)
- **Types (`src/db/types.ts`):**
  - Add `"pomodoro"` to `DbChangeDomain`.
  - Add `PomodoroMode = "focus" | "break"`, `PomodoroStatus = "idle" | "running" | "paused"`, `PomodoroSession`, `PomodoroRuntimeState`, and `PomodoroDayStats` (`totalFocusSeconds`, `completedRounds`, `partialSessions`).

## 3. Data Layer, Rust Background Engine & Cross-Window Sync
- **Repository (`src/db/repositories/pomodoroRepo.ts`):**
  - Parameterized `$1, $2` queries only; `WHERE deleted_at IS NULL` on all active reads; UUIDv4 IDs (`crypto.randomUUID()`).
  - `createPomodoroSession(input)`: inserts focus/break record (`actual_seconds`, `planned_seconds`, `completed_full_round`), calls `emitDbChanged("pomodoro")`.
  - `getPomodoroStatsForDate(logDate: string)`: SQL `SUM(actual_seconds)` and `SUM(completed_full_round)` where `mode = 'focus'` and `deleted_at IS NULL`.
  - `listPomodoroSessionsForDate(logDate: string)` and `getPomodoroStatsInRange(startDate: string, endDate: string)`: returns per-day `{ logDate, focusSeconds, completedRounds }` rollups so both **Clock** stats and **Day Quality** (`useDayQuality.ts`) can read Focus time per day cleanly without mixing SQL across repositories.
  - `softDeletePomodoroSession(id: string)`: soft-deletes via `deleted_at` and calls `emitDbChanged("pomodoro")`.
- **Background Countdown Authority (`src-tauri/src/pomodoro.rs`):**
  - Maintains authoritative wall-clock timer state (`status`, `phase`, `focus_minutes`, `break_minutes`, `auto_switch`, `sound_enabled`, `label`, `started_at_iso`, `phase_started_epoch_ms`, `target_end_epoch_ms`, `paused_remaining_sec`, `planned_seconds`) in Tauri managed state so minimizing/hiding `"main"` or `"widget"` never causes `setInterval` timer drift.
  - Spawns a lightweight async background loop (`tauri::async_runtime::spawn`) that wakes/ticks when a timer is running, emits `"pomodoro-state"` snapshots and `"pomodoro-completed"` events (with `{ mode, label, plannedSeconds, actualSeconds, completedFullRound, startedAt, endedAt, nextPhaseStarted }`) even when windows are minimized/hidden, and flips automatically into `break` or back to `focus` if `auto_switch == true`—or returns cleanly to `idle` if `auto_switch == false` (**Timer Only**).
  - Commands registered in `lib.rs`: `pomodoro_get_state`, `pomodoro_set_config`, `pomodoro_start`, `pomodoro_pause`, `pomodoro_resume`, `pomodoro_finish_early`, `pomodoro_reset`.
  - Clicking **`X`** on the widget (`close_widget_or_quit`) or closing `"main"` with widget hidden continues calling `app.exit(0)` immediately as required.
- **Events (`src/db/events.ts` & `src-tauri/src/lib.rs`):**
  - `"main"` (`ClockView`) and `"widget"` (`WidgetApp`) subscribe to `"pomodoro-state"`, `"pomodoro-completed"` (only one designated active listener logs completed rounds once via deterministic `startedAt` idempotency guard—never double-inserting across both windows!), and `useDbSubscription(["pomodoro", "settings"], ...)` so Hours Studied and Rounds Completed stay identical in both windows.
- **Offline Audio (`src/shared/pomodoroAudio.ts`):**
  - Pure Web Audio API chime synthesizer (`playPomodoroStartSound()`, `playPomodoroEndSound(phase)`) with distinct calm desk-bell / singing-bowl tones for Focus start, Focus end, and Break end (respects `sound_enabled`).

## 4. UI & Paper-First Design (`src/features/clock/` + Widget Pin Bar)
- **Entry Point:**
  - Add 6th compact tab **`Clock`** in [PaperHeader.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/shared/PaperHeader.tsx) (`NotebookTab` adds `"clock"`, compact spacing so all tabs fit cleanly at `minWidth: 960`).
  - Optional tiny status badge/dot on the `Clock` tab while a timer is actively running.
- **Components (`src/features/clock/`):**
  - `src/features/clock/ClockView.tsx`:
    - Large `JetBrains Mono` (`tabular-nums`) countdown display + phase pill (`Focus` vs `Break`) + optional focus label input (`e.g. Reasoning`, Enter-to-apply or quick apply).
    - **Fixed Custom Time controls:** Numeric minutes inputs/presets for **Focus** & **Break** saved persistently to SQLite `app_settings` (`pomodoro_focus_minutes`, `pomodoro_break_minutes`) so they remain fixed across sessions & app restarts.
    - **Mode Switch:** Segmented Paper toggle between **Auto Loop (Focus ↔ Break)** and **Timer Only (Stop after Focus)**.
    - **Controls:** **Start** (plays start chime), **Pause / Resume**, **Finish & Log** (enabled once elapsed >= 60s; logs actual elapsed seconds to `Hours Studied` with `completed_full_round = 0` instead of discarding half-done sessions!), **Reset**, and **Sound On/Mute** toggle.
    - **Stats & Ledger:** Today's **Hours Studied** (`Xh Ym`), **Rounds Completed** (`N`), Today/7-Day summary cards, and a ruled `.paper-row` session history table showing full rounds (`Round`) vs logged early finishes (`Partial`) + optional label.
  - `src/features/clock/usePomodoro.ts`: Shared hook used by both `ClockView` and `WidgetApp` (`PomodoroMiniBar`).
- **Paper Tokens:** Uses `--paper-bg`, `--paper-surface`, `--paper-elevated`, `--paper-rule`, `--paper-rule-strong`, `--ink-primary`, `--ink-accent`, `--ink-green-deep` (Focus/Done), `--btn-primary-*` / `--btn-secondary-*` (zero `#FAF7F2` hardcoded issues).
- **Desktop Mini-Widget (`340x520`) Impact (`src/features/widget/PomodoroMiniBar.tsx` + `WidgetApp.tsx`):**
  - Compact sticky Pomodoro bar placed right below the dock snap strip in [WidgetApp.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/features/widget/WidgetApp.tsx):
    - Row 1: Phase indicator (`Focus` / `Break`) + truncated optional label + tabular `MM:SS` + Today's compact stat (`1h 40m · 2 rnds`).
    - Row 2: Compact **Start/Pause**, **Finish & Log** (when elapsed >= 60s), **Reset**, **Loop / 1x** mode toggle button, and **Mute/Unmute** icon button—leaving scrollable room for Today's Tasks, WNDT, and Pinned Habits.
- **Day Quality Integration (`src/features/day-quality/useDayQuality.ts`, `src/features/day-quality/DayQualityView.tsx`, `src/shared/DayQualityHeatmap.tsx`):**
  - `useDayQuality` fetches `pomodoroRepo.getPomodoroStatsInRange(win.startDate, win.endDate)` in parallel alongside `dayLogsRepo.getDailyCompletionStatsInRange` and subscribes to `["entries", "day_logs", "pomodoro"]`.
  - **Period summary:** Display total **Hours Studied & Rounds Completed** across the active `1M | 3M | 6M | 1Y` window right in the **Day Quality** header/summary line alongside Green / Red / Rest day counts.
  - **Per-day inspection & `1M` tiles:** Hovering or focusing any day cell in `DayQualityHeatmap` shows that day's Pomodoro focus duration & completed rounds in the inspection slip (e.g., `4/5 · 80% · Focus 2h 15m (4 rounds)`), and `1M` tiles display compact focus time cleanly without altering task-based Red/Green day-quality scoring rules.

## 5. Edge Cases & Failure Modes
- **Prevent duplicate session inserts across `"main"` + `"widget"`:** Both windows are alive at the same time in Tauri; either insert completed/early-finished `pomodoro_sessions` directly inside a deduplicated handler (e.g., deterministic UUID / `started_at` uniqueness check or single Rust->UI/SQLite coordinator) so finishing 1 round NEVER writes 2 rows into `pomodoro_sessions`.
- **Background audio / minimized WebView:** Verify whether Windows WebView2 delivers Web Audio chimes when minimized/hidden; if WebAudio suspends when both windows are minimized, add a lightweight Rust/OS fallback cue or verify non-suspended playback during manual Windows smoke testing.
- **Hidden window throttling (`Pin Left` / `Alt+Shift+B`):** Countdown display always derives remaining seconds from Rust `target_end_epoch_ms - nowMs` (never `sec--`), so unhiding a window snaps immediately to the exact remaining second.
- **Finish Early threshold:** Ignore accidental `< 60s` resets cleanly without polluting the ledger (`Finish & Log` appears/enables at `>= 60s` elapsed focus time); breaks finished early do not inflate Focus Hours Studied.
- **Backup & Restore:** `VACUUM main INTO` in [backup.rs](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src-tauri/src/backup.rs) automatically snapshots `pomodoro_sessions` and `app_settings`; keep `REQUIRED_TABLES` compatible with older pre-M8 snapshots.

## Done Criteria (Manual Smoke Tests on Windows)
- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run build`, and `cargo test --manifest-path src-tauri/Cargo.toml` pass with zero errors.
- [ ] Custom Focus (`45m`) and Break (`10m`) durations persist fixed across full app close & reopen.
- [ ] Starting a Focus timer plays the start chime, runs accurately in the background when minimized/hidden (`Alt+Shift+B` / `Pin Left`), stays live-synced between **Clock** page and **Pin Bar**, and plays the ending chime at `00:00`.
- [ ] **Auto Loop** automatically switches Focus -> Break -> Focus with chimes; **Timer Only** stops cleanly after Focus ends with zero break auto-start.
- [ ] Clicking **Finish & Log** after >= 1 min preserves elapsed focus time in **Hours Studied** (e.g., `+32m`) without falsely incrementing **Rounds Completed**, while 100%-finished Focus timers increment both **Hours Studied** and **Rounds Completed** (`1` row only, verified across both `"main"` and `"widget"`).
- [ ] Clicking **`X`** on the pinned widget still quits the entire app immediately even while a timer is running.
- [ ] **Day Quality** displays period Pomodoro **Hours Studied & Rounds** across `1M | 3M | 6M | 1Y` and shows each day's recorded Focus duration & rounds in the Day Quality inspection slip / `1M` tiles.
