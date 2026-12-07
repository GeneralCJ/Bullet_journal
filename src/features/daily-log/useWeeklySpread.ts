import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getDailyCompletionStatsInRange,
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
  const [reviewDrafts, setReviewDrafts] = useState<Record<ReviewField, string>>({
    achieved_notes: "",
    missed_next_week_notes: "",
  });
  const [reviewSaveState, setReviewSaveState] = useState<
    "idle" | "saving" | "saved"
  >("idle");
  const [loading, setLoading] = useState(true);

  const pendingReviewRef = useRef<
    Map<
      string,
      {
        timer: ReturnType<typeof setTimeout>;
        weekStartDate: string;
        field: ReviewField;
        value: string;
      }
    >
  >(new Map());
  const activeWeekRef = useRef(weekStartDate);
  activeWeekRef.current = weekStartDate;

  const flushReviewField = useCallback(async (pendingKey: string) => {
    const pending = pendingReviewRef.current.get(pendingKey);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingReviewRef.current.delete(pendingKey);

    setReviewSaveState("saving");
    try {
      const patch: WeeklyReviewPatch = { [pending.field]: pending.value };
      await upsertWeeklyReview(pending.weekStartDate, patch);
      if (activeWeekRef.current === pending.weekStartDate) {
        setReviewSaveState("saved");
      }
    } catch (err) {
      console.error("Failed to save weekly review:", err);
      if (activeWeekRef.current === pending.weekStartDate) {
        setReviewSaveState("idle");
      }
    }
  }, []);

  const flushAllReviewFields = useCallback(async () => {
    const keys = Array.from(pendingReviewRef.current.keys());
    await Promise.all(keys.map((k) => flushReviewField(k)));
  }, [flushReviewField]);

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

      setReviewDrafts((prev) => {
        const next = { ...prev };
        for (const field of [
          "achieved_notes",
          "missed_next_week_notes",
        ] as ReviewField[]) {
          if (!pendingReviewRef.current.has(`${start}:${field}`)) {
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
    setLoading(true);
    setReviewSaveState("idle");
    void loadWeek(weekStartDate, weekEndDate);

    return () => {
      void flushAllReviewFields();
    };
  }, [weekStartDate, weekEndDate, loadWeek, flushAllReviewFields]);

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
      setReviewDrafts((prev) => ({ ...prev, [field]: value }));
      setReviewSaveState("saving");

      const pendingKey = `${weekStartDate}:${field}`;
      const existing = pendingReviewRef.current.get(pendingKey);
      if (existing) clearTimeout(existing.timer);

      const timer = setTimeout(() => {
        void flushReviewField(pendingKey);
      }, 400);

      pendingReviewRef.current.set(pendingKey, {
        timer,
        weekStartDate,
        field,
        value,
      });
    },
    [flushReviewField, weekStartDate]
  );

  const handleReviewBlur = useCallback(
    (field: ReviewField) => {
      void flushReviewField(`${weekStartDate}:${field}`);
    },
    [flushReviewField, weekStartDate]
  );

  return {
    weekStartDate,
    weekDays,
    entriesByDate,
    statsByDate,
    weeklyGoals,
    reviewDrafts,
    reviewSaveState,
    loading,
    addDayEntry,
    addWeeklyGoal,
    toggleEntry,
    deleteEntry,
    handleReviewChange,
    handleReviewBlur,
  };
}
