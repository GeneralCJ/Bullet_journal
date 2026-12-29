import { useEffect, useState, type CSSProperties } from "react";
import {
  Check,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { handleEnterOnlyKeyDown } from "../../shared/enterSave";
import {
  POMODORO_MIN_FINISH_EARLY_SECONDS,
  clampPomodoroMinutes,
  formatCompactStudyBadge,
  formatCountdownMMSS,
  formatStudyDuration,
} from "../../shared/pomodoroUtils";
import type { UsePomodoroResult } from "../clock/usePomodoro";

interface PomodoroMiniBarProps {
  pomodoro: UsePomodoroResult;
}

const DURATION_PRESETS: Array<{ focus: number; breakMin: number }> = [
  { focus: 25, breakMin: 5 },
  { focus: 45, breakMin: 10 },
  { focus: 50, breakMin: 10 },
  { focus: 90, breakMin: 15 },
];

const PRIMARY_BTN: CSSProperties = {
  backgroundColor: "var(--btn-primary-bg)",
  borderColor: "var(--btn-primary-border)",
  color: "var(--btn-primary-fg)",
};

const SECONDARY_BTN: CSSProperties = {
  backgroundColor: "var(--btn-secondary-bg)",
  borderColor: "var(--btn-secondary-border)",
  color: "var(--btn-secondary-fg)",
};

/** Focus tab content for the pinned widget (name kept to avoid import churn). */
export function PomodoroMiniBar({ pomodoro }: PomodoroMiniBarProps) {
  const {
    runtime,
    remainingSeconds,
    elapsedFocusSeconds,
    canFinishEarly,
    todayStats,
    start,
    pause,
    resume,
    finishEarly,
    reset,
    saveCustomDurations,
    saveLabel,
    setAutoSwitch,
    setSoundEnabled,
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
  const isIdle = runtime.status === "idle";
  const isRunning = runtime.status === "running";
  const isPaused = runtime.status === "paused";
  const isBreak = runtime.phase === "break";

  const planned = runtime.plannedSeconds > 0 ? runtime.plannedSeconds : 1;
  const progress = isIdle
    ? 0
    : Math.min(1, Math.max(0, (planned - remainingSeconds) / planned));
  const accent = isBreak ? "var(--ink-green-deep)" : "var(--ink-accent)";

  const commitLabel = () => {
    void saveLabel(labelDraft);
  };

  const commitDurations = () => {
    const f = clampPomodoroMinutes(Number(focusDraft), runtime.focusMinutes);
    const b = clampPomodoroMinutes(Number(breakDraft), runtime.breakMinutes);
    setFocusDraft(String(f));
    setBreakDraft(String(b));
    if (f !== runtime.focusMinutes || b !== runtime.breakMinutes) {
      void saveCustomDurations(f, b);
    }
  };

  const cancelDurations = () => {
    setFocusDraft(String(runtime.focusMinutes));
    setBreakDraft(String(runtime.breakMinutes));
  };

  const minuteInputClass =
    "w-12 rounded border px-1.5 py-0.5 text-center font-mono text-xs tabular-nums focus:outline-none focus:ring-1";
  const minuteInputStyle = (dirty: boolean): CSSProperties => ({
    backgroundColor: "var(--paper-bg)",
    borderColor: dirty ? "var(--ink-accent)" : "var(--paper-rule-strong)",
    color: "var(--ink-primary)",
    ["--tw-ring-color" as string]: "var(--ink-accent)",
  });

  return (
    <section
      aria-label="Pomodoro focus timer"
      className="space-y-4 px-3 py-3"
      style={{ color: "var(--ink-primary)" }}
    >
      {/* Phase pill + today stats */}
      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase"
          style={{
            backgroundColor: "var(--paper-surface)",
            borderColor: isIdle ? "var(--paper-rule-strong)" : accent,
            color: isIdle ? "var(--ink-secondary)" : accent,
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: isRunning
                ? accent
                : isPaused
                  ? "var(--ink-neutral)"
                  : "var(--ink-muted)",
            }}
          />
          {isBreak ? "Break" : "Focus"}
        </span>
        <span
          className="font-mono text-[11px] font-medium tabular-nums"
          style={{
            color:
              todayStats.totalFocusSeconds > 0
                ? "var(--ink-green-deep)"
                : "var(--ink-muted)",
          }}
          title={`Today: ${formatStudyDuration(todayStats.totalFocusSeconds)} studied across ${todayStats.completedRounds} completed round${todayStats.completedRounds === 1 ? "" : "s"}`}
        >
          {formatCompactStudyBadge(
            todayStats.totalFocusSeconds,
            todayStats.completedRounds
          )}
        </span>
      </div>

      {/* Countdown + hairline progress */}
      <div>
        <div
          className="text-center font-mono text-4xl font-bold tabular-nums"
          style={{ color: "var(--ink-primary)" }}
          aria-live="off"
        >
          {formatCountdownMMSS(remainingSeconds)}
        </div>
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--paper-rule)" }}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-label="Session progress"
        >
          <div
            className="h-full rounded-full transition-[width] duration-500"
            style={{ width: `${progress * 100}%`, backgroundColor: accent }}
          />
        </div>
        {isIdle && !isBreak && (
          <p
            className="mt-1.5 text-center text-[11px]"
            style={{ color: "var(--ink-muted)" }}
          >
            Auto-shrinks to corner while focusing.
          </p>
        )}
      </div>

      {/* Transport row */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {isIdle && (
          <button
            type="button"
            onClick={() => {
              void start();
            }}
            className="flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium hover:opacity-90"
            style={PRIMARY_BTN}
          >
            <Play className="h-3.5 w-3.5" />
            {isBreak ? "Start Break" : "Start Focus"}
          </button>
        )}

        {isRunning && (
          <button
            type="button"
            onClick={() => {
              void pause();
            }}
            className="flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium hover:opacity-90"
            style={PRIMARY_BTN}
          >
            <Pause className="h-3.5 w-3.5" />
            Pause
          </button>
        )}

        {isPaused && (
          <button
            type="button"
            onClick={() => {
              void resume();
            }}
            className="flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium hover:opacity-90"
            style={PRIMARY_BTN}
          >
            <Play className="h-3.5 w-3.5" />
            Resume
          </button>
        )}

        {canFinishEarly && (
          <button
            type="button"
            onClick={() => {
              void finishEarly();
            }}
            title={`Finish early & log ${formatStudyDuration(elapsedFocusSeconds)} to Hours Studied`}
            className="flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium hover:opacity-90"
            style={{
              backgroundColor: "var(--paper-bg)",
              borderColor: "var(--ink-green-deep)",
              color: "var(--ink-green-deep)",
            }}
          >
            <Check className="h-3.5 w-3.5" />
            Finish &amp; Log
          </button>
        )}

        {!isBreak && !isIdle && !canFinishEarly && (
          <span
            className="font-mono text-[11px]"
            style={{ color: "var(--ink-muted)" }}
            title={`Finish & Log enables after ${POMODORO_MIN_FINISH_EARLY_SECONDS}s`}
          >
            &lt;1m
          </span>
        )}

        {isBreak && !isIdle && (
          <button
            type="button"
            onClick={() => {
              void reset();
            }}
            className="flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium hover:opacity-90"
            style={SECONDARY_BTN}
          >
            <SkipForward className="h-3.5 w-3.5" />
            Skip Break
          </button>
        )}

        {!isBreak && !isIdle && (
          <button
            type="button"
            onClick={() => {
              void reset();
            }}
            title="Reset timer without logging"
            className="flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium hover:opacity-90"
            style={SECONDARY_BTN}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>

      {/* Focus tag */}
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={labelDraft}
          maxLength={60}
          onChange={(e) => setLabelDraft(e.target.value)}
          onKeyDown={(e) =>
            handleEnterOnlyKeyDown(e, commitLabel, () =>
              setLabelDraft(runtime.label)
            )
          }
          placeholder="Focus tag… (Enter)"
          aria-label="Focus tag"
          title={
            labelDirty
              ? "Press Enter to save tag · Esc to cancel"
              : "Optional focus tag (e.g. Reasoning); press Enter to save"
          }
          className="min-w-0 flex-1 rounded border px-2 py-1 text-xs focus:ring-1 focus:outline-none"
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
            aria-label="Clear focus tag"
            title="Clear focus tag"
            onClick={() => {
              setLabelDraft("");
              void saveLabel("");
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded border hover:opacity-85"
            style={{
              backgroundColor: "var(--paper-bg)",
              borderColor: "var(--paper-rule)",
              color: "var(--ink-secondary)",
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Durations */}
      <div className="space-y-2">
        <h3
          className="text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: "var(--ink-secondary)" }}
        >
          Durations
        </h3>
        <div className="flex flex-wrap gap-1">
          {DURATION_PRESETS.map((p) => {
            const active =
              runtime.focusMinutes === p.focus &&
              runtime.breakMinutes === p.breakMin;
            return (
              <button
                key={`${p.focus}/${p.breakMin}`}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  void saveCustomDurations(p.focus, p.breakMin);
                }}
                className="rounded border px-2 py-0.5 font-mono text-[11px] font-medium hover:opacity-90"
                style={{
                  backgroundColor: active
                    ? "var(--btn-primary-bg)"
                    : "var(--paper-elevated)",
                  borderColor: active
                    ? "var(--btn-primary-border)"
                    : "var(--paper-rule)",
                  color: active ? "var(--btn-primary-fg)" : "var(--ink-primary)",
                }}
              >
                {p.focus}/{p.breakMin}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5">
            <span style={{ color: "var(--ink-secondary)" }}>Focus</span>
            <input
              type="number"
              min={1}
              max={180}
              value={focusDraft}
              onChange={(e) => setFocusDraft(e.target.value)}
              onKeyDown={(e) =>
                handleEnterOnlyKeyDown(e, commitDurations, cancelDurations)
              }
              aria-label="Focus minutes"
              title="Enter to save · Esc to cancel"
              className={minuteInputClass}
              style={minuteInputStyle(focusDraft !== String(runtime.focusMinutes))}
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span style={{ color: "var(--ink-secondary)" }}>Break</span>
            <input
              type="number"
              min={1}
              max={180}
              value={breakDraft}
              onChange={(e) => setBreakDraft(e.target.value)}
              onKeyDown={(e) =>
                handleEnterOnlyKeyDown(e, commitDurations, cancelDurations)
              }
              aria-label="Break minutes"
              title="Enter to save · Esc to cancel"
              className={minuteInputClass}
              style={minuteInputStyle(breakDraft !== String(runtime.breakMinutes))}
            />
          </label>
          <span className="font-mono text-[11px]" style={{ color: "var(--ink-muted)" }}>
            min
          </span>
        </div>
      </div>

      {/* Toggles */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            void setAutoSwitch(!runtime.autoSwitch);
          }}
          aria-pressed={runtime.autoSwitch}
          title={
            runtime.autoSwitch
              ? "Auto Loop ON (Focus ↔ Break) — click for Timer Only"
              : "Timer Only ON (stops at 00:00) — click for Auto Loop"
          }
          className="flex h-7 items-center gap-1 rounded border px-2 font-mono text-[11px] hover:opacity-85"
          style={{
            backgroundColor: runtime.autoSwitch
              ? "var(--paper-elevated)"
              : "var(--paper-bg)",
            borderColor: runtime.autoSwitch
              ? "var(--ink-accent)"
              : "var(--paper-rule)",
            color: runtime.autoSwitch ? "var(--ink-primary)" : "var(--ink-muted)",
          }}
        >
          {runtime.autoSwitch ? (
            <>
              <Repeat className="h-3 w-3" />
              Loop
            </>
          ) : (
            <>
              <Timer className="h-3 w-3" />
              1×
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            void setSoundEnabled(!runtime.soundEnabled);
          }}
          aria-pressed={runtime.soundEnabled}
          title={runtime.soundEnabled ? "Sound chimes on" : "Sound muted"}
          className="flex h-7 items-center gap-1 rounded border px-2 font-mono text-[11px] hover:opacity-85"
          style={{
            backgroundColor: "var(--paper-bg)",
            borderColor: "var(--paper-rule)",
            color: runtime.soundEnabled
              ? "var(--ink-secondary)"
              : "var(--ink-muted)",
          }}
        >
          {runtime.soundEnabled ? (
            <>
              <Volume2 className="h-3 w-3" />
              Sound On
            </>
          ) : (
            <>
              <VolumeX className="h-3 w-3" />
              Muted
            </>
          )}
        </button>
      </div>
    </section>
  );
}
