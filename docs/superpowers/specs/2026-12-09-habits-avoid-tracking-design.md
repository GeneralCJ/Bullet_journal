# Habits Tab Rename & Avoid / Addiction Tracking Design

**Date:** 2026-12-09  
**Approach:** Option A — Explicit Daily Check-in (**Stayed Clean** vs **Slipped**) stored cleanly in SQLite via `trackers.config_json` (`habitPolarity: "avoid"`), with 1-click avoid starter templates and honest Green/Red heatmaps & clean-day streaks.

---

## 1. Intent & Why
1. Rename the **Graphs** tab ([PaperHeader.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/shared/PaperHeader.tsx)) and page heading to **Habits** so habits, addictions, trends, and streaks live under one clear home.
2. Add first-class support for habits to **avoid / quit** (e.g., *Alcohol-Free*, *No Smoking / Vaping*, *No Junk Food / Sugar*, *No Doomscrolling*) so staying clean builds streaks and lights up Green, while relapses/slips show honestly in Red.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Rename "Graphs" -> "Habits":**
   - Change the 4th tab label in [PaperHeader.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/shared/PaperHeader.tsx) from `"Graphs"` to `"Habits"` (keep internal `NotebookTab` id `"analytics"`).
   - Update the main heading in [HabitAnalyticsView.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/features/analytics/HabitAnalyticsView.tsx) to **`Habits & Trends`** and include a **`+ New Habit`** button (opening [TrackerModal.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/features/habits/TrackerModal.tsx)) directly on the **Habits** page header & empty state.
2. **Avoid / Addiction Polarity Model (`habitPolarity`):**
   - Extend `TrackerConfig` in [types.ts](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/db/types.ts) and [trackerUtils.ts](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/shared/trackerUtils.ts) with `habitPolarity?: "build" | "avoid"` (defaults to `"build"` when omitted).
   - No SQLite schema migration required: persisted in `trackers.config_json` and `tracker_logs.value`.
   - **Supported metric types for `"avoid"`:** *(settled builder call)*
     - **`boolean` (`Stayed Clean` / `Slipped`):**
       - `value === 1` -> **Stayed Clean** (`Goal Met = true`, Green `--ink-green-deep`, builds Clean Streak).
       - `value === 0` -> **Slipped** (`Goal Met = false`, Red `--ink-red-deep`, breaks Clean Streak).
       - `value === null` -> **Unlogged** (`Goal Met = false`, Neutral `--ink-neutral`, ignored in Clean Rate denominator).
     - **`count` / `number` / `duration` / `time` limits:** `"avoid"` pairs cleanly with `targetDirection: "lte"` (defaulted to `"lte"` when selecting Avoid in `TrackerModal`); meeting `<= target` is Green (`--ink-green-deep`), exceeding `target` is Red (`--ink-red-deep` when `avoid`, or `--ink-red-soft` / red on `lte` overshoot). `"stack"` stays Build-only (hidden/disabled when Avoid is selected).
   - Update `TodayHabitsPane` `count` progress bar coloring and `HabitHeatmapGrid.tsx` to respect `targetDirection === "lte"` as well as `habitPolarity === "avoid"`.
3. **Honest Clean Rate & Clean Streak for Avoid Habits:** *(settled builder call)*
   - For `"avoid"` habits, KPI cards in `HabitAnalyticsView.tsx` / `analyticsRepo.ts` show **`Clean Rate`** (`cleanDays / loggedDays` when at least 1 day is logged, else `0%`), **`Clean Streak`**, **`Best Clean Streak`**, and **`Clean Days`** (`X / Y logged`, or period sum/avg for numeric limits).
   - `getMonthlyAdherenceSummary` (1Y bar chart) uses `cleanDays / loggedDaysInMonth` (`0` if no check-ins that month) for `"avoid"` habits so starting mid-month shows honest clean adherence.
   - `useHabits.ts` computes streaks for all `"avoid"` habits (not just `"boolean"`) using `isGoalMetForValue`, rendering **`Xd clean`** in `TodayHabitsPane`.
4. **1-Click Avoid Starter Templates ([trackerUtils.ts](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/shared/trackerUtils.ts), [TrackerModal.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/features/habits/TrackerModal.tsx)):** *(settled builder call)*
   - Add an **Intent / Kind** segmented toggle in `TrackerModal.tsx`: **Build Habit** (`"build"`) vs **Avoid / Quit** (`"avoid"`).
   - Keep starter templates as individual **1-click prefill template pills** grouped into **Build Habits & Metrics** (existing 7) and **Habits to Avoid** (*Alcohol-Free*, *No Smoking / Vaping*, *No Junk Food*, *No Doomscrolling*) using `applyTemplate(...)` (no `UNIQUE(name)` collision errors; user can tweak name or widget visibility before saving).
5. **Daily Check-in & Widget Logging ([TodayHabitsPane.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/features/habits/TodayHabitsPane.tsx), [WidgetApp.tsx](file:///c:/Users/sumit/Desktop/projects/bulletjournal/src/features/widget/WidgetApp.tsx)):**
   - Avoid boolean habits show an `"Avoid"` Paper pill and two explicit 1-tap toggle buttons: **Stayed Clean** (`1`, green when active) and **Slipped** (`0`, red when active); compact widget uses concise **Clean** / **Slipped** buttons. Clicking the active state clears back to `null`.
   - Daily observation notes (`tracker_logs.note`) continue working identically for triggers/context, and `db-changed` (`"habits"`) keeps Today, Widget, and the **Habits** tab live-synced.

### Non-Goals
- Automatic/passive "zero-tap clean" streak filling without user check-ins (ruled out in Option A).
- Automatic database seeding of trackers without user confirmation via `TrackerModal`.

### Anti-Goals
- Mutating `src-tauri/migrations/001_init.sql` or storing habit logs outside SQLite (`sqlite:bujo.db`).
- Treating `0` (Slipped) as unlogged neutral gray in heatmaps or using hardcoded `#FAF7F2` instead of CSS variables (`var(--btn-primary-fg)` / Paper tokens).

---

## 3. Architecture & Constraints
- **4-layer invariant:** UI (`PaperHeader`, `HabitAnalyticsView`, `HabitHeatmapGrid`, `TodayHabitsPane`, `TrackerModal`, `WidgetApp`) -> Hooks (`useHabits`, `useHabitAnalytics`, `useWidget`) -> Repositories (`trackersRepo`, `analyticsRepo`) -> `sqlite:bujo.db`.
- **`themeCss.test.ts` compliance:** Never put `"#FAF7F2"` into `TrackerModal.tsx`, `TrackerSheetModal.tsx`, `WeeklySpreadView.tsx`, or `MonthMiniCard.tsx`.

---

## 4. Approaches Considered
- **Option A (Picked): Explicit Daily Check-in ("Stayed Clean" vs "Slipped") + `habitPolarity: "avoid"` in `config_json`.**  
  Honest streaks, clear Red/Green heatmaps, works with existing SQLite tables and widget sync.
- **Option B (Rejected): Auto-Clean Unless Slipped Logged.**  
  Falsely inflates Clean Streaks on days the app wasn't opened.
