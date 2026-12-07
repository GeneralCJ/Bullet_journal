# Design: Five UX Fixes (Monthly Heatmaps, Enter-Only Save + Blur, Larger Ticks/Stars, Weekly Default & Future Scroll, Weekly WNDT & Auto-Expand Boxes)

## Intent & Why
Make daily journaling frictionless and predictable across the app:
1. **Monthly-Segregated Heatmaps:** `6M` and `1Y` heatmaps render 6 or 12 separate, clearly titled monthly calendar cards instead of continuous week columns.
2. **One Universal Enter-to-Save Rule:** Every writing box saves **only** when `Enter` is pressed (never on timer or clicking away/`onBlur`), blurs focus immediately on `Enter` so the cursor exits back to a normal mouse pointer, and supports `Shift+Enter` for newlines in multi-line boxes.
3. **Larger Click Targets:** Task dots (`•`), event circles (`○`), weekly goal stars (`*`), and habit completion controls get comfortable `28×28px` (`h-7 w-7`) clickable targets.
4. **Faster Navigation Defaults:** Opening the app defaults Daily Log to **8-Box Weekly Spread**, and opening **Future Log** auto-scrolls directly to the current month card.
5. **Weekly WNDT & Auto-Growing Writing Boxes:** Add an interactive **Why Not Done Today** box directly inside each of the 7 Weekly day cards, and make every writing box (and Weekly day box / Unfinished Tasks list) auto-expand vertically with content so users never have to scroll inside boxes.

## Goals & Non-Goals
- **Goals:** Preserve strict 4-layer architecture, zero `localStorage`, offline SQLite persistence, and all Wada Colour Palettes / Motif compatibility.
- **Non-Goals:** No SQL migration changes (`day_logs.wnd_note`, `monthly_meta`, `weekly_reviews`, and `entries` already store everything). Keep modal dialog viewport bounds (`max-h-[90vh]` on `TrackerModal` / `TrackerSheetModal`) so oversized modals still fit the window.
