// Alle Klänge und die Musik werden live per WebAudio erzeugt – keine Fremd-Audiodateien nötig.
let ctx = null, master, sfxGain, musicGain;
const settings = JSON.parse(localStorage.getItem('pbf_audio') || '{"sfx":0.8,"music":0.45}');

export function audioSettings() { return settings; }
export function setVolume(kind, v) {
  settings[kind] = v;
  localStorage.setItem('pbf_audio', JSON.stringify(settings));
  if (ctx) { sfxGain.gain.value = settings.sfx; musicGain.gain.value = settings.music * 0.5; }
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  sfxGain = ctx.createGain(); sfxGain.gain.value = settings.sfx; sfxGain.connect(master);
  musicGain = ctx.createGain(); musicGain.gain.value = settings.music * 0.5; musicGain.connect(master);
}

function tone(freq, dur, { type = 'square', vol = 0.2, slide = 0, delay = 0, attack = 0.005, out } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(out || sfxGain);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, { vol = 0.2, filter = 2000, q = 1, delay = 0, sweep = 0, type = 'bandpass' } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(filter, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(50, filter + sweep), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxGain);
  s.start(t);
}

export const sfx = {
  jump: () => tone(320, 0.15, { type: 'square', vol: 0.08, slide: 380 }),
  land: () => noise(0.08, { vol: 0.12, filter: 400 }),
  bounce: () => { tone(200, 0.35, { type: 'sine', vol: 0.25, slide: 700 }); tone(400, 0.25, { type: 'triangle', vol: 0.08, slide: 900, delay: 0.03 }); },
  net: () => noise(0.22, { vol: 0.25, filter: 900, sweep: 2500, q: 0.8 }),
  catch: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.12, delay: i * 0.07 })); tone(1568, 0.4, { type: 'triangle', vol: 0.12, delay: 0.3 }); },
  miss: () => tone(220, 0.25, { type: 'triangle', vol: 0.15, slide: -90 }),
  blocked: () => { tone(1400, 0.08, { type: 'triangle', vol: 0.15 }); tone(1900, 0.2, { type: 'triangle', vol: 0.1, delay: 0.05 }); noise(0.15, { vol: 0.1, filter: 6000 }); },
  decoy: () => { noise(0.4, { vol: 0.2, filter: 1500, sweep: -1200 }); tone(600, 0.3, { type: 'sine', vol: 0.12, slide: -400 }); },
  scan: () => { tone(880, 0.6, { type: 'sine', vol: 0.15, slide: -500 }); tone(1320, 0.4, { type: 'sine', vol: 0.06, delay: 0.25, slide: -600 }); },
  bait: () => { tone(500, 0.1, { type: 'sine', vol: 0.15, slide: 300 }); noise(0.1, { vol: 0.1, filter: 800, delay: 0.25 }); },
  hook: () => { noise(0.35, { vol: 0.18, filter: 3000, sweep: -2200, q: 3 }); tone(900, 0.3, { type: 'sawtooth', vol: 0.04, slide: -500 }); },
  ping: () => { tone(988, 0.12, { type: 'sine', vol: 0.22 }); tone(1319, 0.25, { type: 'sine', vol: 0.2, delay: 0.1 }); },
  click: () => tone(1200, 0.04, { type: 'square', vol: 0.06 }),
  switch: () => { tone(300, 0.06, { type: 'square', vol: 0.12 }); tone(600, 0.1, { type: 'square', vol: 0.1, delay: 0.06 }); },
  gate: () => noise(0.6, { vol: 0.15, filter: 300, sweep: 1800 }),
  flush: () => { noise(0.3, { vol: 0.2, filter: 2500 }); tone(700, 0.25, { type: 'square', vol: 0.08, slide: 600, delay: 0.1 }); },
  trick: () => { for (let i = 0; i < 5; i++) tone(400 + i * 120, 0.08, { type: 'sine', vol: 0.1, delay: i * 0.05 }); noise(0.3, { vol: 0.12, filter: 1200, delay: 0.2 }); },
  scare: () => { tone(160, 0.3, { type: 'sawtooth', vol: 0.12, slide: 120 }); noise(0.25, { vol: 0.12, filter: 700 }); },
  dash: () => noise(0.3, { vol: 0.12, filter: 5000, sweep: -3000, q: 2 }),
  dup: () => { tone(660, 0.1, { type: 'square', vol: 0.1 }); tone(660, 0.1, { type: 'square', vol: 0.1, delay: 0.12 }); },
  unlock: () => { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.14, delay: i * 0.09 })); },
  complete: () => { [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i === 7 ? 0.7 : 0.16, { type: 'square', vol: 0.1, delay: [0, 0.12, 0.24, 0.36, 0.6, 0.72, 0.84, 1.0][i] })); },
  error: () => tone(160, 0.3, { type: 'square', vol: 0.1 }),
  join: () => { tone(660, 0.12, { type: 'triangle', vol: 0.15 }); tone(880, 0.2, { type: 'triangle', vol: 0.15, delay: 0.1 }); },
};

// ───────── Musik: kleiner Sequencer, eine Stimmung pro Welt ─────────
const SONGS = [
  { bpm: 112, root: 57, scale: [0, 2, 4, 7, 9], wave: 'square', bass: [0, 0, 7, 5], lead: [0, 2, 4, 2, 7, 4, 2, 0, 4, 4, 7, 9, 7, 4, 2, -1] }, // Rooftops
  { bpm: 120, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], wave: 'triangle', bass: [0, 5, 3, 4], lead: [4, -1, 4, 5, 7, -1, 5, 4, 2, -1, 0, 2, 4, -1, -1, -1] }, // Strand
  { bpm: 96, root: 52, scale: [0, 2, 3, 5, 7, 8, 11], wave: 'sawtooth', bass: [0, 5, 6, 4], lead: [0, -1, 3, 4, 6, -1, 4, 3, 2, -1, 0, -1, 6, 4, 3, -1] }, // Jahrmarkt
  { bpm: 128, root: 50, scale: [0, 3, 5, 7, 10], wave: 'sawtooth', bass: [0, 0, 3, 4], lead: [0, 0, 4, -1, 3, -1, 2, 0, 0, 0, 4, -1, 5, 4, 3, -1] }, // Fabrik
  { bpm: 104, root: 62, scale: [0, 2, 4, 7, 9], wave: 'sine', bass: [0, 3, 4, 2], lead: [4, 3, 2, 3, 4, -1, 2, -1, 3, 2, 1, 2, 3, -1, -1, -1] }, // Wolken
  { bpm: 100, root: 60, scale: [0, 2, 4, 5, 7, 9], wave: 'triangle', bass: [0, 3, 4, 4], lead: [2, 4, 5, 4, 2, -1, 0, -1, 2, 4, 5, 7, 5, 4, 2, -1] }, // Menü
];
let musicTimer = null, step = 0, current = -1;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function playMusic(idx) {
  if (!ctx || idx === current) return;
  stopMusic();
  current = idx;
  const s = SONGS[idx];
  const stepDur = 60 / s.bpm / 2;
  step = 0;
  const deg = (d) => s.root + s.scale[((d % s.scale.length) + s.scale.length) % s.scale.length] + 12 * Math.floor(d / s.scale.length);
  musicTimer = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    const bar = Math.floor(step / 8) % s.bass.length;
    if (step % 2 === 0) tone(mtof(deg(s.bass[bar]) - 24), stepDur * 1.6, { type: 'triangle', vol: 0.16, out: musicGain });
    const l = s.lead[step % s.lead.length];
    if (l >= 0 && (Math.floor(step / 16) % 4 !== 3 || step % 2 === 0)) tone(mtof(deg(l + (Math.floor(step / 32) % 2 ? 2 : 0))), stepDur * 0.9, { type: s.wave, vol: s.wave === 'sawtooth' ? 0.035 : 0.06, out: musicGain });
    if (step % 4 === 2) { // Hi-Hat
      const t = ctx.currentTime; const b = ctx.createBuffer(1, 2000, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = b; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      src.connect(f); f.connect(g); g.connect(musicGain); src.start(t);
    }
    if (step % 8 === 0) tone(110, 0.15, { type: 'sine', vol: 0.25, slide: -60, out: musicGain });
    step++;
  }, stepDur * 1000);
}
export function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; current = -1; }
