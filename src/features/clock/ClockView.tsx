import { useEffect, useState } from "react";
import {
  Bell,
  Check,
  Clock,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { handleEnterOnlyKeyDown } from "../../shared/enterSave";
import {
  POMODORO_MIN_FINISH_EARLY_SECONDS,
  POMODORO_SOUND_STYLE_OPTIONS,
  clampPomodoroMinutes,
  formatCountdownMMSS,
  formatStudyDuration,
} from "../../shared/pomodoroUtils";
import { PomodoroHistorySection } from "./PomodoroHistorySection";
import type { UsePomodoroResult } from "./usePomodoro";

interface ClockViewProps {
  pomodoro: UsePomodoroResult;
}

const DURATION_PRESETS: Array<{ focus: number; breakMin: number; title: string }> = [
  { focus: 25, breakMin: 5, title: "Classic 25 / 5" },
  { focus: 45, breakMin: 10, title: "Deep 45 / 10" },
  { focus: 50, breakMin: 10, title: "Study 50 / 10" },
  { focus: 90, breakMin: 15, title: "Block 90 / 15" },
];

function formatClockRange(startedAtIso: string, endedAtIso: string): string {
  try {
    const opts: Intl.DateTimeFormatOptions = {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    };
    const startStr = new Date(startedAtIso).toLocaleTimeString([], opts);
    const endStr = new Date(endedAtIso).toLocaleTimeString([], opts);
    return `${startStr}–${endStr}`;
  } catch {
    return "";
  }
}

export function ClockView({ pomodoro }: ClockViewProps) {
  const {
    runtime,
    remainingSeconds,
    elapsedFocusSeconds,
    canFinishEarly,
    todayStats,
    todaySessions,
    start,
    pause,
    resume,
    finishEarly,
    reset,
    saveCustomDurations,
    saveLabel,
    setAutoSwitch,
    setSoundEnabled,
    setSoundStyle,
    previewSound,
    deleteSession,
  } = pomodoro;

  const [labelDraft, setLabelDraft] = useState(runtime.label);
  const [focusDraft, setFocusDraft] = useState(String(runtime.focusMinutes));
  const [breakDraft, setBreakDraft] = useState(String(runtime.breakMinutes));

  useEffect(() => {
    setLabelDraft(runtime.label);
  }, [runtime.label]);

  useEffect(() => {
    setFocusDraft(String(runtime.focusMinutes));
  }, [runtime.focusMinutes]);

  useEffect(() => {
    setBreakDraft(String(runtime.breakMinutes));
  }, [runtime.breakMinutes]);

  const labelDirty = labelDraft.trim() !== runtime.label;
  const parsedFocus =
    focusDraft.trim() === ""
      ? runtime.focusMinutes
      : clampPomodoroMinutes(Number(focusDraft), runtime.focusMinutes);
  const parsedBreak =
    breakDraft.trim() === ""
      ? runtime.breakMinutes
      : clampPomodoroMinutes(Number(breakDraft), runtime.breakMinutes);
  const durationsDirty =
    focusDraft !== String(runtime.focusMinutes) ||
    breakDraft !== String(runtime.breakMinutes);

  const commitLabelDraft = () => {
    void saveLabel(labelDraft);
  };

  const commitDurationsDraft = () => {
    setFocusDraft(String(parsedFocus));
    setBreakDraft(String(parsedBreak));
    void saveCustomDurations(parsedFocus, parsedBreak);
  };

  const progressRatio =
    runtime.plannedSeconds > 0
      ? Math.max(
          0,
          Math.min(1, 1 - remainingSeconds / runtime.plannedSeconds)
        )
      : 0;

  const isRunning = runtime.status === "running";
  const isPaused = runtime.status === "paused";
  const isBreak = runtime.phase === "break";

  const statusText = isRunning
    ? isBreak
      ? "Break running"
      : "Focus running"
    : isPaused
      ? isBreak
        ? "Break paused"
        : "Focus paused"
      : isBreak
        ? "Ready for Break"
        : "Ready to Focus";

  return (
    <main className="paper-dots min-h-[calc(100vh-57px)] px-5 py-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Paper Header */}
        <section
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border px-5 py-3.5"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: "var(--paper-rule)",
          }}
        >
          <div>
            <h1
              className="font-serif text-2xl font-semibold tracking-tight"
              style={{ color: "var(--ink-primary)" }}
            >
              Focus Clock
            </h1>
            <p className="text-xs" style={{ color: "var(--ink-secondary)" }}>
              Wall-clock Pomodoro engine — runs steadily in the background when
              minimized or docked to the Quick Widget.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Bell Style Selector */}
            <div
              className="flex flex-wrap items-center gap-1 rounded-md border p-1"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--paper-rule)",
              }}
              aria-label="Bell sound style"
            >
              {POMODORO_SOUND_STYLE_OPTIONS.map((opt) => {
                const active = runtime.soundStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      void setSoundStyle(opt.id);
                    }}
                    className="rounded px-2 py-1 text-[11px] font-medium transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--paper-elevated)"
                        : "transparent",
                      border: active
                        ? "1px solid var(--ink-accent)"
                        : "1px solid transparent",
                      color: active
                        ? "var(--ink-primary)"
                        : "var(--ink-secondary)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                void previewSound("focus-start");
              }}
              className="flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:opacity-85"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--paper-rule)",
                color: "var(--ink-secondary)",
              }}
              title="Preview start bell chime"
            >
              <Bell className="h-3.5 w-3.5" />
              Start Bell
            </button>

            <button
              type="button"
              onClick={() => {
                void previewSound("focus-end");
              }}
              className="flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:opacity-85"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--paper-rule)",
                color: "var(--ink-secondary)",
              }}
              title="Preview end bell chime"
            >
              <Bell className="h-3.5 w-3.5" />
              End Bell
            </button>

            <button
              type="button"
              onClick={() => {
                void setSoundEnabled(!runtime.soundEnabled);
              }}
              aria-pressed={runtime.soundEnabled}
              className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:opacity-85"
              style={{
                backgroundColor: runtime.soundEnabled
                  ? "var(--paper-elevated)"
                  : "var(--paper-bg)",
                borderColor: "var(--paper-rule-strong)",
                color: runtime.soundEnabled
                  ? "var(--ink-primary)"
                  : "var(--ink-muted)",
              }}
              title="Toggle offline start and end chimes"
            >
              {runtime.soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Sound On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  Muted
                </>
              )}
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left / Main Timer Desk Card */}
          <section
            className="rounded-lg border p-6 lg:col-span-7"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule)",
            }}
          >
            {/* Phase Badge & Mode Indicator */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-medium uppercase tracking-wide"
                  style={{
                    backgroundColor: isBreak
                      ? "var(--paper-elevated)"
                      : "var(--paper-bg)",
                    borderColor: isBreak
                      ? "var(--ink-green-deep)"
                      : "var(--ink-accent)",
                    color: isBreak
                      ? "var(--ink-green-deep)"
                      : "var(--ink-accent)",
                  }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {runtime.phase === "focus" ? "Focus" : "Break"}
                </span>
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  {statusText}
                </span>
              </div>

              <span
                className="font-mono text-xs"
                style={{ color: "var(--ink-muted)" }}
              >
                {runtime.autoSwitch ? "Auto Loop: Focus ↔ Break" : "Timer Only"}
              </span>
            </div>

            {/* Giant Tabular Countdown */}
            <div className="my-7 text-center">
              <div
                className="font-mono text-6xl font-semibold tracking-tight tabular-nums sm:text-7xl"
                style={{ color: "var(--ink-primary)" }}
              >
                {formatCountdownMMSS(remainingSeconds)}
              </div>

              {runtime.label ? (
                <p
                  className="mt-2 font-serif text-base italic"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  “{runtime.label}”
                </p>
              ) : (
                <p
                  className="mt-2 text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  No focus tag set — type an optional tag below &amp; press
                  Enter
                </p>
              )}

              {/* Subtle Paper Progress Hairline */}
              <div
                className="mx-auto mt-5 h-1.5 max-w-md overflow-hidden rounded-full border"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule)",
                }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${Math.round(progressRatio * 100)}%`,
                    backgroundColor: isBreak
                      ? "var(--ink-green-deep)"
                      : "var(--ink-accent)",
                  }}
                />
              </div>
            </div>

            {/* Transport Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {runtime.status === "idle" && (
                <button
                  type="button"
                  onClick={() => {
                    void start();
                  }}
                  className="flex items-center gap-2 rounded-md border px-5 py-2.5 text-sm font-medium hover:opacity-90"
                  style={{
                    backgroundColor: "var(--btn-primary-bg)",
                    borderColor: "var(--btn-primary-border)",
                    color: "var(--btn-primary-fg)",
                  }}
                >
                  <Play className="h-4 w-4" />
                  Start {runtime.phase === "focus" ? "Focus" : "Break"} (
                  {runtime.phase === "focus"
                    ? runtime.focusMinutes
                    : runtime.breakMinutes}
                  m)
                </button>
              )}

              {isRunning && (
                <button
                  type="button"
                  onClick={() => {
                    void pause();
                  }}
                  className="flex items-center gap-2 rounded-md border px-5 py-2.5 text-sm font-medium hover:opacity-90"
                  style={{
                    backgroundColor: "var(--btn-primary-bg)",
                    borderColor: "var(--btn-primary-border)",
                    color: "var(--btn-primary-fg)",
                  }}
                >
                  <Pause className="h-4 w-4" />
                  Pause
                </button>
              )}

              {isPaused && (
                <button
                  type="button"
                  onClick={() => {
                    void resume();
                  }}
                  className="flex items-center gap-2 rounded-md border px-5 py-2.5 text-sm font-medium hover:opacity-90"
                  style={{
                    backgroundColor: "var(--btn-primary-bg)",
                    borderColor: "var(--btn-primary-border)",
                    color: "var(--btn-primary-fg)",
                  }}
                >
                  <Play className="h-4 w-4" />
                  Resume
                </button>
              )}

              {runtime.phase === "focus" && runtime.status !== "idle" && (
                <button
                  type="button"
                  disabled={!canFinishEarly}
                  onClick={() => {
                    void finishEarly();
                  }}
                  title={
                    canFinishEarly
                      ? `Log ${formatStudyDuration(elapsedFocusSeconds)} to Hours Studied now`
                      : `Available after ${POMODORO_MIN_FINISH_EARLY_SECONDS}s of focus`
                  }
                  className="flex items-center gap-1.5 rounded-md border px-4 py-2.5 text-sm font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-45 hover:enabled:opacity-90"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: canFinishEarly
                      ? "var(--ink-green-deep)"
                      : "var(--paper-rule-strong)",
                    color: canFinishEarly
                      ? "var(--ink-green-deep)"
                      : "var(--ink-secondary)",
                  }}
                >
                  <Check className="h-4 w-4" />
                  Finish Early &amp; Log
                  {elapsedFocusSeconds >= POMODORO_MIN_FINISH_EARLY_SECONDS
                    ? ` (${formatStudyDuration(elapsedFocusSeconds)})`
                    : ""}
                </button>
              )}

              {runtime.status !== "idle" && (
                <button
                  type="button"
                  onClick={() => {
                    void reset();
                  }}
                  className="flex items-center gap-1.5 rounded-md border px-3.5 py-2.5 text-sm font-medium hover:opacity-85"
                  style={{
                    backgroundColor: "var(--btn-secondary-bg)",
                    borderColor: "var(--btn-secondary-border)",
                    color: "var(--btn-secondary-fg)",
                  }}
                  title="Discard active timer cleanly without logging"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </button>
              )}
            </div>

            {/* Decoupled Optional Focus Tag + Persistent Custom Settings */}
            <div
              className="mt-7 space-y-4 border-t pt-5"
              style={{ borderColor: "var(--paper-rule)" }}
            >
              {/* Optional Focus Label */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="pomodoro-label-input"
                    className="text-xs font-medium"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    Optional Focus Tag (e.g. Reasoning, Revision)
                  </label>
                  <span
                    className="font-mono text-[11px]"
                    style={{
                      color: labelDirty
                        ? "var(--ink-accent)"
                        : "var(--ink-muted)",
                    }}
                  >
                    {labelDirty ? "Press Enter to save · Esc cancel" : "Saved"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="pomodoro-label-input"
                    type="text"
                    value={labelDraft}
                    maxLength={80}
                    onChange={(e) => setLabelDraft(e.target.value)}
                    onKeyDown={(e) =>
                      handleEnterOnlyKeyDown(e, commitLabelDraft, () =>
                        setLabelDraft(runtime.label)
                      )
                    }
                    placeholder="What are you working on? (press Enter)"
                    className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-1"
                    style={{
                      backgroundColor: "var(--paper-bg)",
                      borderColor: labelDirty
                        ? "var(--ink-accent)"
                        : "var(--paper-rule-strong)",
                      color: "var(--ink-primary)",
                      ["--tw-ring-color" as string]: "var(--ink-accent)",
                    }}
                  />
                  {runtime.label && (
                    <button
                      type="button"
                      onClick={() => {
                        setLabelDraft("");
                        void saveLabel("");
                      }}
                      title="Clear focus tag"
                      aria-label="Clear focus tag"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border hover:opacity-80"
                      style={{
                        backgroundColor: "var(--paper-bg)",
                        borderColor: "var(--paper-rule)",
                        color: "var(--ink-muted)",
                      }}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Custom Durations + Switch Mode */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className="text-xs font-medium"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      Fixed Custom Durations (min)
                    </span>
                    <span
                      className="font-mono text-[11px]"
                      style={{
                        color: durationsDirty
                          ? "var(--ink-accent)"
                          : "var(--ink-muted)",
                      }}
                    >
                      {durationsDirty ? "Enter to save" : "Fixed"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <label
                        htmlFor="pomodoro-focus-min"
                        className="mb-0.5 block font-mono text-[10px] uppercase"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        Focus
                      </label>
                      <input
                        id="pomodoro-focus-min"
                        type="number"
                        min={1}
                        max={180}
                        value={focusDraft}
                        onChange={(e) => setFocusDraft(e.target.value)}
                        onKeyDown={(e) =>
                          handleEnterOnlyKeyDown(e, commitDurationsDraft, () => {
                            setFocusDraft(String(runtime.focusMinutes));
                            setBreakDraft(String(runtime.breakMinutes));
                          })
                        }
                        className="w-full rounded-md border px-2.5 py-1.5 font-mono text-sm focus:outline-none focus:ring-1"
                        style={{
                          backgroundColor: "var(--paper-bg)",
                          borderColor: durationsDirty
                            ? "var(--ink-accent)"
                            : "var(--paper-rule-strong)",
                          color: "var(--ink-primary)",
                        }}
                      />
                    </div>
                    <div className="flex-1">
                      <label
                        htmlFor="pomodoro-break-min"
                        className="mb-0.5 block font-mono text-[10px] uppercase"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        Break
                      </label>
                      <input
                        id="pomodoro-break-min"
                        type="number"
                        min={1}
                        max={180}
                        value={breakDraft}
                        onChange={(e) => setBreakDraft(e.target.value)}
                        onKeyDown={(e) =>
                          handleEnterOnlyKeyDown(e, commitDurationsDraft, () => {
                            setFocusDraft(String(runtime.focusMinutes));
                            setBreakDraft(String(runtime.breakMinutes));
                          })
                        }
                        className="w-full rounded-md border px-2.5 py-1.5 font-mono text-sm focus:outline-none focus:ring-1"
                        style={{
                          backgroundColor: "var(--paper-bg)",
                          borderColor: durationsDirty
                            ? "var(--ink-accent)"
                            : "var(--paper-rule-strong)",
                          color: "var(--ink-primary)",
                        }}
                      />
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map((preset) => {
                      const active =
                        runtime.focusMinutes === preset.focus &&
                        runtime.breakMinutes === preset.breakMin;
                      return (
                        <button
                          key={preset.title}
                          type="button"
                          onClick={() => {
                            void saveCustomDurations(
                              preset.focus,
                              preset.breakMin
                            );
                          }}
                          className="rounded border px-2 py-0.5 font-mono text-[11px] hover:opacity-85"
                          style={{
                            backgroundColor: active
                              ? "var(--btn-primary-bg)"
                              : "var(--paper-bg)",
                            borderColor: active
                              ? "var(--btn-primary-border)"
                              : "var(--paper-rule)",
                            color: active
                              ? "var(--btn-primary-fg)"
                              : "var(--ink-secondary)",
                          }}
                        >
                          {preset.focus}/{preset.breakMin}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Loop vs Single Mode */}
                <div>
                  <span
                    className="mb-1.5 block text-xs font-medium"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    Round Switching Behavior
                  </span>
                  <div
                    className="grid grid-cols-1 gap-1.5 rounded-md border p-1.5"
                    style={{
                      backgroundColor: "var(--paper-bg)",
                      borderColor: "var(--paper-rule)",
                    }}
                  >
                    <button
                      type="button"
                      aria-pressed={runtime.autoSwitch}
                      onClick={() => {
                        void setAutoSwitch(true);
                      }}
                      className="flex items-center justify-between rounded px-2.5 py-2 text-left text-xs font-medium"
                      style={{
                        backgroundColor: runtime.autoSwitch
                          ? "var(--paper-elevated)"
                          : "transparent",
                        color: runtime.autoSwitch
                          ? "var(--ink-primary)"
                          : "var(--ink-secondary)",
                        border: runtime.autoSwitch
                          ? "1px solid var(--ink-accent)"
                          : "1px solid transparent",
                      }}
                    >
                      <span className="flex items-center gap-1.5">
                        <Repeat className="h-3.5 w-3.5" />
                        Auto Loop (Focus ↔ Break)
                      </span>
                      {runtime.autoSwitch && (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      aria-pressed={!runtime.autoSwitch}
                      onClick={() => {
                        void setAutoSwitch(false);
                      }}
                      className="flex items-center justify-between rounded px-2.5 py-2 text-left text-xs font-medium"
                      style={{
                        backgroundColor: !runtime.autoSwitch
                          ? "var(--paper-elevated)"
                          : "transparent",
                        color: !runtime.autoSwitch
                          ? "var(--ink-primary)"
                          : "var(--ink-secondary)",
                        border: !runtime.autoSwitch
                          ? "1px solid var(--ink-accent)"
                          : "1px solid transparent",
                      }}
                    >
                      <span className="flex items-center gap-1.5">
                        <Timer className="h-3.5 w-3.5" />
                        Timer Only (stop at 00:00)
                      </span>
                      {!runtime.autoSwitch && (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Right: Today Study Hours, Completed Rounds & Session Ledger */}
          <aside className="space-y-4 lg:col-span-5">
            <div className="grid grid-cols-2 gap-3">
              <div
                className="rounded-lg border p-4"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                }}
              >
                <div
                  className="font-mono text-[11px] uppercase tracking-wider"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Hours Studied
                </div>
                <div
                  className="mt-1 font-mono text-2xl font-semibold tabular-nums"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {formatStudyDuration(todayStats.totalFocusSeconds)}
                </div>
                <div
                  className="mt-1 text-[11px]"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  {todayStats.partialSessions > 0
                    ? `Includes ${todayStats.partialSessions} early log${
                        todayStats.partialSessions === 1 ? "" : "s"
                      }`
                    : "Today's logged focus"}
                </div>
              </div>

              <div
                className="rounded-lg border p-4"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                }}
              >
                <div
                  className="font-mono text-[11px] uppercase tracking-wider"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Pomodoro Rounds
                </div>
                <div
                  className="mt-1 font-mono text-2xl font-semibold tabular-nums"
                  style={{ color: "var(--ink-green-deep)" }}
                >
                  {todayStats.completedRounds}
                </div>
                <div
                  className="mt-1 text-[11px]"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  Full rounds finished today
                </div>
              </div>
            </div>

            <section
              className="rounded-lg border p-4"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <div className="mb-3 flex items-baseline justify-between">
                <h2
                  className="font-serif text-lg font-medium"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Today’s Study Log
                </h2>
                <span
                  className="font-mono text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {todaySessions.length} entr
                  {todaySessions.length === 1 ? "y" : "ies"}
                </span>
              </div>

              {todaySessions.length === 0 ? (
                <p
                  className="rounded border px-3 py-4 text-center text-xs"
                  style={{
                    backgroundColor: "var(--paper-bg)",
                    borderColor: "var(--paper-rule)",
                    color: "var(--ink-muted)",
                  }}
                >
                  No focus blocks recorded today yet. Start a timer or use the
                  Quick Widget strip anytime.
                </p>
              ) : (
                <ul>
                  {todaySessions.map((session) => {
                    const isFull = session.completed_full_round === 1;
                    return (
                      <li
                        key={session.id}
                        className="paper-row group flex items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="font-mono text-xs font-semibold tabular-nums"
                              style={{ color: "var(--ink-primary)" }}
                            >
                              {formatStudyDuration(session.actual_seconds)}
                            </span>
                            <span
                              className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                              style={{
                                backgroundColor: "var(--paper-bg)",
                                borderColor: isFull
                                  ? "var(--ink-green-deep)"
                                  : "var(--paper-rule)",
                                color: isFull
                                  ? "var(--ink-green-deep)"
                                  : "var(--ink-muted)",
                              }}
                            >
                              {session.mode === "break"
                                ? "Break"
                                : isFull
                                  ? "Full round"
                                  : "Finished early"}
                            </span>
                            <span
                              className="font-mono text-[11px]"
                              style={{ color: "var(--ink-muted)" }}
                            >
                              {formatClockRange(
                                session.started_at,
                                session.ended_at
                              )}
                            </span>
                          </div>
                          {session.label && (
                            <p
                              className="mt-0.5 truncate text-xs"
                              style={{ color: "var(--ink-secondary)" }}
                            >
                              {session.label}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            void deleteSession(session.id);
                          }}
                          title="Delete logged session"
                          aria-label="Delete logged session"
                          className="rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:opacity-80"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </aside>
        </div>

        <PomodoroHistorySection />
      </div>
    </main>
  );
}
