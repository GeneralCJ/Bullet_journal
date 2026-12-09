# Habits Tab Rename & Avoid / Addiction Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the "Graphs" tab to "Habits", support "Avoid / Quit" addiction & bad-habit tracking (`habitPolarity: "avoid"`) with explicit **Stayed Clean / Slipped** check-ins, green/red heatmaps, honest clean streaks & clean rates, and 1-click avoid starter templates (*Alcohol-Free*, *No Smoking / Vaping*, *No Junk Food / Sugar*, *No Doomscrolling*).

**Architecture:** Extends existing `TrackerConfig` in `trackers.config_json` with optional `habitPolarity?: "build" | "avoid"` (default `"build"`), requiring zero database migration changes. Shared pure helpers in `src/shared/trackerUtils.ts` and `src/shared/analyticsUtils.ts` drive `useHabits`, `analyticsRepo`, `HabitHeatmapGrid`, `TodayHabitsPane`, `TrackerModal`, `HabitAnalyticsView`, and `WidgetApp` identically.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, Recharts, Vitest, SQLite (`trackersRepo`, `analyticsRepo`).

**Spec:** [2026-12-09-habits-avoid-tracking-design.md](file:///c:/Users/sumit/Desktop/projects/bulletjournal/docs/superpowers/specs/2026-12-09-habits-avoid-tracking-design.md)

## Global Constraints
- Strict 4-layer separation (`UI -> Hooks -> Repositories -> DB Client`).
- Zero `localStorage` or `indexedDB`.
- Immutable migrations (`001_init.sql` untouched).
- Multi-window sync (`habits` domain `db-changed` keeps Main, Today, Habits tab, and Widget synced).
- `themeCss.test.ts` rule: never use `"#FAF7F2"` inside `TrackerModal.tsx`, `TrackerSheetModal.tsx`, `WeeklySpreadView.tsx`, or `MonthMiniCard.tsx`.

## Review Focus
1. Legacy trackers with `{}` or `{ targetDirection: "gte" }` in `config_json` keep `"build"` polarity with zero behavior change.
2. Unlogged days (`value === null`) remain neutral (`--ink-neutral`) and do NOT inflate Avoid clean streaks or Clean Rate denominators.
3. Slipped days (`value === 0` for Avoid boolean, or `> target` for Avoid/LTE numeric) render Red (`--ink-red-deep`), break streaks, and lower Clean Rate honestly.
4. Selecting Avoid / Quit in `TrackerModal` defaults numeric targets to `"lte"`, prevents selecting `"stack"`, and works when creating OR editing an existing tracker.
5. Clicking the active Clean (`1`) or Slipped (`0`) button toggles back to `null` (unlogged) cleanly across both `TodayHabitsPane` and `WidgetApp`.

---

### Task 1: Domain Model, Starter Templates, Avoid Heatmap & Streak Logic

**Files:**
- Modify: `src/db/types.ts`
- Modify: `src/shared/trackerUtils.ts`
- Modify: `src/shared/trackerUtils.test.ts`
- Modify: `src/shared/analyticsUtils.ts`
- Modify: `src/shared/analyticsUtils.test.ts`
- Modify: `src/db/repositories/analyticsRepo.ts`

**Interfaces:**
- Produces in `src/db/types.ts`:
  - `export type HabitPolarity = "build" | "avoid";`
  - `TrackerConfig.habitPolarity?: HabitPolarity`
- Produces in `src/shared/trackerUtils.ts`:
  - `getTrackerPolarity(config: TrackerConfig): HabitPolarity`
  - `AVOID_STARTER_TEMPLATES: TrackerTemplate[]`
- Produces in `src/shared/analyticsUtils.ts`:
  - `HeatmapCellAppearance { bgColor: string; label: string; isDarkFill: boolean; }`
  - `getHeatmapCellAppearance(tracker: Tracker, config: TrackerConfig, value: number | null): HeatmapCellAppearance`
  - `isGoalMetForValue(tracker: Tracker, config: TrackerConfig, value: number | null): boolean` (updated for `"avoid"`)

- [ ] **Step 1: Write failing tests in `src/shared/trackerUtils.test.ts` and `src/shared/analyticsUtils.test.ts`**
- [ ] **Step 2: Run `npx vitest run src/shared/trackerUtils.test.ts src/shared/analyticsUtils.test.ts` to verify RED**
- [ ] **Step 3: Implement types, `parseTrackerConfig` `habitPolarity`, `AVOID_STARTER_TEMPLATES`, `getHeatmapCellAppearance`, `isGoalMetForValue` (`avoid` support), and `analyticsRepo` Clean Rate / 1Y monthly clean ratio**
- [ ] **Step 4: Run `npx vitest run src/shared/trackerUtils.test.ts src/shared/analyticsUtils.test.ts` and `npx tsc --noEmit` to verify GREEN**
- [ ] **Step 5: Commit Task 1**

---

### Task 2: Habits Tab Rename, Avoid Creator Modal & Analytics/Heatmap Views

**Files:**
- Modify: `src/shared/PaperHeader.tsx`
- Modify: `src/features/habits/TrackerModal.tsx`
- Modify: `src/features/analytics/HabitHeatmapGrid.tsx`
- Modify: `src/features/analytics/useHabitAnalytics.ts`
- Modify: `src/features/analytics/HabitAnalyticsView.tsx`

- [ ] **Step 1: Rename `"Graphs"` tab label to `"Habits"` in `src/shared/PaperHeader.tsx`**
- [ ] **Step 2: Add Build vs Avoid toggle + Avoid starter templates group in `src/features/habits/TrackerModal.tsx`**
- [ ] **Step 3: Update `HabitHeatmapGrid.tsx` to use `getHeatmapCellAppearance` and style red/green cells cleanly**
- [ ] **Step 4: Expose `saveTracker`/`archiveTracker`/`deleteTracker`/`archivedTrackers` in `useHabitAnalytics.ts` and wire `+ New Habit` / `Edit` + Clean KPI labels + `"Avoid"` badge in `HabitAnalyticsView.tsx`**
- [ ] **Step 5: Run `npx vitest run`, `npx tsc --noEmit`, and `npm run build` to verify GREEN**
- [ ] **Step 6: Commit Task 2**

---

### Task 3: Today Check-in & Desktop Widget Avoid Controls

**Files:**
- Modify: `src/features/habits/useHabits.ts`
- Modify: `src/features/habits/TodayHabitsPane.tsx`
- Modify: `src/features/widget/WidgetApp.tsx`

- [ ] **Step 1: Update `useHabits.ts` to compute streaks via `isGoalMetForValue` for both `boolean` and `avoid` trackers**
- [ ] **Step 2: Update `TodayHabitsPane.tsx` with `"Avoid"` badge pill, explicit `Stayed Clean` / `Slipped` 1-tap toggle buttons, `"Xd clean"` streak cue, and `lte`-aware count progress bar**
- [ ] **Step 3: Update `WidgetApp.tsx` `CompactHabitRow` with `"Avoid"` badge and compact `Clean` / `Slipped` buttons**
- [ ] **Step 4: Run full verification suite (`npx vitest run`, `npx tsc --noEmit`, `npm run build`, storage scan) and dispatch final whole-branch code review**
- [ ] **Step 5: Fix any Critical/Important review findings cleanly and commit**
