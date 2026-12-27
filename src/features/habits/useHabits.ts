import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauriRuntime, useDbSubscription } from "../../db/events";
import {
  getTrackerCurrentStreak,
  getTrackerSparklines,
  type SparklinePoint,
} from "../../db/repositories/analyticsRepo";
import {
  addStackEvent,
  archiveTracker,
  createTracker,
  getRollingAverage,
  getStackEventsForDate,
  getTrackerLogsForDate,
  incrementTrackerLog,
  listTrackers,
  softDeleteStackEvent,
  softDeleteTracker,
  updateStackEventTime,
  updateTracker,
  upsertTrackerLog,
  type CreateTrackerInput,
} from "../../db/repositories/trackersRepo";
import type {
  Tracker,
  TrackerLog,
  TrackerStackEvent,
} from "../../db/types";
import {
  getCurrentMinutesFromMidnight,
  parseHHMMToMinutes,
  parseTrackerConfig,
} from "../../shared/trackerUtils";

export function useHabits(logDate: string) {
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [logs, setLogs] = useState<TrackerLog[]>([]);
  const [stackEvents, setStackEvents] = useState<TrackerStackEvent[]>([]);
  const [rollingAverages, setRollingAverages] = useState<
    Record<string, number | null>
  >({});
  const [streaks, setStreaks] = useState<Record<string, number>>({});
  const [sparklines, setSparklines] = useState<
    Record<string, SparklinePoint[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeDateRef = useRef(logDate);
  activeDateRef.current = logDate;
  const requestSeqRef = useRef(0);

  const loadHabits = useCallback(async (targetDate: string) => {
    const seq = ++requestSeqRef.current;
    try {
      setError(null);
      const [loadedTrackers, loadedLogs, loadedEvents] = await Promise.all([
        listTrackers(true),
        getTrackerLogsForDate(targetDate),
        getStackEventsForDate(targetDate),
      ]);

      if (seq !== requestSeqRef.current) return;

      setTrackers(loadedTrackers);
      setLogs(loadedLogs);
      setStackEvents(loadedEvents);

      const active = loadedTrackers.filter((t) => t.archived === 0);
      const avgEntries = await Promise.all(
        active
          .filter((t) => t.metric_type === "number" || t.metric_type === "duration")
          .map(async (t) => [
            t.id,
            await getRollingAverage(t.id, targetDate, 7),
          ] as const)
      );

      // One batched read for every card's sparkline (no per-tracker queries).
      const sparkRes = await getTrackerSparklines(active, targetDate);

      const streakEntries = await Promise.all(
        active
          .filter((t) => {
            const cfg = parseTrackerConfig(t.config_json);
            return t.metric_type === "boolean" || cfg.habitPolarity === "avoid";
          })
          .map(
            async (t) =>
              [t.id, await getTrackerCurrentStreak(t, targetDate)] as const
          )
      );

      if (seq !== requestSeqRef.current) return;

      setRollingAverages(Object.fromEntries(avgEntries));
      setStreaks(Object.fromEntries(streakEntries));
      setSparklines(sparkRes);
    } catch (err) {
      console.error("Failed to load habits:", err);
      if (seq === requestSeqRef.current) {
        setError("Could not load habits from SQLite.");
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Tauri's db-changed event also reaches this window, so only reload manually in the browser.
  const reloadIfNeeded = useCallback(async () => {
    if (!isTauriRuntime()) await loadHabits(activeDateRef.current);
  }, [loadHabits]);

  useEffect(() => {
    setLoading(true);
    void loadHabits(logDate);
  }, [logDate, loadHabits]);

  useDbSubscription(["habits"], () => {
    void loadHabits(activeDateRef.current);
  });

  const activeTrackers = useMemo(
    () => trackers.filter((t) => t.archived === 0),
    [trackers]
  );

  const archivedTrackers = useMemo(
    () => trackers.filter((t) => t.archived === 1),
    [trackers]
  );

  const logsByTrackerId = useMemo(() => {
    const map = new Map<string, TrackerLog>();
    for (const l of logs) {
      map.set(l.tracker_id, l);
    }
    return map;
  }, [logs]);

  const stackEventsByTrackerId = useMemo(() => {
    const map = new Map<string, TrackerStackEvent[]>();
    for (const ev of stackEvents) {
      const list = map.get(ev.tracker_id);
      if (list) list.push(ev);
      else map.set(ev.tracker_id, [ev]);
    }
    return map;
  }, [stackEvents]);

  const saveTracker = useCallback(
    async (editingId: string | null, input: CreateTrackerInput) => {
      if (editingId) {
        await updateTracker(editingId, input);
      } else {
        await createTracker(input);
      }
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const setTrackerArchived = useCallback(
    async (id: string, archived: boolean) => {
      await archiveTracker(id, archived);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const deleteTracker = useCallback(
    async (id: string) => {
      await softDeleteTracker(id);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const logValue = useCallback(
    async (trackerId: string, value: number | null) => {
      await upsertTrackerLog(trackerId, activeDateRef.current, { value });
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const incrementValue = useCallback(
    async (trackerId: string, delta: number, minValue: number | null = 0) => {
      await incrementTrackerLog(
        trackerId,
        activeDateRef.current,
        delta,
        minValue
      );
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const logNote = useCallback(
    async (trackerId: string, note: string) => {
      await upsertTrackerLog(trackerId, activeDateRef.current, { note });
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const logStackChip = useCallback(
    async (trackerId: string, itemKey: string) => {
      const mins = getCurrentMinutesFromMidnight();
      await addStackEvent(trackerId, activeDateRef.current, itemKey, mins);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const editStackEventTime = useCallback(
    async (eventId: string, hhmm: string) => {
      const mins = parseHHMMToMinutes(hhmm);
      if (mins === null) return false;
      await updateStackEventTime(eventId, mins);
      await reloadIfNeeded();
      return true;
    },
    [reloadIfNeeded]
  );

  const removeStackEvent = useCallback(
    async (eventId: string) => {
      await softDeleteStackEvent(eventId);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  return {
    trackers,
    activeTrackers,
    archivedTrackers,
    logsByTrackerId,
    stackEventsByTrackerId,
    rollingAverages,
    streaks,
    sparklines,
    loading,
    error,
    saveTracker,
    setTrackerArchived,
    deleteTracker,
    logValue,
    incrementValue,
    logNote,
    logStackChip,
    editStackEventTime,
    removeStackEvent,
  };
}
