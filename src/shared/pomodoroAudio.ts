import type { PomodoroMode, PomodoroSoundStyle } from "../db/types";

let sharedAudioCtx: AudioContext | null = null;

async function getResumedAudioContext(): Promise<AudioContext | null> {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    try {
      await sharedAudioCtx.resume();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

type PartialProfile = ReadonlyArray<readonly [number, number, number]>;

const STYLE_PARTIALS: Record<PomodoroSoundStyle, PartialProfile> = {
  "desk-bell": [
    [1.0, 0.24, 1.0],
    [2.0, 0.1, 0.55],
    [2.756, 0.06, 0.34],
    [4.0, 0.025, 0.16],
  ],
  "singing-bowl": [
    [1.0, 0.24, 1.0],
    [1.003, 0.13, 0.95],
    [2.756, 0.08, 0.55],
  ],
  "zen-chime": [
    [1.0, 0.23, 1.0],
    [2.0, 0.07, 0.6],
    [3.0, 0.03, 0.38],
  ],
  "gentle-bell": [
    [1.0, 0.22, 1.0],
    [2.0, 0.05, 0.5],
  ],
};

function scheduleBellStrike(
  ctx: AudioContext,
  freqHz: number,
  startOffsetSec: number,
  durationSec: number,
  style: PomodoroSoundStyle
): void {
  const startAt = ctx.currentTime + startOffsetSec;
  const partials = STYLE_PARTIALS[style] ?? STYLE_PARTIALS["desk-bell"];

  for (const [mult, peakGain, decayScale] of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freqHz * mult, startAt);

    const effectiveDur = Math.max(0.12, durationSec * decayScale);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + effectiveDur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startAt);
    osc.stop(startAt + effectiveDur + 0.03);
  }
}

/**
 * Multi-harmonic Web Audio fallback chime when a Focus or Break round starts
 * (used on non-Windows platforms where native winmm playback is unavailable).
 */
export function playPomodoroStartChime(
  phase: PomodoroMode,
  style: PomodoroSoundStyle = "desk-bell"
): void {
  void getResumedAudioContext()
    .then((ctx) => {
      if (!ctx) return;
      if (style === "singing-bowl") {
        scheduleBellStrike(ctx, phase === "focus" ? 432 : 392, 0, 1.8, style);
        return;
      }
      if (phase === "focus") {
        scheduleBellStrike(ctx, 783.99, 0, 0.9, style);
        scheduleBellStrike(ctx, 1046.5, 0.14, 1.15, style);
      } else {
        scheduleBellStrike(ctx, 659.25, 0, 1.0, style);
      }
    })
    .catch(() => {});
}

/**
 * Multi-harmonic Web Audio fallback bell when a Focus or Break round ends.
 */
export function playPomodoroEndChime(
  phase: PomodoroMode,
  style: PomodoroSoundStyle = "desk-bell"
): void {
  void getResumedAudioContext()
    .then((ctx) => {
      if (!ctx) return;
      if (style === "singing-bowl") {
        scheduleBellStrike(ctx, 528, 0, 1.9, style);
        scheduleBellStrike(ctx, 396, 0.65, 1.8, style);
        return;
      }
      if (phase === "focus") {
        scheduleBellStrike(ctx, 783.99, 0, 1.0, style);
        scheduleBellStrike(ctx, 1046.5, 0.18, 1.1, style);
        scheduleBellStrike(ctx, 1318.51, 0.36, 1.4, style);
      } else {
        scheduleBellStrike(ctx, 880, 0, 0.9, style);
        scheduleBellStrike(ctx, 1174.66, 0.18, 1.25, style);
      }
    })
    .catch(() => {});
}
