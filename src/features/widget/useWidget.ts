import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriRuntime, useDbSubscription } from "../../db/events";
import { getCollections } from "../../db/repositories/collectionsRepo";
import { getDayLog, upsertWndNote } from "../../db/repositories/dayLogsRepo";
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
  incrementTrackerLog,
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
import {
  normalizeDockPosition,
  parseSavedCustomPos,
  type WidgetDockPosition,
} from "../../shared/widgetPlacement";
import {
  applyWidgetCompactPlacement,
  applyWidgetDockPosition,
  closeWidgetWindow,
  consumeAutostartWidgetLaunch,
  expandToMainFromWidget,
  hideMainIfVisible,
  WIDGET_CUSTOM_POS_KEY,
  WIDGET_DOCK_KEY,
  WIDGET_PIN_KEY,
  WIDGET_SUPPRESS_MOVE_EVENT,
} from "../../shared/widgetWindowActions";

export type WidgetWndSaveState = "idle" | "unsaved" | "saving" | "saved";

let autostartLaunchCheckPromise: Promise<boolean> | null = null;

function getAutostartLaunchFlag(): Promise<boolean> {
  if (!autostartLaunchCheckPromise) {
    autostartLaunchCheckPromise = consumeAutostartWidgetLaunch();
  }
  return autostartLaunchCheckPromise;
}

export function useWidget() {
  const [todayDate, setTodayDate] = useState<string>(() => getTodayDateKey());
  const [entries, setEntries] = useState<Entry[]>([]);
  const [dayLog, setDayLog] = useState<DayLog | null>(null);
  const [wndDraft, setWndDraft] = useState("");
  const [wndSaveState, setWndSaveState] = useState<WidgetWndSaveState>("idle");
  const [pinnedTrackers, setPinnedTrackers] = useState<Tracker[]>([]);
  const [trackerLogs, setTrackerLogs] = useState<TrackerLog[]>([]);
  const [stackEvents, setStackEvents] = useState<TrackerStackEvent[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(true);
  const [dockPosition, setDockPosition] = useState<WidgetDockPosition>("left");
  const [loading, setLoading] = useState(true);

  const activeDateRef = useRef(todayDate);
  activeDateRef.current = todayDate;
  const wndDirtyRef = useRef(false);
  const wndDraftRef = useRef(wndDraft);
  wndDraftRef.current = wndDraft;
  const suppressMoveSaveUntilRef = useRef(0);
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinLoadSeqRef = useRef(0);
  const isCompactRef = useRef(false);
  const [dockReady, setDockReady] = useState(false);

  const loadPinState = useCallback(async () => {
    const seq = ++pinLoadSeqRef.current;
    try {
      const [savedPin, savedDock] = await Promise.all([
        getSetting(WIDGET_PIN_KEY),
        getSetting(WIDGET_DOCK_KEY),
      ]);
      if (seq !== pinLoadSeqRef.current) return;
      const pinned = savedPin === null ? true : savedPin === "true";
      setAlwaysOnTop(pinned);
      setDockPosition(normalizeDockPosition(savedDock));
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
      if (!wndDirtyRef.current) {
        setWndDraft(loadedDayLog?.wnd_note ?? "");
        setWndSaveState("idle");
      }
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
    wndDirtyRef.current = false;
    setWndSaveState("idle");
    void loadPinState();
    void loadWidgetData(todayDate);
  }, [todayDate, loadPinState, loadWidgetData]);

  useEffect(() => {
    let active = true;
    async function initDockPlacement() {
      let launchedAtStartup = false;
      const win = getCurrentWindow();
      try {
        launchedAtStartup = await getAutostartLaunchFlag();
        const [dockRaw, customRaw] = await Promise.all([
          getSetting(WIDGET_DOCK_KEY),
          getSetting(WIDGET_CUSTOM_POS_KEY),
        ]);
        if (!active) return;
        const dock = normalizeDockPosition(dockRaw);
        const customPos = parseSavedCustomPos(customRaw);
        setDockPosition(dock);
        if (moveTimerRef.current) {
          clearTimeout(moveTimerRef.current);
          moveTimerRef.current = null;
        }
        suppressMoveSaveUntilRef.current = Date.now() + 1000;
        // Never undo a compact strip that was applied before init finished.
        if (!isCompactRef.current) {
          await applyWidgetDockPosition(win, dock, customPos);
        }
        if (launchedAtStartup) {
          await win.setAlwaysOnTop(true);
          setAlwaysOnTop(true);
          await setSetting(WIDGET_PIN_KEY, "true");
        }
      } catch (err) {
        console.error("Failed to initialize widget placement:", err);
      } finally {
        if (active) setDockReady(true);
        if (launchedAtStartup && active) {
          await win.unminimize().catch(() => {});
          await win.show().catch(() => {});
          await win.setFocus().catch(() => {});
          await hideMainIfVisible();
        }
      }
    }
    void initDockPlacement();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let unlistenMove: (() => void) | null = null;
    let unlistenSuppress: (() => void) | null = null;
    let disposed = false;

    async function listenMove() {
      try {
        const stopSuppress = await listen<{ dock?: string }>(
          WIDGET_SUPPRESS_MOVE_EVENT,
          (event) => {
            if (moveTimerRef.current) {
              clearTimeout(moveTimerRef.current);
              moveTimerRef.current = null;
            }
            suppressMoveSaveUntilRef.current = Date.now() + 1500;
            if (event.payload?.dock) {
              setDockPosition(normalizeDockPosition(event.payload.dock));
            }
          }
        );
        if (disposed) {
          stopSuppress();
          return;
        }
        unlistenSuppress = stopSuppress;

        const win = getCurrentWindow();
        const stopMove = await win.onMoved(({ payload }) => {
          if (Date.now() < suppressMoveSaveUntilRef.current) return;
          // Dragging the slim focus strip must never overwrite the saved normal position.
          if (isCompactRef.current) return;
          if (moveTimerRef.current) clearTimeout(moveTimerRef.current);
          moveTimerRef.current = setTimeout(async () => {
            moveTimerRef.current = null;
            if (Date.now() < suppressMoveSaveUntilRef.current) return;
            if (isCompactRef.current) return;
            try {
              const [minimized, visible, outerSize] = await Promise.all([
                win.isMinimized(),
                win.isVisible(),
                win.outerSize(),
              ]);
              if (minimized || !visible) return;

              ++pinLoadSeqRef.current;
              setDockPosition("custom");
              await setSetting(
                WIDGET_CUSTOM_POS_KEY,
                JSON.stringify({
                  x: Math.round(payload.x),
                  y: Math.round(payload.y),
                  width: Math.round(outerSize.width),
                  height: Math.round(outerSize.height),
                })
              );
              await setSetting(WIDGET_DOCK_KEY, "custom");
            } catch (err) {
              console.error("Failed to persist dragged widget position:", err);
            }
          }, 400);
        });
        if (disposed) {
          stopMove();
        } else {
          unlistenMove = stopMove;
        }
      } catch (err) {
        console.error("Failed to attach widget move listener:", err);
      }
    }

    void listenMove();
    return () => {
      disposed = true;
      if (moveTimerRef.current) {
        clearTimeout(moveTimerRef.current);
        moveTimerRef.current = null;
      }
      unlistenSuppress?.();
      unlistenMove?.();
    };
  }, []);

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

  // Midnight rollover: keep the widget on today's date if it stays open overnight.
  useEffect(() => {
    const now = new Date();
    const next = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1
    );
    const timer = setTimeout(() => {
      setTodayDate(getTodayDateKey());
    }, next.getTime() - now.getTime());
    return () => clearTimeout(timer);
  }, [todayDate]);

  useDbSubscription(["entries", "day_logs", "habits", "collections"], () => {
    void loadWidgetData(activeDateRef.current);
  });

  // Dock drags / pin toggles must not reload every habit and entry.
  useDbSubscription(["settings"], () => {
    void loadPinState();
  });

  /** Today's date right now; syncs state if midnight passed since the last render. */
  const resolveLiveDate = useCallback(() => {
    const liveDate = getTodayDateKey();
    if (liveDate !== activeDateRef.current) {
      activeDateRef.current = liveDate;
      setTodayDate(liveDate);
    }
    return liveDate;
  }, []);

  // Tauri's db-changed event also reaches this window; reload manually only elsewhere.
  const reloadIfNeeded = useCallback(
    async (date: string) => {
      if (!isTauriRuntime()) await loadWidgetData(date);
    },
    [loadWidgetData]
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

      const liveDate = resolveLiveDate();
      await createEntry({
        scope: "daily",
        logDate: liveDate,
        entryType: parsed.entryType,
        content: parsed.content.trim(),
        startTime: parsed.startTime,
        endTime: parsed.endTime,
        collectionId,
      });
      await reloadIfNeeded(liveDate);
      return true;
    },
    [collections, resolveLiveDate, reloadIfNeeded]
  );

  const toggleEntryStatus = useCallback(
    async (entry: Entry) => {
      if (entry.entry_type === "note" || entry.status === "migrated") return;
      const liveDate = resolveLiveDate();
      const next = entry.status === "done" ? "open" : "done";
      await updateEntryStatus(entry.id, next);
      await reloadIfNeeded(liveDate);
    },
    [resolveLiveDate, reloadIfNeeded]
  );

  const logHabitValue = useCallback(
    async (trackerId: string, value: number | null) => {
      const liveDate = resolveLiveDate();
      await upsertTrackerLog(trackerId, liveDate, { value });
      await reloadIfNeeded(liveDate);
    },
    [resolveLiveDate, reloadIfNeeded]
  );

  const incrementHabitValue = useCallback(
    async (trackerId: string, delta: number, minValue: number | null = 0) => {
      const liveDate = resolveLiveDate();
      await incrementTrackerLog(trackerId, liveDate, delta, minValue);
      await reloadIfNeeded(liveDate);
    },
    [resolveLiveDate, reloadIfNeeded]
  );

  const logStackChip = useCallback(
    async (trackerId: string, itemKey: string) => {
      const mins = getCurrentMinutesFromMidnight();
      const liveDate = resolveLiveDate();
      await addStackEvent(trackerId, liveDate, itemKey, mins);
      await reloadIfNeeded(liveDate);
      return mins;
    },
    [resolveLiveDate, reloadIfNeeded]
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

  const snapToDock = useCallback(async (dock: WidgetDockPosition) => {
    ++pinLoadSeqRef.current;
    if (moveTimerRef.current) {
      clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
    setDockPosition(dock);
    try {
      suppressMoveSaveUntilRef.current = Date.now() + 1000;
      const win = getCurrentWindow();
      await applyWidgetDockPosition(win, dock, null);
      await win.setAlwaysOnTop(true);
      setAlwaysOnTop(true);
      await Promise.all([
        setSetting(WIDGET_DOCK_KEY, dock),
        setSetting(WIDGET_PIN_KEY, "true"),
      ]);
      await hideMainIfVisible();
    } catch (err) {
      console.error("Failed to snap widget dock position:", err);
    }
  }, []);

  const applyCompactMode = useCallback(async (compact: boolean) => {
    isCompactRef.current = compact;
    if (moveTimerRef.current) {
      clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
    suppressMoveSaveUntilRef.current = Date.now() + 1200;
    try {
      const [dockRaw, customRaw] = await Promise.all([
        getSetting(WIDGET_DOCK_KEY),
        getSetting(WIDGET_CUSTOM_POS_KEY),
      ]);
      const dock = normalizeDockPosition(dockRaw);
      const customPos = dock === "custom" ? parseSavedCustomPos(customRaw) : null;
      const win = getCurrentWindow();
      if (compact) {
        await applyWidgetCompactPlacement(win, dock, customPos);
      } else {
        await applyWidgetDockPosition(win, dock, customPos);
      }
      // Extend suppression past the async resize/move events.
      suppressMoveSaveUntilRef.current = Date.now() + 1200;
    } catch (err) {
      console.error("Failed to apply widget compact mode:", err);
    }
  }, []);

  const handleWndChange = useCallback((nextNote: string) => {
    setWndDraft(nextNote);
    wndDirtyRef.current = true;
    setWndSaveState("unsaved");
  }, []);

  const saveWndNote = useCallback(async () => {
    const targetDate = resolveLiveDate();
    const valueToSave = wndDraftRef.current;
    setWndSaveState("saving");
    try {
      const saved = await upsertWndNote(targetDate, valueToSave);
      if (activeDateRef.current === targetDate) {
        if (wndDraftRef.current === valueToSave) {
          wndDirtyRef.current = false;
          setWndSaveState("saved");
        }
        setDayLog(saved);
      }
    } catch (err) {
      console.error("Failed to save WNDT from widget:", err);
      if (activeDateRef.current === targetDate) {
        setWndSaveState("unsaved");
      }
    }
  }, [resolveLiveDate]);

  const expandToMain = useCallback(async () => {
    await expandToMainFromWidget();
  }, []);

  const hideWidget = useCallback(async () => {
    await closeWidgetWindow();
  }, []);

  return {
    todayDate,
    entries,
    dayScore,
    wndDraft,
    wndSaveState,
    pinnedTrackers,
    logsByTrackerId,
    stackEventsByTrackerId,
    alwaysOnTop,
    dockPosition,
    loading,
    dockReady,
    applyCompactMode,
    quickAddEntry,
    toggleEntryStatus,
    logHabitValue,
    incrementHabitValue,
    logStackChip,
    handleWndChange,
    saveWndNote,
    snapToDock,
    togglePin,
    expandToMain,
    hideWidget,
  };
}
