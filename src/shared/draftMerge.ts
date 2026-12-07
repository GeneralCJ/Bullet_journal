export type MonthlyPlanningField =
  | "monthly_focus"
  | "problems_solutions"
  | "recurring_reminders";

export function mergeFutureThemeDrafts(
  prevDrafts: Record<string, string>,
  dirtyMonths: ReadonlySet<string>,
  loadedMeta: ReadonlyArray<{ month_key: string; future_theme: string }>
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const m of loadedMeta) {
    if (dirtyMonths.has(m.month_key)) {
      next[m.month_key] = prevDrafts[m.month_key] ?? m.future_theme;
    } else {
      next[m.month_key] = m.future_theme;
    }
  }
  for (const dirtyKey of dirtyMonths) {
    if (!(dirtyKey in next) && dirtyKey in prevDrafts) {
      next[dirtyKey] = prevDrafts[dirtyKey];
    }
  }
  return next;
}

export function mergeMonthlyPlanningDrafts(
  prevDrafts: Record<MonthlyPlanningField, string>,
  dirtyFields: ReadonlySet<MonthlyPlanningField>,
  loadedMeta: Partial<Record<MonthlyPlanningField, string>> | null | undefined
): Record<MonthlyPlanningField, string> {
  const fields: MonthlyPlanningField[] = [
    "monthly_focus",
    "problems_solutions",
    "recurring_reminders",
  ];
  const next = { ...prevDrafts };
  for (const field of fields) {
    if (!dirtyFields.has(field)) {
      next[field] = loadedMeta?.[field] ?? "";
    }
  }
  return next;
}
