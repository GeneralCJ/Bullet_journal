import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauriRuntime, useDbSubscription } from "../../db/events";
import { upsertMonthlyMeta } from "../../db/repositories/monthlyMetaRepo";
import {
  clearReminderLog,
  createReminder,
  getReminderLogsInRange,
  listActiveReminders,
  setReminderLogStatus,
  softDeleteReminder,
  updateReminder,
} from "../../db/repositories/remindersRepo";
import type { RecurringReminder, RecurringReminderLog } from "../../db/types";
import { getTodayDateKey } from "../../shared/dateUtils";
import {
  buildReminderOccurrences,
  getReminderLogKeyRange,
  parseLegacyReminderLines,
  type ReminderInput,
  type ReminderOccurrence,
} from "../../shared/recurringUtils";

export function useMonthlyReminders(monthKey: string) {
  const [rules, setRules] = useState<RecurringReminder[]>([]);
  const [logs, setLogs] = useState<RecurringReminderLog[]>([]);
  const [loading, setLoading] = useState(true);

  const activeMonthRef = useRef(monthKey);
  activeMonthRef.current = monthKey;
  const requestSeqRef = useRef(0);

  const loadReminders = useCallback(async (targetMonth: string) => {
    const seq = ++requestSeqRef.current;
    const range = getReminderLogKeyRange(targetMonth);
    try {
      const [loadedRules, loadedLogs] = await Promise.all([
        listActiveReminders(),
        getReminderLogsInRange(range.start, range.end),
      ]);
      if (seq !== requestSeqRef.current || activeMonthRef.current !== targetMonth) {
        return;
      }
      setRules(loadedRules);
      setLogs(loadedLogs);
    } catch (err) {
      console.error("Failed to load recurring reminders:", err);
    } finally {
      if (seq === requestSeqRef.current && activeMonthRef.current === targetMonth) {
        setLoading(false);
      }
    }
  }, []);

  const reloadIfNeeded = useCallback(async () => {
    if (!isTauriRuntime()) {
      await loadReminders(activeMonthRef.current);
    }
  }, [loadReminders]);

  useEffect(() => {
    setLoading(true);
    void loadReminders(monthKey);
  }, [monthKey, loadReminders]);

  useDbSubscription(["reminders"], () => {
    void loadReminders(activeMonthRef.current);
  });

  const todayKey = getTodayDateKey();

  const occurrences = useMemo(
    () => buildReminderOccurrences(rules, logs, monthKey, todayKey),
    [rules, logs, monthKey, todayKey]
  );

  const occurrencesByRule = useMemo(() => {
    const map = new Map<string, ReminderOccurrence[]>();
    for (const occ of occurrences) {
      const list = map.get(occ.reminderId);
      if (list) list.push(occ);
      else map.set(occ.reminderId, [occ]);
    }
    return map;
  }, [occurrences]);

  const occurrencesByDate = useMemo(() => {
    const map = new Map<string, ReminderOccurrence[]>();
    for (const occ of occurrences) {
      if (occ.isAnytime) continue;
      const list = map.get(occ.dueDate);
      if (list) list.push(occ);
      else map.set(occ.dueDate, [occ]);
    }
    return map;
  }, [occurrences]);

  const createRule = useCallback(
    async (input: ReminderInput) => {
      await createReminder(input);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const updateRule = useCallback(
    async (id: string, input: Partial<ReminderInput>) => {
      await updateReminder(id, input);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const deleteRule = useCallback(
    async (id: string) => {
      await softDeleteReminder(id);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const toggleOccurrence = useCallback(
    async (occ: ReminderOccurrence) => {
      if (occ.state === "done" || occ.state === "skipped") {
        await clearReminderLog(occ.reminderId, occ.periodKey);
      } else {
        await setReminderLogStatus(occ.reminderId, occ.periodKey, "done");
      }
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const skipOccurrence = useCallback(
    async (occ: ReminderOccurrence) => {
      await setReminderLogStatus(occ.reminderId, occ.periodKey, "skipped");
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const convertLegacy = useCallback(
    async (legacyText: string) => {
      const lines = parseLegacyReminderLines(legacyText);
      const existing = new Set(rules.map((r) => r.title.trim().toLowerCase()));
      for (const title of lines) {
        if (existing.has(title.toLowerCase())) continue;
        await createReminder({
          title,
          ruleType: "monthly_anytime",
          startsOn: `${monthKey}-01`,
        });
        existing.add(title.toLowerCase());
      }
      // Clear only after every create succeeds.
      await upsertMonthlyMeta(monthKey, { recurring_reminders: "" });
      await reloadIfNeeded();
    },
    [monthKey, reloadIfNeeded, rules]
  );

  return {
    rules,
    occurrences,
    occurrencesByRule,
    occurrencesByDate,
    loading,
    createRule,
    updateRule,
    deleteRule,
    toggleOccurrence,
    skipOccurrence,
    convertLegacy,
  };
}
