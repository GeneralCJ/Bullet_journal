import { useEffect, useState } from "react";
import { HabitAnalyticsView } from "./features/analytics/HabitAnalyticsView";
import { RestoreConfirmModal } from "./features/backup/RestoreConfirmModal";
import { useBackup } from "./features/backup/useBackup";
import { CollectionsModal } from "./features/collections/CollectionsModal";
import { useCollections } from "./features/collections/useCollections";
import { ClockView } from "./features/clock/ClockView";
import { usePomodoro } from "./features/clock/usePomodoro";
import { DailyLogView } from "./features/daily-log/DailyLogView";
import { DayQualityView } from "./features/day-quality/DayQualityView";
import { FutureLogView } from "./features/future-log/FutureLogView";
import { MonthlyLogView } from "./features/monthly-log/MonthlyLogView";
import { getMonthKeyFromDate } from "./shared/calendarUtils";
import { getTodayDateKey } from "./shared/dateUtils";
import { formatCountdownMMSS } from "./shared/pomodoroUtils";
import { PaperHeader, type NotebookTab } from "./shared/PaperHeader";
import { EndpaperBackdrop } from "./shared/EndpaperMotif";
import { useColourPalette } from "./shared/useColourPalette";
import { useEndpaperSetting } from "./shared/useEndpaperSetting";
import { usePaperTheme } from "./shared/usePaperTheme";
import {
  getAutostartEnabled,
  respondToAutostartPrompt,
  shouldPromptForAutostart,
  toggleAutostart,
} from "./shared/autostartActions";
import { StartupPromptModal } from "./shared/StartupPromptModal";
import {
  getWidgetVisibility,
  togglePinnedWidgetFromMain,
} from "./shared/widgetWindowActions";

export function App() {
  const initialDate = getTodayDateKey();
  const [activeTab, setActiveTab] = useState<NotebookTab>("daily");
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() =>
    getMonthKeyFromDate(initialDate)
  );
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    Number(initialDate.slice(0, 4))
  );
  const [dailyMode, setDailyMode] = useState<"today" | "weekly">("weekly");
  const [visitedTabs, setVisitedTabs] = useState<Set<NotebookTab>>(
    () => new Set(["daily"])
  );
  const [analyticsTrackerId, setAnalyticsTrackerId] = useState<string | null>(
    null
  );
  const [collectionsModalOpen, setCollectionsModalOpen] = useState(false);

  const activateTab = (tab: NotebookTab) => {
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
    setActiveTab(tab);
  };

  const { theme, toggleTheme } = usePaperTheme();
  const { showMotif, toggleMotif } = useEndpaperSetting();
  const { paletteId, selectPalette } = useColourPalette();
  const [widgetPinned, setWidgetPinned] = useState(false);
  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [autostartError, setAutostartError] = useState<string | null>(null);
  const [startupPromptOpen, setStartupPromptOpen] = useState(false);
  const backup = useBackup();
  const pomodoro = usePomodoro();

  useEffect(() => {
    const syncVisibility = () => {
      void getWidgetVisibility().then(setWidgetPinned);
    };
    syncVisibility();
    window.addEventListener("focus", syncVisibility);
    return () => window.removeEventListener("focus", syncVisibility);
  }, []);

  useEffect(() => {
    let active = true;
    async function initAutostart() {
      const [enabled, promptNeeded] = await Promise.all([
        getAutostartEnabled(),
        shouldPromptForAutostart(),
      ]);
      if (!active) return;
      setAutostartEnabled(enabled);
      if (promptNeeded) {
        setStartupPromptOpen(true);
      }
    }
    void initAutostart();
    return () => {
      active = false;
    };
  }, []);

  async function handleStartupPromptResponse(accept: boolean) {
    setAutostartBusy(true);
    setAutostartError(null);
    const result = await respondToAutostartPrompt(accept);
    setAutostartEnabled(result.enabled);
    setAutostartError(result.error);
    setAutostartBusy(false);
    if (!result.error || !accept) {
      setStartupPromptOpen(false);
    }
  }

  async function handleToggleAutostart() {
    setAutostartBusy(true);
    setAutostartError(null);
    const result = await toggleAutostart(!autostartEnabled);
    setAutostartEnabled(result.enabled);
    setAutostartError(result.error);
    setAutostartBusy(false);
  }
  const {
    collections,
    activeCollections,
    collectionsById,
    addCollection,
    renameOrRecolorCollection,
    deleteCollection,
  } = useCollections();

  function openMonthInMonthlyLog(monthKey: string) {
    setSelectedMonthKey(monthKey);
    setSelectedYear(Number(monthKey.slice(0, 4)));
    activateTab("monthly");
  }

  function openDateInDailyLog(dateKey: string) {
    setSelectedDate(dateKey);
    setSelectedMonthKey(getMonthKeyFromDate(dateKey));
    setSelectedYear(Number(dateKey.slice(0, 4)));
    setDailyMode("today");
    activateTab("daily");
  }

  function openTrackerGraph(trackerId?: string) {
    if (trackerId) setAnalyticsTrackerId(trackerId);
    activateTab("analytics");
  }

  return (
    <div
      className="relative min-h-screen transition-colors duration-150"
      style={{
        backgroundColor: "var(--paper-bg)",
        color: "var(--ink-primary)",
      }}
    >
      {showMotif && <EndpaperBackdrop />}

      <PaperHeader
        activeTab={activeTab}
        onSelectTab={activateTab}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        selectedMonthKey={selectedMonthKey}
        onSelectMonthKey={(mk) => {
          setSelectedMonthKey(mk);
          setSelectedYear(Number(mk.slice(0, 4)));
        }}
        selectedDate={selectedDate}
        onSelectDate={(dk) => {
          setSelectedDate(dk);
          setSelectedMonthKey(getMonthKeyFromDate(dk));
          setSelectedYear(Number(dk.slice(0, 4)));
        }}
        dailyMode={dailyMode}
        theme={theme}
        onToggleTheme={() => {
          void toggleTheme();
        }}
        showMotif={showMotif}
        onToggleMotif={() => {
          void toggleMotif();
        }}
        paletteId={paletteId}
        onSelectPalette={(id) => {
          void selectPalette(id);
        }}
        widgetPinned={widgetPinned}
        onTogglePinnedWidget={() => {
          void togglePinnedWidgetFromMain().then(setWidgetPinned);
        }}
        autostartEnabled={autostartEnabled}
        autostartBusy={autostartBusy}
        autostartError={autostartError}
        onToggleAutostart={() => {
          void handleToggleAutostart();
        }}
        onOpenCollections={() => setCollectionsModalOpen(true)}
        collectionCount={activeCollections.length}
        pomodoroActive={pomodoro.runtime.status !== "idle"}
        pomodoroCountdown={formatCountdownMMSS(pomodoro.remainingSeconds)}
        backup={{
          staleness: backup.staleness,
          syncStatus: backup.syncStatus,
          exporting: backup.exporting,
          restoring: backup.restoring,
          savedToast: backup.savedToast,
          errorMessage: backup.errorMessage,
          onExportLocal: () => {
            void backup.exportLocalBackup();
          },
          onStartRestore: backup.startLocalRestore,
        }}
      />

      <div className="relative z-10">
        {visitedTabs.has("future") && (
          <div className={activeTab === "future" ? "" : "hidden"}>
            <FutureLogView
              year={selectedYear}
              isActive={activeTab === "future"}
              onOpenMonth={openMonthInMonthlyLog}
              onOpenDate={openDateInDailyLog}
            />
          </div>
        )}

        {visitedTabs.has("monthly") && (
          <div className={activeTab === "monthly" ? "" : "hidden"}>
            <MonthlyLogView
              monthKey={selectedMonthKey}
              collections={collections}
              collectionsById={collectionsById}
              onOpenDate={openDateInDailyLog}
            />
          </div>
        )}

        {visitedTabs.has("daily") && (
          <div className={activeTab === "daily" ? "" : "hidden"}>
            <DailyLogView
              selectedDate={selectedDate}
              dailyMode={dailyMode}
              onChangeDailyMode={setDailyMode}
              onSelectDate={(dk) => {
                setSelectedDate(dk);
                setSelectedMonthKey(getMonthKeyFromDate(dk));
                setSelectedYear(Number(dk.slice(0, 4)));
              }}
              onOpenGraph={openTrackerGraph}
              collections={collections}
              collectionsById={collectionsById}
              showMotif={showMotif}
            />
          </div>
        )}

        {visitedTabs.has("analytics") && (
          <div className={activeTab === "analytics" ? "" : "hidden"}>
            <HabitAnalyticsView
              initialTrackerId={analyticsTrackerId}
              anchorDate={selectedDate}
              onAnchorDateChange={(dk) => {
                setSelectedDate(dk);
                setSelectedMonthKey(getMonthKeyFromDate(dk));
                setSelectedYear(Number(dk.slice(0, 4)));
              }}
              showMotif={showMotif}
            />
          </div>
        )}

        {visitedTabs.has("day-quality") && (
          <div className={activeTab === "day-quality" ? "" : "hidden"}>
            <DayQualityView
              anchorMonthKey={selectedMonthKey}
              onAnchorMonthChange={(mk) => {
                setSelectedMonthKey(mk);
                setSelectedYear(Number(mk.slice(0, 4)));
              }}
              onSelectDate={openDateInDailyLog}
            />
          </div>
        )}

        {visitedTabs.has("clock") && (
          <div className={activeTab === "clock" ? "" : "hidden"}>
            <ClockView pomodoro={pomodoro} />
          </div>
        )}
      </div>

      <CollectionsModal
        open={collectionsModalOpen}
        collections={collections}
        onClose={() => setCollectionsModalOpen(false)}
        onAdd={addCollection}
        onUpdate={renameOrRecolorCollection}
        onDelete={deleteCollection}
      />

      <RestoreConfirmModal
        filePath={backup.pendingRestorePath}
        restoring={backup.restoring}
        error={backup.restoreError}
        onCancel={backup.cancelRestore}
        onConfirm={() => {
          void backup.confirmRestore();
        }}
      />

      <StartupPromptModal
        open={startupPromptOpen}
        busy={autostartBusy}
        error={autostartError}
        onAccept={() => {
          void handleStartupPromptResponse(true);
        }}
        onDecline={() => {
          void handleStartupPromptResponse(false);
        }}
      />
    </div>
  );
}

export default App;
