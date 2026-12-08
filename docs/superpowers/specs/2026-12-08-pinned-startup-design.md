# Pinned Focus Mode & Launch-at-Startup Widget Design

**Date:** 2026-12-08  
**Approach:** Option A — Cross-platform `tauri-plugin-autostart` + First-Launch Paper Prompt + Startup Toggle + `--autostart` Widget-Only Boot

---

## 1. Intent & Why
Make the compact pinned panel a true low-friction daily surface:
1. When the user pins the journal to the left edge (or any corner/right edge), the full journal window hides automatically so only the compact pinned panel sits on the desktop.
2. When the user first sets up the app, it asks whether to launch automatically when they turn on/sign in to their PC or Mac—and when launched at startup, it opens **only** the compact pinned panel so they immediately see Today's Tasks and WNDT without opening the bigger app first.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Strict mutual exclusivity ("big screen open -> small invisible, and vice versa") & clean exit/expand:**
   - Whenever `"widget"` opens or becomes visible (**`Pin Left`** in `main`, any dock snap pill inside `"widget"`, `--autostart`, Tray left-click / **Toggle Quick Widget** when showing, or `Alt+Shift+B` / `Option+Shift+B` when showing), `"main"` MUST hide (`hide()`).
   - Whenever `"main"` opens or becomes visible (normal manual launch, **Expand** arrow `Maximize2` between Pin and `X`, Tray **Open Full Journal**, or second-instance manual launch), `"widget"` MUST hide (`hide()`).
   - Clicking **`X`** inside `"widget"` (or `CloseRequested` on `"widget"`):
     - Quits the app completely (`app.exit(0)`) when `"main"` is hidden (normal pinned / `--autostart` state); if `"main"` somehow happens to be visible, hides `"widget"` safely.
   - Closing `"main"` via its OS close button (`X`):
     - If `"widget"` is **visible**: hides `"main"` instead of quitting so the active widget keeps running.
     - If `"widget"` is **hidden**: exits the app completely.
2. **Single-instance launch handoff (`tauri-plugin-single-instance`):** *(builder call)*
   - Prevent duplicate OS processes hitting `sqlite:bujo.db`, duplicate tray icons, and conflicting `Alt+Shift+B` registrations if the user clicks the desktop/Start icon while an `--autostart` instance is already running.
   - When a second instance is invoked manually (without `--autostart`), the existing instance shows/focuses `"main"` and hides `"widget"`.
3. **Tray & global shortcut parity:**
   - Tray **Open Full Journal** shows/focuses `"main"` and hides `"widget"` (matching the Expand arrow).
   - Tray left-click / **Toggle Quick Widget** and `Alt+Shift+B` (`Option+Shift+B` on macOS) hide `"main"` and show `"widget"` when opening `"widget"`, and hide `"widget"` when toggling off.
4. **Cross-platform startup automation & widget-only OS boot (`tauri-plugin-autostart`):**
   - Bundle `tauri-plugin-autostart` (v2) with `.args(["--autostart"])` (`MacosLauncher::LaunchAgent` on macOS, Windows Registry `HKCU\...\Run`, Linux XDG autostart).
   - Add `"autostart:allow-enable"`, `"autostart:allow-disable"`, and `"autostart:allow-is-enabled"` permissions in `src-tauri/capabilities/default.json` (plus any explicit window permissions needed, keeping `"windows": ["main", "widget"]`).
   - Set `"visible": false` on `"main"` in `src-tauri/tauri.conf.json` so `--autostart` never flashes `"main"`.
   - In Rust `setup(app)`:
     - Check whether `std::env::args()` contains `"--autostart"`.
     - If **normal launch** (`!launched_at_startup`): immediately `show()`, `unminimize()`, and `set_focus()` on `"main"`.
     - If **startup launch** (`launched_at_startup`): keep `"main"` hidden, store `AutostartState { widget_launch_pending: AtomicBool::new(true) }`, and let `"widget"` consume it via Rust command `consume_autostart_widget_launch` on mount so `"widget"` computes and applies its saved dock/custom placement (default `"left"`) + `alwaysOnTop(true)` with `WIDGET_SUPPRESS_MOVE_EVENT` / move-timer suppression **before** calling `show()` + `setFocus()`. Include a `finally` fallback so `"widget"` still calls `show()` even if monitor placement fails.
5. **First-launch prompt & ongoing Startup toggle:**
   - On first launch of `"main"` (when SQLite `settings` key `autostart_prompted` is not `"true"`), show a clean Paper modal asking: *"Open pinned panel automatically when you start your computer?"* with **Yes, open pinned on startup** (calls `enable()`) and **Not now** buttons.
   - Persist `autostart_prompted = "true"` in SQLite `settings` once answered so it never re-prompts.
   - Add a **Startup** toggle in `PaperHeader` backed by `isEnabled()` / `enable()` / `disable()` so users on Windows & macOS can enable or disable startup launch anytime, with an inline error cue if OS permissions reject changes.

### Non-Goals
- Custom Windows NSIS installer wizard UI (skipped in favor of Option A for Windows + macOS parity).
- Leaving both windows invisible in silent background tray mode when closing the widget via `X` while `"main"` is hidden.

### Anti-Goals
- Storing `autostart_prompted` or startup preferences in `localStorage` or `indexedDB`.
- Flashing `"main"` on desktop boot before hiding it.
- Letting `--autostart` placement trigger `onMoved` and overwrite `"left"` dock to `"custom"`.

---

## 3. Architecture & Constraints
- **4-layer invariant:** UI components (`StartupPromptModal`, `PaperHeader`, `WidgetApp`) talk only to action/hook helpers (`src/shared/autostartActions.ts`, `src/shared/widgetWindowActions.ts`, `src/features/widget/useWidget.ts`) and repositories (`src/db/repositories/settingsRepo.ts`).
- **Rust commands (`src-tauri/src/lib.rs`):**
  - `consume_autostart_widget_launch(state: State<AutostartState>) -> bool`
  - `close_widget_or_quit(app: AppHandle)` — checks `main.is_visible()`; if `true`, hides `"widget"`, else calls `app.exit(0)`. Both the custom `X` button (`hideWidget`) and `WindowEvent::CloseRequested` for `"widget"` use this exact rule.
- **Settings keys (`sqlite:bujo.db` `settings` table):**
  - `autostart_prompted` (`"true"` once answered/dismissed).

---

## 4. Approaches Considered
- **Option A (Picked): Cross-platform `tauri-plugin-autostart` + First-Launch Paper Prompt + Startup Header Toggle + `--autostart` flag.**  
  Works identically across Windows, macOS, and `tauri dev`, allows toggling startup later right inside the app, and launches only `"widget"` on OS boot.
- **Option B (Rejected): Windows NSIS Installer Checkbox + In-App Toggle.**  
  Windows NSIS only; macOS `.dmg` and `tauri dev` cannot render NSIS wizard pages.

---

## 5. What's Left to the Builder
- Verify exact capability permissions in `src-tauri/gen/schemas/windows-schema.json` (`core:window:allow-hide`, `autostart:allow-*`, etc.).
- Design the Paper-styled `StartupPromptModal` and `PaperHeader` startup toggle following `.agents/rules/paper-design-system.md`.
- Cover `widgetWindowActions.ts` and `autostartActions.ts` with mocked-IPC unit tests plus `cargo check` / `cargo test`.
