import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useDbSubscription } from "../../db/events";
import { getCollections } from "../../db/repositories/collectionsRepo";
import { getDayLog } from "../../db/repositories/dayLogsRepo";
import {
  createEntry,
  getEntriesByScopeAndDate,
  updateEntryStatus,
} from "../../db/repositories/entriesRepo";
import { getSetting, setSetting } from "../../db/repositories/settingsRepo";
import {
  addStackEvent,
  getStackEventsForDate,
  getTrackerLogsForDate,
  listTrackers,
  upsertTrackerLog,
} from "../../db/repositories/trackersRepo";
import type {
  Collection,
  DayLog,
  DayScoreResult,
  Entry,
  Tracker,
  TrackerLog,
  TrackerStackEvent,
} from "../../db/types";
import { getTodayDateKey } from "../../shared/dateUtils";
import { calculateDayScore } from "../../shared/dayScore";
import { extractCollectionTag, parseRapidInput } from "../../shared/timeParser";
import { getCurrentMinutesFromMidnight } from "../../shared/trackerUtils";

const WIDGET_PIN_KEY = "widget_always_on_top";

export function useWidget() {
  const [todayDate, setTodayDate] = useState<string>(() => getTodayDateKey());
  const [entries, setEntries] = useState<Entry[]>([]);
  const [dayLog, setDayLog] = useState<DayLog | null>(null);
  const [pinnedTrackers, setPinnedTrackers] = useState<Tracker[]>([]);
  const [trackerLogs, setTrackerLogs] = useState<TrackerLog[]>([]);
  const [stackEvents, setStackEvents] = useState<TrackerStackEvent[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);

  const activeDateRef = useRef(todayDate);
  activeDateRef.current = todayDate;

  const loadPinState = useCallback(async () => {
    try {
      const saved = await getSetting(WIDGET_PIN_KEY);
      const pinned = saved === null ? true : saved === "true";
      setAlwaysOnTop(pinned);
      await getCurrentWindow().setAlwaysOnTop(pinned);
    } catch (err) {
      console.error("Failed to sync widget always-on-top state:", err);
    }
  }, []);

  const loadWidgetData = useCallback(async (targetDate: string) => {
    try {
      const [
        loadedEntries,
        loadedDayLog,
        loadedTrackers,
        loadedTrackerLogs,
        loadedStackEvents,
        loadedCollections,
      ] = await Promise.all([
        getEntriesByScopeAndDate("daily", targetDate),
        getDayLog(targetDate),
        listTrackers(false),
        getTrackerLogsForDate(targetDate),
        getStackEventsForDate(targetDate),
        getCollections(false),
      ]);

      if (activeDateRef.current !== targetDate) return;

      setEntries(loadedEntries);
      setDayLog(loadedDayLog);
      setPinnedTrackers(loadedTrackers.filter((t) => t.show_in_widget === 1));
      setTrackerLogs(loadedTrackerLogs);
      setStackEvents(loadedStackEvents);
      setCollections(loadedCollections);
    } catch (err) {
      console.error("Failed to load widget data:", err);
    } finally {
      if (activeDateRef.current === targetDate) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPinState();
    void loadWidgetData(todayDate);
  }, [todayDate, loadPinState, loadWidgetData]);

  useEffect(() => {
    function handleWindowFocus() {
      const current = getTodayDateKey();
      if (current !== activeDateRef.current) {
        setTodayDate(current);
      } else {
        void loadWidgetData(current);
      }
    }
    window.addEventListener("focus", handleWindowFocus);
    return () => window.removeEventListener("focus", handleWindowFocus);
  }, [loadWidgetData]);

  useDbSubscription(
    ["entries", "day_logs", "habits", "collections", "settings"],
    () => {
      void loadWidgetData(activeDateRef.current);
      void loadPinState();
    }
  );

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

  const logsByTrackerId = useMemo(() => {
    const map = new Map<string, TrackerLog>();
    for (const l of trackerLogs) map.set(l.tracker_id, l);
    return map;
  }, [trackerLogs]);

  const stackEventsByTrackerId = useMemo(() => {
    const map = new Map<string, TrackerStackEvent[]>();
    for (const ev of stackEvents) {
      const list = map.get(ev.tracker_id);
      if (list) list.push(ev);
      else map.set(ev.tracker_id, [ev]);
    }
    return map;
  }, [stackEvents]);

  const quickAddEntry = useCallback(
    async (rawInput: string) => {
      const { cleanedText, tagName } = extractCollectionTag(rawInput);
      const parsed = parseRapidInput(cleanedText);
      if (!parsed.content.trim()) return false;

      let collectionId: string | null = null;
      if (tagName) {
        const match = collections.find(
          (c) => c.name.toLowerCase() === tagName.toLowerCase()
        );
        if (match) collectionId = match.id;
      }

      await createEntry({
        scope: "daily",
        logDate: activeDateRef.current,
        entryType: parsed.entryType,
        content: parsed.content.trim(),
        startTime: parsed.startTime,
        endTime: parsed.endTime,
        collectionId,
      });
      await loadWidgetData(activeDateRef.current);
      return true;
    },
    [collections, loadWidgetData]
  );

  const toggleEntryStatus = useCallback(
    async (entry: Entry) => {
      if (entry.entry_type === "note" || entry.status === "migrated") return;
      const next = entry.status === "done" ? "open" : "done";
      await updateEntryStatus(entry.id, next);
      await loadWidgetData(activeDateRef.current);
    },
    [loadWidgetData]
  );

  const logHabitValue = useCallback(
    async (trackerId: string, value: number | null) => {
      await upsertTrackerLog(trackerId, activeDateRef.current, { value });
      await loadWidgetData(activeDateRef.current);
    },
    [loadWidgetData]
  );

  const logStackChip = useCallback(
    async (trackerId: string, itemKey: string) => {
      const mins = getCurrentMinutesFromMidnight();
      await addStackEvent(trackerId, activeDateRef.current, itemKey, mins);
      await loadWidgetData(activeDateRef.current);
      return mins;
    },
    [loadWidgetData]
  );

  const togglePin = useCallback(async () => {
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    try {
      await getCurrentWindow().setAlwaysOnTop(next);
      await setSetting(WIDGET_PIN_KEY, String(next));
    } catch (err) {
      console.error("Failed to toggle widget pin state:", err);
    }
  }, [alwaysOnTop]);

  const expandToMain = useCallback(async () => {
    try {
      const mainWindow = await WebviewWindow.getByLabel("main");
      if (mainWindow) {
        await mainWindow.show();
        await mainWindow.unminimize();
        await mainWindow.setFocus();
      }
    } catch (err) {
      console.error("Failed to open main window:", err);
    }
  }, []);

  const hideWidget = useCallback(async () => {
    try {
      await getCurrentWindow().hide();
    } catch (err) {
      console.error("Failed to hide widget window:", err);
    }
  }, []);

  return {
    todayDate,
    entries,
    dayScore,
    pinnedTrackers,
    logsByTrackerId,
    stackEventsByTrackerId,
    alwaysOnTop,
    loading,
    quickAddEntry,
    toggleEntryStatus,
    logHabitValue,
    logStackChip,
    togglePin,
    expandToMain,
    hideWidget,
  };
}
