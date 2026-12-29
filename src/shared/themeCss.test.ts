// @ts-expect-error type error without @types/node package
import { readFileSync } from "node:fs";
// @ts-expect-error type error without @types/node package
import { dirname, resolve } from "node:path";
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import trackerModalSrc from "../features/habits/TrackerModal.tsx?raw";
import trackerSheetModalSrc from "../features/habits/TrackerSheetModal.tsx?raw";
import weeklySpreadViewSrc from "../features/daily-log/WeeklySpreadView.tsx?raw";
import monthMiniCardSrc from "../features/future-log/MonthMiniCard.tsx?raw";
import monthlyLogViewSrc from "../features/monthly-log/MonthlyLogView.tsx?raw";
import calendarStripRowSrc from "../features/monthly-log/CalendarStripRow.tsx?raw";
import deadlinesCardSrc from "../features/monthly-log/DeadlinesCard.tsx?raw";
import recurringRemindersCardSrc from "../features/monthly-log/RecurringRemindersCard.tsx?raw";
import problemsSolutionsCardSrc from "../features/monthly-log/ProblemsSolutionsCard.tsx?raw";
import dueSoonStripSrc from "../features/reminders/DueSoonStrip.tsx?raw";
import { WADA_PALETTES } from "./wadaPalettes";

const currentDir = dirname(fileURLToPath(import.meta.url));
const indexCss = readFileSync(resolve(currentDir, "../index.css"), "utf8");

describe("Wada theme CSS & contrast invariants", () => {
  it('scopes every light Wada palette selector with :not([data-theme="dark"]) so Night Desk surfaces stay dark', () => {
    for (const palette of WADA_PALETTES) {
      if (palette.id === "default") continue;
      expect(indexCss).toContain(
        `:root:not([data-theme="dark"])[data-palette="${palette.id}"]`
      );
      expect(indexCss).toContain(
        `:root[data-theme="dark"][data-palette="${palette.id}"]`
      );
      expect(indexCss).not.toMatch(
        new RegExp(`^:root\\[data-palette="${palette.id}"\\]`, "m")
      );
    }
  });

  it("keeps Paper Default primary button tokens outlined/elevated cleanly in Light and Night Desk modes", () => {
    expect(indexCss).toContain("--btn-primary-bg: var(--paper-elevated);");
    expect(indexCss).toContain("--btn-primary-fg: var(--ink-accent);");
    expect(indexCss).toContain("--btn-primary-border: var(--ink-accent);");
  });

  it("uses --btn-primary-* tokens instead of var(--ink-accent) + #FAF7F2 in modals and Today badges", () => {
    for (const source of [
      trackerModalSrc,
      trackerSheetModalSrc,
      weeklySpreadViewSrc,
      monthMiniCardSrc,
      monthlyLogViewSrc,
      calendarStripRowSrc,
      deadlinesCardSrc,
      recurringRemindersCardSrc,
      problemsSolutionsCardSrc,
      dueSoonStripSrc,
    ]) {
      expect(source).not.toContain('"#FAF7F2"');
    }

    for (const source of [
      monthlyLogViewSrc,
      calendarStripRowSrc,
      deadlinesCardSrc,
      recurringRemindersCardSrc,
      problemsSolutionsCardSrc,
      dueSoonStripSrc,
    ]) {
      expect(source).not.toMatch(/#[0-9a-fA-F]{6}/);
    }
  });
});
