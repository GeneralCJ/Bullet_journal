import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getDailyCompletionStatsInRange,
  type DailyCompletionStat,
} from "../../db/repositories/dayLogsRepo";
import {
  createEntry,
  getEntriesByScopeAndDate,
  getEntriesByScopePrefix,
  softDeleteEntry,
  updateEntryStatus,
} from "../../db/repositories/entriesRepo";
import {
  getMonthlyMeta,
  upsertMonthlyMeta,
  type MonthlyMetaPatch,
} from "../../db/repositories/monthlyMetaRepo";
import type { Collection, Entry, EntryStatus } from "../../db/types";
import {
  getHeatmapWindow,
  type HeatmapRange,
} from "../../shared/calendarUtils";
import {
  mergeMonthlyPlanningDrafts,
  type MonthlyPlanningField,
} from "../../shared/draftMerge";
import { extractCollectionTag, parseRapidInput } from "../../shared/timeParser";

type PlanningField = MonthlyPlanningField;

export function useMonthlyLog(
  monthKey: string,
  collections: Collection[]
) {
  const [stripEvents, setStripEvents] = useState<Entry[]>([]);
  const [masterTasks, setMasterTasks] = useState<Entry[]>([]);
  const [futureItems, setFutureItems] = useState<Entry[]>([]);
  const [heatmapRange, setHeatmapRange] = useState<HeatmapRange>("1M");
  const [heatmapStats, setHeatmapStats] = useState<DailyCompletionStat[]>([]);
  const [drafts, setDrafts] = useState<Record<PlanningField, string>>({
    monthly_focus: "",
    problems_solutions: "",
    recurring_reminders: "",
  });
  const [dirtyFields, setDirtyFields] = useState<Record<PlanningField, boolean>>({
    monthly_focus: false,
    problems_solutions: false,
    recurring_reminders: false,
  });
  const [saveState, setSaveState] = useState<
    "idle" | "unsaved" | "saving" | "saved"
  >("idle");
  const [loading, setLoading] = useState(true);

  const dirtyFieldsRef = useRef<Set<PlanningField>>(new Set());
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const activeMonthRef = useRef(monthKey);
  activeMonthRef.current = monthKey;
  const activeRangeRef = useRef(heatmapRange);
  activeRangeRef.current = heatmapRange;

  const saveField = useCallback(async (field: PlanningField) => {
    const targetMonth = activeMonthRef.current;
    const valueToSave = draftsRef.current[field] ?? "";
    setSaveState("saving");
    try {
      const patch: MonthlyMetaPatch = { [field]: valueToSave };
      await upsertMonthlyMeta(targetMonth, patch);
      if (activeMonthRef.current === targetMonth) {
        dirtyFieldsRef.current.delete(field);
        setDirtyFields((prev) => ({ ...prev, [field]: false }));
        setSaveState(dirtyFieldsRef.current.size > 0 ? "unsaved" : "saved");
      }
    } catch (err) {
      console.error("Failed to save monthly_meta:", err);
      if (activeMonthRef.current === targetMonth) {
        setSaveState("unsaved");
      }
    }
  }, []);

  const loadMonthData = useCallback(
    async (targetMonth: string, targetRange: HeatmapRange) => {
      try {
        const win = getHeatmapWindow(targetMonth, targetRange);
        const [
          loadedStripEvents,
          loadedMasterTasks,
          loadedFuture,
          loadedMeta,
          loadedStats,
        ] = await Promise.all([
          getEntriesByScopePrefix("monthly", `${targetMonth}-`),
          getEntriesByScopeAndDate("monthly", targetMonth),
          getEntriesByScopeAndDate("future", targetMonth),
          getMonthlyMeta(targetMonth),
          getDailyCompletionStatsInRange(win.startDate, win.endDate),
        ]);

        if (activeMonthRef.current !== targetMonth) return;

        setStripEvents(loadedStripEvents);
        setMasterTasks(loadedMasterTasks);
        setFutureItems(
          loadedFuture.filter((item) => item.status === "open")
        );
        setHeatmapStats(loadedStats);

        setDrafts((prev) =>
          mergeMonthlyPlanningDrafts(prev, dirtyFieldsRef.current, loadedMeta)
        );
      } catch (err) {
        console.error("Failed to load Monthly Log:", err);
      } finally {
        if (activeMonthRef.current === targetMonth) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    dirtyFieldsRef.current.clear();
    setDirtyFields({
      monthly_focus: false,
      problems_solutions: false,
      recurring_reminders: false,
    });
    setSaveState("idle");
  }, [monthKey]);

  useEffect(() => {
    setLoading(true);
    void loadMonthData(monthKey, heatmapRange);
  }, [monthKey, heatmapRange, loadMonthData]);

  useDbSubscription(
    ["entries", "monthly_meta", "day_logs", "collections"],
    () => {
      void loadMonthData(activeMonthRef.current, activeRangeRef.current);
    }
  );

  const stripEventsByDate = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const item of stripEvents) {
      const list = map.get(item.log_date);
      if (list) list.push(item);
      else map.set(item.log_date, [item]);
    }
    return map;
  }, [stripEvents]);

  const addDatedStripEvent = useCallback(
    async (dateKey: string, rawInput: string) => {
      const parsed = parseRapidInput(rawInput);
      if (!parsed.content.trim()) return false;
      await createEntry({
        scope: "monthly",
        logDate: dateKey,
        entryType: parsed.entryType === "note" ? "note" : "event",
        content: parsed.content.trim(),
        startTime: parsed.startTime,
        endTime: parsed.endTime,
      });
      await loadMonthData(activeMonthRef.current, activeRangeRef.current);
      return true;
    },
    [loadMonthData]
  );

  const addMasterTask = useCallback(
    async (rawInput: string, selectedCollectionId: string | null) => {
      const { cleanedText, tagName } = extractCollectionTag(rawInput);
      const parsed = parseRapidInput(cleanedText);
      if (!parsed.content.trim()) return false;

      let collectionId = selectedCollectionId;
      if (tagName) {
        const matched = collections.find(
          (c) =>
            c.archived === 0 &&
            c.name.toLowerCase() === tagName.toLowerCase()
        );
        if (matched) collectionId = matched.id;
      }

      await createEntry({
        scope: "monthly",
        logDate: monthKey,
        entryType: parsed.entryType,
        content: parsed.content.trim(),
        startTime: parsed.startTime,
        endTime: parsed.endTime,
        collectionId,
      });
      await loadMonthData(activeMonthRef.current, activeRangeRef.current);
      return true;
    },
    [collections, loadMonthData, monthKey]
  );

  const pullFromFutureLog = useCallback(async () => {
    for (const item of futureItems) {
      await updateEntryStatus(item.id, "migrated");
      await createEntry({
        scope: "monthly",
        logDate: monthKey,
        originalDate: item.original_date,
        entryType: item.entry_type === "note" ? "note" : "task",
        content: item.content,
        startTime: item.start_time,
        endTime: item.end_time,
        collectionId: item.collection_id,
      });
    }
    await loadMonthData(activeMonthRef.current, activeRangeRef.current);
  }, [futureItems, loadMonthData, monthKey]);

  const toggleEntryStatus = useCallback(
    async (entry: Entry) => {
      const nextStatus: EntryStatus =
        entry.status === "done" ? "open" : "done";
      await updateEntryStatus(entry.id, nextStatus);
      await loadMonthData(activeMonthRef.current, activeRangeRef.current);
    },
    [loadMonthData]
  );

  const removeEntry = useCallback(
    async (id: string) => {
      await softDeleteEntry(id);
      await loadMonthData(activeMonthRef.current, activeRangeRef.current);
    },
    [loadMonthData]
  );

  const handleFieldChange = useCallback(
    (field: PlanningField, nextValue: string) => {
      dirtyFieldsRef.current.add(field);
      setDirtyFields((prev) => ({ ...prev, [field]: true }));
      setDrafts((prev) => ({ ...prev, [field]: nextValue }));
      setSaveState("unsaved");
    },
    []
  );

  return {
    stripEventsByDate,
    masterTasks,
    futureItems,
    heatmapRange,
    setHeatmapRange,
    heatmapStats,
    drafts,
    dirtyFields,
    saveState,
    loading,
    addDatedStripEvent,
    addMasterTask,
    pullFromFutureLog,
    toggleEntryStatus,
    removeEntry,
    handleFieldChange,
    saveField,
  };
}
