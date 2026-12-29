use crate::pomodoro_audio::{self, PomodoroSoundStyle, SoundCue};
use chrono::{Local, Utc};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::Emitter;
use uuid::Uuid;

pub const POMODORO_STATE_EVENT: &str = "pomodoro-state";
pub const POMODORO_COMPLETED_EVENT: &str = "pomodoro-completed";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PomodoroMode {
    Focus,
    Break,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PomodoroStatus {
    Idle,
    Running,
    Paused,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PomodoroRuntimeState {
    pub status: PomodoroStatus,
    pub phase: PomodoroMode,
    pub focus_minutes: u32,
    pub break_minutes: u32,
    pub auto_switch: bool,
    pub sound_enabled: bool,
    pub sound_style: PomodoroSoundStyle,
    pub label: String,
    pub planned_seconds: u32,
    pub phase_started_epoch_ms: Option<i64>,
    pub target_end_epoch_ms: Option<i64>,
    pub paused_remaining_sec: Option<u32>,
    pub started_at_iso: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PomodoroCompletedEvent {
    pub session_id: String,
    pub log_date: String,
    pub mode: PomodoroMode,
    pub label: String,
    pub planned_seconds: u32,
    pub actual_seconds: u32,
    pub completed_full_round: bool,
    pub started_at: String,
    pub ended_at: String,
    pub next_phase_started: bool,
    pub sound_enabled: bool,
    pub sound_style: PomodoroSoundStyle,
    pub played_native: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PomodoroStartOutcome {
    pub state: PomodoroRuntimeState,
    pub played_native: bool,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PomodoroConfigUpdate {
    pub focus_minutes: Option<u32>,
    pub break_minutes: Option<u32>,
    pub auto_switch: Option<bool>,
    pub sound_enabled: Option<bool>,
    pub sound_style: Option<PomodoroSoundStyle>,
    pub label: Option<String>,
}

struct InnerPomodoro {
    runtime: PomodoroRuntimeState,
    hydrated_from_settings: bool,
    pending_completed: Vec<PomodoroCompletedEvent>,
}

#[derive(Clone)]
pub struct PomodoroManager {
    inner: Arc<Mutex<InnerPomodoro>>,
}

pub fn clamp_minutes(raw: u32) -> u32 {
    raw.clamp(1, 180)
}

fn phase_duration_seconds(runtime: &PomodoroRuntimeState) -> u32 {
    let mins = match runtime.phase {
        PomodoroMode::Focus => clamp_minutes(runtime.focus_minutes),
        PomodoroMode::Break => clamp_minutes(runtime.break_minutes),
    };
    mins * 60
}

fn compute_remaining_sec(runtime: &PomodoroRuntimeState, now_ms: i64) -> u32 {
    let live_cap = phase_duration_seconds(runtime);
    // Active sessions are capped by what was planned when they started, so
    // editing durations mid-session never warps the countdown.
    let cap = match runtime.status {
        PomodoroStatus::Idle => live_cap,
        _ if runtime.planned_seconds > 0 => runtime.planned_seconds,
        _ => live_cap,
    };
    match runtime.status {
        PomodoroStatus::Running => match runtime.target_end_epoch_ms {
            Some(target) if target > now_ms => {
                let secs = (target - now_ms + 999) / 1000;
                (secs.min(cap as i64)) as u32
            }
            Some(_) => 0,
            None => cap,
        },
        PomodoroStatus::Paused => runtime.paused_remaining_sec.unwrap_or(cap).min(cap),
        PomodoroStatus::Idle => cap,
    }
}

fn now_epoch_ms() -> i64 {
    Utc::now().timestamp_millis()
}

fn local_date_key_now() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn utc_iso_now() -> String {
    Utc::now().to_rfc3339()
}

impl Default for PomodoroManager {
    fn default() -> Self {
        Self::new()
    }
}

impl PomodoroManager {
    pub fn new() -> Self {
        let focus_minutes = 25;
        let runtime = PomodoroRuntimeState {
            status: PomodoroStatus::Idle,
            phase: PomodoroMode::Focus,
            focus_minutes,
            break_minutes: 5,
            auto_switch: true,
            sound_enabled: true,
            sound_style: PomodoroSoundStyle::DeskBell,
            label: String::new(),
            planned_seconds: focus_minutes * 60,
            phase_started_epoch_ms: None,
            target_end_epoch_ms: None,
            paused_remaining_sec: None,
            started_at_iso: None,
        };
        Self {
            inner: Arc::new(Mutex::new(InnerPomodoro {
                runtime,
                hydrated_from_settings: false,
                pending_completed: Vec::new(),
            })),
        }
    }

    pub fn get_state(&self) -> PomodoroRuntimeState {
        let guard = self.inner.lock().expect("pomodoro mutex poisoned");
        guard.runtime.clone()
    }

    fn apply_config_update(runtime: &mut PomodoroRuntimeState, update: PomodoroConfigUpdate) {
        if let Some(focus) = update.focus_minutes {
            runtime.focus_minutes = clamp_minutes(focus);
        }
        if let Some(brk) = update.break_minutes {
            runtime.break_minutes = clamp_minutes(brk);
        }
        if let Some(auto_switch) = update.auto_switch {
            runtime.auto_switch = auto_switch;
        }
        if let Some(sound_enabled) = update.sound_enabled {
            runtime.sound_enabled = sound_enabled;
        }
        if let Some(sound_style) = update.sound_style {
            runtime.sound_style = sound_style;
        }
        if let Some(label) = update.label {
            runtime.label = label.trim().to_string();
        }
        if runtime.status == PomodoroStatus::Idle {
            runtime.planned_seconds = phase_duration_seconds(runtime);
        }
    }

    pub fn hydrate_config(&self, update: PomodoroConfigUpdate) -> (PomodoroRuntimeState, bool) {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        if guard.hydrated_from_settings || guard.runtime.status != PomodoroStatus::Idle {
            guard.hydrated_from_settings = true;
            return (guard.runtime.clone(), false);
        }
        Self::apply_config_update(&mut guard.runtime, update);
        guard.hydrated_from_settings = true;
        (guard.runtime.clone(), true)
    }

    pub fn set_config(&self, update: PomodoroConfigUpdate) -> PomodoroRuntimeState {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        Self::apply_config_update(&mut guard.runtime, update);
        guard.hydrated_from_settings = true;
        guard.runtime.clone()
    }

    #[cfg(test)]
    pub fn start_with_clock(&self, now_ms: i64, now_iso: String) -> PomodoroRuntimeState {
        self.start_with_clock_outcome(now_ms, now_iso).0
    }

    /// Returns `(state, started_fresh)`; `started_fresh` is true only for Idle -> Running.
    pub fn start_with_clock_outcome(
        &self,
        now_ms: i64,
        now_iso: String,
    ) -> (PomodoroRuntimeState, bool) {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        let mut started_fresh = false;
        if guard.runtime.status == PomodoroStatus::Paused {
            let rem = guard
                .runtime
                .paused_remaining_sec
                .unwrap_or_else(|| phase_duration_seconds(&guard.runtime))
                .max(1);
            guard.runtime.status = PomodoroStatus::Running;
            guard.runtime.target_end_epoch_ms = Some(now_ms + (rem as i64) * 1000);
            guard.runtime.paused_remaining_sec = None;
            return (guard.runtime.clone(), false);
        }

        if guard.runtime.status == PomodoroStatus::Idle {
            started_fresh = true;
            let planned = phase_duration_seconds(&guard.runtime);
            guard.runtime.status = PomodoroStatus::Running;
            guard.runtime.planned_seconds = planned;
            guard.runtime.phase_started_epoch_ms = Some(now_ms);
            guard.runtime.target_end_epoch_ms = Some(now_ms + (planned as i64) * 1000);
            guard.runtime.paused_remaining_sec = None;
            guard.runtime.started_at_iso = Some(now_iso);
        }
        (guard.runtime.clone(), started_fresh)
    }

    pub fn pause_with_clock(&self, now_ms: i64) -> PomodoroRuntimeState {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        if guard.runtime.status == PomodoroStatus::Running {
            let rem = compute_remaining_sec(&guard.runtime, now_ms).max(1);
            guard.runtime.status = PomodoroStatus::Paused;
            guard.runtime.paused_remaining_sec = Some(rem);
            guard.runtime.target_end_epoch_ms = None;
        }
        guard.runtime.clone()
    }

    pub fn resume_with_clock(&self, now_ms: i64) -> PomodoroRuntimeState {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        if guard.runtime.status == PomodoroStatus::Paused {
            let rem = guard
                .runtime
                .paused_remaining_sec
                .unwrap_or_else(|| phase_duration_seconds(&guard.runtime))
                .max(1);
            guard.runtime.status = PomodoroStatus::Running;
            guard.runtime.target_end_epoch_ms = Some(now_ms + (rem as i64) * 1000);
            guard.runtime.paused_remaining_sec = None;
        }
        guard.runtime.clone()
    }

    pub fn reset(&self) -> PomodoroRuntimeState {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        guard.runtime.status = PomodoroStatus::Idle;
        guard.runtime.phase = PomodoroMode::Focus;
        guard.runtime.planned_seconds = phase_duration_seconds(&guard.runtime);
        guard.runtime.phase_started_epoch_ms = None;
        guard.runtime.target_end_epoch_ms = None;
        guard.runtime.paused_remaining_sec = None;
        guard.runtime.started_at_iso = None;
        guard.runtime.clone()
    }

    pub fn finish_early_with_clock(
        &self,
        now_ms: i64,
        now_iso: String,
        log_date: String,
    ) -> (PomodoroRuntimeState, Option<PomodoroCompletedEvent>) {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        if guard.runtime.status == PomodoroStatus::Idle
            || guard.runtime.phase != PomodoroMode::Focus
        {
            guard.runtime.status = PomodoroStatus::Idle;
            guard.runtime.phase = PomodoroMode::Focus;
            guard.runtime.planned_seconds = phase_duration_seconds(&guard.runtime);
            guard.runtime.phase_started_epoch_ms = None;
            guard.runtime.target_end_epoch_ms = None;
            guard.runtime.paused_remaining_sec = None;
            guard.runtime.started_at_iso = None;
            return (guard.runtime.clone(), None);
        }

        let remaining = compute_remaining_sec(&guard.runtime, now_ms);
        let actual_seconds = guard.runtime.planned_seconds.saturating_sub(remaining);
        let event = if actual_seconds >= 60 {
            let started_at = guard
                .runtime
                .started_at_iso
                .clone()
                .unwrap_or_else(|| now_iso.clone());
            let completed_full_round = remaining == 0;
            let ev = PomodoroCompletedEvent {
                session_id: Uuid::new_v4().to_string(),
                log_date,
                mode: PomodoroMode::Focus,
                label: guard.runtime.label.clone(),
                planned_seconds: guard.runtime.planned_seconds,
                actual_seconds,
                completed_full_round,
                started_at,
                ended_at: now_iso,
                next_phase_started: false,
                sound_enabled: guard.runtime.sound_enabled,
                sound_style: guard.runtime.sound_style,
                played_native: false,
            };
            guard.pending_completed.push(ev.clone());
            if guard.pending_completed.len() > 200 {
                let drop_count = guard.pending_completed.len() - 200;
                guard.pending_completed.drain(0..drop_count);
            }
            Some(ev)
        } else {
            None
        };

        guard.runtime.status = PomodoroStatus::Idle;
        guard.runtime.phase = PomodoroMode::Focus;
        guard.runtime.planned_seconds = phase_duration_seconds(&guard.runtime);
        guard.runtime.phase_started_epoch_ms = None;
        guard.runtime.target_end_epoch_ms = None;
        guard.runtime.paused_remaining_sec = None;
        guard.runtime.started_at_iso = None;

        (guard.runtime.clone(), event)
    }

    pub fn tick_with_clock(
        &self,
        now_ms: i64,
        now_iso: String,
        log_date: String,
    ) -> Option<(PomodoroRuntimeState, PomodoroCompletedEvent)> {
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        if guard.runtime.status != PomodoroStatus::Running {
            return None;
        }
        let target_ms = guard.runtime.target_end_epoch_ms?;
        if now_ms < target_ms {
            return None;
        }

        let finished_mode = guard.runtime.phase;
        let planned_seconds = guard.runtime.planned_seconds;
        let started_at = guard
            .runtime
            .started_at_iso
            .clone()
            .unwrap_or_else(|| now_iso.clone());

        let auto_switch = guard.runtime.auto_switch;
        let next_phase_started = if auto_switch {
            let next_phase = match finished_mode {
                PomodoroMode::Focus => PomodoroMode::Break,
                PomodoroMode::Break => PomodoroMode::Focus,
            };
            guard.runtime.phase = next_phase;
            let next_planned = phase_duration_seconds(&guard.runtime);
            guard.runtime.status = PomodoroStatus::Running;
            guard.runtime.planned_seconds = next_planned;
            guard.runtime.phase_started_epoch_ms = Some(now_ms);
            guard.runtime.target_end_epoch_ms = Some(now_ms + (next_planned as i64) * 1000);
            guard.runtime.paused_remaining_sec = None;
            guard.runtime.started_at_iso = Some(now_iso.clone());
            true
        } else {
            guard.runtime.status = PomodoroStatus::Idle;
            guard.runtime.phase = PomodoroMode::Focus;
            guard.runtime.planned_seconds = phase_duration_seconds(&guard.runtime);
            guard.runtime.phase_started_epoch_ms = None;
            guard.runtime.target_end_epoch_ms = None;
            guard.runtime.paused_remaining_sec = None;
            guard.runtime.started_at_iso = None;
            false
        };

        let ev = PomodoroCompletedEvent {
            session_id: Uuid::new_v4().to_string(),
            log_date,
            mode: finished_mode,
            label: guard.runtime.label.clone(),
            planned_seconds,
            actual_seconds: planned_seconds,
            completed_full_round: finished_mode == PomodoroMode::Focus,
            started_at,
            ended_at: now_iso,
            next_phase_started,
            sound_enabled: guard.runtime.sound_enabled,
            sound_style: guard.runtime.sound_style,
            played_native: false,
        };

        if finished_mode == PomodoroMode::Focus {
            guard.pending_completed.push(ev.clone());
            if guard.pending_completed.len() > 200 {
                let drop_count = guard.pending_completed.len() - 200;
                guard.pending_completed.drain(0..drop_count);
            }
        }

        Some((guard.runtime.clone(), ev))
    }

    pub fn get_pending_completed(&self) -> Vec<PomodoroCompletedEvent> {
        let guard = self.inner.lock().expect("pomodoro mutex poisoned");
        guard.pending_completed.clone()
    }

    pub fn ack_completed(&self, session_ids: &[String]) {
        if session_ids.is_empty() {
            return;
        }
        let mut guard = self.inner.lock().expect("pomodoro mutex poisoned");
        guard
            .pending_completed
            .retain(|item| !session_ids.iter().any(|id| id == &item.session_id));
    }
}

fn emit_state(app: &tauri::AppHandle, state: &PomodoroRuntimeState) {
    let _ = app.emit(POMODORO_STATE_EVENT, state);
}

fn emit_completed(app: &tauri::AppHandle, ev: &PomodoroCompletedEvent) {
    let _ = app.emit(POMODORO_COMPLETED_EVENT, ev);
}

pub fn spawn_background_watcher(app: tauri::AppHandle, manager: PomodoroManager) {
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_millis(250));
        if let Some((next_state, mut completed)) =
            manager.tick_with_clock(now_epoch_ms(), utc_iso_now(), local_date_key_now())
        {
            if completed.sound_enabled {
                let cue = match (completed.mode, completed.next_phase_started) {
                    (PomodoroMode::Focus, true) => SoundCue::FocusEndAutoBreak,
                    (PomodoroMode::Focus, false) => SoundCue::FocusEnd,
                    (PomodoroMode::Break, _) => SoundCue::BreakEndAutoFocus,
                };
                completed.played_native = pomodoro_audio::play_cue(completed.sound_style, cue);
            }
            emit_state(&app, &next_state);
            emit_completed(&app, &completed);
        }
    });
}

#[tauri::command]
pub fn pomodoro_get_state(
    manager: tauri::State<'_, PomodoroManager>,
) -> PomodoroRuntimeState {
    manager.get_state()
}

#[tauri::command]
pub fn pomodoro_hydrate_config(
    app: tauri::AppHandle,
    manager: tauri::State<'_, PomodoroManager>,
    update: PomodoroConfigUpdate,
) -> PomodoroRuntimeState {
    let (next, changed) = manager.hydrate_config(update);
    if changed {
        emit_state(&app, &next);
    }
    next
}

#[tauri::command]
pub fn pomodoro_set_config(
    app: tauri::AppHandle,
    manager: tauri::State<'_, PomodoroManager>,
    update: PomodoroConfigUpdate,
) -> PomodoroRuntimeState {
    if update.sound_enabled == Some(false) {
        pomodoro_audio::stop_audio();
    }
    let next = manager.set_config(update);
    emit_state(&app, &next);
    next
}

#[tauri::command]
pub fn pomodoro_start(
    app: tauri::AppHandle,
    manager: tauri::State<'_, PomodoroManager>,
) -> PomodoroStartOutcome {
    let (next, started_fresh) = manager.start_with_clock_outcome(now_epoch_ms(), utc_iso_now());
    let played_native = if started_fresh && next.sound_enabled {
        let cue = match next.phase {
            PomodoroMode::Focus => SoundCue::FocusStart,
            PomodoroMode::Break => SoundCue::BreakStart,
        };
        pomodoro_audio::play_cue(next.sound_style, cue)
    } else {
        false
    };
    emit_state(&app, &next);
    PomodoroStartOutcome {
        state: next,
        played_native,
    }
}

#[tauri::command]
pub fn pomodoro_preview_sound(style: PomodoroSoundStyle, cue: SoundCue) -> bool {
    pomodoro_audio::play_cue(style, cue)
}

#[tauri::command]
pub fn pomodoro_pause(
    app: tauri::AppHandle,
    manager: tauri::State<'_, PomodoroManager>,
) -> PomodoroRuntimeState {
    let next = manager.pause_with_clock(now_epoch_ms());
    emit_state(&app, &next);
    next
}

#[tauri::command]
pub fn pomodoro_resume(
    app: tauri::AppHandle,
    manager: tauri::State<'_, PomodoroManager>,
) -> PomodoroRuntimeState {
    let next = manager.resume_with_clock(now_epoch_ms());
    emit_state(&app, &next);
    next
}

#[tauri::command]
pub fn pomodoro_finish_early(
    app: tauri::AppHandle,
    manager: tauri::State<'_, PomodoroManager>,
) -> PomodoroRuntimeState {
    let (next, completed) =
        manager.finish_early_with_clock(now_epoch_ms(), utc_iso_now(), local_date_key_now());
    emit_state(&app, &next);
    if let Some(mut ev) = completed {
        if ev.sound_enabled {
            ev.played_native =
                pomodoro_audio::play_cue(ev.sound_style, SoundCue::FinishEarlyLog);
        }
        emit_completed(&app, &ev);
    }
    next
}

#[tauri::command]
pub fn pomodoro_reset(
    app: tauri::AppHandle,
    manager: tauri::State<'_, PomodoroManager>,
) -> PomodoroRuntimeState {
    let next = manager.reset();
    emit_state(&app, &next);
    next
}

#[tauri::command]
pub fn pomodoro_get_pending_completed(
    manager: tauri::State<'_, PomodoroManager>,
) -> Vec<PomodoroCompletedEvent> {
    manager.get_pending_completed()
}

#[tauri::command]
pub fn pomodoro_ack_completed(
    manager: tauri::State<'_, PomodoroManager>,
    session_ids: Vec<String>,
) {
    manager.ack_completed(&session_ids);
}

#[cfg(test)]
mod tests {
    use super::{PomodoroConfigUpdate, PomodoroManager, PomodoroMode, PomodoroStatus};

    #[test]
    fn custom_durations_persist_and_clamps_bounds() {
        let mgr = PomodoroManager::new();
        let updated = mgr.set_config(PomodoroConfigUpdate {
            focus_minutes: Some(50),
            break_minutes: Some(12),
            auto_switch: Some(false),
            sound_enabled: Some(true),
            label: Some("  Reasoning  ".to_string()),
            ..Default::default()
        });
        assert_eq!(updated.focus_minutes, 50);
        assert_eq!(updated.break_minutes, 12);
        assert!(!updated.auto_switch);
        assert_eq!(updated.label, "Reasoning");
        assert_eq!(updated.planned_seconds, 3000);
    }

    #[test]
    fn finish_early_logs_partial_seconds_only_when_at_least_60s() {
        let mgr = PomodoroManager::new();
        mgr.set_config(PomodoroConfigUpdate {
            focus_minutes: Some(50),
            label: Some("Reasoning".to_string()),
            ..Default::default()
        });
        mgr.start_with_clock(1_000_000, "2026-12-10T05:00:00Z".to_string());

        // Pause after 32m (1920s elapsed -> 1080s left)
        let paused = mgr.pause_with_clock(1_000_000 + 1_920_000);
        assert_eq!(paused.status, PomodoroStatus::Paused);
        assert_eq!(paused.paused_remaining_sec, Some(1080));

        // Resume 5 minutes later; finish immediately (still 1080s left -> 1920s elapsed, NOT 37m!)
        mgr.resume_with_clock(1_000_000 + 2_220_000);
        let (reset_state, completed) = mgr.finish_early_with_clock(
            1_000_000 + 2_220_000,
            "2026-12-10T05:37:00Z".to_string(),
            "2026-12-10".to_string(),
        );
        assert_eq!(reset_state.status, PomodoroStatus::Idle);
        let ev = completed.expect("partial session >= 60s should emit completion");
        assert_eq!(ev.actual_seconds, 1920);
        assert!(!ev.completed_full_round);
        assert_eq!(ev.label, "Reasoning");

        // Accidental < 60s finish early is ignored
        mgr.start_with_clock(2_000_000, "2026-12-10T06:00:00Z".to_string());
        let (_idle, too_short) = mgr.finish_early_with_clock(
            2_030_000,
            "2026-12-10T06:00:30Z".to_string(),
            "2026-12-10".to_string(),
        );
        assert!(too_short.is_none());
    }

    #[test]
    fn changing_focus_minutes_mid_session_does_not_warp_remaining_or_actual() {
        let mgr = PomodoroManager::new();
        mgr.set_config(PomodoroConfigUpdate {
            focus_minutes: Some(45),
            ..Default::default()
        });
        mgr.start_with_clock(1_000_000, "2026-12-10T05:00:00Z".to_string());
        mgr.set_config(PomodoroConfigUpdate {
            focus_minutes: Some(25),
            ..Default::default()
        });

        // Running: 10 min elapsed of a 45m plan -> 35m left (not capped at 25m).
        let running = mgr.get_state();
        assert_eq!(running.planned_seconds, 2700);
        assert_eq!(super::compute_remaining_sec(&running, 1_000_000 + 600_000), 2100);

        // Paused keeps the planned-cap too.
        let paused = mgr.pause_with_clock(1_000_000 + 600_000);
        assert_eq!(paused.paused_remaining_sec, Some(2100));
        assert_eq!(super::compute_remaining_sec(&paused, 9_999_999), 2100);
        mgr.resume_with_clock(1_000_000 + 600_000);

        let (_idle, ev) = mgr.finish_early_with_clock(
            1_000_000 + 600_000,
            "2026-12-10T05:10:00Z".to_string(),
            "2026-12-10".to_string(),
        );
        let ev = ev.expect("10m session logs");
        assert_eq!(ev.actual_seconds, 600);
        assert_eq!(ev.planned_seconds, 2700);
    }

    #[test]
    fn start_reports_fresh_only_when_idle_to_running() {
        let mgr = PomodoroManager::new();
        let (_s, fresh) = mgr.start_with_clock_outcome(1_000, "t".to_string());
        assert!(fresh);
        let (_s, fresh_again) = mgr.start_with_clock_outcome(2_000, "t".to_string());
        assert!(!fresh_again);
        mgr.pause_with_clock(3_000);
        let (resumed, fresh_resume) = mgr.start_with_clock_outcome(4_000, "t".to_string());
        assert!(!fresh_resume);
        assert_eq!(resumed.status, PomodoroStatus::Running);
    }

    #[test]
    fn supports_auto_loop_and_timer_only_modes_on_completion() {
        // 1) Auto Loop: Focus -> Break -> Focus
        let auto_mgr = PomodoroManager::new();
        auto_mgr.start_with_clock(1_000_000, "2026-12-10T05:00:00Z".to_string());
        let (after_focus, ev1) = auto_mgr
            .tick_with_clock(
                1_000_000 + 1_500_000,
                "2026-12-10T05:25:00Z".to_string(),
                "2026-12-10".to_string(),
            )
            .expect("focus completion fires");
        assert!(ev1.completed_full_round);
        assert!(ev1.next_phase_started);
        assert_eq!(after_focus.status, PomodoroStatus::Running);
        assert_eq!(after_focus.phase, PomodoroMode::Break);

        // Acknowledge cleans pending queue cleanly
        let pending = auto_mgr.get_pending_completed();
        assert_eq!(pending.len(), 1);
        auto_mgr.ack_completed(&[pending[0].session_id.clone()]);
        assert!(auto_mgr.get_pending_completed().is_empty());

        // 2) Timer Only: stops cleanly in Idle with zero break auto-start
        let single_mgr = PomodoroManager::new();
        single_mgr.set_config(PomodoroConfigUpdate {
            focus_minutes: Some(25),
            break_minutes: Some(5),
            auto_switch: Some(false),
            ..Default::default()
        });
        single_mgr.start_with_clock(3_000_000, "2026-12-10T07:00:00Z".to_string());
        let (after_single, ev2) = single_mgr
            .tick_with_clock(
                3_000_000 + 1_500_000,
                "2026-12-10T07:25:00Z".to_string(),
                "2026-12-10".to_string(),
            )
            .expect("single timer completion fires");
        assert!(ev2.completed_full_round);
        assert!(!ev2.next_phase_started);
        assert_eq!(after_single.status, PomodoroStatus::Idle);
        assert_eq!(after_single.phase, PomodoroMode::Focus);
    }

    #[test]
    fn generates_uuid_v4_session_ids_and_guards_hydration() {
        let mgr = PomodoroManager::new();

        // First hydration on Idle applies custom durations
        let (hydrated, applied) = mgr.hydrate_config(PomodoroConfigUpdate {
            focus_minutes: Some(45),
            break_minutes: Some(15),
            auto_switch: Some(false),
            sound_enabled: Some(true),
            label: Some("Math".to_string()),
            ..Default::default()
        });
        assert!(applied);
        assert_eq!(hydrated.focus_minutes, 45);

        // Second hydration call (e.g. from second window opening) is ignored atomically
        let (ignored, applied_again) = mgr.hydrate_config(PomodoroConfigUpdate {
            focus_minutes: Some(10),
            break_minutes: Some(2),
            label: Some("Stale".to_string()),
            ..Default::default()
        });
        assert!(!applied_again);
        assert_eq!(ignored.focus_minutes, 45);
        assert_eq!(ignored.label, "Math");

        // Completed session uses valid RFC-4122 UUIDv4
        mgr.start_with_clock(1_000_000, "2026-12-10T08:00:00Z".to_string());
        let (_next, ev) = mgr
            .tick_with_clock(
                1_000_000 + 2_700_000,
                "2026-12-10T08:45:00Z".to_string(),
                "2026-12-10".to_string(),
            )
            .expect("session completes");
        let parsed = uuid::Uuid::parse_str(&ev.session_id).expect("valid UUID");
        assert_eq!(parsed.get_version(), Some(uuid::Version::Random));
    }
}
