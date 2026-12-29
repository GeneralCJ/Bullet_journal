import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauriRuntime, useDbSubscription } from "../../db/events";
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
import { listTrackers } from "../../db/repositories/trackersRepo";
import type { Collection, Entry, EntryStatus, Tracker } from "../../db/types";
import {
  buildDeadlines,
  getMonthBounds,
  isValidDateKey,
  type DeadlineItem,
} from "../../shared/deadlineUtils";
import {
  mergeMonthlyPlanningDrafts,
  type MonthlyPlanningField,
} from "../../shared/draftMerge";
import {
  isFixAlreadyTask,
  normalizeTaskText,
  parseProblemsSolutions,
  serializeProblemsSolutions,
  type ProblemSolutionRow,
} from "../../shared/problemsSolutionsUtils";
import { extractCollectionTag, parseRapidInput } from "../../shared/timeParser";

type PlanningField = MonthlyPlanningField;

export function useMonthlyLog(
  monthKey: string,
  collections: Collection[]
) {
  const [stripEvents, setStripEvents] = useState<Entry[]>([]);
  const [masterTasks, setMasterTasks] = useState<Entry[]>([]);
  const [futureItems, setFutureItems] = useState<Entry[]>([]);
  const [dayStatsList, setDayStatsList] = useState<DailyCompletionStat[]>([]);
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [drafts, setDrafts] = useState<Record<PlanningField, string>>({
    monthly_focus: "",
    problems_solutions: "",
    recurring_reminders: "",
  });
  const [problemRows, setProblemRows] = useState<ProblemSolutionRow[]>([]);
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
  const problemRowsRef = useRef(problemRows);
  problemRowsRef.current = problemRows;
  const activeMonthRef = useRef(monthKey);
  activeMonthRef.current = monthKey;
  const requestSeqRef = useRef(0);
  const pendingFixRef = useRef<Set<string>>(new Set());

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

  const persistProblemRows = useCallback(
    async (rowsSnapshot: ProblemSolutionRow[]) => {
      const targetMonth = activeMonthRef.current;
      const valueToSave = serializeProblemsSolutions(rowsSnapshot);
      setSaveState("saving");
      try {
        await upsertMonthlyMeta(targetMonth, {
          problems_solutions: valueToSave,
        });
        if (activeMonthRef.current === targetMonth) {
          const currentSerialized = serializeProblemsSolutions(
            problemRowsRef.current
          );
          if (currentSerialized === valueToSave) {
            dirtyFieldsRef.current.delete("problems_solutions");
            setDirtyFields((prev) => ({ ...prev, problems_solutions: false }));
            setSaveState(dirtyFieldsRef.current.size > 0 ? "unsaved" : "saved");
          }
        }
      } catch (err) {
        console.error("Failed to save problems_solutions:", err);
        if (activeMonthRef.current === targetMonth) {
          setSaveState("unsaved");
        }
      }
    },
    []
  );

  const saveProblemRows = useCallback(async () => {
    await persistProblemRows(problemRowsRef.current);
  }, [persistProblemRows]);

  const loadMonthData = useCallback(async (targetMonth: string) => {
    const seq = ++requestSeqRef.current;
    const bounds = getMonthBounds(targetMonth);
    try {
      const [
        loadedStripEvents,
        loadedMasterTasks,
        loadedFuture,
        loadedMeta,
        loadedDayStats,
        loadedTrackers,
      ] = await Promise.all([
        getEntriesByScopePrefix("monthly", `${targetMonth}-`),
        getEntriesByScopeAndDate("monthly", targetMonth),
        getEntriesByScopeAndDate("future", targetMonth),
        getMonthlyMeta(targetMonth),
        getDailyCompletionStatsInRange(bounds.start, bounds.end),
        listTrackers(false),
      ]);

      if (seq !== requestSeqRef.current || activeMonthRef.current !== targetMonth) {
        return;
      }

      setStripEvents(loadedStripEvents);
      setMasterTasks(loadedMasterTasks);
      setFutureItems(loadedFuture.filter((item) => item.status === "open"));
      setDayStatsList(loadedDayStats);
      setTrackers(loadedTrackers);

      setDrafts((prev) =>
        mergeMonthlyPlanningDrafts(prev, dirtyFieldsRef.current, loadedMeta)
      );
      if (!dirtyFieldsRef.current.has("problems_solutions")) {
        setProblemRows(
          parseProblemsSolutions(loadedMeta?.problems_solutions ?? "")
        );
      }
    } catch (err) {
      console.error("Failed to load Monthly Log:", err);
    } finally {
      if (seq === requestSeqRef.current && activeMonthRef.current === targetMonth) {
        setLoading(false);
      }
    }
  }, []);

  const reloadIfNeeded = useCallback(async () => {
    if (!isTauriRuntime()) {
      await loadMonthData(activeMonthRef.current);
    }
  }, [loadMonthData]);

  useEffect(() => {
    dirtyFieldsRef.current.clear();
    setDirtyFields({
      monthly_focus: false,
      problems_solutions: false,
      recurring_reminders: false,
    });
    setProblemRows([]);
    setSaveState("idle");
  }, [monthKey]);

  useEffect(() => {
    setLoading(true);
    void loadMonthData(monthKey);
  }, [monthKey, loadMonthData]);

  useDbSubscription(
    ["entries", "monthly_meta", "collections", "day_logs", "habits"],
    () => {
      void loadMonthData(activeMonthRef.current);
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

  const dayStatsByDate = useMemo(() => {
    const map = new Map<string, DailyCompletionStat>();
    for (const stat of dayStatsList) {
      map.set(stat.logDate, stat);
    }
    return map;
  }, [dayStatsList]);

  const deadlines = useMemo(
    () => buildDeadlines(stripEvents, trackers, getMonthBounds(monthKey)),
    [stripEvents, trackers, monthKey]
  );

  const countdownsByDate = useMemo(() => {
    const map = new Map<string, DeadlineItem[]>();
    for (const item of deadlines) {
      if (item.source !== "tracker") continue;
      const list = map.get(item.dateKey);
      if (list) list.push(item);
      else map.set(item.dateKey, [item]);
    }
    return map;
  }, [deadlines]);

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
      await reloadIfNeeded();
      return true;
    },
    [reloadIfNeeded]
  );

  const addDeadline = useCallback(
    async (title: string, dateKey: string) => {
      if (!isValidDateKey(dateKey)) return false;
      const parsed = parseRapidInput(title);
      if (!parsed.content.trim()) return false;
      await createEntry({
        scope: "monthly",
        logDate: dateKey,
        entryType: "event",
        content: parsed.content.trim(),
        startTime: parsed.startTime,
        endTime: parsed.endTime,
      });
      await reloadIfNeeded();
      return true;
    },
    [reloadIfNeeded]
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
      await reloadIfNeeded();
      return true;
    },
    [collections, reloadIfNeeded, monthKey]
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
    await reloadIfNeeded();
  }, [futureItems, reloadIfNeeded, monthKey]);

  const toggleEntryStatus = useCallback(
    async (entry: Entry) => {
      const nextStatus: EntryStatus =
        entry.status === "done" ? "open" : "done";
      await updateEntryStatus(entry.id, nextStatus);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const removeEntry = useCallback(
    async (id: string) => {
      await softDeleteEntry(id);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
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

  const updateProblemRow = useCallback(
    (key: string, patch: Partial<Pick<ProblemSolutionRow, "problem" | "fix">>) => {
      dirtyFieldsRef.current.add("problems_solutions");
      setDirtyFields((prev) => ({ ...prev, problems_solutions: true }));
      setProblemRows((prev) =>
        prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
      );
      setSaveState("unsaved");
    },
    []
  );

  const addProblemRow = useCallback(
    async (problem: string, fix: string) => {
      if (!problem.trim() && !fix.trim()) return false;
      const nextRows = [
        ...problemRowsRef.current,
        { key: crypto.randomUUID(), problem: problem.trim(), fix: fix.trim() },
      ];
      problemRowsRef.current = nextRows;
      setProblemRows(nextRows);
      dirtyFieldsRef.current.add("problems_solutions");
      setDirtyFields((prev) => ({ ...prev, problems_solutions: true }));
      await persistProblemRows(nextRows);
      return true;
    },
    [persistProblemRows]
  );

  const removeProblemRow = useCallback(
    async (key: string) => {
      const nextRows = problemRowsRef.current.filter((r) => r.key !== key);
      problemRowsRef.current = nextRows;
      setProblemRows(nextRows);
      dirtyFieldsRef.current.add("problems_solutions");
      setDirtyFields((prev) => ({ ...prev, problems_solutions: true }));
      await persistProblemRows(nextRows);
    },
    [persistProblemRows]
  );

  const sendFixToTask = useCallback(
    async (fix: string): Promise<"added" | "exists" | "empty"> => {
      const trimmed = fix.trim();
      if (!trimmed) return "empty";
      const norm = normalizeTaskText(trimmed);
      if (isFixAlreadyTask(trimmed, masterTasks) || pendingFixRef.current.has(norm)) {
        return "exists";
      }
      pendingFixRef.current.add(norm);
      try {
        await createEntry({
          scope: "monthly",
          logDate: monthKey,
          entryType: "task",
          content: trimmed,
        });
        await reloadIfNeeded();
        return "added";
      } finally {
        pendingFixRef.current.delete(norm);
      }
    },
    [masterTasks, monthKey, reloadIfNeeded]
  );

  return {
    stripEventsByDate,
    dayStatsByDate,
    deadlines,
    countdownsByDate,
    masterTasks,
    futureItems,
    drafts,
    legacyReminderText: drafts.recurring_reminders,
    problemRows,
    dirtyFields,
    saveState,
    loading,
    addDatedStripEvent,
    addDeadline,
    addMasterTask,
    pullFromFutureLog,
    toggleEntryStatus,
    removeEntry,
    handleFieldChange,
    saveField,
    updateProblemRow,
    addProblemRow,
    removeProblemRow,
    saveProblemRows,
    sendFixToTask,
  };
}
