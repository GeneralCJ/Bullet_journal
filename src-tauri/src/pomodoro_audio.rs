use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum PomodoroSoundStyle {
    #[default]
    DeskBell,
    SingingBowl,
    ZenChime,
    GentleBell,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SoundCue {
    FocusStart,
    BreakStart,
    FocusEnd,
    FocusEndAutoBreak,
    BreakEndAutoFocus,
    FinishEarlyLog,
}

const SAMPLE_RATE: u32 = 44_100;

struct ToneNote {
    start_sec: f32,
    duration_sec: f32,
    freq_hz: f32,
    gain: f32,
    attack_sec: f32,
    decay_tau: f32,
    partials: &'static [(f32, f32, f32)],
}

// Physical partial profiles: (freq_multiplier, relative_amp, decay_tau_multiplier)
const PARTIALS_DESK_BELL: &[(f32, f32, f32)] = &[
    (1.0, 1.0, 1.0),
    (2.0, 0.42, 0.55),
    (2.756, 0.24, 0.34),
    (4.0, 0.10, 0.16),
];

const PARTIALS_SINGING_BOWL: &[(f32, f32, f32)] = &[
    (1.0, 0.85, 1.0),
    (1.003, 0.45, 0.95), // Acoustic rim beating shimmer
    (2.756, 0.28, 0.58),
    (5.404, 0.08, 0.20),
];

const PARTIALS_ZEN_CHIME: &[(f32, f32, f32)] = &[
    (1.0, 1.0, 1.0),
    (2.0, 0.30, 0.65),
    (3.0, 0.14, 0.40),
];

const PARTIALS_GENTLE_BELL: &[(f32, f32, f32)] = &[
    (1.0, 1.0, 1.0),
    (2.0, 0.22, 0.50),
];

fn partials_for(style: PomodoroSoundStyle) -> &'static [(f32, f32, f32)] {
    match style {
        PomodoroSoundStyle::DeskBell => PARTIALS_DESK_BELL,
        PomodoroSoundStyle::SingingBowl => PARTIALS_SINGING_BOWL,
        PomodoroSoundStyle::ZenChime => PARTIALS_ZEN_CHIME,
        PomodoroSoundStyle::GentleBell => PARTIALS_GENTLE_BELL,
    }
}

fn notes_for_cue(style: PomodoroSoundStyle, cue: SoundCue) -> Vec<ToneNote> {
    let partials = partials_for(style);
    match (style, cue) {
        (PomodoroSoundStyle::DeskBell, SoundCue::FocusStart) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.15,
                freq_hz: 783.99, // G5 crisp desk bell strike
                gain: 0.36,
                attack_sec: 0.003,
                decay_tau: 0.36,
                partials,
            },
            ToneNote {
                start_sec: 0.14,
                duration_sec: 1.35,
                freq_hz: 1046.50, // C6 ring
                gain: 0.34,
                attack_sec: 0.003,
                decay_tau: 0.42,
                partials,
            },
        ],
        (PomodoroSoundStyle::DeskBell, SoundCue::BreakStart) => vec![ToneNote {
            start_sec: 0.0,
            duration_sec: 1.25,
            freq_hz: 659.25, // E5 soft single bell
            gain: 0.32,
            attack_sec: 0.004,
            decay_tau: 0.42,
            partials,
        }],
        (PomodoroSoundStyle::DeskBell, SoundCue::FocusEnd)
        | (PomodoroSoundStyle::DeskBell, SoundCue::FocusEndAutoBreak) => {
            let mut v = vec![
                ToneNote {
                    start_sec: 0.0,
                    duration_sec: 1.2,
                    freq_hz: 783.99,
                    gain: 0.36,
                    attack_sec: 0.003,
                    decay_tau: 0.38,
                    partials,
                },
                ToneNote {
                    start_sec: 0.20,
                    duration_sec: 1.2,
                    freq_hz: 1046.50,
                    gain: 0.38,
                    attack_sec: 0.003,
                    decay_tau: 0.40,
                    partials,
                },
                ToneNote {
                    start_sec: 0.42,
                    duration_sec: 1.6,
                    freq_hz: 1318.51, // E6 bright finish ding
                    gain: 0.36,
                    attack_sec: 0.003,
                    decay_tau: 0.55,
                    partials,
                },
            ];
            if cue == SoundCue::FocusEndAutoBreak {
                v.push(ToneNote {
                    start_sec: 1.05,
                    duration_sec: 1.1,
                    freq_hz: 659.25, // Soft E5 break transition cue
                    gain: 0.24,
                    attack_sec: 0.008,
                    decay_tau: 0.38,
                    partials,
                });
            }
            v
        }
        (PomodoroSoundStyle::DeskBell, SoundCue::BreakEndAutoFocus) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.0,
                freq_hz: 880.0,
                gain: 0.32,
                attack_sec: 0.003,
                decay_tau: 0.32,
                partials,
            },
            ToneNote {
                start_sec: 0.18,
                duration_sec: 1.4,
                freq_hz: 1174.66, // D6 bright double ring back to work
                gain: 0.36,
                attack_sec: 0.003,
                decay_tau: 0.45,
                partials,
            },
        ],
        (PomodoroSoundStyle::DeskBell, SoundCue::FinishEarlyLog) => vec![ToneNote {
            start_sec: 0.0,
            duration_sec: 1.1,
            freq_hz: 987.77, // B5 single crisp check bell
            gain: 0.30,
            attack_sec: 0.003,
            decay_tau: 0.35,
            partials,
        }],

        // Singing Bowl
        (PomodoroSoundStyle::SingingBowl, SoundCue::FocusStart)
        | (PomodoroSoundStyle::SingingBowl, SoundCue::BreakEndAutoFocus) => vec![ToneNote {
            start_sec: 0.0,
            duration_sec: 2.2,
            freq_hz: 432.0,
            gain: 0.40,
            attack_sec: 0.015,
            decay_tau: 0.85,
            partials,
        }],
        (PomodoroSoundStyle::SingingBowl, SoundCue::BreakStart)
        | (PomodoroSoundStyle::SingingBowl, SoundCue::FinishEarlyLog) => vec![ToneNote {
            start_sec: 0.0,
            duration_sec: 1.9,
            freq_hz: 392.0,
            gain: 0.35,
            attack_sec: 0.018,
            decay_tau: 0.78,
            partials,
        }],
        (PomodoroSoundStyle::SingingBowl, SoundCue::FocusEnd)
        | (PomodoroSoundStyle::SingingBowl, SoundCue::FocusEndAutoBreak) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 2.3,
                freq_hz: 528.0,
                gain: 0.38,
                attack_sec: 0.014,
                decay_tau: 0.90,
                partials,
            },
            ToneNote {
                start_sec: 0.72,
                duration_sec: 2.1,
                freq_hz: 396.0,
                gain: 0.32,
                attack_sec: 0.018,
                decay_tau: 0.85,
                partials,
            },
        ],

        // Zen Temple Chime
        (PomodoroSoundStyle::ZenChime, SoundCue::FocusStart) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.3,
                freq_hz: 523.25,
                gain: 0.34,
                attack_sec: 0.005,
                decay_tau: 0.45,
                partials,
            },
            ToneNote {
                start_sec: 0.16,
                duration_sec: 1.5,
                freq_hz: 783.99,
                gain: 0.34,
                attack_sec: 0.005,
                decay_tau: 0.52,
                partials,
            },
        ],
        (PomodoroSoundStyle::ZenChime, SoundCue::BreakStart)
        | (PomodoroSoundStyle::ZenChime, SoundCue::FinishEarlyLog) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.2,
                freq_hz: 659.25,
                gain: 0.30,
                attack_sec: 0.006,
                decay_tau: 0.42,
                partials,
            },
            ToneNote {
                start_sec: 0.16,
                duration_sec: 1.4,
                freq_hz: 523.25,
                gain: 0.30,
                attack_sec: 0.006,
                decay_tau: 0.48,
                partials,
            },
        ],
        (PomodoroSoundStyle::ZenChime, SoundCue::FocusEnd)
        | (PomodoroSoundStyle::ZenChime, SoundCue::FocusEndAutoBreak) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.4,
                freq_hz: 523.25,
                gain: 0.33,
                attack_sec: 0.005,
                decay_tau: 0.48,
                partials,
            },
            ToneNote {
                start_sec: 0.16,
                duration_sec: 1.4,
                freq_hz: 659.25,
                gain: 0.33,
                attack_sec: 0.005,
                decay_tau: 0.48,
                partials,
            },
            ToneNote {
                start_sec: 0.32,
                duration_sec: 1.5,
                freq_hz: 783.99,
                gain: 0.33,
                attack_sec: 0.005,
                decay_tau: 0.50,
                partials,
            },
            ToneNote {
                start_sec: 0.48,
                duration_sec: 1.8,
                freq_hz: 1046.50,
                gain: 0.34,
                attack_sec: 0.005,
                decay_tau: 0.62,
                partials,
            },
        ],
        (PomodoroSoundStyle::ZenChime, SoundCue::BreakEndAutoFocus) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.2,
                freq_hz: 659.25,
                gain: 0.32,
                attack_sec: 0.005,
                decay_tau: 0.42,
                partials,
            },
            ToneNote {
                start_sec: 0.18,
                duration_sec: 1.5,
                freq_hz: 880.0,
                gain: 0.34,
                attack_sec: 0.005,
                decay_tau: 0.50,
                partials,
            },
        ],

        // Gentle Bell
        (PomodoroSoundStyle::GentleBell, SoundCue::FocusStart)
        | (PomodoroSoundStyle::GentleBell, SoundCue::BreakEndAutoFocus) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.3,
                freq_hz: 440.0,
                gain: 0.30,
                attack_sec: 0.012,
                decay_tau: 0.46,
                partials,
            },
            ToneNote {
                start_sec: 0.18,
                duration_sec: 1.5,
                freq_hz: 587.33,
                gain: 0.30,
                attack_sec: 0.012,
                decay_tau: 0.52,
                partials,
            },
        ],
        (PomodoroSoundStyle::GentleBell, SoundCue::BreakStart)
        | (PomodoroSoundStyle::GentleBell, SoundCue::FinishEarlyLog) => vec![ToneNote {
            start_sec: 0.0,
            duration_sec: 1.4,
            freq_hz: 523.25,
            gain: 0.28,
            attack_sec: 0.015,
            decay_tau: 0.50,
            partials,
        }],
        (PomodoroSoundStyle::GentleBell, SoundCue::FocusEnd)
        | (PomodoroSoundStyle::GentleBell, SoundCue::FocusEndAutoBreak) => vec![
            ToneNote {
                start_sec: 0.0,
                duration_sec: 1.4,
                freq_hz: 523.25,
                gain: 0.30,
                attack_sec: 0.012,
                decay_tau: 0.50,
                partials,
            },
            ToneNote {
                start_sec: 0.22,
                duration_sec: 1.6,
                freq_hz: 659.25,
                gain: 0.30,
                attack_sec: 0.012,
                decay_tau: 0.56,
                partials,
            },
            ToneNote {
                start_sec: 0.44,
                duration_sec: 1.8,
                freq_hz: 783.99,
                gain: 0.30,
                attack_sec: 0.012,
                decay_tau: 0.62,
                partials,
            },
        ],
    }
}

pub fn synthesize_wav(style: PomodoroSoundStyle, cue: SoundCue) -> Vec<u8> {
    let notes = notes_for_cue(style, cue);
    let total_sec = notes
        .iter()
        .map(|n| n.start_sec + n.duration_sec)
        .fold(0.5_f32, f32::max);
    let total_samples = ((total_sec * SAMPLE_RATE as f32).ceil() as usize).max(1);
    let mut mix = vec![0.0_f32; total_samples];

    for note in &notes {
        let start_idx = (note.start_sec * SAMPLE_RATE as f32) as usize;
        let len_samples = (note.duration_sec * SAMPLE_RATE as f32) as usize;
        let attack_samples = (note.attack_sec * SAMPLE_RATE as f32).max(1.0);
        let weight_sum: f32 = note.partials.iter().map(|p| p.1).sum::<f32>().max(1.0);

        for i in 0..len_samples {
            let idx = start_idx + i;
            if idx >= total_samples {
                break;
            }
            let t = i as f32 / SAMPLE_RATE as f32;
            let attack_env = if (i as f32) < attack_samples {
                let x = (i as f32) / attack_samples;
                0.5 * (1.0 - (std::f32::consts::PI * x).cos())
            } else {
                1.0
            };

            // Gentle end fade-out in final 40ms so wave hits zero cleanly
            let rem_t = note.duration_sec - t;
            let tail_env = if rem_t < 0.04 {
                (rem_t / 0.04).clamp(0.0, 1.0)
            } else {
                1.0
            };

            let mut sample = 0.0_f32;
            for &(mult, amp, tau_mult) in note.partials {
                let env = (-t / (note.decay_tau * tau_mult).max(0.02)).exp();
                let phase = 2.0 * std::f32::consts::PI * (note.freq_hz * mult) * t;
                sample += amp * env * phase.sin();
            }
            mix[idx] += (sample / weight_sum) * note.gain * attack_env * tail_env;
        }
    }

    let data_bytes_len = (total_samples * 2) as u32;
    let riff_size = 36 + data_bytes_len;
    let mut wav = Vec::with_capacity(44 + data_bytes_len as usize);

    // RIFF header
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&riff_size.to_le_bytes());
    wav.extend_from_slice(b"WAVE");

    // fmt chunk
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16_u32.to_le_bytes()); // PCM
    wav.extend_from_slice(&1_u16.to_le_bytes()); // Linear PCM
    wav.extend_from_slice(&1_u16.to_le_bytes()); // Mono
    wav.extend_from_slice(&SAMPLE_RATE.to_le_bytes());
    wav.extend_from_slice(&(SAMPLE_RATE * 2).to_le_bytes()); // ByteRate
    wav.extend_from_slice(&2_u16.to_le_bytes()); // BlockAlign
    wav.extend_from_slice(&16_u16.to_le_bytes()); // BitsPerSample

    // data chunk
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_bytes_len.to_le_bytes());

    for val in mix {
        // Soft tanh limiter avoids digital clipping when multiple chimes overlap
        let limited = val.tanh().clamp(-0.98, 0.98);
        let pcm = (limited * i16::MAX as f32) as i16;
        wav.extend_from_slice(&pcm.to_le_bytes());
    }

    wav
}

static WAV_CACHE: OnceLock<Mutex<HashMap<(PomodoroSoundStyle, SoundCue), &'static [u8]>>> =
    OnceLock::new();

fn get_cached_wav(style: PomodoroSoundStyle, cue: SoundCue) -> &'static [u8] {
    let cache = WAV_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    let mut guard = cache.lock().expect("wav cache mutex poisoned");
    if let Some(&slice) = guard.get(&(style, cue)) {
        return slice;
    }
    let wav = synthesize_wav(style, cue);
    let leaked: &'static [u8] = Box::leak(wav.into_boxed_slice());
    guard.insert((style, cue), leaked);
    leaked
}

#[cfg(target_os = "windows")]
#[link(name = "winmm")]
unsafe extern "system" {
    fn PlaySoundA(
        psz_sound: *const u8,
        hmod: *mut core::ffi::c_void,
        fdw_sound: u32,
    ) -> i32;
}

#[cfg(target_os = "windows")]
pub fn play_cue(style: PomodoroSoundStyle, cue: SoundCue) -> bool {
    const SND_ASYNC: u32 = 0x0001;
    const SND_NODEFAULT: u32 = 0x0002;
    const SND_MEMORY: u32 = 0x0004;

    let wav = get_cached_wav(style, cue);
    // SAFETY: `wav` is `'static` (never freed or relocated), valid RIFF PCM buffer.
    let ok = unsafe {
        PlaySoundA(
            wav.as_ptr(),
            std::ptr::null_mut(),
            SND_MEMORY | SND_ASYNC | SND_NODEFAULT,
        )
    };
    ok != 0
}

#[cfg(not(target_os = "windows"))]
pub fn play_cue(_style: PomodoroSoundStyle, _cue: SoundCue) -> bool {
    false
}

#[cfg(target_os = "windows")]
pub fn stop_audio() {
    // SAFETY: null pointer halts active PlaySound playback per Win32 spec.
    unsafe {
        PlaySoundA(std::ptr::null(), std::ptr::null_mut(), 0);
    }
}

#[cfg(not(target_os = "windows"))]
pub fn stop_audio() {}

#[cfg(test)]
mod tests {
    use super::{synthesize_wav, PomodoroSoundStyle, SoundCue};

    #[test]
    fn synthesizes_valid_non_silent_wav_for_all_styles() {
        let styles = [
            PomodoroSoundStyle::DeskBell,
            PomodoroSoundStyle::SingingBowl,
            PomodoroSoundStyle::ZenChime,
            PomodoroSoundStyle::GentleBell,
        ];
        let cues = [
            SoundCue::FocusStart,
            SoundCue::BreakStart,
            SoundCue::FocusEnd,
            SoundCue::FocusEndAutoBreak,
            SoundCue::BreakEndAutoFocus,
            SoundCue::FinishEarlyLog,
        ];

        for style in styles {
            for cue in cues {
                let wav = synthesize_wav(style, cue);
                assert!(wav.len() > 44);
                assert_eq!(&wav[0..4], b"RIFF");
                assert_eq!(&wav[8..12], b"WAVE");
                assert_eq!(&wav[36..40], b"data");

                let max_pcm = wav[44..]
                    .chunks_exact(2)
                    .map(|c| i16::from_le_bytes([c[0], c[1]]).unsigned_abs())
                    .max()
                    .unwrap_or(0);
                assert!(
                    max_pcm > 1500,
                    "Expected audible waveform for {style:?} / {cue:?}, got peak {max_pcm}"
                );
            }
        }
    }
}
