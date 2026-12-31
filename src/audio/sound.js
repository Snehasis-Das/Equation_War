// Light synthesized sound effects and ambient music (no audio files needed).
let ctx = null;
let sfxBus = null;
let musicBus = null;
let noiseBuffer = null;
let musicTimer = null;
let nextNote = 0;
let step = 0;
let flight = null;
const volumes = { sfx: 0.7, music: 0.4 };

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  sfxBus = ctx.createGain();
  musicBus = ctx.createGain();
  sfxBus.gain.value = volumes.sfx;
  musicBus.gain.value = volumes.music;
  sfxBus.connect(ctx.destination);
  musicBus.connect(ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return true;
}

function tone(freq, { at = 0, dur = 0.15, type = 'triangle', vol = 0.25, to = null, bus = sfxBus, attack = 0.008 } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise({ at = 0, dur = 0.3, vol = 0.3, from = 1200, to = 200, type = 'lowpass' } = {}) {
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(sfxBus);
  s.start(t);
  s.stop(t + dur + 0.05);
}

const SFX = {
  hover: () => tone(880, { dur: 0.05, vol: 0.05, type: 'sine' }),
  click: () => {
    tone(620, { dur: 0.07, vol: 0.18, type: 'square' });
    tone(930, { at: 0.05, dur: 0.09, vol: 0.12, type: 'square' });
  },
  error: () => tone(180, { dur: 0.22, vol: 0.18, type: 'sawtooth', to: 110 }),
  turn: () => {
    tone(523, { dur: 0.12, vol: 0.14 });
    tone(784, { at: 0.1, dur: 0.2, vol: 0.14 });
  },
  charge: () => {
    tone(130, { dur: 0.7, vol: 0.18, type: 'sawtooth', to: 900, attack: 0.3 });
    noise({ dur: 0.7, vol: 0.08, from: 300, to: 5000, type: 'bandpass' });
  },
  launch: () => {
    noise({ dur: 0.45, vol: 0.3, from: 5000, to: 300 });
    tone(700, { dur: 0.3, vol: 0.2, type: 'square', to: 140 });
  },
  impact: () => {
    noise({ dur: 0.55, vol: 0.55, from: 1800, to: 60 });
    tone(150, { dur: 0.4, vol: 0.4, type: 'sine', to: 40 });
    for (let i = 0; i < 4; i++) tone(500 - i * 90, { at: 0.08 + i * 0.06, dur: 0.05, vol: 0.07, type: 'square' });
  },
  fizzle: () => {
    noise({ dur: 0.35, vol: 0.18, from: 6000, to: 1500, type: 'highpass' });
    tone(420, { dur: 0.3, vol: 0.12, to: 120 });
  },
  explode: () => {
    noise({ dur: 1.4, vol: 0.7, from: 3000, to: 40 });
    tone(110, { dur: 1.1, vol: 0.55, type: 'sine', to: 28 });
    tone(880, { dur: 0.5, vol: 0.14, type: 'sawtooth', to: 80 });
  },
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
    tone(f, { at: i * 0.11, dur: i === 6 ? 0.7 : 0.18, vol: 0.18, type: 'square' })),
  lose: () => [440, 415, 370, 311, 262].forEach((f, i) =>
    tone(f, { at: i * 0.18, dur: i === 4 ? 0.8 : 0.24, vol: 0.2 })),
};

export function play(name) {
  if (!ensure() || volumes.sfx <= 0) return;
  SFX[name]?.();
}

// A humming tone whose pitch follows the height of the flying curve.
export function startFlight() {
  stopFlight();
  if (!ensure() || volumes.sfx <= 0) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'triangle';
  o.frequency.value = 400;
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + 0.08);
  o.connect(g).connect(sfxBus);
  o.start();
  flight = { o, g };
}

export function setFlight(height01) {
  if (flight) flight.o.frequency.setTargetAtTime(220 + height01 * 660, ctx.currentTime, 0.03);
}

export function stopFlight() {
  if (!flight) return;
  const { o, g } = flight;
  flight = null;
  g.gain.cancelScheduledValues(ctx.currentTime);
  g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
  o.stop(ctx.currentTime + 0.25);
}

// ---------- ambient music ----------
const CHORDS = [
  [220, 261.63, 329.63], // Am
  [174.61, 220, 261.63], // F
  [261.63, 329.63, 392], // C
  [196, 246.94, 293.66], // G
];
const ARP = [0, 1, 2, 1, 2, 0, 1, 2];

function schedule() {
  if (!ctx) return;
  const beat = 0.34;
  if (nextNote < ctx.currentTime) nextNote = ctx.currentTime + 0.05;
  while (nextNote < ctx.currentTime + 0.6) {
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
    const at = nextNote - ctx.currentTime;
    if (step % 8 === 0) {
      chord.forEach((f) => tone(f / 2, { at, dur: beat * 8.4, vol: 0.07, type: 'sine', bus: musicBus, attack: 0.6 }));
    }
    const octave = step % 16 < 8 ? 2 : 4;
    if (step % 8 !== 7) {
      tone(chord[ARP[step % 8]] * octave, { at, dur: 0.5, vol: octave === 2 ? 0.07 : 0.035, bus: musicBus });
    }
    nextNote += beat;
    step++;
  }
}

export function startMusic() {
  if (!ensure() || musicTimer) return;
  musicTimer = setInterval(schedule, 150);
  schedule();
}

export function setVolumes(sfx, music) {
  volumes.sfx = sfx;
  volumes.music = music;
  if (ctx) {
    sfxBus.gain.setTargetAtTime(sfx, ctx.currentTime, 0.05);
    musicBus.gain.setTargetAtTime(music, ctx.currentTime, 0.05);
  }
}
