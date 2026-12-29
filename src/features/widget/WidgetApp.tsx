import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  CornerDownLeft,
  LayoutGrid,
  Maximize2,
  Minus,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  X,
} from "lucide-react";
import type { DayScoreValue, Tracker, TrackerLog, TrackerStackEvent } from "../../db/types";
import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";
import { formatCompactDayHeader } from "../../shared/dateUtils";
import { formatMinutes, formatTimeRange } from "../../shared/timeParser";
import {
  formatDuration,
  getCurrentMinutesFromMidnight,
  parseHHMMToMinutes,
  parseTrackerConfig,
} from "../../shared/trackerUtils";
import { handleEnterOnlyKeyDown } from "../../shared/enterSave";
import { useColourPalette } from "../../shared/useColourPalette";
import { usePaperTheme } from "../../shared/usePaperTheme";
import { formatCountdownMMSS } from "../../shared/pomodoroUtils";
import {
  shouldAutoCompactWidget,
  type WidgetDockPosition,
} from "../../shared/widgetPlacement";
import { usePomodoro } from "../clock/usePomodoro";
import { DueSoonStrip } from "../reminders/DueSoonStrip";
import { useDueSoon } from "../reminders/useDueSoon";
import { PomodoroMiniBar } from "./PomodoroMiniBar";
import { useWidget } from "./useWidget";

const WIDGET_SNAP_OPTIONS: Array<{
  id: WidgetDockPosition;
  label: string;
  title: string;
}> = [
  { id: "left", label: "Left", title: "Pin docked to Left edge" },
  { id: "top-left", label: "TL", title: "Pin to Top-Left corner" },
  { id: "top-right", label: "TR", title: "Pin to Top-Right corner" },
  { id: "bottom-left", label: "BL", title: "Pin to Bottom-Left corner" },
  { id: "bottom-right", label: "BR", title: "Pin to Bottom-Right corner" },
  { id: "right", label: "Right", title: "Pin docked to Right edge" },
];

const SCORE_DOT_COLORS: Record<DayScoreValue, string> = {
  [-2]: "var(--ink-red-deep)",
  [-1]: "var(--ink-red-soft)",
  [0]: "var(--ink-neutral)",
  [1]: "var(--ink-green-soft)",
  [2]: "var(--ink-green-deep)",
};

function CompactHabitRow({
  tracker,
  todayDate,
  log,
  stackEvents,
  onLogValue,
  onIncrementValue,
  onLogStackChip,
}: {
  tracker: Tracker;
  todayDate: string;
  log: TrackerLog | undefined;
  stackEvents: TrackerStackEvent[];
  onLogValue: (trackerId: string, value: number | null) => Promise<void>;
  onIncrementValue: (
    trackerId: string,
    delta: number,
    minValue?: number | null
  ) => Promise<void>;
  onLogStackChip: (trackerId: string, itemKey: string) => Promise<number>;
}) {
  const config = parseTrackerConfig(tracker.config_json);
  const isAvoid = config.habitPolarity === "avoid";
  const currentVal = log?.value ?? null;
  const savedNumber = currentVal !== null ? String(currentVal) : "";
  const savedTime = currentVal !== null ? formatMinutes(currentVal) : "";
  const [numberDraft, setNumberDraft] = useState(savedNumber);
  const [timeDraft, setTimeDraft] = useState(savedTime);
  const [flashChip, setFlashChip] = useState<string | null>(null);
  const contextKeyRef = useRef(`${tracker.id}:${todayDate}`);

  const numberDirty = numberDraft !== savedNumber;
  const timeDirty = timeDraft !== savedTime;

  // A draft counts as user-edited only if it diverged from the PREVIOUS saved
  // value. prevSaved updates in the effect (not during render), so the first
  // async DB load ("" -> "74") still syncs an untouched draft without a phantom ⏎.
  const draftsRef = useRef({ numberDraft, timeDraft });
  draftsRef.current = { numberDraft, timeDraft };
  const prevSavedRef = useRef({ savedNumber, savedTime });

  useEffect(() => {
    const nextKey = `${tracker.id}:${todayDate}`;
    const contextChanged = contextKeyRef.current !== nextKey;
    contextKeyRef.current = nextKey;
    const prev = prevSavedRef.current;
    if (contextChanged || draftsRef.current.numberDraft === prev.savedNumber) {
      setNumberDraft(savedNumber);
    }
    if (contextChanged || draftsRef.current.timeDraft === prev.savedTime) {
      setTimeDraft(savedTime);
    }
    prevSavedRef.current = { savedNumber, savedTime };
  }, [savedNumber, savedTime, tracker.id, todayDate]);

  async function commitNumber() {
    const trimmed = numberDraft.trim();
    if (!trimmed) {
      if (currentVal !== null) await onLogValue(tracker.id, null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed !== currentVal) {
      await onLogValue(tracker.id, parsed);
    }
  }

  async function commitTimeValue() {
    const trimmed = timeDraft.trim();
    if (!trimmed) {
      if (currentVal !== null) await onLogValue(tracker.id, null);
      return;
    }
    const mins = parseHHMMToMinutes(trimmed);
    if (mins !== null && mins !== currentVal) {
      await onLogValue(tracker.id, mins);
    }
  }

  return (
    <div className="paper-row py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="truncate font-medium"
            style={{ color: "var(--ink-primary)" }}
          >
            {tracker.name}
          </span>
          {isAvoid && (
            <span
              className="shrink-0 rounded border px-1 py-0.5 font-mono text-[9px] uppercase"
              style={{
                borderColor: "var(--ink-red-deep)",
                color: "var(--ink-red-deep)",
              }}
            >
              Avoid
            </span>
          )}
        </div>

        {tracker.metric_type === "boolean" && isAvoid && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onLogValue(tracker.id, currentVal === 1 ? null : 1)
              }
              className="flex h-7 items-center gap-1 rounded border px-2 font-mono text-xs font-medium"
              style={{
                backgroundColor:
                  currentVal === 1
                    ? "var(--ink-green-deep)"
                    : "var(--paper-surface)",
                borderColor:
                  currentVal === 1
                    ? "var(--ink-green-deep)"
                    : "var(--paper-rule-strong)",
                color:
                  currentVal === 1
                    ? "var(--ink-on-semantic)"
                    : "var(--ink-primary)",
              }}
            >
              <Check className="h-3 w-3" />
              <span>Clean</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onLogValue(tracker.id, currentVal === 0 ? null : 0)
              }
              className="flex h-7 items-center gap-1 rounded border px-2 font-mono text-xs font-medium"
              style={{
                backgroundColor:
                  currentVal === 0
                    ? "var(--ink-red-deep)"
                    : "var(--paper-surface)",
                borderColor:
                  currentVal === 0
                    ? "var(--ink-red-deep)"
                    : "var(--paper-rule-strong)",
                color:
                  currentVal === 0
                    ? "var(--ink-on-semantic)"
                    : "var(--ink-red-deep)",
              }}
            >
              <X className="h-3 w-3" />
              <span>Slipped</span>
            </button>
          </div>
        )}

        {tracker.metric_type === "boolean" && !isAvoid && (
          <button
            type="button"
            onClick={() =>
              onLogValue(tracker.id, currentVal && currentVal >= 1 ? null : 1)
            }
            className="flex h-7 items-center gap-1.5 rounded border px-2.5 font-mono text-xs font-medium"
            style={{
              backgroundColor:
                currentVal && currentVal >= 1
                  ? "var(--ink-green-deep)"
                  : "var(--paper-surface)",
              borderColor:
                currentVal && currentVal >= 1
                  ? "var(--ink-green-deep)"
                  : "var(--paper-rule-strong)",
              color:
                currentVal && currentVal >= 1
                  ? "var(--ink-on-semantic)"
                  : "var(--ink-primary)",
            }}
          >
            <Check className="h-3 w-3" />
            <span>{currentVal && currentVal >= 1 ? "Done" : "Log"}</span>
          </button>
        )}

        {tracker.metric_type === "count" && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Decrement ${tracker.name}`}
              disabled={currentVal === null || currentVal <= 0}
              onClick={() => onIncrementValue(tracker.id, -1, 0)}
              className="flex h-6 w-6 items-center justify-center rounded border disabled:opacity-40"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="min-w-8 text-center font-mono text-[11px]">
              {currentVal ?? 0}
              {tracker.target_value !== null ? `/${tracker.target_value}` : ""}
            </span>
            <button
              type="button"
              aria-label={`Increment ${tracker.name}`}
              onClick={() => onIncrementValue(tracker.id, 1, 0)}
              className="flex h-6 w-6 items-center justify-center rounded border"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            >
              <Plus className="h-3 w-3" />
            </button>
            {isAvoid && currentVal === null && (
              <button
                type="button"
                onClick={() => onLogValue(tracker.id, 0)}
                className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                style={{
                  borderColor: "var(--ink-green-deep)",
                  color: "var(--ink-green-deep)",
                }}
              >
                0 Clean
              </button>
            )}
          </div>
        )}

        {tracker.metric_type === "number" && (
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="any"
              value={numberDraft}
              onChange={(e) => setNumberDraft(e.target.value)}
              onKeyDown={(e) => {
                handleEnterOnlyKeyDown(e, commitNumber, () =>
                  setNumberDraft(savedNumber)
                );
              }}
              placeholder="—"
              title={numberDirty ? "Unsaved · press Enter" : undefined}
              aria-label={`${tracker.name} value`}
              className="w-16 rounded border px-1.5 py-0.5 font-mono text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: numberDirty
                  ? "var(--ink-accent)"
                  : "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            />
            {numberDirty && (
              <span
                className="font-mono text-xs"
                style={{ color: "var(--ink-accent)" }}
                title="Unsaved · press Enter"
              >
                ⏎
              </span>
            )}
            {tracker.unit && (
              <span
                className="font-mono text-xs"
                style={{ color: "var(--ink-secondary)" }}
              >
                {tracker.unit}
              </span>
            )}
          </div>
        )}

        {tracker.metric_type === "time" && (
          <div className="flex items-center gap-1">
            <input
              type="time"
              value={timeDraft}
              onChange={(e) => setTimeDraft(e.target.value)}
              onKeyDown={(e) => {
                handleEnterOnlyKeyDown(e, commitTimeValue, () =>
                  setTimeDraft(savedTime)
                );
              }}
              title={timeDirty ? "Unsaved · press Enter" : undefined}
              aria-label={`${tracker.name} time`}
              className="rounded border px-1.5 py-0.5 font-mono text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: timeDirty
                  ? "var(--ink-accent)"
                  : "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            />
            {timeDirty && (
              <span
                className="font-mono text-xs"
                style={{ color: "var(--ink-accent)" }}
                title="Unsaved · press Enter"
              >
                ⏎
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                const nowMins = getCurrentMinutesFromMidnight();
                setTimeDraft(formatMinutes(nowMins));
                void onLogValue(tracker.id, nowMins);
              }}
              className="flex items-center gap-0.5 rounded border px-2 py-0.5 text-xs hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-secondary-bg)",
                borderColor: "var(--btn-secondary-border)",
                color: "var(--btn-secondary-fg)",
              }}
            >
              <Clock className="h-2.5 w-2.5" />
              Now
            </button>
          </div>
        )}

        {tracker.metric_type === "duration" && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onIncrementValue(tracker.id, 30, 0)}
              className="rounded border px-2 py-0.5 font-mono text-xs hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-secondary-bg)",
                borderColor: "var(--btn-secondary-border)",
                color: "var(--btn-secondary-fg)",
              }}
            >
              +30m
            </button>
            {isAvoid && currentVal === null && (
              <button
                type="button"
                onClick={() => onLogValue(tracker.id, 0)}
                className="rounded border px-2 py-0.5 font-mono text-xs"
                style={{
                  borderColor: "var(--ink-green-deep)",
                  color: "var(--ink-green-deep)",
                }}
              >
                0 Clean
              </button>
            )}
            <span
              className="font-mono text-xs"
              style={{ color: "var(--ink-secondary)" }}
            >
              {currentVal !== null ? formatDuration(currentVal) : "0m"}
            </span>
          </div>
        )}
      </div>

      {tracker.metric_type === "stack" && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {(config.stackItems ?? []).map((item) => {
            const countToday = stackEvents.filter(
              (ev) => ev.item_key === item.key
            ).length;
            const flashed = flashChip === item.key;

            return (
              <button
                key={item.key}
                type="button"
                title={item.label}
                onClick={async () => {
                  await onLogStackChip(tracker.id, item.key);
                  setFlashChip(item.key);
                  setTimeout(() => {
                    setFlashChip((prev) => (prev === item.key ? null : prev));
                  }, 1100);
                }}
                className="rounded border px-2 py-0.5 font-mono text-xs transition-colors"
                style={{
                  backgroundColor: flashed
                    ? "var(--ink-green-deep)"
                    : countToday > 0
                      ? "var(--paper-surface)"
                      : "var(--paper-bg)",
                  borderColor: flashed
                    ? "var(--ink-green-deep)"
                    : countToday > 0
                      ? "var(--ink-accent)"
                      : "var(--paper-rule-strong)",
                  color: flashed
                    ? "var(--ink-on-semantic)"
                    : "var(--ink-primary)",
                }}
              >
                {flashed
                  ? `✓ ${item.key}`
                  : countToday > 0
                    ? `${item.key} · ${countToday}`
                    : `+ ${item.key}`}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

type WidgetTab = "tasks" | "habits" | "focus";

export function WidgetApp() {
  usePaperTheme();
  useColourPalette();
  const pomodoro = usePomodoro();
  const {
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
  } = useWidget();

  const [quickInput, setQuickInput] = useState("");
  const [tab, setTab] = useState<WidgetTab>("tasks");
  const [dockMenuOpen, setDockMenuOpen] = useState(false);
  const [manuallyExpanded, setManuallyExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dockMenuRef = useRef<HTMLDivElement>(null);
  const prevPomodoroRef = useRef<{ phase: string; status: string } | null>(null);
  const lastAppliedCompactRef = useRef<boolean | null>(null);
  const dueSoon = useDueSoon(todayDate, true);

  const { phase: pomPhase, status: pomStatus } = pomodoro.runtime;

  // Re-arm auto-shrink for each fresh focus round; reset when back to idle/break.
  useEffect(() => {
    const prev = prevPomodoroRef.current;
    prevPomodoroRef.current = { phase: pomPhase, status: pomStatus };
    if (pomPhase === "break" || pomStatus === "idle") {
      setManuallyExpanded(false);
      return;
    }
    const startedFreshFocus =
      pomPhase === "focus" &&
      pomStatus === "running" &&
      prev !== null &&
      (prev.status === "idle" || prev.phase === "break");
    if (startedFreshFocus) setManuallyExpanded(false);
  }, [pomPhase, pomStatus]);

  const isCompactMode = shouldAutoCompactWidget(
    pomPhase,
    pomStatus,
    manuallyExpanded
  );

  useEffect(() => {
    if (!dockReady) return;
    if (lastAppliedCompactRef.current === isCompactMode) return;
    // First apply on a normal widget is a no-op: initDockPlacement already sized it.
    const firstApplyNormal =
      lastAppliedCompactRef.current === null && !isCompactMode;
    lastAppliedCompactRef.current = isCompactMode;
    if (firstApplyNormal) return;
    void applyCompactMode(isCompactMode);
  }, [dockReady, isCompactMode, applyCompactMode]);

  useEffect(() => {
    if (!dockMenuOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (!dockMenuRef.current?.contains(e.target as Node)) {
        setDockMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setDockMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [dockMenuOpen]);

  const openTaskCount = entries.filter(
    (e) => e.entry_type === "task" && e.status === "open"
  ).length;

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const ok = await quickAddEntry(quickInput);
    if (ok) {
      setQuickInput("");
      inputRef.current?.blur();
    }
  }

  const pctText =
    dayScore.totalTasks > 0 && dayScore.percent !== null
      ? `${dayScore.percent}%`
      : "0 tasks";

  if (isCompactMode) {
    const running = pomStatus === "running";
    const iconBtn =
      "flex h-7 w-7 shrink-0 items-center justify-center rounded border hover:opacity-85";
    return (
      <div
        className="flex h-screen w-screen items-center justify-between gap-2 overflow-hidden border px-2.5"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
          color: "var(--ink-primary)",
        }}
      >
        <div
          data-tauri-drag-region
          className="flex min-w-0 flex-1 cursor-grab items-center gap-2 select-none active:cursor-grabbing"
        >
          <span
            data-tauri-drag-region
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor: running ? "var(--ink-accent)" : "var(--ink-neutral)",
            }}
          />
          <span
            data-tauri-drag-region
            className="font-mono text-lg font-bold tracking-tight tabular-nums"
          >
            {formatCountdownMMSS(pomodoro.remainingSeconds)}
          </span>
          <span
            data-tauri-drag-region
            className="min-w-0 truncate text-[11px]"
            style={{ color: "var(--ink-secondary)" }}
          >
            {pomodoro.runtime.label || "Focus"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              void (running ? pomodoro.pause() : pomodoro.resume());
            }}
            aria-label={running ? "Pause focus timer" : "Resume focus timer"}
            title={running ? "Pause" : "Resume"}
            className={iconBtn}
            style={{
              backgroundColor: "var(--btn-primary-bg)",
              borderColor: "var(--btn-primary-border)",
              color: "var(--btn-primary-fg)",
            }}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          {pomodoro.canFinishEarly && (
            <button
              type="button"
              onClick={() => {
                void pomodoro.finishEarly();
              }}
              aria-label="Finish early and log"
              title="Finish early & log"
              className={iconBtn}
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--ink-green-deep)",
                color: "var(--ink-green-deep)",
              }}
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setManuallyExpanded(true)}
            aria-label="Expand widget"
            title="Expand widget (timer keeps running)"
            className={iconBtn}
            style={{
              backgroundColor: "var(--btn-secondary-bg)",
              borderColor: "var(--btn-secondary-border)",
              color: "var(--btn-secondary-fg)",
            }}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const TABS: Array<{ id: WidgetTab; label: string }> = [
    { id: "tasks", label: "Tasks" },
    { id: "habits", label: "Habits" },
    { id: "focus", label: "Focus" },
  ];

  return (
    <div
      className="flex h-screen flex-col overflow-hidden border shadow-lg"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule-strong)",
        color: "var(--ink-primary)",
      }}
    >
      {/* Draggable Paper Index Card Header */}
      <header
        className="flex shrink-0 items-center justify-between border-b px-3 py-2"
        style={{
          backgroundColor: "var(--paper-surface)",
          borderColor: "var(--paper-rule)",
        }}
      >
        <div
          data-tauri-drag-region
          className="flex min-w-0 flex-1 cursor-grab items-center gap-2 select-none active:cursor-grabbing"
        >
          <span
            data-tauri-drag-region
            className="font-serif text-[15px] font-semibold"
          >
            {formatCompactDayHeader(todayDate)}
          </span>
          <span
            data-tauri-drag-region
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium"
            style={{
              backgroundColor: "var(--paper-elevated)",
              borderColor: "var(--paper-rule-strong)",
              color: "var(--ink-primary)",
            }}
          >
            <span
              className="inline-block h-2 w-2 rounded-full border"
              style={{
                backgroundColor: SCORE_DOT_COLORS[dayScore.score],
                borderColor: "var(--paper-rule-strong)",
              }}
            />
            {pctText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div ref={dockMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setDockMenuOpen((o) => !o)}
              title="Dock position"
              aria-label="Dock position"
              aria-haspopup="true"
              aria-expanded={dockMenuOpen}
              className="flex h-6 w-6 items-center justify-center rounded border hover:opacity-80"
              style={{
                backgroundColor: dockMenuOpen
                  ? "var(--paper-elevated)"
                  : "var(--btn-secondary-bg)",
                borderColor: dockMenuOpen
                  ? "var(--ink-accent)"
                  : "var(--btn-secondary-border)",
                color: "var(--btn-secondary-fg)",
              }}
            >
              <LayoutGrid className="h-3 w-3" />
            </button>
            {dockMenuOpen && (
              <div
                role="menu"
                className="absolute top-full right-0 z-20 mt-1 w-40 rounded border p-1.5 shadow-lg"
                style={{
                  backgroundColor: "var(--paper-elevated)",
                  borderColor: "var(--paper-rule-strong)",
                }}
              >
                <div className="grid grid-cols-3 gap-1">
                  {WIDGET_SNAP_OPTIONS.map((opt) => {
                    const active = dockPosition === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitem"
                        aria-pressed={active}
                        title={opt.title}
                        onClick={() => {
                          setDockMenuOpen(false);
                          void snapToDock(opt.id);
                        }}
                        className="rounded border px-1 py-1 font-mono text-[11px] font-medium hover:opacity-90"
                        style={{
                          backgroundColor: active
                            ? "var(--btn-primary-bg)"
                            : "var(--paper-surface)",
                          borderColor: active
                            ? "var(--btn-primary-border)"
                            : "var(--paper-rule)",
                          color: active
                            ? "var(--btn-primary-fg)"
                            : "var(--ink-primary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {dockPosition === "custom" && (
                  <p
                    className="mt-1 text-center font-mono text-[9px] uppercase"
                    style={{ color: "var(--ink-muted)" }}
                    title="Custom dragged position remembered"
                  >
                    Free
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void togglePin();
            }}
            title={alwaysOnTop ? "Unpin from top" : "Pin always on top"}
            aria-label="Toggle always on top"
            className="flex h-6 w-6 items-center justify-center rounded border hover:opacity-80"
            style={{
              backgroundColor: alwaysOnTop
                ? "var(--paper-elevated)"
                : "transparent",
              borderColor: alwaysOnTop
                ? "var(--ink-accent)"
                : "var(--paper-rule)",
              color: alwaysOnTop ? "var(--ink-accent)" : "var(--ink-muted)",
            }}
          >
            {alwaysOnTop ? (
              <Pin className="h-3 w-3" />
            ) : (
              <PinOff className="h-3 w-3" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              void expandToMain();
            }}
            title="Open Full Journal"
            aria-label="Expand to full journal"
            className="flex h-6 w-6 items-center justify-center rounded border hover:opacity-80"
            style={{
              backgroundColor: "var(--btn-secondary-bg)",
              borderColor: "var(--btn-secondary-border)",
              color: "var(--btn-secondary-fg)",
            }}
          >
            <Maximize2 className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              void hideWidget();
            }}
            title="Close app (Alt+Shift+B toggles widget without quitting)"
            aria-label="Close"
            className="flex h-6 w-6 items-center justify-center rounded border hover:opacity-80"
            style={{
              backgroundColor: "var(--btn-secondary-bg)",
              borderColor: "var(--btn-secondary-border)",
              color: "var(--btn-secondary-fg)",
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* 3-tab navigation */}
      <div
        role="tablist"
        aria-label="Widget pages"
        className="flex shrink-0 items-stretch border-b px-2"
        style={{
          backgroundColor: "var(--paper-bg)",
          borderColor: "var(--paper-rule)",
        }}
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          const focusActive = t.id === "focus" && pomStatus !== "idle";
          const badgeColor =
            pomPhase === "break" ? "var(--ink-green-deep)" : "var(--ink-accent)";
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`widget-tab-${t.id}`}
              aria-selected={active}
              aria-controls={`widget-panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className="flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-1.5 text-xs font-medium transition-colors"
              style={{
                backgroundColor: active ? "var(--paper-elevated)" : "transparent",
                borderBottomColor: active ? "var(--ink-accent)" : "transparent",
                color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
              }}
            >
              {t.label}
              {t.id === "tasks" && openTaskCount > 0 && (
                <span
                  className="font-mono text-[10px] tabular-nums"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {openTaskCount}
                </span>
              )}
              {focusActive && (
                <span
                  className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums"
                  style={{ color: badgeColor }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        pomStatus === "paused" ? "var(--ink-neutral)" : badgeColor,
                    }}
                  />
                  {formatCountdownMMSS(pomodoro.remainingSeconds)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tab === "focus" && (
        <div
          role="tabpanel"
          id="widget-panel-focus"
          aria-labelledby="widget-tab-focus"
          className="flex-1 overflow-y-auto"
        >
          <PomodoroMiniBar pomodoro={pomodoro} />
        </div>
      )}

      {tab === "tasks" && (
      <>
      {/* Quick-Add Input */}
      <form
        onSubmit={handleQuickAdd}
        className="shrink-0 border-b px-3 py-2"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        <div
          className="flex items-center gap-1.5 rounded border px-2.5 py-1.5 focus-within:ring-1"
          style={{
            backgroundColor: "var(--paper-bg)",
            borderColor: "var(--paper-rule-strong)",
            ["--tw-ring-color" as string]: "var(--ink-accent)",
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Quick add… 2pm-4pm Read book"
            aria-label="Widget quick add"
            className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
            style={{ color: "var(--ink-primary)" }}
          />
          <button
            type="submit"
            disabled={!quickInput.trim()}
            aria-label="Submit quick entry"
            className="flex h-6 w-6 items-center justify-center rounded disabled:opacity-35"
            style={{ color: "var(--ink-accent)" }}
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      {/* Scrollable Tasks, Due Soon & WNDT */}
      <div
        role="tabpanel"
        id="widget-panel-tasks"
        aria-labelledby="widget-tab-tasks"
        className="flex-1 space-y-4 overflow-y-auto px-3 py-2.5"
      >
        <DueSoonStrip
          deadlines={dueSoon.deadlines}
          reminders={dueSoon.reminders}
          todayKey={todayDate}
          variant="widget"
          onCompleteDeadline={dueSoon.completeDeadline}
          onToggleReminder={dueSoon.toggleReminder}
          onSkipReminder={dueSoon.skipReminder}
        />

        <section>
          <h2
            className="mb-1.5 text-xs font-semibold tracking-wider uppercase"
            style={{ color: "var(--ink-secondary)" }}
          >
            Today&apos;s Tasks
          </h2>

          {loading ? (
            <p className="py-2 text-sm" style={{ color: "var(--ink-secondary)" }}>
              Loading…
            </p>
          ) : entries.length === 0 ? (
            <p className="py-2 text-sm" style={{ color: "var(--ink-secondary)" }}>
              No entries yet today.
            </p>
          ) : (
            <ul className="border-t" style={{ borderColor: "var(--paper-rule)" }}>
              {entries.map((entry) => {
                const done = entry.status === "done";
                const dropped = entry.status === "dropped";
                const migrated = entry.status === "migrated";
                const isNote = entry.entry_type === "note";
                const timeBadge = formatTimeRange(
                  entry.start_time,
                  entry.end_time
                );
                const signifier = migrated
                  ? ">"
                  : dropped
                    ? "—"
                    : entry.entry_type === "event"
                      ? done
                        ? "×"
                        : "○"
                      : isNote
                        ? "–"
                        : done
                          ? "×"
                          : "•";

                return (
                  <li
                    key={entry.id}
                    className="paper-row flex items-start gap-2 py-2 text-sm"
                  >
                    <button
                      type="button"
                      disabled={isNote || migrated}
                      onClick={() => toggleEntryStatus(entry)}
                      className="-mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-transparent font-mono text-base font-semibold transition-colors hover:border-[var(--paper-rule-strong)] hover:bg-[var(--paper-surface)] disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent"
                      style={{
                        color:
                          done || dropped || migrated
                            ? "var(--ink-secondary)"
                            : entry.entry_type === "event"
                              ? "var(--ink-accent)"
                              : "var(--ink-primary)",
                      }}
                    >
                      {signifier}
                    </button>
                    <div className="min-w-0 flex-1 leading-snug break-words">
                      {timeBadge && (
                        <span
                          className="mr-1.5 rounded border px-1.5 py-0.5 font-mono text-xs"
                          style={{
                            backgroundColor: "var(--paper-surface)",
                            borderColor: "var(--paper-rule)",
                            color: "var(--ink-primary)",
                          }}
                        >
                          {timeBadge}
                        </span>
                      )}
                      <span
                        className={done || dropped ? "paper-strike" : ""}
                        style={{
                          color:
                            done || dropped || migrated
                              ? "var(--ink-secondary)"
                              : "var(--ink-primary)",
                        }}
                      >
                        {entry.content}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Interactive Why Not Done Today (WNDT) */}
        <section>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h2
              className="text-xs font-semibold tracking-wider uppercase"
              style={{ color: "var(--ink-secondary)" }}
            >
              WNDT · Why Not Done Today
            </h2>
            {wndSaveState !== "idle" && (
              <span
                className="font-mono text-xs"
                style={{
                  color:
                    wndSaveState === "unsaved"
                      ? "var(--ink-accent)"
                      : "var(--ink-secondary)",
                }}
              >
                {wndSaveState === "unsaved"
                  ? "Unsaved · press Enter"
                  : wndSaveState === "saving"
                    ? "Saving…"
                    : "Saved"}
              </span>
            )}
          </div>
          <AutoGrowTextarea
            rows={2}
            value={wndDraft}
            onChange={(e) => handleWndChange(e.target.value)}
            onEnterSave={saveWndNote}
            placeholder="Why not done today… (Enter to save, Shift+Enter newline)"
            aria-label="Widget Why Not Done Today reflection"
            className="w-full rounded border px-2.5 py-2.5 text-sm leading-relaxed focus:ring-1 focus:outline-none"
            style={{
              backgroundColor: "var(--paper-bg)",
              borderColor:
                wndSaveState === "unsaved"
                  ? "var(--ink-accent)"
                  : "var(--paper-rule-strong)",
              color: "var(--ink-primary)",
              ["--tw-ring-color" as string]: "var(--ink-accent)",
            }}
          />
        </section>
      </div>
      </>
      )}

      {tab === "habits" && (
      <div
        role="tabpanel"
        id="widget-panel-habits"
        aria-labelledby="widget-tab-habits"
        className="flex-1 space-y-4 overflow-y-auto px-3 py-2.5"
      >
        <section>
          <h2
            className="mb-1.5 text-xs font-semibold tracking-wider uppercase"
            style={{ color: "var(--ink-secondary)" }}
          >
            Pinned Habits &amp; Supplements
          </h2>

          {pinnedTrackers.length === 0 ? (
            <p className="py-1 text-sm" style={{ color: "var(--ink-secondary)" }}>
              No pinned trackers (enable &ldquo;Show in Desktop
              Mini-Widget&rdquo;).
            </p>
          ) : (
            <div className="border-t" style={{ borderColor: "var(--paper-rule)" }}>
              {pinnedTrackers.map((tracker) => (
                <CompactHabitRow
                  key={`${tracker.id}:${todayDate}`}
                  tracker={tracker}
                  todayDate={todayDate}
                  log={logsByTrackerId.get(tracker.id)}
                  stackEvents={stackEventsByTrackerId.get(tracker.id) ?? []}
                  onLogValue={logHabitValue}
                  onIncrementValue={incrementHabitValue}
                  onLogStackChip={logStackChip}
                />
              ))}
            </div>
          )}
        </section>
      </div>
      )}
    </div>
  );
}
