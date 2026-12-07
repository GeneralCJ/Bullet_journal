import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  createEntry,
  getEntriesByScopePrefix,
  softDeleteEntry,
  updateEntryStatus,
} from "../../db/repositories/entriesRepo";
import {
  getYearlyMeta,
  upsertMonthlyMeta,
} from "../../db/repositories/monthlyMetaRepo";
import type { Entry, MonthlyMeta } from "../../db/types";
import { parseRapidInput } from "../../shared/timeParser";

export function useFutureLog(year: number) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [metaList, setMetaList] = useState<MonthlyMeta[]>([]);
  const [themeDrafts, setThemeDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const pendingTimersRef = useRef<
    Map<string, { timer: ReturnType<typeof setTimeout>; value: string }>
  >(new Map());
  const activeYearRef = useRef(year);
  activeYearRef.current = year;

  const flushMonthTheme = useCallback(async (monthKey: string) => {
    const pending = pendingTimersRef.current.get(monthKey);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingTimersRef.current.delete(monthKey);
    try {
      await upsertMonthlyMeta(monthKey, { future_theme: pending.value });
    } catch (err) {
      console.error(`Failed to save future_theme for ${monthKey}:`, err);
    }
  }, []);

  const flushAllPendingThemes = useCallback(async () => {
    const keys = Array.from(pendingTimersRef.current.keys());
    await Promise.all(keys.map((k) => flushMonthTheme(k)));
  }, [flushMonthTheme]);

  const loadYear = useCallback(async (targetYear: number) => {
    try {
      const [loadedEntries, loadedMeta] = await Promise.all([
        getEntriesByScopePrefix("future", `${targetYear}-`),
        getYearlyMeta(targetYear),
      ]);
      if (activeYearRef.current !== targetYear) return;

      setEntries(loadedEntries);
      setMetaList(loadedMeta);

      setThemeDrafts((prev) => {
        const next: Record<string, string> = {};
        for (const m of loadedMeta) {
          if (pendingTimersRef.current.has(m.month_key)) {
            next[m.month_key] = prev[m.month_key] ?? m.future_theme;
          } else {
            next[m.month_key] = m.future_theme;
          }
        }
        return next;
      });
    } catch (err) {
      console.error("Failed to load Future Log:", err);
    } finally {
      if (activeYearRef.current === targetYear) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadYear(year);
    return () => {
      void flushAllPendingThemes();
    };
  }, [year, loadYear, flushAllPendingThemes]);

  useDbSubscription(["entries", "monthly_meta"], () => {
    void loadYear(activeYearRef.current);
  });

  const entriesByMonth = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const entry of entries) {
      const list = map.get(entry.log_date);
      if (list) list.push(entry);
      else map.set(entry.log_date, [entry]);
    }
    return map;
  }, [entries]);

  const metaByMonth = useMemo(() => {
    const map = new Map<string, MonthlyMeta>();
    for (const meta of metaList) {
      map.set(meta.month_key, meta);
    }
    return map;
  }, [metaList]);

  const addMilestone = useCallback(
    async (monthKey: string, rawInput: string) => {
      const parsed = parseRapidInput(rawInput);
      if (!parsed.content.trim()) return false;
      await createEntry({
        scope: "future",
        logDate: monthKey,
        entryType: parsed.entryType === "note" ? "note" : "event",
        content: parsed.content.trim(),
        startTime: parsed.startTime,
        endTime: parsed.endTime,
      });
      await loadYear(activeYearRef.current);
      return true;
    },
    [loadYear]
  );

  const toggleMilestone = useCallback(
    async (entry: Entry) => {
      const nextStatus = entry.status === "done" ? "open" : "done";
      await updateEntryStatus(entry.id, nextStatus);
      await loadYear(activeYearRef.current);
    },
    [loadYear]
  );

  const removeMilestone = useCallback(
    async (id: string) => {
      await softDeleteEntry(id);
      await loadYear(activeYearRef.current);
    },
    [loadYear]
  );

  const handleThemeChange = useCallback(
    (monthKey: string, nextValue: string) => {
      setThemeDrafts((prev) => ({ ...prev, [monthKey]: nextValue }));
      const existing = pendingTimersRef.current.get(monthKey);
      if (existing) clearTimeout(existing.timer);

      const timer = setTimeout(() => {
        void flushMonthTheme(monthKey);
      }, 400);
      pendingTimersRef.current.set(monthKey, { timer, value: nextValue });
    },
    [flushMonthTheme]
  );

  return {
    entriesByMonth,
    metaByMonth,
    themeDrafts,
    loading,
    addMilestone,
    toggleMilestone,
    removeMilestone,
    handleThemeChange,
    flushMonthTheme,
  };
}
