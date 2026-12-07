# Five UX Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native) or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Implement all 5 requested UX fixes cleanly across Heatmaps, Enter-only saves + pointer blur, clickable tick/star targets, Weekly default & Future Log auto-scroll, and Weekly WNDT + auto-expanding writing boxes.

**Architecture:** Extend `calendarUtils.ts` and `analyticsUtils.ts` with month-segregated calendar builders (`6` or `12` distinct months), create shared `AutoGrowTextarea` and Enter-only save handler utilities in `src/shared/`, remove all debounce timers and `onBlur` auto-saves from feature hooks, add inline WNDT persistence to `useWeeklySpread`, enlarge signifier button hitboxes, and update startup defaults + auto-scroll in `App.tsx` and `FutureLogView.tsx`.

**Tech Stack:** React 19, TypeScript 6, Tailwind CSS v4, Vitest, SQLite (`tauri-plugin-sql`)

**Spec:** [2026-12-07-five-ux-fixes-design.md](file:///c:/Users/sumit/Desktop/projects/bulletjournal/docs/superpowers/specs/2026-12-07-five-ux-fixes-design.md)

## Global Constraints
- Strict 4-layer architecture (`UI -> Hooks -> Repositories -> DB Client`), zero SQL in UI/hooks, zero `localStorage`/`indexedDB`.
- Save ONLY on `Enter` (`Shift+Enter` for newline in multi-line boxes); NEVER save on `onBlur` or debounce timers; ALWAYS `.blur()` after `Enter` save so focus leaves and cursor returns to mouse pointer.
- Maintain Red/Green Day Quality Heatmap colors and Wada Vol. 1 Colour Palette compatibility.

## Review Focus
- Typing in any box and clicking another tab/element without pressing `Enter` must NOT overwrite SQLite, and must display a clear `"Unsaved · press Enter"` cue while preserving the local draft until `Enter` is pressed or date/month changes.
- Pressing `Shift+Enter` inside multi-line writing boxes (`WNDT`, `Monthly Focus`, `Problems → Solution`, `Recurring Reminders`, `Weekly Achieved/Missed`) must insert a newline and expand the box height immediately without saving or blurring.
- `6M` and `1Y` heatmaps in both `MonthlyLogView` (`DayQualityHeatmap`) and `Graphs` (`HabitHeatmapGrid`) must render 6 and 12 distinct, complete monthly calendars with accurate day-of-week offsets and full month data fetched from SQLite.
- Rapidly clicking `•` / `○` / `*` buttons on narrow Weekly or Widget rows must toggle status without misclicks or shifting adjacent text uncontrollably.
- Opening Future Log on a non-current year (e.g., `2027`) must not crash or force an invalid scroll target when `currentMonthKey` is absent.

---

### Task 1: Monthly-Segregated `6M` & `1Y` Heatmaps
**Files:**
- Modify: `src/shared/calendarUtils.ts`
- Modify: `src/shared/analyticsUtils.ts`
- Modify: `src/shared/DayQualityHeatmap.tsx`
- Modify: `src/features/analytics/HabitHeatmapGrid.tsx`
- Test: `src/shared/calendarUtils.test.ts`, `src/shared/analyticsUtils.test.ts`

- [ ] **Step 1 (RED):** Add unit tests in `src/shared/calendarUtils.test.ts` for `getHeatmapMonths(anchorMonthKey, range)` (returns 1, 6, or 12 `YYYY-MM` strings ending at `anchorMonthKey`, with `getHeatmapWindow` starting on the 1st of the earliest month and ending on the last day of `anchorMonthKey`) and in `src/shared/analyticsUtils.test.ts` for `getAnalyticsMonthKeys(anchorDate, range)` (returns 1, 6, or 12 `YYYY-MM` keys with `getAnalyticsDateBounds` covering complete months for `6M`/`1Y`).
- [ ] **Step 2:** Verify new tests fail.
- [ ] **Step 3 (GREEN):** Implement `getHeatmapMonths`, update `getHeatmapWindow`, implement `getAnalyticsMonthKeys`, update `getAnalyticsDateBounds`, and update `DayQualityHeatmap.tsx` and `HabitHeatmapGrid.tsx` to render `6` (`6M`: 1 row of 6 months) or `12` (`1Y`: 2 rows of 6 months) completely separate month cards with `gap-3` spacing between every month (`Jan` -> space -> `Feb` -> space -> `Mar`), where each card shows its `Month YYYY` title, `S M T W T F S` headers, and strictly that month's own `1..31` days (zero cross-month column sharing and zero horizontal scroll).
- [ ] **Step 4:** Verify `npx vitest run` passes.
- [ ] **Step 5:** Commit.

---

### Task 2: Shared `AutoGrowTextarea` & Enter-Only Keyboard Handler
**Files:**
- Create: `src/shared/AutoGrowTextarea.tsx`
- Create: `src/shared/enterSave.ts`
- Test: `src/shared/enterSave.test.ts`

- [ ] **Step 1 (RED):** Write unit tests in `src/shared/enterSave.test.ts` verifying `handleEnterOnlyKeyDown`:
  - Plain `Enter` (`shiftKey: false`) calls `preventDefault()`, invokes `onSave()`, and invokes `blur()`.
  - `Shift + Enter` (`shiftKey: true`) does NOT call `preventDefault()`, `onSave()`, or `blur()`.
  - `Escape` blurs without calling `onSave()`.
- [ ] **Step 2:** Verify test fails.
- [ ] **Step 3 (GREEN):** Implement `src/shared/enterSave.ts` and `src/shared/AutoGrowTextarea.tsx` (auto-adjusts `height` to `scrollHeight` on value/mount/resize with `overflow-hidden resize-none` so boxes grow cleanly with content and never show internal scrollbars).
- [ ] **Step 4:** Run `npx vitest run`.
- [ ] **Step 5:** Commit.

---

### Task 3: Enforce "Save Only on Enter + Blur" & Auto-Growing Boxes Across All Views & Hooks
**Files:**
- Modify: `src/features/daily-log/useDailyLog.ts`, `src/features/daily-log/WndReflectionBox.tsx`, `src/features/daily-log/DailyLogView.tsx`, `src/features/daily-log/RapidEntryInput.tsx`
- Modify: `src/features/daily-log/useWeeklySpread.ts`, `src/features/daily-log/WeeklySpreadView.tsx`
- Modify: `src/features/monthly-log/useMonthlyLog.ts`, `src/features/monthly-log/MonthlyLogView.tsx`
- Modify: `src/features/future-log/useFutureLog.ts`, `src/features/future-log/MonthMiniCard.tsx`
- Modify: `src/features/habits/TodayHabitsPane.tsx`, `src/features/habits/TrackerSheetModal.tsx`, `src/features/widget/WidgetApp.tsx`

- [ ] **Step 1:** Remove debounce timers and `onBlur` saves from `useDailyLog`, `useWeeklySpread`, `useMonthlyLog`, and `useFutureLog`; add dirty tracking (`hasUnsavedChanges`) and explicit `save...` functions (`upsertWndNote` added to `useWeeklySpread` so Weekly boxes can add/edit WNDT directly!).
- [ ] **Step 2:** Wire `AutoGrowTextarea` + `handleEnterOnlyKeyDown` + `"Unsaved · press Enter"` indicators across `WndReflectionBox`, `WeeklySpreadView` (day WNDT + `Achieved` + `Missed`), `MonthlyLogView` (`Monthly Focus`, `Problems → Solution`, `Recurring Reminders`), `MonthMiniCard` (`future_theme` converted to `AutoGrowTextarea`), `TodayHabitsPane` (number/duration/observation note/stack time edit — save only on `Enter` + `blur()`), `TrackerSheetModal` observation note, and `WidgetApp` numeric/quick-add inputs; call `.blur()` on rapid-log / milestone / goal / task form submit (`Enter`).
- [ ] **Step 3:** Run `npx vitest run ; npx tsc --noEmit`.
- [ ] **Step 4:** Commit.

---

### Task 4: Enlarge Clickable Dots (`•`), Circles (`○`), Stars (`*`), and Checkboxes
**Files:**
- Modify: `src/features/daily-log/EntryRow.tsx`
- Modify: `src/features/daily-log/WeeklySpreadView.tsx`
- Modify: `src/features/future-log/MonthMiniCard.tsx`
- Modify: `src/features/monthly-log/MonthlyLogView.tsx`
- Modify: `src/features/habits/TodayHabitsPane.tsx`
- Modify: `src/features/widget/WidgetApp.tsx`

- [ ] **Step 1:** Upgrade all task/event/milestone/goal bullet & star toggle buttons (`•`, `○`, `*`, `×`) from bare glyphs or `h-5 w-5` to generous `h-7 w-7` (`inline-flex shrink-0 items-center justify-center rounded hover:bg-[var(--paper-surface)]`) with clear `text-base` glyphs, and enlarge compact habit boolean buttons/controls in `WidgetApp.tsx` and `TodayHabitsPane.tsx`.
- [ ] **Step 2:** Run `npx vitest run ; npx tsc --noEmit`.
- [ ] **Step 3:** Commit.

---

### Task 5: Weekly Default + Future Log Auto-Scroll + Unclamped Expanding Containers
**Files:**
- Modify: `src/App.tsx`
- Modify: `src/features/future-log/FutureLogView.tsx`, `src/features/future-log/MonthMiniCard.tsx`
- Modify: `src/features/daily-log/UnfinishedTasksBanner.tsx`

- [ ] **Step 1:** Default `dailyMode` in `src/App.tsx` to `"weekly"` on app open.
- [ ] **Step 2:** Add `currentMonthKey` ref + `scrollIntoView({ block: "center", behavior: "smooth" })` in `FutureLogView.tsx` / `MonthMiniCard.tsx` when viewing the current year, plus subtle current-month border highlight.
- [ ] **Step 3:** Remove `max-h-48 overflow-y-auto` clamping in `UnfinishedTasksBanner.tsx` so task/reflection boxes expand naturally.
- [ ] **Step 4:** Run full verification (`npx vitest run`, `npx tsc --noEmit`, `npm run build`, browser storage scan) and final fresh-context review before reporting.
- [ ] **Step 5:** Commit.
