"use client";

/**
 * Time's-up chime and vibration.
 *
 * Phones block sound until the person taps something, so call unlockAudio()
 * from a click handler (e.g. "Start" on the host screen, or "Turn on sound"
 * on a team phone) before the timer runs out.
 */

let audioCtx: AudioContext | null = null;

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

export function isAudioUnlocked(): boolean {
  return audioCtx?.state === "running";
}

export function unlockAudio(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
      if (!Ctor) return false;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") void audioCtx.resume();
    // A silent blip inside the tap keeps iOS Safari happy.
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.01);
    return true;
  } catch {
    return false;
  }
}

/** Three rising bell tones. Does nothing if sound was never unlocked. */
export function playChime(): void {
  if (!audioCtx) return;
  const start = audioCtx.currentTime + 0.05;
  [659.25, 783.99, 1046.5].forEach((freq, i) => {
    const t = start + i * 0.28;
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(gain).connect(audioCtx!.destination);
    osc.start(t);
    osc.stop(t + 1);
  });
}

/** Vibrate where supported (Android). iPhone browsers ignore this. */
export function vibrateTimeUp(): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate([300, 150, 300, 150, 600]);
  }
}
