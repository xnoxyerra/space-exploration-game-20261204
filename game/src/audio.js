// Synthesised sound only — no audio files, no network. WebAudio starts
// lazily on the first interaction (browsers block audio before that),
// and O mutes everything. Every call is a no-op until unlocked.
export function newAudio() {
  return { ctx: null, muted: false, lastTick: 0 };
}

export function unlockAudio(audio) {
  try {
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio.ctx = new AC();
    }
    if (audio.ctx.state === 'suspended') void audio.ctx.resume();
  } catch {
    // Headless or audio-less environment: stay silent.
  }
}

function tone(audio, freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!audio.ctx || audio.muted) return;
  try {
    const t0 = audio.ctx.currentTime + delay;
    const osc = audio.ctx.createOscillator();
    const amp = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(audio.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {
    // Ignore audio errors; the game must never fail on sound.
  }
}

export function playBlip(audio) {
  tone(audio, 880, 0.06, 'square', 0.05);
}

export function playScanTick(audio) {
  tone(audio, 1250, 0.03, 'sine', 0.035);
}

export function playDiscovery(audio) {
  tone(audio, 523, 0.14, 'sine', 0.12);
  tone(audio, 659, 0.14, 'sine', 0.12, null, 0.09);
  tone(audio, 784, 0.22, 'sine', 0.12, null, 0.18);
}

export function playHarvest(audio) {
  tone(audio, 330, 0.16, 'triangle', 0.1, 440);
}

export function playDock(audio) {
  tone(audio, 220, 0.12, 'sine', 0.1);
  tone(audio, 330, 0.16, 'sine', 0.1, null, 0.1);
}

export function playAlarm(audio) {
  tone(audio, 440, 0.12, 'square', 0.06);
  tone(audio, 440, 0.12, 'square', 0.06, null, 0.18);
}

export function playThud(audio) {
  tone(audio, 95, 0.2, 'sine', 0.16, 45);
}

export function playWin(audio) {
  [523, 659, 784, 1046].forEach((f, i) => tone(audio, f, 0.2, 'sine', 0.11, null, i * 0.11));
}
