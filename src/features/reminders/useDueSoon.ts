import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauriRuntime, useDbSubscription } from "../../db/events";
import {
  getOpenDeadlineEntriesInRange,
  updateEntryStatus,
} from "../../db/repositories/entriesRepo";
import {
  clearReminderLog,
  getReminderLogsInRange,
  listActiveReminders,
  setReminderLogStatus,
} from "../../db/repositories/remindersRepo";
import { listTrackers } from "../../db/repositories/trackersRepo";
import type {
  Entry,
  RecurringReminder,
  RecurringReminderLog,
  Tracker,
} from "../../db/types";
import {
  buildDeadlines,
  getDueSoonWindow,
} from "../../shared/deadlineUtils";
import {
  getReminderLogKeyRange,
  getSurfacedReminders,
  type ReminderOccurrence,
} from "../../shared/recurringUtils";

export function useDueSoon(todayKey: string, enabled: boolean) {
  const [deadlineEntries, setDeadlineEntries] = useState<Entry[]>([]);
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [rules, setRules] = useState<RecurringReminder[]>([]);
  const [logs, setLogs] = useState<RecurringReminderLog[]>([]);

  const activeDateRef = useRef(todayKey);
  activeDateRef.current = todayKey;
  const requestSeqRef = useRef(0);

  const loadDueSoon = useCallback(
    async (targetDate: string) => {
      if (!enabled) return;
      const seq = ++requestSeqRef.current;
      const win = getDueSoonWindow(targetDate);
      const logRange = getReminderLogKeyRange(targetDate.slice(0, 7));
      try {
        const [loadedEntries, loadedTrackers, loadedRules, loadedLogs] =
          await Promise.all([
            getOpenDeadlineEntriesInRange(win.start, win.end),
            listTrackers(false),
            listActiveReminders(),
            getReminderLogsInRange(logRange.start, logRange.end),
          ]);
        if (seq !== requestSeqRef.current || activeDateRef.current !== targetDate) {
          return;
        }
        setDeadlineEntries(loadedEntries);
        setTrackers(loadedTrackers);
        setRules(loadedRules);
        setLogs(loadedLogs);
      } catch (err) {
        console.error("Failed to load due & upcoming items:", err);
      }
    },
    [enabled]
  );

  const reloadIfNeeded = useCallback(async () => {
    if (!isTauriRuntime()) {
      await loadDueSoon(activeDateRef.current);
    }
  }, [loadDueSoon]);

  useEffect(() => {
    if (!enabled) {
      setDeadlineEntries([]);
      setTrackers([]);
      setRules([]);
      setLogs([]);
      return;
    }
    void loadDueSoon(todayKey);
  }, [enabled, todayKey, loadDueSoon]);

  useDbSubscription(["entries", "habits", "reminders"], () => {
    if (enabled) void loadDueSoon(activeDateRef.current);
  });

  const deadlines = useMemo(() => {
    if (!enabled) return [];
    const win = getDueSoonWindow(todayKey);
    return buildDeadlines(deadlineEntries, trackers, win).filter(
      (item) => item.source === "entry" || item.dateKey >= todayKey
    );
  }, [enabled, deadlineEntries, trackers, todayKey]);

  const reminders = useMemo(() => {
    if (!enabled) return [];
    return getSurfacedReminders(rules, logs, todayKey);
  }, [enabled, rules, logs, todayKey]);

  const completeDeadline = useCallback(
    async (entry: Entry) => {
      await updateEntryStatus(entry.id, "done");
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const toggleReminder = useCallback(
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

  const skipReminder = useCallback(
    async (occ: ReminderOccurrence) => {
      await setReminderLogStatus(occ.reminderId, occ.periodKey, "skipped");
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  return {
    deadlines,
    reminders,
    isEmpty: deadlines.length === 0 && reminders.length === 0,
    completeDeadline,
    toggleReminder,
    skipReminder,
  };
}
