# Master Roadmap & Antigravity Execution Guide (Gemini 4 Hydrogen)

## 1. How to Run This Project in Antigravity with Gemini 4 Hydrogen
Gemini 4 Hydrogen has a 1M token context window and fast execution, making it strong for structured milestone builds—provided you keep each milestone in a fresh chat and use `High` thinking on architectural work.

### Built-In Antigravity Skills (Zero External Planning Needed)
| Slash Command | When to Use | What It Does |
|---|---|---|
| **`/plan /execute-milestone @docs/plans/<file>.md`** | Building M1–M7 or any new M8+ plan | Reads rules + milestone, creates an Implementation Plan for approval, builds strictly in scope, verifies `tsc` + `npm run build` + `cargo check`. |
| **`/plan-new-feature <your idea>`** | Anytime you have a new feature idea in the future | Critiques weak points bluntly, asks sharp clarifying questions, checks DB/sync/paper/widget invariants, writes `docs/plans/08-m8-<slug>.md`, and updates this roadmap—without touching app code. |
| **`/audit-architecture`** | After every 2–3 milestones or custom features | Scans the repo for SQL-in-UI leaks, `localStorage` usage, missing soft-delete filters, broken widget sync, or paper-theme drift. |

### Recommended Settings per Milestone
| Milestone | Plan File | Phase | Hydrogen Thinking | Why |
|---|---|---|---|---|
| **M1** | `docs/plans/01-m1-foundation-daily-log.md` | Phase 1 (Offline) | **High** | Tauri v2 scaffold, 9-table SQLite schema, WAL init, capabilities, design system |
| **M2** | `docs/plans/02-m2-future-monthly-weekly.md` | Phase 1 (Offline) | **Medium / High** | Multi-tab notebook spreads, Red/Green heatmap, carry-forward logic |
| **M3** | `docs/plans/03-m3-habits-supplements.md` | Phase 1 (Offline) | **High** | 6-type tracker engine + timestamped stack events + tabular sheet |
| **M4** | `docs/plans/04-m4-analytics-heatmaps.md` | Phase 1 (Offline) | **Medium** | Recharts + SQL rollups (1M/6M/1Y) + CSS Grid heatmaps |
| **M5** | `docs/plans/05-m5-desktop-widget.md` | Phase 1 (Offline) | **High** | Dual Tauri v2 windows, tray icon, global hotkey, cross-window sync |
| **M6** | `docs/plans/06-m6-backup-sync-ready.md` | Phase 1 (Offline) | **High** | Async Rust `VACUUM INTO`, safe restore, `BackupProvider` interface |
| **M7** | `docs/plans/07-m7-google-drive-backup.md` | Phase 2 (Cloud) | **High** | OAuth2 Loopback + PKCE, Windows Credential Manager, background weekly Drive backup & revision restore |
| **M8** | `docs/plans/08-m8-pomodoro-clock.md` | Phase 1 (Offline) | **High** | Clock page + Pin-Bar background Pomodoro timer, fixed custom durations, Auto Loop vs Timer Only, Finish Early log, Hours & Rounds |

### Execution Rules
1. **Start a fresh conversation for each milestone** so context compaction never strips architectural details.
2. **Always review the Implementation Plan artifact** before clicking Approve—check that Hydrogen did not put SQL inside React components, `PRAGMA journal_mode = WAL` inside `*.sql` migrations, or OAuth tokens in `localStorage`.
3. **Test on Windows (`npm run tauri dev`)** after every milestone before moving on.
4. **Ship M1–M6 and use the app daily for 1–2 weeks before starting M7.**

### Copy-Paste Starter Prompts
- **M1:** `/plan /execute-milestone @docs/plans/01-m1-foundation-daily-log.md`
- **M2:** `/plan /execute-milestone @docs/plans/02-m2-future-monthly-weekly.md`
- **M3:** `/plan /execute-milestone @docs/plans/03-m3-habits-supplements.md`
- **M4:** `/plan /execute-milestone @docs/plans/04-m4-analytics-heatmaps.md`
- **M5:** `/plan /execute-milestone @docs/plans/05-m5-desktop-widget.md`
- **M6:** `/plan /execute-milestone @docs/plans/06-m6-backup-sync-ready.md`
- **M7:** `/plan /execute-milestone @docs/plans/07-m7-google-drive-backup.md`
- **M8:** `/plan /execute-milestone @docs/plans/08-m8-pomodoro-clock.md`
- **Any Future Idea (M8+):**
  1. In Chat A (High thinking): `/plan-new-feature <describe your idea, e.g., add a built-in Pomodoro timer linked to my study duration tracker>`
  2. Answer its clarifying questions and approve the generated `docs/plans/08-m8-<slug>.md`.
  3. In a fresh Chat B: `/plan /execute-milestone @docs/plans/08-m8-<slug>.md`

---

## 2. Complete Product Requirements Summary
1. **Future Log:** 12 mini `Su-Sa` monthly calendars with week numbers, dated exam/career milestones beside each month, and a short monthly theme note. Clicking a month jumps to its Monthly Log.
2. **Monthly Log + Red/Green Day Quality Heatmap:**
   - Vertical `1-31` date strip with day-of-week labels for scheduled events.
   - Planning area: Monthly Focus, **Problems -> Solution** block, Recurring Reminders, and Monthly Tasks.
   - Directly below Monthly Log: **GitHub-style Red/Green Day Quality Heatmap** (`>50%` completed daily tasks = Green, `<=50%` = Red, 0 tasks = Neutral Gray, with one-click manual override for Rest or misleading days). Expandable to 6M / 1Y.
3. **Daily Log + 7th-Day Weekly Review + Time Blocks:**
   - Supports **Today Split View** (Left 60% rapid log + timed schedule + WND reflection; Right 40% today's habit logger) AND **8-Box Weekly Spread** (7 day boxes + 8th box for Weekly Goals `*` and Achieved vs. Missed/Next Week review).
   - Time-block rapid input: `2pm-4pm Read book`, `14:00-16:00 DSA`, `@18:30 Submit form`.
   - **Unfinished Tasks Prompt:** One-click Carry Forward (marks old `migrated`, copies to today with `migrated_count + 1`) or Drop.
4. **6-Type Habit, Metric & Supplement Engine + 1M/6M/1Y Graphs:**
   - `boolean` (Workout, Running), `count` (Minoxidil 2x/day), `number` (Weight + 7-day avg), `time` (Wake-up), `duration` (Study hours), `stack` (Supplements with exact `HH:MM` taken + Skincare `S,M,C,T` legends).
   - Separate daily observation note (never pollutes chart numbers) + optional target countdowns (`120 days left`).
   - Classic multi-month tabular tracker sheet (`1-31` rows across months, `NA` on invalid dates) PLUS `1M | 6M | 1Y` visual graphs.
5. **Desktop Mini-Widget:** Compact `340x520` index-card window toggled from System Tray or `Alt+Shift+B` with Pin Always-on-Top, today's timed tasks (complete + quick-add), and one-tap habit/supplement logging.
6. **Phased Cloud & Sync Expansion Path:**
   - **Phase 1 (M1–M6):** 100% offline Windows app + atomic local backup/restore.
   - **Phase 2 (M7):** Non-blocking weekly background Google Drive backup (`drive.appdata` single-file overwrite + built-in Drive revision history rollback).
   - **Phase 3 (Future via `/plan-new-feature`):** Row-level multi-device sync (PowerSync / Turso) by swapping `src/db/client.ts` + public Windows installer / mobile companion.
