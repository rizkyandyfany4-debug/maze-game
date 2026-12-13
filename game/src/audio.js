// Synthesized sound only: short WebAudio beeps for pickup, key, door,
// hurt and win. No audio files, no network — the AudioContext is created
// lazily on the first user gesture so browsers allow it.

let audioCtx = null;
let muted = false;

function ensureContext() {
  if (audioCtx) return audioCtx;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  } catch {
    audioCtx = null;
  }
  return audioCtx;
}

function beep(freq, durationSeconds, type, volume, whenSeconds = 0) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const start = ctx.currentTime + whenSeconds;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSeconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSeconds + 0.05);
  } catch {
    // Sound is garnish: a failure here must never break the game.
  }
}

const SOUNDS = {
  // A bright two-note chirp for an ember.
  pickup() {
    beep(880, 0.09, 'sine', 0.16);
    beep(1318, 0.12, 'sine', 0.12, 0.07);
  },
  // A golden arpeggio for a key.
  key() {
    beep(523, 0.1, 'triangle', 0.18);
    beep(659, 0.1, 'triangle', 0.18, 0.09);
    beep(784, 0.16, 'triangle', 0.18, 0.18);
  },
  // A low wooden thunk for a door opening.
  door() {
    beep(180, 0.14, 'square', 0.1);
    beep(120, 0.18, 'square', 0.1, 0.1);
  },
  // A dull buzz for spikes and wisps.
  hurt() {
    beep(160, 0.22, 'sawtooth', 0.12);
    beep(110, 0.25, 'sawtooth', 0.1, 0.08);
  },
  // A rising fanfare for finishing a level.
  win() {
    beep(523, 0.14, 'triangle', 0.18);
    beep(659, 0.14, 'triangle', 0.18, 0.12);
    beep(784, 0.14, 'triangle', 0.18, 0.24);
    beep(1047, 0.3, 'triangle', 0.2, 0.36);
  },
};

export function playSound(name) {
  const fn = SOUNDS[name];
  if (fn) fn();
}

// M toggles this; returns the new muted state.
export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}
