import { useEffect, useState } from "react";
import {
  Check,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import { handleEnterOnlyKeyDown } from "../../shared/enterSave";
import {
  POMODORO_MIN_FINISH_EARLY_SECONDS,
  formatCompactStudyBadge,
  formatCountdownMMSS,
  formatStudyDuration,
} from "../../shared/pomodoroUtils";
import type { UsePomodoroResult } from "../clock/usePomodoro";

interface PomodoroMiniBarProps {
  pomodoro: UsePomodoroResult;
}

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
    saveLabel,
    setAutoSwitch,
    setSoundEnabled,
  } = pomodoro;

  const [labelDraft, setLabelDraft] = useState(runtime.label);

  useEffect(() => {
    setLabelDraft(runtime.label);
  }, [runtime.label]);

  const labelDirty = labelDraft.trim() !== runtime.label;
  const isRunning = runtime.status === "running";
  const isPaused = runtime.status === "paused";
  const isBreak = runtime.phase === "break";

  const commitLabel = () => {
    void saveLabel(labelDraft);
  };

  return (
    <section
      aria-label="Pomodoro timer bar"
      className="shrink-0 space-y-1.5 border-b px-3 py-2"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      {/* Row 1: Phase Pill + Inline Focus Tag + Hours Studied & Rounds Badge */}
      <div className="flex items-center gap-1.5">
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
          style={{
            backgroundColor: "var(--paper-bg)",
            borderColor: isBreak
              ? "var(--ink-green-deep)"
              : isRunning
                ? "var(--ink-accent)"
                : "var(--paper-rule-strong)",
            color: isBreak
              ? "var(--ink-green-deep)"
              : isRunning
                ? "var(--ink-accent)"
                : "var(--ink-secondary)",
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: isRunning
                ? isBreak
                  ? "var(--ink-green-deep)"
                  : "var(--ink-accent)"
                : isPaused
                  ? "var(--ink-neutral)"
                  : "var(--ink-muted)",
            }}
          />
          {runtime.phase === "focus" ? "Focus" : "Break"}
        </span>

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
          title={
            labelDirty
              ? "Press Enter to save tag · Esc to cancel"
              : "Type optional focus tag (e.g. Reasoning) and press Enter"
          }
          className="min-w-0 flex-1 rounded border px-1.5 py-0.5 text-xs focus:outline-none focus:ring-1"
          style={{
            backgroundColor: "var(--paper-bg)",
            borderColor: labelDirty
              ? "var(--ink-accent)"
              : "var(--paper-rule)",
            color: "var(--ink-primary)",
            ["--tw-ring-color" as string]: "var(--ink-accent)",
          }}
        />

        <span
          className="shrink-0 font-mono text-[10px] font-medium tabular-nums"
          style={{
            color:
              todayStats.totalFocusSeconds > 0
                ? "var(--ink-green-deep)"
                : "var(--ink-muted)",
          }}
          title={`Today: ${formatStudyDuration(todayStats.totalFocusSeconds)} studied across ${todayStats.completedRounds} completed Pomodoro round${todayStats.completedRounds === 1 ? "" : "s"}`}
        >
          {formatCompactStudyBadge(
            todayStats.totalFocusSeconds,
            todayStats.completedRounds
          )}
        </span>
      </div>

      {/* Row 2: Live MM:SS Countdown + Quick Controls */}
      <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
        <div className="flex items-baseline gap-1.5">
          <span
            className="font-mono text-lg font-bold tracking-tight tabular-nums"
            style={{ color: "var(--ink-primary)" }}
          >
            {formatCountdownMMSS(remainingSeconds)}
          </span>
          <span
            className="font-mono text-[10px]"
            style={{ color: "var(--ink-muted)" }}
            title="Saved Focus / Break minutes"
          >
            {runtime.focusMinutes}/{runtime.breakMinutes}m
          </span>
        </div>

        <div className="flex items-center gap-1">
          {runtime.status === "idle" && (
            <button
              type="button"
              onClick={() => {
                void start();
              }}
              className="flex h-6 items-center gap-1 rounded border px-2 font-sans text-[11px] font-medium hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-primary-bg)",
                borderColor: "var(--btn-primary-border)",
                color: "var(--btn-primary-fg)",
              }}
            >
              <Play className="h-3 w-3" />
              Start
            </button>
          )}

          {isRunning && (
            <button
              type="button"
              onClick={() => {
                void pause();
              }}
              className="flex h-6 items-center gap-1 rounded border px-2 font-sans text-[11px] font-medium hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-primary-bg)",
                borderColor: "var(--btn-primary-border)",
                color: "var(--btn-primary-fg)",
              }}
            >
              <Pause className="h-3 w-3" />
              Pause
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={() => {
                void resume();
              }}
              className="flex h-6 items-center gap-1 rounded border px-2 font-sans text-[11px] font-medium hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-primary-bg)",
                borderColor: "var(--btn-primary-border)",
                color: "var(--btn-primary-fg)",
              }}
            >
              <Play className="h-3 w-3" />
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
              className="flex h-6 items-center gap-0.5 rounded border px-1.5 font-mono text-[10px] font-semibold hover:opacity-90"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--ink-green-deep)",
                color: "var(--ink-green-deep)",
              }}
            >
              <Check className="h-3 w-3" />
              Log
            </button>
          )}

          {runtime.phase === "focus" &&
            runtime.status !== "idle" &&
            !canFinishEarly && (
              <span
                className="font-mono text-[9px]"
                style={{ color: "var(--ink-muted)" }}
                title={`Finish & Log enables after ${POMODORO_MIN_FINISH_EARLY_SECONDS}s`}
              >
                &lt;1m
              </span>
            )}

          {runtime.status !== "idle" && (
            <button
              type="button"
              onClick={() => {
                void reset();
              }}
              title="Reset timer without logging"
              aria-label="Reset timer"
              className="flex h-6 w-6 items-center justify-center rounded border hover:opacity-85"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: "var(--paper-rule)",
                color: "var(--ink-secondary)",
              }}
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}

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
            className="flex h-6 items-center gap-0.5 rounded border px-1.5 font-mono text-[10px] hover:opacity-85"
            style={{
              backgroundColor: runtime.autoSwitch
                ? "var(--paper-elevated)"
                : "var(--paper-bg)",
              borderColor: runtime.autoSwitch
                ? "var(--ink-accent)"
                : "var(--paper-rule)",
              color: runtime.autoSwitch
                ? "var(--ink-primary)"
                : "var(--ink-muted)",
            }}
          >
            {runtime.autoSwitch ? (
              <>
                <Repeat className="h-2.5 w-2.5" />
                Loop
              </>
            ) : (
              <>
                <Timer className="h-2.5 w-2.5" />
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
            title={runtime.soundEnabled ? "Sound chimes On" : "Sound muted"}
            aria-label={runtime.soundEnabled ? "Mute timer sound" : "Unmute timer sound"}
            className="flex h-6 w-6 items-center justify-center rounded border hover:opacity-85"
            style={{
              backgroundColor: "var(--paper-bg)",
              borderColor: "var(--paper-rule)",
              color: runtime.soundEnabled
                ? "var(--ink-secondary)"
                : "var(--ink-muted)",
            }}
          >
            {runtime.soundEnabled ? (
              <Volume2 className="h-3 w-3" />
            ) : (
              <VolumeX className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
