import type { PomodoroMode } from "../db/types";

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

function scheduleTone(
  ctx: AudioContext,
  freqHz: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain = 0.12
): void {
  const startAt = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freqHz, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startAt);
  osc.stop(startAt + durationSec + 0.02);
}

/**
 * Calm offline desk-bell chime played when a Focus or Break round starts.
 */
export function playPomodoroStartChime(phase: PomodoroMode): void {
  void getResumedAudioContext()
    .then((ctx) => {
      if (!ctx) return;
      if (phase === "focus") {
        // Focused warm C5 -> G5 cue
        scheduleTone(ctx, 523.25, 0, 0.28, 0.11);
        scheduleTone(ctx, 783.99, 0.14, 0.42, 0.1);
      } else {
        // Gentle relaxing G4 -> C5 cue
        scheduleTone(ctx, 392.0, 0, 0.28, 0.1);
        scheduleTone(ctx, 523.25, 0.14, 0.42, 0.09);
      }
    })
    .catch(() => {});
}

/**
 * Distinct offline singing-bowl chime played when a Focus or Break round ends.
 */
export function playPomodoroEndChime(phase: PomodoroMode): void {
  void getResumedAudioContext()
    .then((ctx) => {
      if (!ctx) return;
      if (phase === "focus") {
        // Warm resonant C5 -> E5 -> G5 triad bell
        scheduleTone(ctx, 523.25, 0, 0.45, 0.13);
        scheduleTone(ctx, 659.25, 0.18, 0.5, 0.12);
        scheduleTone(ctx, 783.99, 0.36, 0.75, 0.12);
      } else {
        // Two bright chimes signaling break finished / back to focus
        scheduleTone(ctx, 659.25, 0, 0.35, 0.11);
        scheduleTone(ctx, 880.0, 0.2, 0.55, 0.12);
      }
    })
    .catch(() => {});
}
