# Pinned Focus Mode & Launch-at-Startup Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the compact pinned widget and full journal mutually exclusive ("big screen open -> small invisible and vice versa"), close the app when `X` is clicked on the widget in pinned mode, add single-instance handoff, and add cross-platform OS startup (`tauri-plugin-autostart`) with a first-launch prompt that boots straight into the pinned widget.

**Architecture:** Rust (`src-tauri/src/lib.rs`) owns `--autostart` detection, `tauri-plugin-autostart` (`MacosLauncher::LaunchAgent` / Windows Registry), `tauri-plugin-single-instance`, window close-or-quit lifecycle (`close_widget_or_quit`), and mutual visibility in tray/shortcut handlers. Frontend helpers (`src/shared/widgetWindowActions.ts`, `src/shared/autostartActions.ts`) coordinate cross-window hide/show, `--autostart` dock positioning before `widget.show()`, the first-launch Paper modal, and the header Startup toggle backed by SQLite `settings`.

**Tech Stack:** Tauri v2, Rust (`tauri-plugin-autostart = "2"`, `tauri-plugin-single-instance = "2"`), React 19, TypeScript, Tailwind CSS v4, Vitest, SQLite (`settingsRepo`).

**Spec:** [2026-12-08-pinned-startup-design.md](file:///c:/Users/sumit/Desktop/projects/bulletjournal/docs/superpowers/specs/2026-12-08-pinned-startup-design.md)

## Global Constraints
- Strict 4-layer separation (`UI -> Hooks/Actions -> Repositories -> DB Client`).
- Zero `localStorage` or `indexedDB` for user preferences (`autostart_prompted` lives in SQLite `settings`).
- Keep `"main"` and `"widget"` in `src-tauri/capabilities/default.json` and maintain Paper Design System CSS variables (`--paper-*`, `--ink-*`, `--btn-*`).
- Mutual exclusivity: whenever `"main"` shows, `"widget"` hides; whenever `"widget"` shows, `"main"` hides.
- `--autostart` placement must suppress `onMoved` custom-drag persistence and always call `show()` in a `finally` block.

## Review Focus
1. Cold `--autostart` boot if monitor query fails: `"widget"` still becomes visible (`finally` block) rather than stranding zero windows visible.
2. User launches BuJo manually from Start Menu/Spotlight while `--autostart` `"widget"` is running: `single-instance` focuses `"main"` and hides `"widget"` cleanly without duplicate DB locks.
3. User clicks dock snap pill inside `"widget"` when `"main"` is somehow open: `"main"` hides immediately.
4. User clicks `X` inside `"widget"` when `"main"` is hidden: quits the entire app (`app.exit(0)`) instead of leaving a hidden tray process.
5. `autostart_prompted` dismissed or declined: persisted in SQLite `settings` so first-launch prompt never re-opens on subsequent launches.

---

### Task 1: Rust Plugins, Mutual Window Lifecycle & Capabilities

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Modify: `package.json`
- Modify: `src-tauri/tauri.conf.json`
- Modify: `src-tauri/capabilities/default.json`
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Produces Rust commands:
  - `consume_autostart_widget_launch(state: tauri::State<'_, AutostartState>) -> bool`
  - `close_widget_or_quit(app: tauri::AppHandle)`
- Produces `@tauri-apps/plugin-autostart` npm dependency and permissions `"autostart:allow-enable"`, `"autostart:allow-disable"`, `"autostart:allow-is-enabled"`.

- [ ] **Step 1: Add Rust dependencies & `@tauri-apps/plugin-autostart` npm dependency**
- [ ] **Step 2: Set `"visible": false` on `"main"` in `src-tauri/tauri.conf.json` and add `autostart:allow-*` permissions in `src-tauri/capabilities/default.json`**
- [ ] **Step 3: Write failing Rust unit tests in `src-tauri/src/lib.rs` for `is_autostart_args`, `should_quit_on_widget_close`, and `should_hide_main_instead_of_close`**
- [ ] **Step 4: Run `cargo test --manifest-path src-tauri/Cargo.toml` to verify RED**
- [ ] **Step 5: Implement `AutostartState`, `tauri_plugin_single_instance`, `tauri_plugin_autostart`, `show_main_window`, `show_widget_window`, `close_widget_or_quit`, `consume_autostart_widget_launch`, and mutual `on_window_event` in `src-tauri/src/lib.rs`**
- [ ] **Step 6: Run `cargo test --manifest-path src-tauri/Cargo.toml` and `cargo check --manifest-path src-tauri/Cargo.toml` to verify GREEN**
- [ ] **Step 7: Commit Task 1**

---

### Task 2: Mutual Exclusivity Actions & Autostart Widget Boot (`widgetWindowActions.ts`, `useWidget.ts`, `WidgetApp.tsx`)

**Files:**
- Modify: `src/shared/widgetWindowActions.ts`
- Create: `src/shared/widgetWindowActions.test.ts`
- Modify: `src/features/widget/useWidget.ts`
- Modify: `src/features/widget/WidgetApp.tsx`

**Interfaces:**
- Produces in `src/shared/widgetWindowActions.ts`:
  - `togglePinnedWidgetFromMain(): Promise<boolean>` (hides `"main"` when showing `"widget"`)
  - `expandToMainFromWidget(): Promise<void>` (shows/focuses `"main"` and hides `"widget"`)
  - `hideMainIfVisible(): Promise<void>`
  - `closeWidgetWindow(): Promise<void>` (invokes `"close_widget_or_quit"`)
  - `consumeAutostartWidgetLaunch(): Promise<boolean>` (invokes `"consume_autostart_widget_launch"`)

- [ ] **Step 1: Write failing Vitest tests in `src/shared/widgetWindowActions.test.ts`**
- [ ] **Step 2: Run `npx vitest run src/shared/widgetWindowActions.test.ts` to verify RED**
- [ ] **Step 3: Implement mutual visibility helpers & Rust command bridges in `src/shared/widgetWindowActions.ts`**
- [ ] **Step 4: Run `npx vitest run src/shared/widgetWindowActions.test.ts` to verify GREEN**
- [ ] **Step 5: Wire `--autostart` launch placement (`finally { show() }`), `hideMainIfVisible()` in `snapToDock`, `expandToMainFromWidget()`, `closeWidgetWindow()` in `useWidget.ts`, and update close tooltip in `WidgetApp.tsx`**
- [ ] **Step 6: Run `npx vitest run` & `npx tsc --noEmit` to verify GREEN**
- [ ] **Step 7: Commit Task 2**

---

### Task 3: First-Launch Startup Prompt & Header Startup Toggle (`autostartActions.ts`, `StartupPromptModal.tsx`, `PaperHeader.tsx`, `App.tsx`)

**Files:**
- Create: `src/shared/autostartActions.ts`
- Create: `src/shared/autostartActions.test.ts`
- Create: `src/shared/StartupPromptModal.tsx`
- Modify: `src/shared/PaperHeader.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces in `src/shared/autostartActions.ts`:
  - `AUTOSTART_PROMPTED_KEY = "autostart_prompted"`
  - `shouldPromptForAutostart(): Promise<boolean>`
  - `respondToAutostartPrompt(enableOnStartup: boolean): Promise<{ enabled: boolean; error: string | null }>`
  - `getAutostartEnabled(): Promise<boolean>`
  - `toggleAutostart(next: boolean): Promise<{ enabled: boolean; error: string | null }>`

- [ ] **Step 1: Write failing Vitest tests in `src/shared/autostartActions.test.ts`**
- [ ] **Step 2: Run `npx vitest run src/shared/autostartActions.test.ts` to verify RED**
- [ ] **Step 3: Implement `src/shared/autostartActions.ts` and verify GREEN**
- [ ] **Step 4: Create Paper-styled `src/shared/StartupPromptModal.tsx` and wire Startup toggle + first-launch prompt in `src/shared/PaperHeader.tsx` & `src/App.tsx`**
- [ ] **Step 5: Run full verification suite (`npx vitest run`, `npx tsc --noEmit`, `npm run build`, `cargo test`, `cargo check`, browser storage scan)**
- [ ] **Step 6: Commit Task 3**
