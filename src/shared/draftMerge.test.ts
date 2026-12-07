// @ts-expect-error type error without @types/node package
import { readFileSync } from "node:fs";
// @ts-expect-error type error without @types/node package
import { dirname, resolve } from "node:path";
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  mergeFutureThemeDrafts,
  mergeMonthlyPlanningDrafts,
} from "./draftMerge";

const currentDir = dirname(fileURLToPath(import.meta.url));

describe("draftMerge & Enter-only review invariants", () => {
  it("preserves unsaved Future Log theme drafts even for months with no existing monthly_meta row", () => {
    const prevDrafts = {
      "2026-01": "Saved Jan",
      "2026-05": "Unsaved May draft",
    };
    const dirtyMonths = new Set(["2026-05"]);
    const loadedMeta = [
      { month_key: "2026-01", future_theme: "Saved Jan" },
      // Notice: 2026-05 has NO row in SQLite yet!
    ];

    const merged = mergeFutureThemeDrafts(prevDrafts, dirtyMonths, loadedMeta);
    expect(merged["2026-01"]).toBe("Saved Jan");
    expect(merged["2026-05"]).toBe("Unsaved May draft");
  });

  it("preserves dirty Monthly planning fields when SQLite reloads", () => {
    const prevDrafts = {
      monthly_focus: "Unsaved focus",
      problems_solutions: "Old problems",
      recurring_reminders: "Old reminders",
    };
    const dirtyFields = new Set<"monthly_focus" | "problems_solutions" | "recurring_reminders">([
      "monthly_focus",
    ]);

    const merged = mergeMonthlyPlanningDrafts(prevDrafts, dirtyFields, {
      monthly_focus: "Stale DB focus",
      problems_solutions: "Updated DB problems",
      recurring_reminders: "Updated DB reminders",
    });

    expect(merged.monthly_focus).toBe("Unsaved focus");
    expect(merged.problems_solutions).toBe("Updated DB problems");
    expect(merged.recurring_reminders).toBe("Updated DB reminders");
  });

  it("never calls blur after await in TodayHabitsPane stack time input and removes blur/change saves on time inputs", () => {
    const todayPane = readFileSync(
      resolve(currentDir, "../features/habits/TodayHabitsPane.tsx"),
      "utf8"
    );
    const widgetApp = readFileSync(
      resolve(currentDir, "../features/widget/WidgetApp.tsx"),
      "utf8"
    );

    expect(todayPane).not.toContain("commitTime()");
    expect(todayPane).not.toMatch(/await onEditStackEventTime[\s\S]{0,120}e\.currentTarget\.blur/);
    expect(widgetApp).not.toMatch(/type="time"[\s\S]{0,220}onLogValue\(/);
  });
});
