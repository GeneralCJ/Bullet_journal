import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  addStackEvent,
  archiveTracker,
  createTracker,
  getRollingAverage,
  getStackEventsForDate,
  getTrackerLogsForDate,
  getTrackerLogsForRange,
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
import { addDaysToDateKey } from "../../shared/dateUtils";
import { isGoalMetForValue } from "../../shared/analyticsUtils";
import {
  getCurrentMinutesFromMidnight,
  parseHHMMToMinutes,
  parseTrackerConfig,
} from "../../shared/trackerUtils";

function computeTrackerStreak(
  tracker: Tracker,
  logs: TrackerLog[],
  anchorDate: string
): number {
  const cfg = parseTrackerConfig(tracker.config_json);
  const checkedDates = new Set(
    logs
      .filter((l) => isGoalMetForValue(tracker, cfg, l.value))
      .map((l) => l.log_date)
  );
  let cursor = checkedDates.has(anchorDate)
    ? anchorDate
    : addDaysToDateKey(anchorDate, -1);
  let streak = 0;
  for (let i = 0; i < 90; i++) {
    if (!checkedDates.has(cursor)) break;
    streak++;
    cursor = addDaysToDateKey(cursor, -1);
  }
  return streak;
}

export function useHabits(logDate: string) {
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [logs, setLogs] = useState<TrackerLog[]>([]);
  const [stackEvents, setStackEvents] = useState<TrackerStackEvent[]>([]);
  const [rollingAverages, setRollingAverages] = useState<
    Record<string, number | null>
  >({});
  const [streaks, setStreaks] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeDateRef = useRef(logDate);
  activeDateRef.current = logDate;

  const loadHabits = useCallback(async (targetDate: string) => {
    try {
      setError(null);
      const [loadedTrackers, loadedLogs, loadedEvents] = await Promise.all([
        listTrackers(true),
        getTrackerLogsForDate(targetDate),
        getStackEventsForDate(targetDate),
      ]);

      if (activeDateRef.current !== targetDate) return;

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

      const streakStart = addDaysToDateKey(targetDate, -60);
      const streakEntries = await Promise.all(
        active
          .filter((t) => {
            const cfg = parseTrackerConfig(t.config_json);
            return t.metric_type === "boolean" || cfg.habitPolarity === "avoid";
          })
          .map(async (t) => {
            const rangeLogs = await getTrackerLogsForRange(
              t.id,
              streakStart,
              targetDate
            );
            return [t.id, computeTrackerStreak(t, rangeLogs, targetDate)] as const;
          })
      );

      if (activeDateRef.current !== targetDate) return;

      setRollingAverages(Object.fromEntries(avgEntries));
      setStreaks(Object.fromEntries(streakEntries));
    } catch (err) {
      console.error("Failed to load habits:", err);
      if (activeDateRef.current === targetDate) {
        setError("Could not load habits from SQLite.");
      }
    } finally {
      if (activeDateRef.current === targetDate) {
        setLoading(false);
      }
    }
  }, []);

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
      await loadHabits(activeDateRef.current);
    },
    [loadHabits]
  );

  const setTrackerArchived = useCallback(
    async (id: string, archived: boolean) => {
      await archiveTracker(id, archived);
      await loadHabits(activeDateRef.current);
    },
    [loadHabits]
  );

  const deleteTracker = useCallback(
    async (id: string) => {
      await softDeleteTracker(id);
      await loadHabits(activeDateRef.current);
    },
    [loadHabits]
  );

  const logValue = useCallback(
    async (trackerId: string, value: number | null) => {
      await upsertTrackerLog(trackerId, activeDateRef.current, { value });
      await loadHabits(activeDateRef.current);
    },
    [loadHabits]
  );

  const logNote = useCallback(
    async (trackerId: string, note: string) => {
      await upsertTrackerLog(trackerId, activeDateRef.current, { note });
      await loadHabits(activeDateRef.current);
    },
    [loadHabits]
  );

  const logStackChip = useCallback(
    async (trackerId: string, itemKey: string) => {
      const mins = getCurrentMinutesFromMidnight();
      await addStackEvent(trackerId, activeDateRef.current, itemKey, mins);
      await loadHabits(activeDateRef.current);
    },
    [loadHabits]
  );

  const editStackEventTime = useCallback(
    async (eventId: string, hhmm: string) => {
      const mins = parseHHMMToMinutes(hhmm);
      if (mins === null) return false;
      await updateStackEventTime(eventId, mins);
      await loadHabits(activeDateRef.current);
      return true;
    },
    [loadHabits]
  );

  const removeStackEvent = useCallback(
    async (eventId: string) => {
      await softDeleteStackEvent(eventId);
      await loadHabits(activeDateRef.current);
    },
    [loadHabits]
  );

  return {
    trackers,
    activeTrackers,
    archivedTrackers,
    logsByTrackerId,
    stackEventsByTrackerId,
    rollingAverages,
    streaks,
    loading,
    error,
    saveTracker,
    setTrackerArchived,
    deleteTracker,
    logValue,
    logNote,
    logStackChip,
    editStackEventTime,
    removeStackEvent,
  };
}
