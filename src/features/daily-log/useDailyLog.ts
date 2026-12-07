import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getDayLog,
  setDayScoreOverride,
  upsertWndNote,
} from "../../db/repositories/dayLogsRepo";
import {
  createEntry,
  getEntriesByScopeAndDate,
  getUnfinishedTasksBefore,
  migrateEntryToDate,
  softDeleteEntry,
  updateEntryContentAndTime,
  updateEntryStatus,
} from "../../db/repositories/entriesRepo";
import type {
  Collection,
  DayLog,
  DayScoreResult,
  DayScoreValue,
  Entry,
  EntryStatus,
} from "../../db/types";
import { addDaysToDateKey } from "../../shared/dateUtils";
import { calculateDayScore } from "../../shared/dayScore";
import { extractCollectionTag, parseRapidInput } from "../../shared/timeParser";

export function useDailyLog(logDate: string, collections: Collection[]) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [unfinishedTasks, setUnfinishedTasks] = useState<Entry[]>([]);
  const [dayLog, setDayLog] = useState<DayLog | null>(null);
  const [wndDraft, setWndDraft] = useState("");
  const [wndSaveState, setWndSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pendingWndRef = useRef<{ date: string; note: string } | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDateRef = useRef(logDate);
  activeDateRef.current = logDate;

  const flushWndSave = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const pending = pendingWndRef.current;
    if (!pending) return;

    pendingWndRef.current = null;
    setWndSaveState("saving");
    try {
      const saved = await upsertWndNote(pending.date, pending.note);
      if (activeDateRef.current === pending.date) {
        setDayLog(saved);
        setWndSaveState("saved");
      }
    } catch (err) {
      console.error("Failed to save WND note:", err);
      if (activeDateRef.current === pending.date) {
        setError("Could not save WND reflection note.");
        setWndSaveState("idle");
      }
    }
  }, []);

  const fetchDailyData = useCallback(async (targetDate: string) => {
    try {
      setError(null);
      const [loadedEntries, loadedDayLog, loadedUnfinished] = await Promise.all(
        [
          getEntriesByScopeAndDate("daily", targetDate),
          getDayLog(targetDate),
          getUnfinishedTasksBefore(targetDate),
        ]
      );
      if (activeDateRef.current !== targetDate) return;

      setEntries(loadedEntries);
      setDayLog(loadedDayLog);
      setUnfinishedTasks(loadedUnfinished);

      if (!pendingWndRef.current || pendingWndRef.current.date !== targetDate) {
        setWndDraft(loadedDayLog?.wnd_note ?? "");
        setWndSaveState("idle");
      }
    } catch (err) {
      console.error("Failed to load daily log:", err);
      if (activeDateRef.current === targetDate) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load daily log from SQLite."
        );
      }
    } finally {
      if (activeDateRef.current === targetDate) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    setWndSaveState("idle");
    void fetchDailyData(logDate);

    return () => {
      void flushWndSave();
    };
  }, [logDate, fetchDailyData, flushWndSave]);

  useDbSubscription(["entries", "day_logs", "collections"], () => {
    void fetchDailyData(activeDateRef.current);
  });

  const dayScore: DayScoreResult = useMemo(() => {
    const scorableTasks = entries.filter(
      (entry) => entry.entry_type === "task" && entry.status !== "dropped"
    );
    const completedTasks = scorableTasks.filter(
      (entry) => entry.status === "done"
    ).length;

    return calculateDayScore({
      completedTasks,
      totalTasks: scorableTasks.length,
      overrideScore: dayLog?.override_score ?? null,
    });
  }, [entries, dayLog]);

  const resolveCollectionId = useCallback(
    (tagName: string | null, fallbackId: string | null = null) => {
      if (!tagName) return fallbackId;
      const found = collections.find(
        (c) => c.archived === 0 && c.name.toLowerCase() === tagName.toLowerCase()
      );
      return found ? found.id : fallbackId;
    },
    [collections]
  );

  const addRapidEntry = useCallback(
    async (
      rawInput: string,
      selectedCollectionId: string | null = null
    ): Promise<boolean> => {
      const { cleanedText, tagName } = extractCollectionTag(rawInput);
      const parsed = parseRapidInput(cleanedText);
      if (!parsed.content.trim()) return false;

      const collectionId = resolveCollectionId(tagName, selectedCollectionId);

      try {
        setError(null);
        await createEntry({
          scope: "daily",
          logDate,
          entryType: parsed.entryType,
          content: parsed.content.trim(),
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          collectionId,
        });
        await fetchDailyData(logDate);
        return true;
      } catch (err) {
        console.error("Failed to create entry:", err);
        setError("Could not save entry to SQLite.");
        return false;
      }
    },
    [fetchDailyData, logDate, resolveCollectionId]
  );

  const toggleEntryStatus = useCallback(
    async (entry: Entry) => {
      if (entry.status === "migrated") return;

      const nextStatus: EntryStatus =
        entry.status === "done" ? "open" : "done";

      try {
        setError(null);
        await updateEntryStatus(entry.id, nextStatus);
        await fetchDailyData(logDate);
      } catch (err) {
        console.error("Failed to update entry status:", err);
        setError("Could not update entry status.");
      }
    },
    [fetchDailyData, logDate]
  );

  const toggleDropEntry = useCallback(
    async (entry: Entry) => {
      const nextStatus: EntryStatus =
        entry.status === "dropped" ? "open" : "dropped";
      try {
        setError(null);
        await updateEntryStatus(entry.id, nextStatus);
        await fetchDailyData(logDate);
      } catch (err) {
        console.error("Failed to drop/restore entry:", err);
        setError("Could not update entry status.");
      }
    },
    [fetchDailyData, logDate]
  );

  const editEntry = useCallback(
    async (id: string, rawEdited: string): Promise<boolean> => {
      const { cleanedText, tagName } = extractCollectionTag(rawEdited);
      const parsed = parseRapidInput(cleanedText);
      if (!parsed.content.trim()) return false;

      const matchedCollectionId = tagName
        ? resolveCollectionId(tagName, null)
        : undefined;

      try {
        setError(null);
        await updateEntryContentAndTime(id, {
          content: parsed.content.trim(),
          entryType: parsed.entryType,
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          ...(matchedCollectionId !== undefined
            ? { collectionId: matchedCollectionId }
            : {}),
        });
        await fetchDailyData(logDate);
        return true;
      } catch (err) {
        console.error("Failed to edit entry:", err);
        setError("Could not save entry changes.");
        return false;
      }
    },
    [fetchDailyData, logDate, resolveCollectionId]
  );

  const removeEntry = useCallback(
    async (id: string) => {
      try {
        setError(null);
        await softDeleteEntry(id);
        await fetchDailyData(logDate);
      } catch (err) {
        console.error("Failed to delete entry:", err);
        setError("Could not delete entry.");
      }
    },
    [fetchDailyData, logDate]
  );

  const carryForwardTask = useCallback(
    async (entryId: string) => {
      try {
        setError(null);
        await migrateEntryToDate(entryId, logDate);
        await fetchDailyData(logDate);
      } catch (err) {
        console.error("Failed to carry forward task:", err);
        setError("Could not carry forward task.");
      }
    },
    [fetchDailyData, logDate]
  );

  const carryAllYesterdayTasks = useCallback(async () => {
    const yesterdayKey = addDaysToDateKey(logDate, -1);
    const yesterdayTasks = unfinishedTasks.filter(
      (t) => t.scope === "daily" && t.log_date === yesterdayKey
    );
    try {
      setError(null);
      for (const task of yesterdayTasks) {
        await migrateEntryToDate(task.id, logDate);
      }
      await fetchDailyData(logDate);
    } catch (err) {
      console.error("Failed to carry forward yesterday's tasks:", err);
      setError("Could not carry forward yesterday's tasks.");
    }
  }, [fetchDailyData, logDate, unfinishedTasks]);

  const dropUnfinishedTask = useCallback(
    async (entryId: string) => {
      try {
        setError(null);
        await updateEntryStatus(entryId, "dropped");
        await fetchDailyData(logDate);
      } catch (err) {
        console.error("Failed to drop unfinished task:", err);
        setError("Could not drop unfinished task.");
      }
    },
    [fetchDailyData, logDate]
  );

  const setOverrideScore = useCallback(
    async (overrideScore: DayScoreValue | null) => {
      try {
        setError(null);
        const saved = await setDayScoreOverride(logDate, overrideScore);
        setDayLog(saved);
      } catch (err) {
        console.error("Failed to set day score override:", err);
        setError("Could not save day score override.");
      }
    },
    [logDate]
  );

  const handleWndChange = useCallback(
    (nextNote: string) => {
      setWndDraft(nextNote);
      setWndSaveState("saving");
      pendingWndRef.current = { date: logDate, note: nextNote };

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        void flushWndSave();
      }, 400);
    },
    [flushWndSave, logDate]
  );

  return {
    entries,
    unfinishedTasks,
    dayScore,
    wndDraft,
    wndSaveState,
    loading,
    error,
    addRapidEntry,
    toggleEntryStatus,
    toggleDropEntry,
    editEntry,
    removeEntry,
    carryForwardTask,
    carryAllYesterdayTasks,
    dropUnfinishedTask,
    setOverrideScore,
    handleWndChange,
    flushWndSave,
  };
}
