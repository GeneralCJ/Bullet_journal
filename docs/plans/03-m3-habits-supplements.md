# Milestone 3: 6-Type Habit, Metric & Supplement Engine

## Goal
Build the generic, data-driven Habit & Supplement tracker system supporting all 6 metric types (`boolean`, `count`, `number`, `time`, `duration`, `stack`), separate daily observation notes, optional countdown badges (`120 days left`), and both the Today Split-View right pane and a full-page Multi-Month Paper Tracker Sheet.

## 1. Repository (`src/db/repositories/trackersRepo.ts`)
- `listTrackers(includeArchived = false)`
- `createTracker(input)` / `updateTracker(id, patch)` / `archiveTracker(id)` / `reorderTrackers(orderedIds)`
- `getTrackerLogsForDate(logDate)` & `getTrackerLogsForRange(trackerId, startDate, endDate)`
- `upsertTrackerLog(trackerId, logDate, { value, note })`:
  - Uses `INSERT INTO tracker_logs ... ON CONFLICT(tracker_id, log_date) DO UPDATE SET value = COALESCE($3, value), note = COALESCE($4, note), updated_at = $5, deleted_at = NULL`.
  - Allow clearing `value` explicitly (`null`) while preserving `note` so observation-only days never break charts.
- `getRollingAverage(trackerId, endDate, windowDays = 7)`: SQL `AVG(value)` over non-null logs in the trailing 7 days.
- `getStackEventsForDate(logDate)` & `getStackEventsForRange(trackerId, startDate, endDate)`
- `addStackEvent(trackerId, logDate, itemKey, loggedAtMinutes, note = '')`: inserts a timestamped row in `tracker_stack_events`.
- `softDeleteStackEvent(eventId)`
- Every write emits `db-changed` with `{ domain: 'habits' }`.

## 2. `config_json` Specification (Typed in `src/db/types.ts`)
Keep tracker schemas extensible without new tables:
```ts
export interface TrackerConfig {
  targetDirection?: 'gte' | 'lte';        // e.g., wake-up 'lte' 390 (<= 06:30), study 'gte' 240
  isEveningRollover?: boolean;            // true for sleep-time trackers that cross midnight
  countdownDate?: string | null;          // YYYY-MM-DD -> renders "120 days left"
  countdownLabel?: string;                // e.g., "Exam" or "120-day protocol"
  stackItems?: Array<{
    key: string;                          // e.g., "S", "M", "C", "T" or "Vitamin D", "Creatine"
    label: string;                        // e.g., "Sunscreen", "Tretinoin", "Vitamin D3 2000IU"
    cadence: 'daily' | 'periodic';        // daily counts toward 100% adherence; periodic is optional/scheduled
  }>;
}
```

## 3. Tracker Creation & Editing Modal (`src/features/habits/TrackerModal.tsx`)
- Name, Metric Type selector (`boolean`, `count`, `number`, `time`, `duration`, `stack`), Target Value, Target Direction (`>=` or `<=`), Unit (`kg`, `doses`, `min`, `hrs`), optional Countdown Target Date, and **`Show in Desktop Mini-Widget`** checkbox (`show_in_widget`).
- When `metric_type === 'stack'`: Dynamic list builder to add/remove stack items (key/short code, full label, daily vs. periodic toggle).
- Include 1-click starter templates: *Wake-Up Time*, *Weight (kg)*, *Minoxidil (2x/day)*, *Study Hours*, *Workout*, *Supplements Stack*, *Skincare (S,M,C,T)*.

## 4. Today Split-View Right Pane (`src/features/habits/TodayHabitsPane.tsx`)
Fast, zero-friction paper cards for the selected date:
- **`boolean` (Workout, Running):** Crisp ink checkbox + current streak count.
- **`count` (Minoxidil 2x/day):** `- / +` tactile stepper (`1 / 2 doses`) + mini progress bar.
- **`number` (Weight):** Monospace numeric input (`74.2 kg`) + inline `7d avg: 74.5 kg` and target delta.
- **`time` (Wake-Up):** `HH:MM` input + one-click **"Now"** button that stamps current local time in minutes from midnight.
- **`duration` (Study Hours / Running mins):** Quick preset chips (`+30m`, `+60m`) + direct minutes/hours input.
- **`stack` (Supplements / Skincare):**
  - Row of compact ink chips for each item in `config.stackItems`.
  - Clicking a chip logs that item with the **current `HH:MM` timestamp** immediately; displays logged chips underneath as `Vitamin D · 08:15 ×` (click `×` to undo, click timestamp to edit exact time).
- **Per-Day Observation Note:** Subtle small notebook-pen icon on every tracker card to expand a one-line observation note (`tracker_logs.note`) without cluttering the card or corrupting numeric data.
- **Countdown Badge:** If `countdownDate` is set, displays `120 days left` in muted monospace ink.

## 5. Multi-Month Paper Tracker Sheet (`src/features/habits/TrackerSheetModal.tsx`)
Faithful to the user's physical habit grid photo:
- Select any tracker -> view a 4-month (or 6-month) paper table with rows `1` through `31` and month columns (`Sep`, `Oct`, `Nov`, `Dec`).
- Invalid dates (e.g., Sep 31, Feb 30) automatically render muted `NA`.
- Shows structured values (e.g., `T, S, M, C` or `30m` or `74.2`) plus an ink dot corner indicator if a daily observation note exists (hover/click to read or edit).
- Top-right legend bar displays stack code definitions (e.g., `S=Sunscreen, M=Moisturizer, C=Cleanser, T=Tretinoin` · `SCM -> Everyday`).

## Done Criteria
- User can create all 6 tracker types without code changes.
- Logging a supplement records the exact `HH:MM` timestamp and allows logging multiple items (or the same item twice) in a single day.
- Adding a skin/weight observation note on a day with no numeric measurement stores `value = NULL` and never shows up as `0` in rolling averages.
- Multi-month paper sheet accurately marks non-existent calendar dates as `NA`.
