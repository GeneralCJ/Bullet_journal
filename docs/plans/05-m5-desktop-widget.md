# Milestone 5: Desktop Mini-Widget, System Tray & Global Hotkey

## Goal
Ship the frictionless Windows desktop companion (`340x520` compact paper index card) so the user can view today's timed tasks, check off items, add time-blocked tasks (`2pm-4pm Read book`), and one-tap log habits/supplements without opening the full journal app.

## 1. Tauri v2 Secondary Window Configuration (`src-tauri/tauri.conf.json`)
Define two windows under `app.windows`:
1. `"main"`: Standard resizable desktop window (`1280x820`, min `960x640`, title `"BuJo — Paper Journal"`).
2. `"widget"`:
   - `label`: `"widget"`
   - `width`: `340`, `height`: `520`, `minWidth`: `300`, `minHeight`: `380`
   - `decorations`: `false` (custom sleek paper drag-bar header)
   - `alwaysOnTop`: `true` (toggleable at runtime)
   - `visible`: `false` initially (or restored from `app_settings`)
   - `skipTaskbar`: `true`
   - `resizable`: `true`

## 2. Rust System Tray & Global Shortcut (`src-tauri/src/lib.rs`)
Guard with `#[cfg(desktop)]`:
- **System Tray (`TrayIconBuilder`):**
  - Left-click tray icon: toggles the `"widget"` window visibility and focuses it.
  - Right-click tray menu:
    - `Toggle Quick Widget (Alt+Shift+B)`
    - `Open Full Journal` (shows and focuses `"main"`)
    - Separator
    - `Quit` (exits app cleanly)
- **Global Shortcut (`tauri-plugin-global-shortcut`):**
  - Register `Alt+Shift+B` (gracefully log warning if already bound by another app—never panic).
  - Triggering `Alt+Shift+B` toggles `"widget"` visibility (if hidden -> show + focus; if visible & focused -> hide; if visible & unfocused -> focus).
- **Close-to-Tray:** Intercept close on `"widget"` and hide it instead of destroying the WebView so reopening is instant (<10ms).

## 3. Single-Bundle Multi-Window Routing (`src/main.tsx`)
Inspect `getCurrentWindow().label` from `@tauri-apps/api/window`:
- If `"widget"`, render `<WidgetApp />`.
- Otherwise render `<MainApp />`.

## 4. Mini-Widget Paper UI (`src/features/widget/WidgetApp.tsx`)
Styled like a physical index card pinned to the Windows desktop:
- **Custom Draggable Header (`data-tauri-drag-region`):**
  - Today's compact date (`Mon, Dec 7`) + compact Day Quality Ink Dot (`60%`).
  - Action buttons (excluded from drag region): **Pin Always-on-Top toggle**, **Expand to Full App** (shows `"main"`), and **Hide (`×`)**.
- **Quick-Add Input (Top):**
  - Supports full time-block rapid syntax (`2pm-4pm Read book`, `t:`, `e:`, `n:`) via shared `timeParser.ts`. Pressing Enter inserts directly into SQLite for today.
- **Section 1 — Today's Tasks (Scrollable):**
  - Chronological timed items with compact `14:00–16:00` mono badges + untimed tasks.
  - One-click bullet check-off (`•` -> `×` with ink strikethrough).
- **Section 2 — Pinned Habits & Supplements (`show_in_widget = 1`):**
  - Ultra-compact 1-row controls per pinned tracker:
    - `boolean`: tap checkbox
    - `count`: `-` `1/2` `+`
    - `number`: inline input + save on Enter/blur
    - `time`: `HH:MM` + 1-tap **"Now"**
    - `duration`: `+30m` quick chip + total badge
    - `stack`: 1-tap item chips (logs current `HH:MM` instantly with brief confirmation flash)
- **Live Cross-Window Sync:** Subscribes to `db-changed` (`['entries', 'day_logs', 'habits', 'settings']`) so checking a task in `"widget"` updates `"main"` instantly (including the Monthly Red/Green heatmap if open) and vice versa.

## Done Criteria
- Pressing `Alt+Shift+B` from any Windows app pops up the compact paper widget instantly.
- Completing a task or logging a supplement in `"widget"` reflects immediately inside `"main"` without refreshing.
- Closing `"widget"` hides it cleanly; reopening is instant and remembers Pin Always-on-Top state in `app_settings`.
