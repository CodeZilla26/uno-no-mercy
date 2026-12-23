// Lightweight Web Audio API sound synthesizer + native Capacitor Haptics bridge
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

let audioCtx = null;
let soundEnabled = true;
let hapticsEnabled = true;

export function setAudioPreferences({ sound, haptics }) {
  if (typeof sound === 'boolean') soundEnabled = sound;
  if (typeof haptics === 'boolean') hapticsEnabled = haptics;
}

function getCtx() {
  if (!soundEnabled || typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone({
  freq = 440,
  endFreq = null,
  duration = 0.1,
  type = 'triangle',
  gain = 0.14,
  delay = 0,
}) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.linearRampToValueAtTime(gain, now + 0.012);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(vol);
  vol.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function vibrate(pattern = 18) {
  if (!hapticsEnabled || typeof window === 'undefined') return;
  try {
    if (Capacitor.isNativePlatform()) {
      const style =
        typeof pattern === 'number' && pattern >= 50
          ? ImpactStyle.Heavy
          : Array.isArray(pattern) || (typeof pattern === 'number' && pattern >= 25)
            ? ImpactStyle.Medium
            : ImpactStyle.Light;
      Haptics.impact({ style }).catch(() => {});
      return;
    }
    if (navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on unsupported platforms
  }
}

export const sfx = {
  select() {
    playTone({ freq: 520, endFreq: 680, duration: 0.055, type: 'sine', gain: 0.09 });
    vibrate(10);
  },

  playCard() {
    playTone({ freq: 340, endFreq: 190, duration: 0.09, type: 'triangle', gain: 0.16 });
    playTone({ freq: 640, endFreq: 480, duration: 0.06, type: 'sine', gain: 0.08, delay: 0.02 });
    vibrate(18);
  },

  drawCard() {
    playTone({ freq: 240, endFreq: 420, duration: 0.09, type: 'sine', gain: 0.1 });
    vibrate(12);
  },

  heavyAttack() {
    playTone({ freq: 150, endFreq: 48, duration: 0.28, type: 'sawtooth', gain: 0.18 });
    playTone({ freq: 320, endFreq: 95, duration: 0.22, type: 'square', gain: 0.1, delay: 0.04 });
    vibrate([45, 30, 65]);
  },

  coinFlip() {
    playTone({ freq: 920, endFreq: 1380, duration: 0.11, type: 'sine', gain: 0.12 });
    playTone({ freq: 1380, endFreq: 1760, duration: 0.14, type: 'triangle', gain: 0.11, delay: 0.08 });
    vibrate(30);
  },

  uno() {
    playTone({ freq: 587, duration: 0.11, type: 'triangle', gain: 0.16, delay: 0 });
    playTone({ freq: 880, duration: 0.18, type: 'triangle', gain: 0.18, delay: 0.1 });
    vibrate([25, 25, 45]);
  },

  danger() {
    playTone({ freq: 220, endFreq: 110, duration: 0.24, type: 'sawtooth', gain: 0.14 });
    playTone({ freq: 165, endFreq: 80, duration: 0.26, type: 'sawtooth', gain: 0.14, delay: 0.16 });
    vibrate([60, 40, 80]);
  },

  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, idx) => {
      playTone({ freq: f, duration: 0.18, type: 'triangle', gain: 0.15, delay: idx * 0.09 });
    });
    vibrate([30, 30, 60]);
  },

  splat() {
    playTone({ freq: 210, endFreq: 55, duration: 0.16, type: 'sawtooth', gain: 0.15 });
    playTone({ freq: 140, endFreq: 42, duration: 0.14, type: 'triangle', gain: 0.14, delay: 0.05 });
    vibrate([25, 20, 35]);
  },

  freeze() {
    playTone({ freq: 1480, endFreq: 2100, duration: 0.16, type: 'sine', gain: 0.1 });
    playTone({ freq: 1960, endFreq: 2637, duration: 0.22, type: 'triangle', gain: 0.09, delay: 0.07 });
    playTone({ freq: 1320, endFreq: 1760, duration: 0.18, type: 'sine', gain: 0.08, delay: 0.14 });
    vibrate(25);
  },

  zap() {
    playTone({ freq: 980, endFreq: 180, duration: 0.14, type: 'sawtooth', gain: 0.14 });
    playTone({ freq: 720, endFreq: 120, duration: 0.12, type: 'square', gain: 0.1, delay: 0.06 });
    vibrate([40, 20, 40]);
  },

  chatPing() {
    playTone({ freq: 680, endFreq: 920, duration: 0.08, type: 'sine', gain: 0.08 });
    vibrate(10);
  },
};
