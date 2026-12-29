import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Feather,
  HardDrive,
  Moon,
  Palette,
  Pin,
  Power,
  Sun,
  Tag,
} from "lucide-react";
import type { PaperTheme } from "../db/types";
import { BackupPopover } from "../features/backup/BackupPopover";
import type { SavedToastState } from "../features/backup/useBackup";
import type { BackupStalenessInfo } from "../services/backup/backupUtils";
import type { SyncStatus } from "../services/sync/types";
import {
  addMonthsToMonthKey,
  formatMonthTitle,
  getWeekStartMonday,
} from "./calendarUtils";
import { ColourPalettePopover } from "./ColourPalettePopover";
import { addDaysToDateKey, getTodayDateKey, isTodayDateKey, shiftDateKeyByYears } from "./dateUtils";
import { getWadaPalette, type WadaPaletteId } from "./wadaPalettes";

export type NotebookTab =
  | "future"
  | "monthly"
  | "daily"
  | "analytics"
  | "day-quality"
  | "clock";

export interface HeaderBackupProps {
  staleness: BackupStalenessInfo;
  syncStatus: SyncStatus;
  exporting: boolean;
  restoring: boolean;
  savedToast: SavedToastState | null;
  errorMessage: string | null;
  onExportLocal: () => void;
  onStartRestore: () => Promise<boolean>;
}

interface PaperHeaderProps {
  activeTab: NotebookTab;
  onSelectTab: (tab: NotebookTab) => void;
  selectedYear: number;
  onSelectYear: (year: number) => void;
  selectedMonthKey: string;
  onSelectMonthKey: (monthKey: string) => void;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  dailyMode: "today" | "weekly";
  theme: PaperTheme;
  onToggleTheme: () => void;
  showMotif?: boolean;
  onToggleMotif?: () => void;
  paletteId?: WadaPaletteId;
  onSelectPalette?: (id: WadaPaletteId) => void;
  widgetPinned?: boolean;
  onTogglePinnedWidget?: () => void;
  autostartEnabled?: boolean;
  autostartBusy?: boolean;
  autostartError?: string | null;
  onToggleAutostart?: () => void;
  onOpenCollections: () => void;
  collectionCount: number;
  pomodoroActive?: boolean;
  pomodoroCountdown?: string;
  backup: HeaderBackupProps;
}

export function PaperHeader({
  activeTab,
  onSelectTab,
  selectedYear,
  onSelectYear,
  selectedMonthKey,
  onSelectMonthKey,
  selectedDate,
  onSelectDate,
  dailyMode,
  theme,
  onToggleTheme,
  showMotif = true,
  onToggleMotif,
  paletteId = "default",
  onSelectPalette,
  widgetPinned = false,
  onTogglePinnedWidget,
  autostartEnabled = false,
  autostartBusy = false,
  autostartError = null,
  onToggleAutostart,
  onOpenCollections,
  collectionCount,
  pomodoroActive = false,
  pomodoroCountdown,
  backup,
}: PaperHeaderProps) {
  const [backupOpen, setBackupOpen] = useState(false);
  const [colourOpen, setColourOpen] = useState(false);
  const backupContainerRef = useRef<HTMLDivElement>(null);
  const colourContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!backupOpen && !colourOpen) return;
    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        backupOpen &&
        backupContainerRef.current &&
        !backupContainerRef.current.contains(target)
      ) {
        setBackupOpen(false);
      }
      if (
        colourOpen &&
        colourContainerRef.current &&
        !colourContainerRef.current.contains(target)
      ) {
        setColourOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setBackupOpen(false);
        setColourOpen(false);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [backupOpen, colourOpen]);

  const activePalette = getWadaPalette(paletteId);

  const isToday = isTodayDateKey(selectedDate);
  const weekStart = getWeekStartMonday(selectedDate);
  const weekEnd = addDaysToDateKey(weekStart, 6);

  return (
    <header
      className="sticky top-0 z-20 border-b px-5 py-3"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
        {/* Brand & Primary Notebook Tabs */}
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-baseline gap-2">
            <span
              className="font-serif text-xl font-semibold tracking-tight"
              style={{ color: "var(--ink-primary)" }}
            >
              BuJo
            </span>
            <span
              className="hidden text-xs tracking-wide uppercase sm:inline"
              style={{ color: "var(--ink-muted)" }}
            >
              Paper Journal
            </span>
          </div>

          <nav aria-label="Notebook Sections" className="flex items-center gap-1">
            {(
              [
                { id: "future", label: "Future Log" },
                { id: "monthly", label: "Monthly Log" },
                { id: "daily", label: "Daily Log" },
                { id: "analytics", label: "Habits" },
                { id: "day-quality", label: "Day Quality" },
                { id: "clock", label: "Clock" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onSelectTab(tab.id)}
                  className={`flex items-center gap-1.5 border-b-2 px-2.5 py-1 text-sm transition-colors ${
                    active ? "font-medium" : "hover:opacity-80"
                  }`}
                  style={{
                    color: active
                      ? "var(--ink-primary)"
                      : "var(--ink-secondary)",
                    borderColor: active ? "var(--ink-accent)" : "transparent",
                  }}
                >
                  {tab.label}
                  {tab.id === "clock" && pomodoroActive && pomodoroCountdown && (
                    <span
                      className="rounded border px-1 py-0.5 font-mono text-[10px] leading-none tabular-nums"
                      style={{
                        backgroundColor: "var(--paper-elevated)",
                        borderColor: "var(--ink-accent)",
                        color: "var(--ink-accent)",
                      }}
                    >
                      {pomodoroCountdown}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Contextual Period Switcher, Collections & Theme Toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === "future" && (
            <div
              className="flex items-center rounded-md border"
              style={{
                backgroundColor: "var(--paper-elevated)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <button
                type="button"
                aria-label="Previous year"
                onClick={() => onSelectYear(selectedYear - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-l-md hover:opacity-80"
                style={{ color: "var(--ink-secondary)" }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span
                className="border-x px-3 py-1 font-mono text-xs font-medium"
                style={{
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-primary)",
                }}
              >
                {selectedYear}
              </span>
              <button
                type="button"
                aria-label="Next year"
                onClick={() => onSelectYear(selectedYear + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-r-md hover:opacity-80"
                style={{ color: "var(--ink-secondary)" }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {(activeTab === "monthly" || activeTab === "day-quality") && (
            <div className="flex items-center gap-1.5">
              <div
                className="flex items-center rounded-md border"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule)",
                }}
              >
                <button
                  type="button"
                  aria-label="Previous year"
                  onClick={() =>
                    onSelectMonthKey(addMonthsToMonthKey(selectedMonthKey, -12))
                  }
                  className="flex h-8 w-7 items-center justify-center rounded-l-md hover:opacity-80"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span
                  className="border-x px-2 py-1 font-mono text-xs font-medium"
                  style={{
                    borderColor: "var(--paper-rule)",
                    color: "var(--ink-primary)",
                  }}
                >
                  {selectedMonthKey.slice(0, 4)}
                </span>
                <button
                  type="button"
                  aria-label="Next year"
                  onClick={() =>
                    onSelectMonthKey(addMonthsToMonthKey(selectedMonthKey, 12))
                  }
                  className="flex h-8 w-7 items-center justify-center rounded-r-md hover:opacity-80"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div
                className="flex items-center rounded-md border"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule)",
                }}
              >
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() =>
                    onSelectMonthKey(addMonthsToMonthKey(selectedMonthKey, -1))
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-l-md hover:opacity-80"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span
                  className="border-x px-3 py-1 font-serif text-sm font-medium"
                  style={{
                    borderColor: "var(--paper-rule)",
                    color: "var(--ink-primary)",
                  }}
                >
                  {formatMonthTitle(selectedMonthKey)}
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() =>
                    onSelectMonthKey(addMonthsToMonthKey(selectedMonthKey, 1))
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-r-md hover:opacity-80"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {activeTab === "analytics" && (
            <div className="flex items-center gap-1.5">
              <div
                className="flex items-center rounded-md border"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule)",
                }}
              >
                <button
                  type="button"
                  aria-label="Previous year"
                  onClick={() =>
                    onSelectDate(shiftDateKeyByYears(selectedDate, -1))
                  }
                  className="flex h-8 w-7 items-center justify-center rounded-l-md hover:opacity-80"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span
                  className="border-x px-2.5 py-1 font-mono text-xs font-medium"
                  style={{
                    borderColor: "var(--paper-rule)",
                    color: "var(--ink-primary)",
                  }}
                >
                  {selectedDate.slice(0, 4)}
                </span>
                <button
                  type="button"
                  aria-label="Next year"
                  onClick={() =>
                    onSelectDate(shiftDateKeyByYears(selectedDate, 1))
                  }
                  className="flex h-8 w-7 items-center justify-center rounded-r-md hover:opacity-80"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onSelectDate(getTodayDateKey())}
                disabled={isToday}
                className="h-8 rounded-md border px-2.5 text-xs font-medium transition-opacity disabled:opacity-50"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule)",
                  color: isToday ? "var(--ink-muted)" : "var(--ink-accent)",
                }}
              >
                Today
              </button>
            </div>
          )}

          {activeTab === "daily" && (
            <div
              className="flex items-center rounded-md border"
              style={{
                backgroundColor: "var(--paper-elevated)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <button
                type="button"
                aria-label={
                  dailyMode === "weekly" ? "Previous week" : "Previous day"
                }
                onClick={() =>
                  onSelectDate(
                    addDaysToDateKey(
                      selectedDate,
                      dailyMode === "weekly" ? -7 : -1
                    )
                  )
                }
                className="flex h-8 w-8 items-center justify-center rounded-l-md transition-colors hover:opacity-80"
                style={{ color: "var(--ink-secondary)" }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onSelectDate(getTodayDateKey())}
                disabled={isToday}
                className="border-x px-2.5 py-1 text-xs font-medium transition-opacity disabled:opacity-50"
                style={{
                  borderColor: "var(--paper-rule)",
                  color: isToday ? "var(--ink-muted)" : "var(--ink-accent)",
                }}
              >
                Today
              </button>

              {dailyMode === "weekly" ? (
                <span
                  className="px-2.5 py-1 font-mono text-xs"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {weekStart} → {weekEnd}
                </span>
              ) : (
                <label className="relative flex cursor-pointer items-center gap-1.5 px-2.5 py-1">
                  <Calendar
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--ink-muted)" }}
                  />
                  <input
                    type="date"
                    aria-label="Select journal date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) onSelectDate(e.target.value);
                    }}
                    className="bg-transparent font-mono text-xs focus:outline-none"
                    style={{ color: "var(--ink-primary)" }}
                  />
                </label>
              )}

              <button
                type="button"
                aria-label={dailyMode === "weekly" ? "Next week" : "Next day"}
                onClick={() =>
                  onSelectDate(
                    addDaysToDateKey(
                      selectedDate,
                      dailyMode === "weekly" ? 7 : 1
                    )
                  )
                }
                className="flex h-8 w-8 items-center justify-center rounded-r-md border-l transition-colors hover:opacity-80"
                style={{
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-secondary)",
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {onTogglePinnedWidget && (
            <button
              type="button"
              onClick={onTogglePinnedWidget}
              aria-pressed={widgetPinned}
              title={
                widgetPinned
                  ? "Hide pinned desktop panel (Alt+Shift+B)"
                  : "Pin Today's Tasks & WNDT panel onto desktop (hides main window)"
              }
              className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: widgetPinned
                  ? "var(--btn-primary-bg)"
                  : "var(--btn-secondary-bg)",
                borderColor: widgetPinned
                  ? "var(--btn-primary-border)"
                  : "var(--btn-secondary-border)",
                color: widgetPinned
                  ? "var(--btn-primary-fg)"
                  : "var(--btn-secondary-fg)",
              }}
            >
              <Pin className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {widgetPinned ? "Pinned" : "Pin Left"}
              </span>
            </button>
          )}

          {onToggleAutostart && (
            <button
              type="button"
              disabled={autostartBusy}
              onClick={onToggleAutostart}
              aria-pressed={autostartEnabled}
              title={
                autostartError
                  ? `Startup error: ${autostartError}`
                  : autostartEnabled
                    ? "Opens pinned panel automatically on PC/Mac startup (click to turn off)"
                    : "Launch pinned panel automatically on PC/Mac startup (click to turn on)"
              }
              className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: autostartEnabled
                  ? "var(--btn-secondary-bg)"
                  : "var(--paper-elevated)",
                borderColor: autostartError
                  ? "var(--ink-red-deep)"
                  : autostartEnabled
                    ? "var(--ink-green-deep)"
                    : "var(--paper-rule)",
                color: autostartError
                  ? "var(--ink-red-deep)"
                  : autostartEnabled
                    ? "var(--btn-secondary-fg)"
                    : "var(--ink-muted)",
              }}
            >
              <Power className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Startup</span>
              {autostartEnabled && (
                <span
                  aria-label="Startup launch enabled"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "var(--ink-green-deep)" }}
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCollections}
            className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: "var(--btn-secondary-bg)",
              borderColor: "var(--btn-secondary-border)",
              color: "var(--btn-secondary-fg)",
            }}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>Collections</span>
            {collectionCount > 0 && (
              <span
                className="rounded px-1 font-mono text-[10px]"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  color: "var(--ink-secondary)",
                }}
              >
                {collectionCount}
              </span>
            )}
          </button>

          <div ref={backupContainerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setColourOpen(false);
                setBackupOpen((prev) => !prev);
              }}
              aria-expanded={backupOpen}
              aria-haspopup="dialog"
              title={
                backup.staleness.neverBackedUp
                  ? "Never backed up — click to export local backup"
                  : `Last backup: ${backup.staleness.label}`
              }
              className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors hover:opacity-90"
              style={{
                backgroundColor: backupOpen
                  ? "var(--paper-bg)"
                  : "var(--btn-secondary-bg)",
                borderColor: backupOpen
                  ? "var(--ink-accent)"
                  : "var(--btn-secondary-border)",
                color: "var(--btn-secondary-fg)",
              }}
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>Backup</span>
              {backup.staleness.isStale && (
                <span
                  aria-label="Backup recommended"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "var(--ink-red-deep)" }}
                />
              )}
            </button>

            <BackupPopover
              open={backupOpen}
              staleness={backup.staleness}
              syncStatus={backup.syncStatus}
              exporting={backup.exporting}
              restoring={backup.restoring}
              savedToast={backup.savedToast}
              errorMessage={backup.errorMessage}
              onExportLocal={backup.onExportLocal}
              onStartRestore={async () => {
                const picked = await backup.onStartRestore();
                if (picked) setBackupOpen(false);
              }}
            />
          </div>

          {onToggleMotif && (
            <button
              type="button"
              onClick={onToggleMotif}
              aria-pressed={showMotif}
              title={
                showMotif
                  ? "Hide Stationery Endpaper Motif"
                  : "Show Stationery Endpaper Motif"
              }
              className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors hover:opacity-90"
              style={{
                backgroundColor: showMotif
                  ? "var(--btn-secondary-bg)"
                  : "var(--paper-elevated)",
                borderColor: showMotif
                  ? "var(--btn-secondary-border)"
                  : "var(--paper-rule)",
                color: showMotif
                  ? "var(--btn-secondary-fg)"
                  : "var(--ink-muted)",
              }}
            >
              <Feather className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Motif</span>
            </button>
          )}

          {onSelectPalette && (
            <div ref={colourContainerRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setBackupOpen(false);
                  setColourOpen((prev) => !prev);
                }}
                aria-expanded={colourOpen}
                aria-haspopup="dialog"
                title={`Colour combination: ${activePalette.name}`}
                className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors hover:opacity-90"
                style={{
                  backgroundColor:
                    paletteId !== "default"
                      ? "var(--btn-secondary-bg)"
                      : "var(--paper-elevated)",
                  borderColor:
                    colourOpen || paletteId !== "default"
                      ? "var(--btn-secondary-border)"
                      : "var(--paper-rule)",
                  color:
                    paletteId !== "default"
                      ? "var(--btn-secondary-fg)"
                      : "var(--ink-secondary)",
                }}
              >
                <Palette className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {paletteId === "default" ? "Colour" : activePalette.code}
                </span>
                {paletteId !== "default" && (
                  <span className="flex items-center gap-0.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: activePalette.swatches[0] }}
                    />
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: activePalette.swatches[2] }}
                    />
                  </span>
                )}
              </button>

              <ColourPalettePopover
                open={colourOpen}
                paletteId={paletteId}
                onSelectPalette={(id) => {
                  onSelectPalette(id);
                }}
              />
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            title={
              theme === "light"
                ? "Switch to Night Desk (Dark Paper)"
                : "Switch to Light Cotton Paper"
            }
            className="flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: "var(--btn-secondary-bg)",
              borderColor: "var(--btn-secondary-border)",
              color: "var(--btn-secondary-fg)",
            }}
          >
            {theme === "light" ? (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Night Desk</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Light Cotton</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
