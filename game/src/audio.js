// Tiny WebAudio synth: no audio files, everything is generated. Starts on first user gesture.
let ctx = null;
export let muted = false;
export function toggleMute() { muted = !muted; return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.1, delay = 0, freq = 900) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const gain = ac.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { tone(220, 0.09, 'triangle', 0.05, 180); tone(200, 0.09, 'triangle', 0.04, 165, 0.1); },
  sword: () => { noise(0.14, 0.14, 0, 3200); tone(180, 0.12, 'square', 0.05, 90); },
  bow: () => { tone(900, 0.16, 'sawtooth', 0.035, 240); noise(0.08, 0.05, 0, 2400); },
  fire: () => { noise(0.4, 0.16, 0, 700); tone(120, 0.35, 'sawtooth', 0.06, 45); },
  heal: () => { tone(523, 0.16, 'sine', 0.09); tone(659, 0.16, 'sine', 0.09, null, 0.1); tone(784, 0.24, 'sine', 0.09, null, 0.2); },
  hurt: () => tone(160, 0.14, 'square', 0.07, 80),
  death: () => { tone(320, 0.4, 'triangle', 0.1, 60); noise(0.25, 0.07, 0, 500); },
  stun: () => { tone(1100, 0.1, 'square', 0.05, 700); tone(1100, 0.1, 'square', 0.05, 700, 0.14); },
  poison: () => tone(420, 0.25, 'sine', 0.07, 180),
  turn: () => { tone(392, 0.14, 'triangle', 0.09); tone(587, 0.2, 'triangle', 0.09, null, 0.12); },
  enemyTurn: () => { tone(233, 0.16, 'triangle', 0.09); tone(175, 0.24, 'triangle', 0.09, null, 0.13); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.11, null, i * 0.14)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.18)),
  click: () => tone(520, 0.05, 'triangle', 0.05),
  denied: () => tone(140, 0.12, 'square', 0.05, 110),
};
