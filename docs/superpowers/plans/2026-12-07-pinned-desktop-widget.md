# 1-Click Pinned Desktop Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native) or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Add a 1-click **Pin** launcher in the main journal header, 1-click desktop edge/corner snapping (`Left` default, `Right`, `TL`, `TR`, `BL`, `BR`, or free-drag remembered in SQLite), and an interactive Enter-to-save **WNDT** box inside the desktop widget alongside **Today's Tasks**.

**Architecture:** Extract pure monitor `workArea` geometry calculation into `src/shared/widgetPlacement.ts`, grant `set-position` and `set-size` in `src-tauri/capabilities/default.json`, add dock persistence + `upsertWndNote` state to `useWidget.ts` and a shared launcher helper (`src/shared/widgetWindowActions.ts`) consumed by `PaperHeader.tsx` (`App.tsx`), and render snap pills + `AutoGrowTextarea` WNDT in `WidgetApp.tsx`.

**Tech Stack:** React 19, TypeScript 6, Tailwind CSS v4, Tauri v2 (`@tauri-apps/api/window`, `@tauri-apps/api/webviewWindow`, `dpi`), Vitest, SQLite

**Spec:** [2026-12-07-pinned-desktop-widget-design.md](file:///c:/Users/sumit/Desktop/projects/bulletjournal/docs/superpowers/specs/2026-12-07-pinned-desktop-widget-design.md)

## Global Constraints
- Strict 4-layer architecture (`UI -> Hooks -> Repositories -> DB Client`), zero SQL in UI/hooks, zero `localStorage`/`indexedDB`.
- Widget WNDT follows the universal Enter-only rule: save ONLY on plain `Enter` and `.blur()`, `Shift+Enter` for newline, `Escape` blurs without saving, no `onBlur` save.
- Preserve `"main"` and `"widget"` cross-window live sync via `db-changed`.

## Review Focus
- Multi-monitor or HiDPI Windows scaling (`scaleFactor = 1.25` / `1.5`, negative/non-zero `workArea.position.x/y`) must position the widget accurately inside visible `workArea` bounds without going off-screen.
- Dragging the widget manually after clicking a snap preset must persist `"custom"` coordinates and not snap back on `db-changed` reloads unless a snap button is clicked.
- Typing unsaved WNDT in the widget and ticking a task or receiving `db-changed` must not wipe `wndDraft` or clear `wndDirty` while editing.
- Clicking **Pin** from the main header when the widget is hidden must show, unminimize, snap/position, enable `alwaysOnTop(true)`, and focus cleanly; clicking again when already visible must toggle/hide cleanly.
- If `currentMonitor()` returns `null`, window opening must still succeed safely without throwing.

---

### Task 1: Tauri Capabilities + Pure Placement Calculator (`widgetPlacement.ts`)
**Files:**
- Modify: `src-tauri/capabilities/default.json`
- Create: `src/shared/widgetPlacement.ts`
- Test: `src/shared/widgetPlacement.test.ts`

- [ ] **Step 1 (RED):** Write unit tests in `src/shared/widgetPlacement.test.ts` testing `normalizeDockPosition`, `parseSavedCustomPos`, and `computeWidgetPlacement` for:
  - `"left"` (`x = workAreaX + 12`, `y = workAreaY + 12`, `height = workAreaHeight - 24`, `width = 360`) on 1080p (`1920x1040` workArea at `1.25` scaleFactor -> logical coords).
  - `"right"` (`x` flush to right edge minus `360 + 12`).
  - `"top-left"`, `"top-right"`, `"bottom-left"`, `"bottom-right"` (`360x540` corner cards clamped safely on smaller monitors).
  - Invalid/corrupt SQLite values falling back safely to `"left"` and `null`.
- [ ] **Step 2:** Verify test fails (RED).
- [ ] **Step 3 (GREEN):** Implement `src/shared/widgetPlacement.ts` and add `"core:window:allow-set-position"` and `"core:window:allow-set-size"` to `src-tauri/capabilities/default.json`.
- [ ] **Step 4:** Verify `npx vitest run ; npx tsc --noEmit`.
- [ ] **Step 5:** Commit.

---

### Task 2: Widget Window Positioning & Main Header 1-Click Pin Launcher
**Files:**
- Create: `src/shared/widgetWindowActions.ts`
- Modify: `src/shared/PaperHeader.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1:** Implement `applyWidgetDockPosition(win, dock, customPos)` and `togglePinnedWidgetFromMain()` in `src/shared/widgetWindowActions.ts` using `WebviewWindow.getByLabel("widget")`, `currentMonitor()`, `LogicalPosition`, `LogicalSize`, `getSetting`/`setSetting` (`"widget_dock"`, `"widget_custom_pos"`, `"widget_always_on_top"`).
- [ ] **Step 2:** Add a 1-click **Pin** button (`Pin` icon + `"Pin Left"` / `"Pinned"`) in `PaperHeader.tsx` wired from `App.tsx`, showing active state when the widget is visible.
- [ ] **Step 3:** Run `npx vitest run ; npx tsc --noEmit`.
- [ ] **Step 4:** Commit.

---

### Task 3: Widget Snap Controls + Interactive WNDT (`useWidget.ts` + `WidgetApp.tsx`)
**Files:**
- Modify: `src/features/widget/useWidget.ts`
- Modify: `src/features/widget/WidgetApp.tsx`

- [ ] **Step 1:** Extend `useWidget.ts` with:
  - `dockPosition` (`WidgetDockPosition`, default `"left"`), `snapToDock(dock)` (persists `"widget_dock"` and repositions current widget window immediately), and `onMoved` listener that saves `"custom"` position only when user finishes dragging away from a snap preset.
  - `wndDraft`, `wndDirty`, `wndSaveState` (`"idle" | "unsaved" | "saving" | "saved"`), `handleWndChange(val)`, and `saveWndNote()` (calls `upsertWndNote(todayDate, wndDraft)` and protects dirty draft from `db-changed` reloads).
- [ ] **Step 2:** Update `WidgetApp.tsx` to render:
  - Compact 1-click snap pills (`Left` | `TL` | `TR` | `BL` | `BR` | `Right`) right under the draggable header so users can pin Left or anywhere in 1 click.
  - **Today's Tasks** section first, followed directly by **Why Not Done Today (WNDT)** (`AutoGrowTextarea`, `Enter` saves & blurs cursor, `Shift+Enter` newline, `"Unsaved · press Enter"` indicator), then **Pinned Trackers**.
- [ ] **Step 3:** Run full verification (`npx vitest run`, `npx tsc --noEmit`, `npm run build`, `cargo check --manifest-path src-tauri/Cargo.toml`, and `localStorage|indexedDB` scan).
- [ ] **Step 4:** Commit & dispatch fresh-context Pro code review before finishing.
