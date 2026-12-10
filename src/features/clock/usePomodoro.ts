import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getPomodoroStatsForDate,
  listPomodoroSessionsForDate,
  recordCompletedPomodoroSession,
  softDeletePomodoroSession,
} from "../../db/repositories/pomodoroRepo";
import { getSetting, setSetting } from "../../db/repositories/settingsRepo";
import type {
  PomodoroCompletedEvent,
  PomodoroDayStats,
  PomodoroRuntimeState,
  PomodoroSession,
  PomodoroSoundStyle,
} from "../../db/types";
import { getTodayDateKey } from "../../shared/dateUtils";
import {
  playPomodoroEndChime,
  playPomodoroStartChime,
} from "../../shared/pomodoroAudio";
import {
  POMODORO_MIN_FINISH_EARLY_SECONDS,
  POMODORO_SETTINGS_KEYS,
  clampPomodoroMinutes,
  computeElapsedFocusSeconds,
  computeRemainingSeconds,
  normalizePomodoroSoundStyle,
} from "../../shared/pomodoroUtils";

const DEFAULT_RUNTIME: PomodoroRuntimeState = {
  status: "idle",
  phase: "focus",
  focusMinutes: 25,
  breakMinutes: 5,
  autoSwitch: true,
  soundEnabled: true,
  soundStyle: "desk-bell",
  label: "",
  plannedSeconds: 1500,
  phaseStartedEpochMs: null,
  targetEndEpochMs: null,
  pausedRemainingSec: null,
  startedAtIso: null,
};

interface PomodoroStartOutcome {
  state: PomodoroRuntimeState;
  playedNative: boolean;
}

const EMPTY_STATS: PomodoroDayStats = {
  totalFocusSeconds: 0,
  completedRounds: 0,
  partialSessions: 0,
};

const handledEventSounds = new Set<string>();

async function shouldPlaySoundInCurrentWindow(): Promise<boolean> {
  try {
    const label = getCurrentWindow().label;
    const widgetWin = await WebviewWindow.getByLabel("widget");
    const widgetVisible = widgetWin
      ? await widgetWin.isVisible().catch(() => false)
      : false;
    if (widgetVisible) {
      return label === "widget";
    }
    return label === "main";
  } catch {
    return typeof window !== "undefined";
  }
}

function parseBoolSetting(raw: string | null, fallback: boolean): boolean {
  if (raw === null) return fallback;
  return raw !== "0" && raw.toLowerCase() !== "false";
}

function parseMinutesSetting(raw: string | null, fallback: number): number {
  if (raw === null) return fallback;
  return clampPomodoroMinutes(Number(raw), fallback);
}

export interface UsePomodoroResult {
  runtime: PomodoroRuntimeState;
  remainingSeconds: number;
  elapsedFocusSeconds: number;
  canFinishEarly: boolean;
  todayStats: PomodoroDayStats;
  todaySessions: PomodoroSession[];
  loading: boolean;
  start: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  finishEarly: () => Promise<void>;
  reset: () => Promise<void>;
  saveCustomDurations: (focusMinutes: number, breakMinutes: number) => Promise<void>;
  saveLabel: (label: string) => Promise<void>;
  setAutoSwitch: (autoSwitch: boolean) => Promise<void>;
  setSoundEnabled: (soundEnabled: boolean) => Promise<void>;
  setSoundStyle: (soundStyle: PomodoroSoundStyle) => Promise<void>;
  previewSound: (
    cue?: "focus-start" | "focus-end",
    overrideStyle?: PomodoroSoundStyle
  ) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
}

export function usePomodoro(): UsePomodoroResult {
  const [runtime, setRuntime] = useState<PomodoroRuntimeState>(DEFAULT_RUNTIME);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [todayStats, setTodayStats] = useState<PomodoroDayStats>(EMPTY_STATS);
  const [todaySessions, setTodaySessions] = useState<PomodoroSession[]>([]);
  const [loading, setLoading] = useState(true);
  const activeDateRef = useRef<string>(getTodayDateKey());
  const nextPhaseTimerRef = useRef<number | null>(null);
  const hydratedOnceRef = useRef(false);

  const loadTodayLedger = useCallback(async () => {
    try {
      const todayKey = getTodayDateKey();
      activeDateRef.current = todayKey;
      const [stats, sessions] = await Promise.all([
        getPomodoroStatsForDate(todayKey),
        listPomodoroSessionsForDate(todayKey),
      ]);
      setTodayStats(stats);
      setTodaySessions(sessions);
    } catch (err) {
      console.error("Failed to load Pomodoro daily stats:", err);
    }
  }, []);

  const persistAndAckEvent = useCallback(
    async (ev: PomodoroCompletedEvent, playSoundIfLive: boolean) => {
      if (
        playSoundIfLive &&
        ev.soundEnabled &&
        !ev.playedNative &&
        !handledEventSounds.has(ev.sessionId)
      ) {
        handledEventSounds.add(ev.sessionId);
        if (handledEventSounds.size > 100) {
          const oldest = handledEventSounds.values().next().value;
          if (oldest) handledEventSounds.delete(oldest);
        }
        const allowed = await shouldPlaySoundInCurrentWindow();
        if (allowed) {
          playPomodoroEndChime(ev.mode, ev.soundStyle);
          if (ev.nextPhaseStarted) {
            if (nextPhaseTimerRef.current !== null) {
              window.clearTimeout(nextPhaseTimerRef.current);
            }
            const nextPhase = ev.mode === "focus" ? "break" : "focus";
            nextPhaseTimerRef.current = window.setTimeout(() => {
              nextPhaseTimerRef.current = null;
              playPomodoroStartChime(nextPhase, ev.soundStyle);
            }, 650);
          }
        }
      }

      if (ev.mode !== "focus") {
        return;
      }

      try {
        await recordCompletedPomodoroSession(ev);
      } catch (err) {
        console.error(
          "Failed to record Pomodoro session (left queued for retry):",
          err
        );
        return;
      }

      try {
        await invoke("pomodoro_ack_completed", {
          sessionIds: [ev.sessionId],
        });
      } catch (err) {
        console.error("Failed to acknowledge Pomodoro event:", err);
      }

      await loadTodayLedger();
    },
    [loadTodayLedger]
  );

  const syncPendingCompleted = useCallback(async () => {
    try {
      const pending = await invoke<PomodoroCompletedEvent[]>(
        "pomodoro_get_pending_completed"
      );
      if (pending.length === 0) return;

      const ackIds: string[] = [];
      for (const ev of pending) {
        if (ev.mode !== "focus") {
          ackIds.push(ev.sessionId);
          continue;
        }
        try {
          await recordCompletedPomodoroSession(ev);
          ackIds.push(ev.sessionId);
        } catch (err) {
          console.error("Retry-deferred Pomodoro save failed:", err);
        }
      }

      if (ackIds.length > 0) {
        await invoke("pomodoro_ack_completed", { sessionIds: ackIds });
        await loadTodayLedger();
      }
    } catch (err) {
      console.error("Failed to sync pending Pomodoro completions:", err);
    }
  }, [loadTodayLedger]);

  const hydrateConfigOnce = useCallback(async () => {
    try {
      const [
        focusRaw,
        breakRaw,
        autoRaw,
        soundRaw,
        styleRaw,
        labelRaw,
        currentRust,
      ] = await Promise.all([
        getSetting(POMODORO_SETTINGS_KEYS.FOCUS_MINUTES),
        getSetting(POMODORO_SETTINGS_KEYS.BREAK_MINUTES),
        getSetting(POMODORO_SETTINGS_KEYS.AUTO_SWITCH),
        getSetting(POMODORO_SETTINGS_KEYS.SOUND_ENABLED),
        getSetting(POMODORO_SETTINGS_KEYS.SOUND_STYLE),
        getSetting(POMODORO_SETTINGS_KEYS.LABEL),
        invoke<PomodoroRuntimeState>("pomodoro_get_state"),
      ]);

      const hasAnySavedSetting =
        focusRaw !== null ||
        breakRaw !== null ||
        autoRaw !== null ||
        soundRaw !== null ||
        styleRaw !== null ||
        labelRaw !== null;

      if (!hasAnySavedSetting) {
        setRuntime(currentRust);
        setNowMs(Date.now());
        return;
      }

      const next = await invoke<PomodoroRuntimeState>(
        "pomodoro_hydrate_config",
        {
          update: {
            focusMinutes:
              focusRaw !== null
                ? parseMinutesSetting(focusRaw, currentRust.focusMinutes)
                : null,
            breakMinutes:
              breakRaw !== null
                ? parseMinutesSetting(breakRaw, currentRust.breakMinutes)
                : null,
            autoSwitch:
              autoRaw !== null
                ? parseBoolSetting(autoRaw, currentRust.autoSwitch)
                : null,
            soundEnabled:
              soundRaw !== null
                ? parseBoolSetting(soundRaw, currentRust.soundEnabled)
                : null,
            soundStyle:
              styleRaw !== null ? normalizePomodoroSoundStyle(styleRaw) : null,
            label: labelRaw !== null ? labelRaw : null,
          },
        }
      );
      setRuntime(next);
      setNowMs(Date.now());
    } catch (err) {
      console.error("Failed to hydrate Pomodoro config:", err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      if (!hydratedOnceRef.current) {
        hydratedOnceRef.current = true;
        await hydrateConfigOnce();
      }
      await Promise.all([syncPendingCompleted(), loadTodayLedger()]);
      if (active) setLoading(false);
    }
    void bootstrap();
    return () => {
      active = false;
      if (nextPhaseTimerRef.current !== null) {
        window.clearTimeout(nextPhaseTimerRef.current);
        nextPhaseTimerRef.current = null;
      }
    };
  }, [hydrateConfigOnce, syncPendingCompleted, loadTodayLedger]);

  useEffect(() => {
    let disposed = false;
    let unlistenState: (() => void) | null = null;
    let unlistenCompleted: (() => void) | null = null;

    void listen<PomodoroRuntimeState>("pomodoro-state", (event) => {
      if (disposed) return;
      setRuntime(event.payload);
      setNowMs(Date.now());
    }).then((fn) => {
      if (disposed) fn();
      else unlistenState = fn;
    });

    void listen<PomodoroCompletedEvent>("pomodoro-completed", (event) => {
      if (disposed) return;
      void persistAndAckEvent(event.payload, true);
    }).then((fn) => {
      if (disposed) fn();
      else unlistenCompleted = fn;
    });

    return () => {
      disposed = true;
      unlistenState?.();
      unlistenCompleted?.();
    };
  }, [persistAndAckEvent]);

  useEffect(() => {
    if (runtime.status !== "running") return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [runtime.status]);

  useEffect(() => {
    const syncForegroundState = () => {
      void syncPendingCompleted();
      void invoke<PomodoroRuntimeState>("pomodoro_get_state")
        .then((next) => {
          setRuntime(next);
          setNowMs(Date.now());
        })
        .catch(() => {});
      const todayKey = getTodayDateKey();
      if (todayKey !== activeDateRef.current) {
        void loadTodayLedger();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        syncForegroundState();
      }
    };

    const rolloverCheckId = window.setInterval(() => {
      const todayKey = getTodayDateKey();
      if (todayKey !== activeDateRef.current) {
        void loadTodayLedger();
      }
    }, 30_000);

    window.addEventListener("focus", syncForegroundState);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(rolloverCheckId);
      window.removeEventListener("focus", syncForegroundState);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [syncPendingCompleted, loadTodayLedger]);

  useDbSubscription(["pomodoro"], () => {
    void loadTodayLedger();
  });

  const start = useCallback(async () => {
    try {
      const outcome = await invoke<PomodoroStartOutcome>("pomodoro_start");
      setRuntime(outcome.state);
      setNowMs(Date.now());
      if (outcome.state.soundEnabled && !outcome.playedNative) {
        playPomodoroStartChime(outcome.state.phase, outcome.state.soundStyle);
      }
    } catch (err) {
      console.error("Failed to start Pomodoro:", err);
    }
  }, []);

  const pause = useCallback(async () => {
    try {
      const next = await invoke<PomodoroRuntimeState>("pomodoro_pause");
      setRuntime(next);
      setNowMs(Date.now());
    } catch (err) {
      console.error("Failed to pause Pomodoro:", err);
    }
  }, []);

  const resume = useCallback(async () => {
    try {
      const next = await invoke<PomodoroRuntimeState>("pomodoro_resume");
      setRuntime(next);
      setNowMs(Date.now());
    } catch (err) {
      console.error("Failed to resume Pomodoro:", err);
    }
  }, []);

  const finishEarly = useCallback(async () => {
    try {
      const next = await invoke<PomodoroRuntimeState>("pomodoro_finish_early");
      setRuntime(next);
      setNowMs(Date.now());
      await syncPendingCompleted();
    } catch (err) {
      console.error("Failed to finish Pomodoro early:", err);
    }
  }, [syncPendingCompleted]);

  const reset = useCallback(async () => {
    try {
      const next = await invoke<PomodoroRuntimeState>("pomodoro_reset");
      setRuntime(next);
      setNowMs(Date.now());
    } catch (err) {
      console.error("Failed to reset Pomodoro:", err);
    }
  }, []);

  const saveCustomDurations = useCallback(
    async (rawFocus: number, rawBreak: number) => {
      const focusMinutes = clampPomodoroMinutes(rawFocus, runtime.focusMinutes);
      const breakMinutes = clampPomodoroMinutes(rawBreak, runtime.breakMinutes);
      try {
        const next = await invoke<PomodoroRuntimeState>("pomodoro_set_config", {
          update: { focusMinutes, breakMinutes },
        });
        setRuntime(next);
        setNowMs(Date.now());
        await Promise.all([
          setSetting(POMODORO_SETTINGS_KEYS.FOCUS_MINUTES, String(focusMinutes)),
          setSetting(POMODORO_SETTINGS_KEYS.BREAK_MINUTES, String(breakMinutes)),
        ]);
      } catch (err) {
        console.error("Failed to save Pomodoro durations:", err);
      }
    },
    [runtime.focusMinutes, runtime.breakMinutes]
  );

  const saveLabel = useCallback(async (rawLabel: string) => {
    const clean = rawLabel.trim();
    try {
      const next = await invoke<PomodoroRuntimeState>("pomodoro_set_config", {
        update: { label: clean },
      });
      setRuntime(next);
      await setSetting(POMODORO_SETTINGS_KEYS.LABEL, clean);
    } catch (err) {
      console.error("Failed to save Pomodoro label:", err);
    }
  }, []);

  const setAutoSwitch = useCallback(async (autoSwitch: boolean) => {
    try {
      const next = await invoke<PomodoroRuntimeState>("pomodoro_set_config", {
        update: { autoSwitch },
      });
      setRuntime(next);
      await setSetting(
        POMODORO_SETTINGS_KEYS.AUTO_SWITCH,
        autoSwitch ? "1" : "0"
      );
    } catch (err) {
      console.error("Failed to toggle Pomodoro auto-switch:", err);
    }
  }, []);

  const setSoundEnabled = useCallback(async (soundEnabled: boolean) => {
    try {
      const next = await invoke<PomodoroRuntimeState>("pomodoro_set_config", {
        update: { soundEnabled },
      });
      setRuntime(next);
      await setSetting(
        POMODORO_SETTINGS_KEYS.SOUND_ENABLED,
        soundEnabled ? "1" : "0"
      );
    } catch (err) {
      console.error("Failed to toggle Pomodoro sound:", err);
    }
  }, []);

  const previewSound = useCallback(
    async (
      cue: "focus-start" | "focus-end" = "focus-end",
      overrideStyle?: PomodoroSoundStyle
    ) => {
      const style = overrideStyle ?? runtime.soundStyle;
      try {
        const playedNative = await invoke<boolean>("pomodoro_preview_sound", {
          style,
          cue,
        });
        if (!playedNative) {
          if (cue === "focus-start") playPomodoroStartChime("focus", style);
          else playPomodoroEndChime("focus", style);
        }
      } catch (err) {
        console.error("Failed to preview Pomodoro bell:", err);
        if (cue === "focus-start") playPomodoroStartChime("focus", style);
        else playPomodoroEndChime("focus", style);
      }
    },
    [runtime.soundStyle]
  );

  const setSoundStyle = useCallback(
    async (soundStyle: PomodoroSoundStyle) => {
      try {
        const next = await invoke<PomodoroRuntimeState>("pomodoro_set_config", {
          update: { soundStyle },
        });
        setRuntime(next);
        await setSetting(POMODORO_SETTINGS_KEYS.SOUND_STYLE, soundStyle);
        await previewSound("focus-end", soundStyle);
      } catch (err) {
        console.error("Failed to update Pomodoro bell style:", err);
      }
    },
    [previewSound]
  );

  const deleteSession = useCallback(async (id: string) => {
    try {
      await softDeletePomodoroSession(id);
    } catch (err) {
      console.error("Failed to delete Pomodoro session:", err);
    }
  }, []);

  const remainingSeconds = computeRemainingSeconds(runtime, nowMs);
  const elapsedFocusSeconds = computeElapsedFocusSeconds(runtime, nowMs);
  const canFinishEarly =
    runtime.phase === "focus" &&
    runtime.status !== "idle" &&
    elapsedFocusSeconds >= POMODORO_MIN_FINISH_EARLY_SECONDS;

  return {
    runtime,
    remainingSeconds,
    elapsedFocusSeconds,
    canFinishEarly,
    todayStats,
    todaySessions,
    loading,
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
  };
}
