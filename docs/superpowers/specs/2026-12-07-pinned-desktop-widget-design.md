# Design: 1-Click Pinned Desktop Widget (`Approach A`) — Left/Custom Dock, Today's Tasks & WNDT

## Intent & Why
Give users a **1-click Pin** action directly in the main journal header (plus inside the desktop widget) that opens and pins the always-on-top mini-widget on the **Left edge** by default — or lets them move it in one click to **Right**, **Top-Left**, **Top-Right**, **Bottom-Left**, **Bottom-Right**, or drag anywhere — while keeping **all Today's Tasks** and an interactive **WNDT (Why Not Done Today)** editor live-synced with SQLite.

## Goals & Non-Goals
- **Goals:**
  - Add `"core:window:allow-set-position"` and `"core:window:allow-set-size"` to `src-tauri/capabilities/default.json` for both `"main"` and `"widget"`.
  - Pure placement math helper (`src/shared/widgetPlacement.ts`) computing physical/logical monitor `workArea` coordinates cleanly for `"left" | "right" | "top-left" | "top-right" | "bottom-left" | "bottom-right"`.
  - 1-click **Pin** button in `PaperHeader.tsx` (`App.tsx`) to open/pin/focus or hide the desktop widget, defaulting to `"left"` edge on first open and remembering the last chosen dock or dragged position in SQLite `app_settings` (`"widget_dock"`, `"widget_custom_pos"`).
  - Inside `WidgetApp.tsx`: compact 1-click snap strip (`Left`, `Top-L`, `Top-R`, `Bot-L`, `Bot-R`, `Right`) alongside free header drag (`data-tauri-drag-region`), full **Today's Tasks** list, and interactive **WNDT** (`AutoGrowTextarea`, saves ONLY on `Enter` + blurs focus to mouse pointer, `Shift+Enter` for newline, `"Unsaved · press Enter"` cue).
  - Live cross-window sync via `db-changed` (`day_logs`, `entries`, `settings`).
- **Non-Goals:** No new SQL migrations (`app_settings` and `day_logs` already store everything). No `localStorage` usage.
