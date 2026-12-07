import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getDailyCompletionStatsInRange,
  upsertWndNote,
  type DailyCompletionStat,
} from "../../db/repositories/dayLogsRepo";
import {
  createEntry,
  getEntriesByScopeAndDate,
  getEntriesForDateRange,
  softDeleteEntry,
  updateEntryStatus,
} from "../../db/repositories/entriesRepo";
import {
  getWeeklyReview,
  upsertWeeklyReview,
  type WeeklyReviewPatch,
} from "../../db/repositories/weeklyReviewsRepo";
import type { Entry } from "../../db/types";
import { getWeekDaysMonSun, getWeekStartMonday } from "../../shared/calendarUtils";
import { addDaysToDateKey } from "../../shared/dateUtils";
import { parseRapidInput } from "../../shared/timeParser";

type ReviewField = "achieved_notes" | "missed_next_week_notes";

export type WeeklySaveState = "idle" | "unsaved" | "saving" | "saved";

export function useWeeklySpread(selectedDate: string) {
  const weekStartDate = useMemo(
    () => getWeekStartMonday(selectedDate),
    [selectedDate]
  );
  const weekEndDate = useMemo(
    () => addDaysToDateKey(weekStartDate, 6),
    [weekStartDate]
  );
  const weekDays = useMemo(
    () => getWeekDaysMonSun(weekStartDate),
    [weekStartDate]
  );

  const [entries, setEntries] = useState<Entry[]>([]);
  const [weeklyGoals, setWeeklyGoals] = useState<Entry[]>([]);
  const [dayStats, setDayStats] = useState<DailyCompletionStat[]>([]);
  const [wndDrafts, setWndDrafts] = useState<Record<string, string>>({});
  const [wndStateByDate, setWndStateByDate] = useState<
    Record<string, WeeklySaveState>
  >({});
  const [reviewDrafts, setReviewDrafts] = useState<Record<ReviewField, string>>({
    achieved_notes: "",
    missed_next_week_notes: "",
  });
  const [reviewSaveState, setReviewSaveState] =
    useState<WeeklySaveState>("idle");
  const [loading, setLoading] = useState(true);

  const dirtyReviewRef = useRef<Set<ReviewField>>(new Set());
  const dirtyWndRef = useRef<Set<string>>(new Set());
  const reviewDraftsRef = useRef(reviewDrafts);
  reviewDraftsRef.current = reviewDrafts;
  const wndDraftsRef = useRef(wndDrafts);
  wndDraftsRef.current = wndDrafts;
  const activeWeekRef = useRef(weekStartDate);
  activeWeekRef.current = weekStartDate;

  const saveReviewField = useCallback(async (field: ReviewField) => {
    const targetWeek = activeWeekRef.current;
    const valueToSave = reviewDraftsRef.current[field] ?? "";
    setReviewSaveState("saving");
    try {
      const patch: WeeklyReviewPatch = { [field]: valueToSave };
      await upsertWeeklyReview(targetWeek, patch);
      if (activeWeekRef.current === targetWeek) {
        dirtyReviewRef.current.delete(field);
        setReviewSaveState(
          dirtyReviewRef.current.size > 0 ? "unsaved" : "saved"
        );
      }
    } catch (err) {
      console.error("Failed to save weekly review:", err);
      if (activeWeekRef.current === targetWeek) {
        setReviewSaveState("unsaved");
      }
    }
  }, []);

  const loadWeek = useCallback(async (start: string, end: string) => {
    try {
      const [loadedEntries, loadedGoals, loadedStats, loadedReview] =
        await Promise.all([
          getEntriesForDateRange(start, end, "daily"),
          getEntriesByScopeAndDate("weekly_goal", start),
          getDailyCompletionStatsInRange(start, end),
          getWeeklyReview(start),
        ]);

      if (activeWeekRef.current !== start) return;

      setEntries(loadedEntries);
      setWeeklyGoals(loadedGoals);
      setDayStats(loadedStats);

      setWndDrafts((prev) => {
        const next: Record<string, string> = {};
        for (const stat of loadedStats) {
          if (dirtyWndRef.current.has(stat.logDate)) {
            next[stat.logDate] = prev[stat.logDate] ?? stat.wndNote;
          } else {
            next[stat.logDate] = stat.wndNote;
          }
        }
        for (const dirtyKey of dirtyWndRef.current) {
          if (!(dirtyKey in next) && dirtyKey in prev) {
            next[dirtyKey] = prev[dirtyKey];
          }
        }
        return next;
      });

      setReviewDrafts((prev) => {
        const next = { ...prev };
        for (const field of [
          "achieved_notes",
          "missed_next_week_notes",
        ] as ReviewField[]) {
          if (!dirtyReviewRef.current.has(field)) {
            next[field] = loadedReview?.[field] ?? "";
          }
        }
        return next;
      });
    } catch (err) {
      console.error("Failed to load weekly spread:", err);
    } finally {
      if (activeWeekRef.current === start) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    dirtyReviewRef.current.clear();
    dirtyWndRef.current.clear();
    setWndStateByDate({});
    setLoading(true);
    setReviewSaveState("idle");
    void loadWeek(weekStartDate, weekEndDate);
  }, [weekStartDate, weekEndDate, loadWeek]);

  useDbSubscription(["entries", "day_logs", "weekly_reviews"], () => {
    void loadWeek(
      activeWeekRef.current,
      addDaysToDateKey(activeWeekRef.current, 6)
    );
  });

  const entriesByDate = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of entries) {
      const list = map.get(e.log_date);
      if (list) list.push(e);
      else map.set(e.log_date, [e]);
    }
    return map;
  }, [entries]);

  const statsByDate = useMemo(() => {
    const map = new Map<string, DailyCompletionStat>();
    for (const s of dayStats) {
      map.set(s.logDate, s);
    }
    return map;
  }, [dayStats]);

  const addDayEntry = useCallback(
    async (dateKey: string, raw: string) => {
      const parsed = parseRapidInput(raw);
      if (!parsed.content.trim()) return false;
      await createEntry({
        scope: "daily",
        logDate: dateKey,
        entryType: parsed.entryType,
        content: parsed.content.trim(),
        startTime: parsed.startTime,
        endTime: parsed.endTime,
      });
      await loadWeek(weekStartDate, weekEndDate);
      return true;
    },
    [loadWeek, weekEndDate, weekStartDate]
  );

  const addWeeklyGoal = useCallback(
    async (raw: string) => {
      const parsed = parseRapidInput(raw);
      if (!parsed.content.trim()) return false;
      await createEntry({
        scope: "weekly_goal",
        logDate: weekStartDate,
        entryType: "task",
        content: parsed.content.trim(),
      });
      await loadWeek(weekStartDate, weekEndDate);
      return true;
    },
    [loadWeek, weekEndDate, weekStartDate]
  );

  const toggleEntry = useCallback(
    async (entry: Entry) => {
      if (entry.status === "migrated") return;
      await updateEntryStatus(
        entry.id,
        entry.status === "done" ? "open" : "done"
      );
      await loadWeek(weekStartDate, weekEndDate);
    },
    [loadWeek, weekEndDate, weekStartDate]
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      await softDeleteEntry(id);
      await loadWeek(weekStartDate, weekEndDate);
    },
    [loadWeek, weekEndDate, weekStartDate]
  );

  const handleReviewChange = useCallback(
    (field: ReviewField, value: string) => {
      dirtyReviewRef.current.add(field);
      setReviewDrafts((prev) => ({ ...prev, [field]: value }));
      setReviewSaveState("unsaved");
    },
    []
  );

  const handleDayWndChange = useCallback((dateKey: string, value: string) => {
    dirtyWndRef.current.add(dateKey);
    setWndDrafts((prev) => ({ ...prev, [dateKey]: value }));
    setWndStateByDate((prev) => ({ ...prev, [dateKey]: "unsaved" }));
  }, []);

  const saveDayWnd = useCallback(
    async (dateKey: string) => {
      const valueToSave = wndDraftsRef.current[dateKey] ?? "";
      setWndStateByDate((prev) => ({ ...prev, [dateKey]: "saving" }));
      try {
        await upsertWndNote(dateKey, valueToSave);
        dirtyWndRef.current.delete(dateKey);
        setWndStateByDate((prev) => ({ ...prev, [dateKey]: "saved" }));
        await loadWeek(
          activeWeekRef.current,
          addDaysToDateKey(activeWeekRef.current, 6)
        );
      } catch (err) {
        console.error("Failed to save WND note from weekly view:", err);
        setWndStateByDate((prev) => ({ ...prev, [dateKey]: "unsaved" }));
      }
    },
    [loadWeek]
  );

  return {
    weekStartDate,
    weekDays,
    entriesByDate,
    statsByDate,
    weeklyGoals,
    wndDrafts,
    wndStateByDate,
    reviewDrafts,
    reviewSaveState,
    loading,
    addDayEntry,
    addWeeklyGoal,
    toggleEntry,
    deleteEntry,
    handleReviewChange,
    saveReviewField,
    handleDayWndChange,
    saveDayWnd,
  };
}
