# Milestone 2: Future Log, Monthly Log + Red/Green Heatmap, Weekly Spread & Carry-Forward

## Goal
Complete the full offline notebook workflow across 3 primary tabs (`Future Log`, `Monthly Log`, `Daily Log`), add the GitHub-style Red/Green Day Quality Heatmap directly below the Monthly Log, implement the 8-box Weekly Spread with 7th-day review, add `collections`, and build the Unfinished Tasks carry-forward prompt.

## 1. Repositories (`src/db/repositories/`)
- `collectionsRepo.ts`: CRUD + archive for study/career tracks (e.g., `DSA`, `Cohort`, `College`, `Job Hunt`) with muted ink colors.
- `monthlyMetaRepo.ts`: `getMonthlyMeta(monthKey)`, `getYearlyMeta(year)`, `upsertMonthlyMeta(monthKey, patch)`.
- `weeklyReviewsRepo.ts`: `getWeeklyReview(weekStartDate)`, `upsertWeeklyReview(weekStartDate, patch)`.
- Extend `entriesRepo.ts`:
  - `getUnfinishedTasksBefore(date)`: returns open daily tasks from prior dates (last 30 days) + open monthly tasks for the current `YYYY-MM`.
  - `migrateEntryToDate(entryId, targetDate)`: marks original entry `status = 'migrated'` and creates a new `scope = 'daily'` entry on `targetDate` with `migrated_count = old.migrated_count + 1`, preserving `original_date`, `collection_id`, `content`, and optional times.
  - `getEntriesForDateRange(startDate, endDate)` for the 8-box Weekly Spread.

## 2. Top Navigation & Collections Filter
- 3 primary notebook tabs in the top bar: **`Future Log` | `Monthly Log` | `Daily Log`**.
- Contextual period switcher matching active tab (Year `2026`, Month `December 2026`, or Day/Week).
- Lightweight **Collections** manager modal + inline collection pill selector on entries (subtle ink tag, never garish pills).

## 3. Tab 1: Future Log (`src/features/future-log/`)
Faithful to the user's paper Future Log:
- Responsive grid of all **12 months** (Jan–Dec) for the selected year on a subtle `.paper-dots` background.
- Each month card contains:
  - Header (`January`, `February`, ...) — clicking opens that month in **Monthly Log**.
  - Compact `Su M Tu W Th Fr Sa` mini calendar with **week numbers** in the left margin (`font-mono`).
  - Lined **Milestones & Events** list (`scope = 'future'`, `log_date = 'YYYY-MM'`) with quick inline add.
  - Short **Monthly Theme / Mindset Note** (`monthly_meta.future_theme`, auto-saved).

## 4. Tab 2: Monthly Log + Red/Green Day Heatmap (`src/features/monthly-log/`)
### Top Spread (Two-Column Paper Layout)
- **Left Column (Vertical `1-31` Date Strip):**
  - Rows for every day of the month (`1 Tue`, `2 Wed`, ..., `31 Thu`) in `font-mono`.
  - Shows dated milestones/events for that day (click any row to add/edit an inline milestone or jump to that day's Daily Log).
- **Right Column (Monthly Planning):**
  - **Monthly Focus & Deadlines** (`monthly_meta.monthly_focus`).
  - **Problems -> Solution** structured note box (`monthly_meta.problems_solutions`).
  - **Recurring Reminders** box (`monthly_meta.recurring_reminders`, e.g., cold-email, referrals).
  - **Monthly Master Task List** (`scope = 'monthly'`, `log_date = 'YYYY-MM'`) + "Pull from Future Log" button if `future` items exist for this month.

### Bottom Section (Directly Below Monthly Log): Red/Green Day Quality Heatmap
- Reusable CSS Grid component (`src/shared/DayQualityHeatmap.tsx`) styled like a GitHub contribution graph using the stationery ink palette (`--ink-red-deep`, `--ink-red-soft`, `--ink-neutral`, `--ink-green-soft`, `--ink-green-deep`).
- Default view shows the selected month's days in a clean weekly-row calendar grid + quick summary strip (`X Green Days · Y Red Days · Z Rest/Empty`).
- Includes a `1M | 6M | 1Y` toggle right on the heatmap header.
- Hovering any square shows tooltip: Date, Completion % (e.g., `4/5 · 80%`), manual override badge if set, and first line of WND note. Clicking a square navigates straight to that date in **Daily Log**.

## 5. Tab 3: Daily Log — Dual View Mode (`Today Split` | `8-Box Weekly Spread`)
Add a crisp paper toggle inside Daily Log:
- **Today Split View** (from M1) enhanced with:
  - **Unfinished Tasks Banner:** Appears at top of Today's log whenever unfinished tasks exist from earlier days (or open Monthly tasks). Shows task age + `migrated_count` badge (highlight in terracotta ink if migrated 3+ times). Each item has one-click **Carry Forward (`>`)** or **Drop (`—`)**, plus "Carry All Yesterday's Open Tasks".
  - Collection tag selector on rapid input (`#DSA` autocomplete or compact dropdown).
- **8-Box Weekly Spread** (faithful to user's paper spread):
  - 4x2 bordered notebook grid for the active 7-day week (default Mon–Sun so Sunday is Day 7).
  - **Boxes 1–7:** One box per day showing circled date number, rapid-logged bullets (`•` / `×`), time badges, bottom WND note, and corner Red/Green ink dot. Clicking `+` adds directly into that day.
  - **Box 8 (7th-Day Weekly Review):**
    - Top: **Weekly Goals** (`scope = 'weekly_goal'`, `log_date = weekStartDate`) marked with `*` / `×`.
    - Bottom: **Achieved** (`weekly_reviews.achieved_notes`) and **Missed / Do Better Next Week** (`weekly_reviews.missed_next_week_notes`).

## Done Criteria
- Clicking any month in Future Log opens that exact month in Monthly Log.
- Completing/uncompleting tasks in Daily Log immediately updates the Red/Green squares in the Monthly Log heatmap.
- Carrying forward an unfinished task marks the old row `migrated` and creates today's copy with `migrated_count + 1`.
- 8-Box Weekly Spread displays all 7 days + editable 7th-day review box cleanly on a standard laptop viewport (1366x768+).
