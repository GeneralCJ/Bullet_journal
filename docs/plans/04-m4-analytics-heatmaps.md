# Milestone 4: Habit Visual Analytics (1M / 6M / 1Y) & Expanded Heatmaps

## Goal
Install `recharts`, build SQLite aggregation queries for `1M` (daily), `6M` (weekly rollups), and `1Y` (weekly/monthly rollups), and render the best paper-styled visual graph for each of the 6 habit types plus expanded `6M` / `1Y` Day Quality Heatmaps.

## 1. Dependencies
```powershell
npm install recharts
```

## 2. SQL Aggregation Layer (`src/db/repositories/analyticsRepo.ts`)
Never fetch thousands of raw rows into React and manually group them for 1-year charts—aggregate in SQLite:
- **1M (Last 30 days / Calendar Month):** Raw daily rows from `tracker_logs` (or `tracker_stack_events` grouped by `log_date`). For `number`, compute a 7-day rolling average via SQL window function or clean helper over the 30-day window.
- **6M (Last 26 weeks):**
  - `boolean` / `count`: Daily cells for the GitHub-style weekly-column heatmap + weekly adherence %.
  - `number` / `time`: Group by ISO week (`strftime('%Y-W%W', log_date)`) returning `week_start`, `avg_val`, `min_val`, `max_val`, `sample_count`.
  - `duration`: Group by week returning `SUM(value)` (total minutes/hours per week).
  - `stack`: Per-item adherence % (`days_logged / total_days`) + daily completion ratio for heatmap.
- **1Y (Last 52 weeks / 12 months):**
  - `boolean` / `count`: 52-week GitHub-style heatmap + monthly completion % bar summary.
  - `number` / `time`: Weekly average + min/max range band (52 clean points, zero visual noise).
  - `duration`: Group by month (`substr(log_date, 1, 7)`) returning `SUM(value)` (12 clean monthly total bars).
  - `stack`: Per-item adherence % bar chart + 52-week consistency heatmap + average time-of-day taken per supplement item.

**Midnight-crossing guard for `time` metrics (e.g., sleep time):**
If `config.isEveningRollover === true`, treat `00:00–03:59` (`0..239`) as `1440..1679` when averaging and plotting, formatting ticks modulo `1440` back into `HH:MM`.

## 3. Chart Mapping (`src/features/analytics/HabitAnalyticsView.tsx`)
Accessible from the top bar **"Graphs"** button or directly from any tracker card in the Habits Pane. Includes Tracker Picker + `1M | 6M | 1Y` segmented control + KPI summary strip (Adherence %, Current Streak, Best Streak, Period Avg/Total):

| Metric Type | 1M View | 6M View | 1Y View |
|---|---|---|---|
| `boolean` | Monthly calendar grid | 26-week GitHub ink heatmap | 52-week GitHub ink heatmap + monthly % bars |
| `count` | Daily bar vs. target line | 26-week multi-shade intensity heatmap | 52-week multi-shade intensity heatmap |
| `number` | Faint daily dots + solid 7-day rolling avg line + target ref line | Weekly avg line + subtle min/max shaded `Area` band | Weekly avg line + subtle min/max shaded `Area` band |
| `time` | Scatter/dot plot (`HH:MM` Y-axis) + target ref line | Weekly avg line + shaded variance band (`HH:MM` Y-axis) | Weekly avg line + shaded variance band (`HH:MM` Y-axis) |
| `duration` | Daily bar chart + daily goal ref line | Weekly total bar chart | Monthly total bar chart |
| `stack` | Daily matrix (`items x days`, hover reveals exact `HH:MM` timestamps) | Per-item adherence % horizontal bars + 26-week heatmap | Per-item adherence % horizontal bars + 52-week heatmap |

## 4. Paper-First Chart Styling
- Chart backgrounds match `--paper-elevated` with hairline `--paper-rule` dashed gridlines (`strokeDasharray="3 3"`).
- Axis ticks use `--font-mono` (`11px`, `--ink-secondary`).
- Tooltips look like crisp paper slips (`--paper-elevated`, `1px solid var(--paper-rule-strong)`, showing exact values, timestamps, AND any daily observation note saved for that date).
- Respect Light Cotton Paper and Night Desk Dark Mode automatically via CSS variables.

## Done Criteria
- Switching between `1M`, `6M`, and `1Y` feels instant (<50ms on a full year of seeded test data).
- Every metric type renders its dedicated chart without broken axes, NaN labels, or midnight/null crashes.
- Hovering a stack day shows the exact `HH:MM` time each supplement or skincare item was logged.
