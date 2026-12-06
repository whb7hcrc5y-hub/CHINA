// Фоновая музыка — ОРИГИНАЛЬНЫЕ спокойные композиции, которые синтезируются
// в браузере (Web Audio API). Ни файлов, ни сторонних лицензий.
//
// Принципы звучания: никаких ударных, шумовых «хэтов» и резкого баса;
// мягкие пэды с медленным дыханием фильтра, редкие щипковые ноты
// (гучжэн / гуцинь — синтез Карплуса–Стронга), тихие колокольчики, флейта сяо,
// длинная тёмная реверберация, мягкий лимитер и срез высоких частот.
// Появление — 4 с, затухание — 2,5 с, смена трека — плавный переход.
//
// Свои треки автора (mp3 с лицензией) подключаются в content/config.js → music.
import { store } from './store.js';
import { CONFIG } from '../../content/config.js';

const NOTE = (m) => 440 * 2 ** ((m - 69) / 12);
const FADE_IN = 4, FADE_OUT = 2.5;

// ─── Композиции с мелодией и формой (куплет A / припев B) ───
// Мелодия: «ступень:длительность» (ступень пентатоники, 5 = октава выше; длительность в восьмых; r — пауза).
// Аккорды: ступени (deg) или полутоны от тоники (semi). Такт = 8 восьмых.
const SONGS = {
  lanterns: {
    lead: 'erhu', acc: 'zhengArp', bass: true,
    A: { mel: '4:3 3:1 2:2 3:2 | 4:2 5:2 6:4 | 5:3 4:1 3:2 2:2 | 1:2 2:2 0:4', deg: [[0, 2, 4], [4, 6, 8], [3, 5, 7], [0, 2, 4]] },
    B: { mel: '5:2 6:2 7:3 6:1 | 5:4 4:2 3:2 | 4:3 5:1 4:2 2:2 | 3:6 r:2', deg: [[3, 5, 7], [4, 6, 8], [2, 4, 6], [0, 2, 4]] },
    form: 'AABA',
  },
  silkwind: {
    lead: 'xiao', acc: 'padTrem', bass: true,
    A: { mel: '2:4 1:2 0:2 | 1:3 2:1 4:4 | 3:2 2:2 1:2 2:2 | 0:8', deg: [[0, 2, 4], [1, 3, 5], [3, 5, 7], [0, 2, 4]] },
    B: { mel: '4:3 5:1 6:4 | 5:2 4:2 3:4 | 2:3 3:1 4:2 3:2 | 2:6 r:2', deg: [[3, 5, 7], [2, 4, 6], [1, 3, 5], [2, 4, 6]] },
    form: 'AABA',
  },
  hangzhou: {
    lead: 'zheng', acc: 'zhengBass', bass: false,
    A: { mel: '0:1 1:1 2:2 4:2 2:2 | 3:2 2:1 1:1 2:4 | 4:1 5:1 4:2 3:2 2:2 | 1:2 0:2 1:4', deg: [[0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 8]] },
    B: { mel: '5:2 4:2 5:2 7:2 | 6:4 5:2 4:2 | 3:1 4:1 5:2 4:2 2:2 | 0:6 r:2', deg: [[3, 5, 7], [4, 6, 8], [2, 4, 6], [0, 2, 4]] },
    form: 'AABA',
  },
  neon: {
    lead: 'bell', acc: 'keys', bass: true, drums: true,
    A: { mel: '4:2 3:2 2:4 | 1:2 2:2 3:4 | 2:2 1:2 0:2 1:2 | 2:6 r:2', semi: [[5, 9, 12, 16], [4, 7, 11, 14], [2, 5, 9, 12], [0, 4, 7, 11]] },
    B: { mel: '5:3 4:1 3:4 | 4:2 5:2 6:4 | 5:2 4:2 3:2 2:2 | 3:6 r:2', semi: [[5, 9, 12, 16], [7, 11, 14, 17], [4, 7, 11, 14], [9, 12, 16, 19]] },
    form: 'AABA',
  },
  portlights: {
    lead: 'piano', acc: 'pianoArp', bass: true,
    A: { mel: '4:4 3:4 | 2:4 4:4 | 5:4 4:2 3:2 | 2:8', deg: [[0, 2, 4], [3, 5, 7], [1, 3, 5], [0, 2, 4]] },
    B: { mel: '3:4 4:4 | 5:2 6:2 5:4 | 4:4 3:2 2:2 | 1:4 r:4', deg: [[3, 5, 7], [4, 6, 8], [2, 4, 6], [1, 3, 5]] },
    form: 'AABA',
  },
  homeward: {
    lead: 'xiao', acc: 'pulse', bass: true, drums: 'soft',
    A: { mel: '2:2 3:2 4:4 | 4:2 3:2 2:4 | 1:2 2:2 3:2 2:2 | 1:6 r:2', semi: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]] },
    B: { mel: '4:2 5:2 6:4 | 5:2 4:2 3:4 | 2:2 3:2 4:2 3:2 | 2:6 r:2', semi: [[5, 9, 12], [7, 11, 14], [9, 12, 16], [7, 11, 14]] },
    form: 'AABA',
  },
};

const TRACKS = {
  traditional: [
    { title: 'Фонари над рекой', sub: 'эрху и гучжэн', kind: 'song', song: 'lanterns', gain: 0.62, root: 62, scale: [0, 2, 4, 7, 9], bpm: 66 },
    { title: 'Шёлковый ветер', sub: 'флейта сяо и пипа', kind: 'song', song: 'silkwind', gain: 1.1, root: 57, scale: [0, 3, 5, 7, 10], bpm: 58 },
    { title: 'Утро в Ханчжоу', sub: 'гучжэн · светлая мелодия', kind: 'song', song: 'hangzhou', gain: 1.2, root: 55, scale: [0, 2, 4, 7, 9], bpm: 72 },
    { title: 'Тихая гавань', sub: 'гучжэн и мягкий бурдон', kind: 'harbor', gain: 1.15, root: 62, scale: [0, 2, 4, 7, 9], bpm: 52 },
    { title: 'Шёлковый путь', sub: 'гуцинь, флажолеты', kind: 'silk', gain: 1.3, root: 50, scale: [0, 3, 5, 7, 10], bpm: 44 },
    { title: 'Чайный дом', sub: 'флейта сяо и пэд', kind: 'tea', root: 64, scale: [0, 2, 4, 7, 9], bpm: 48 },
  ],
  modern: [
    { title: 'Неоновый Шанхай', sub: 'lo‑fi chill · клавиши и мягкий ритм', kind: 'song', song: 'neon', gain: 0.78, root: 60, scale: [0, 2, 4, 7, 9], bpm: 76 },
    { title: 'Огни порта', sub: 'ambient · фортепиано', kind: 'song', song: 'portlights', gain: 1.2, root: 57, scale: [0, 3, 5, 7, 10], bpm: 64 },
    { title: 'Дорога домой', sub: 'светлый ambient · флейта', kind: 'song', song: 'homeward', gain: 0.6, root: 62, scale: [0, 2, 4, 7, 9], bpm: 80 },
    { title: 'Ночной порт', sub: 'ambient · медленные аккорды', kind: 'port', gain: 2.1, root: 57, scale: [0, 2, 3, 7, 10], bpm: 46 },
    { title: 'Над облаками', sub: 'ambient · воздух и свет', kind: 'clouds', gain: 1.9, root: 64, scale: [0, 2, 4, 7, 11], bpm: 40 },
    { title: 'Янцзы на рассвете', sub: 'ambient · пентатоника', kind: 'dawn', gain: 1.8, root: 59, scale: [0, 2, 4, 7, 9], bpm: 50 },
  ],
};

class Engine {
  constructor() { this.ctx = null; this.timer = 0; this.track = null; this.step = 0; this.cache = new Map(); this.mel = 4; }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = 0;
    // мягкий срез верхов + мягкий лимитер — никакой резкости
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 4200; this.tone.Q.value = 0.3;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -26; this.comp.ratio.value = 2.5; this.comp.attack.value = 0.08; this.comp.release.value = 0.6; this.comp.knee.value = 20;
    this.makeup = c.createGain(); this.makeup.gain.value = 3.4; // компенсация после лимитера
    this.master.connect(this.tone).connect(this.comp).connect(this.makeup).connect(c.destination);
    this.dry = c.createGain(); this.dry.gain.value = 0.55; this.dry.connect(this.master);
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(5.5); this.wet = c.createGain(); this.wet.gain.value = 0.62;
    this.verb.connect(this.wet).connect(this.master);
    this.delay = c.createDelay(2); this.fb = c.createGain(); this.fb.gain.value = 0.28; this.dlf = c.createBiquadFilter(); this.dlf.type = 'lowpass'; this.dlf.frequency.value = 1800;
    this.dl = c.createGain(); this.dl.gain.value = 0.18;
    this.delay.connect(this.dlf).connect(this.fb).connect(this.delay); this.dlf.connect(this.dl).connect(this.verb);
    this.bus = c.createGain(); this.bus.gain.value = 1;
    this.bus.connect(this.dry); this.bus.connect(this.verb); this.bus.connect(this.delay);
  }
  // Тёмная длинная реверберация: шум с экспоненциальным спадом и сглаживанием
  impulse(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len; lp += (Math.random() * 2 - 1 - lp) * (0.35 - 0.3 * t); d[i] = lp * (1 - t) ** 3 * (i < c.sampleRate * 0.02 ? i / (c.sampleRate * 0.02) : 1); }
    }
    return b;
  }
  pluckBuf(freq, bright, dur) {
    const key = `${freq.toFixed(2)}|${bright}|${dur}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * dur), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const p = Math.max(2, Math.round(sr / freq)), line = new Float32Array(p);
    let s = 0; for (let i = 0; i < p; i++) { s += (Math.random() * 2 - 1 - s) * (0.3 + bright * 0.6); line[i] = s; } // мягкое (фильтрованное) возбуждение струны
    const damp = 0.4975 + bright * 0.002;
    let idx = 0;
    for (let i = 0; i < n; i++) { const cur = line[idx], nx = line[(idx + 1) % p]; d[i] = cur; line[idx] = damp * (cur + nx); idx = (idx + 1) % p; }
    for (let i = 0; i < 220; i++) d[i] *= i / 220; // мягкая атака без щелчка
    this.cache.set(key, buf);
    if (this.cache.size > 120) this.cache.delete(this.cache.keys().next().value);
    return buf;
  }
  pluck(t, midi, { vel = 0.18, bright = 0.3, dur = 4.5, slide = 0, pan = 0, cutoff = 2600 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), pn = c.createStereoPanner?.();
    s.buffer = this.pluckBuf(NOTE(midi), bright, dur);
    if (slide) { s.playbackRate.setValueAtTime(2 ** (-slide / 12), t); s.playbackRate.exponentialRampToValueAtTime(1, t + 0.35); }
    f.type = 'lowpass'; f.frequency.value = cutoff;
    g.gain.value = vel;
    s.connect(f).connect(g);
    if (pn) { pn.pan.value = pan; g.connect(pn).connect(this.bus); } else g.connect(this.bus);
    s.start(t); s.stop(t + dur);
  }
  // Пэд: синус + треугольник, медленные атака и затухание, «дышащий» фильтр
  pad(t, notes, len, { vel = 0.035, cutoff = 900, breathe = 0.25 } = {}) {
    const c = this.ctx;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.2;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07 + Math.random() * 0.05; lg.gain.value = cutoff * breathe; lfo.connect(lg).connect(f.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + len * 0.4); g.gain.setValueAtTime(vel, t + len * 0.6); g.gain.linearRampToValueAtTime(0, t + len);
    f.connect(g).connect(this.bus);
    for (const m of notes) for (const [type, det, k] of [['sine', -4, 1], ['triangle', 5, 0.45]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = NOTE(m); o.detune.value = det; og.gain.value = k / notes.length;
      o.connect(og).connect(f); o.start(t); o.stop(t + len + 0.1);
    }
    lfo.start(t); lfo.stop(t + len + 0.1);
  }
  // Колокольчик / флажолет: тихий, с мягкой атакой
  bell(t, midi, { vel = 0.03, dur = 4 } = {}) {
    const c = this.ctx;
    for (const [ratio, k] of [[1, 1], [2.76, 0.18], [5.4, 0.05]]) {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = NOTE(midi) * ratio;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * k, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / ratio ** 0.4);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + dur);
    }
  }
  // Флейта сяо: синус с медленным вибрато и мягким «дыханием»
  flute(t, midi, len, vel = 0.045) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
    o.frequency.value = NOTE(midi); o2.frequency.value = NOTE(midi) * 2; o2.type = 'sine';
    v.frequency.value = 4.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(NOTE(midi) * 0.006, t + len * 0.5);
    v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const g2 = c.createGain(); g2.gain.value = 0.12;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.45); g.gain.setValueAtTime(vel, t + len - 0.6); g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g); o2.connect(g2).connect(g); g.connect(this.bus);
    [o, o2, v].forEach((x) => { x.start(t); x.stop(t + len + 0.05); });
  }

  // Эрху: смычковый тон с мягкой атакой, подъездом к ноте и вибрато
  erhu(t, midi, len, vel = 0.05) {
    const c = this.ctx, f = NOTE(midi), o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), bp = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
    o.type = 'sawtooth'; o2.type = 'triangle';
    o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    o2.frequency.setValueAtTime(f * 0.97, t); o2.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    v.frequency.value = 5.4; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(len, 0.9));
    v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    lp.type = 'lowpass'; lp.frequency.value = 1900; lp.Q.value = 0.4; bp.type = 'peaking'; bp.frequency.value = 950; bp.gain.value = 5; bp.Q.value = 1.2;
    const og = c.createGain(); og.gain.value = 0.35;
    o.connect(og).connect(lp); o2.connect(lp); lp.connect(bp).connect(g).connect(this.bus);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.14); g.gain.setValueAtTime(vel, t + Math.max(0.15, len - 0.25)); g.gain.linearRampToValueAtTime(0, t + len + 0.1);
    [o, o2, v].forEach((x) => { x.start(t); x.stop(t + len + 0.15); });
  }
  // Мягкие электроклавиши (для lo‑fi и ambient)
  keys(t, midi, len, vel = 0.03) {
    const c = this.ctx;
    for (const [r, k] of [[1, 1], [2, 0.18], [3, 0.05]]) {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = NOTE(midi) * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * k, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(len, 2.6) / r ** 0.3);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + len + 0.1);
    }
  }
  bassNote(t, midi, len, vel = 0.08) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.frequency.value = NOTE(midi); f.type = 'lowpass'; f.frequency.value = 220;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.04); g.gain.setTargetAtTime(0, t + len * 0.7, 0.15);
    o.connect(f).connect(g).connect(this.dry); o.start(t); o.stop(t + len + 0.6);
  }
  // Тихая «ручная» перкуссия без щелчков: мягкий бочонок, шорох, деревянный стук
  softDrum(t, kind, vel) {
    const c = this.ctx;
    if (kind === 'kick') {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.18);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
      o.connect(g).connect(this.dry); o.start(t); o.stop(t + 0.4); return;
    }
    if (!this.nb) { const n = c.sampleRate * 0.3; this.nb = c.createBuffer(1, n, c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; f.type = kind === 'shaker' ? 'bandpass' : 'lowpass'; f.frequency.value = kind === 'shaker' ? 5200 : 1100; f.Q.value = 0.7;
    const d = kind === 'shaker' ? 0.06 : 0.12;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    s.connect(f).connect(g).connect(this.dry); s.start(t); s.stop(t + d + 0.02);
  }
  lead(t, inst, midi, len) {
    if (inst === 'erhu') this.erhu(t, midi, len, 0.045);
    else if (inst === 'xiao') this.flute(t, midi, Math.max(0.35, len), 0.05);
    else if (inst === 'zheng') this.pluck(t, midi, { vel: 0.2, bright: 0.45, dur: Math.max(2.5, len + 1.5), pan: 0.1, cutoff: 3200 });
    else if (inst === 'bell') this.bell(t, midi, { vel: 0.035, dur: Math.max(2, len + 1) });
    else if (inst === 'piano') this.keys(t, midi, len + 1.2, 0.05);
  }
  // Разбор мелодии в события (кешируется)
  parseSong(name) {
    this.songCache ||= {};
    if (this.songCache[name]) return this.songCache[name];
    const S = SONGS[name], out = {};
    for (const sec of ['A', 'B']) {
      const ev = []; let pos = 0;
      for (const tok of S[sec].mel.replace(/\|/g, ' ').split(/\s+/).filter(Boolean)) {
        const [d, l] = tok.split(':'); const len = +l;
        if (d !== 'r') ev.push({ at: pos, deg: +d, len });
        pos += len;
      }
      out[sec] = { ev, bars: S[sec].deg?.length || S[sec].semi.length };
    }
    return (this.songCache[name] = out);
  }
  songBeat(t, tr) {
    const S = SONGS[tr.song], P = this.parseSong(tr.song), spb = 60 / tr.bpm / 2;
    const formLen = S.form.length, secBars = 4, cycle = formLen * secBars * 8;
    const st = this.step % cycle, round = Math.floor(this.step / cycle);
    const secIdx = Math.floor(st / (secBars * 8)), sec = S.form[secIdx], inSec = st % (secBars * 8);
    const bar = Math.floor(inSec / 8), pos = inSec % 8;
    const chordSemi = S[sec].semi ? S[sec].semi[bar].map((x) => tr.root - 12 + x) : S[sec].deg[bar].map((d) => this.deg(tr, d, -1));
    // мелодия (во втором проходе формы — иногда октавой выше, чтобы не было однообразно)
    const lift = round % 2 === 1 && sec === 'A' && secIdx === 1 ? 1 : 0;
    for (const e of P[sec].ev) if (e.at === inSec) this.lead(t, S.lead, this.deg(tr, e.deg, lift), e.len * spb);
    // аккомпанемент
    const bars = (n) => spb * 8 * n;
    switch (S.acc) {
      case 'zhengArp': if (pos % 2 === 0) this.pluck(t, chordSemi[(pos / 2) % chordSemi.length] + 12, { vel: 0.07, bright: 0.3, dur: 2.6, pan: -0.3 }); if (pos === 0) this.pad(t, chordSemi, bars(1.05), { vel: 0.014, cutoff: 650 }); break;
      case 'zhengBass': if (pos === 0 || pos === 4) this.pluck(t, chordSemi[0], { vel: 0.12, bright: 0.2, dur: 3, pan: -0.2 }); if (pos === 2 || pos === 6) this.pluck(t, chordSemi[pos === 2 ? 1 : 2] + 12, { vel: 0.07, bright: 0.3, dur: 2, pan: 0.25 }); break;
      case 'padTrem': if (pos === 0) this.pad(t, chordSemi, bars(1.05), { vel: 0.022, cutoff: 700 }); if (sec === 'B' && pos === 0) for (let k = 0; k < 8; k++) this.pluck(t + k * 0.07, chordSemi[2] + 12, { vel: 0.05 * (1 - k / 10), bright: 0.4, dur: 1.2, pan: 0.3 }); break;
      case 'keys': if (pos === 0 || pos === 5) chordSemi.forEach((m, k) => this.keys(t + k * 0.015, m + 12, bars(0.6), 0.022)); break;
      case 'pianoArp': if (pos % 2 === 0) this.keys(t, chordSemi[(pos / 2) % chordSemi.length] + 12, spb * 3, 0.02); if (pos === 0) this.pad(t, chordSemi, bars(1.05), { vel: 0.012, cutoff: 600 }); break;
      case 'pulse': this.pluck(t, chordSemi[pos % chordSemi.length] + 12, { vel: 0.045, bright: 0.25, dur: 1.4, pan: pos % 2 ? 0.3 : -0.3 }); if (pos === 0) this.pad(t, chordSemi, bars(1.05), { vel: 0.016, cutoff: 750 }); break;
    }
    if (S.bass && (pos === 0 || (S.drums && pos === 5))) this.bassNote(t, chordSemi[0] - 12 + (chordSemi[0] - 12 < 36 ? 12 : 0), spb * (pos === 0 ? 4 : 3), 0.07);
    // тихий ритм (только в современных треках, без резких ударов)
    if (S.drums) {
      const v = S.drums === 'soft' ? 0.6 : 1;
      if (pos === 0 || pos === 5) this.softDrum(t, 'kick', 0.16 * v);
      if (pos === 2 || pos === 6) this.softDrum(t, 'wood', 0.035 * v);
      if (S.drums !== 'soft') this.softDrum(t + (pos % 2 ? 0.05 : 0), 'shaker', pos % 2 ? 0.012 : 0.02);
    }
  }

  deg(tr, d, oct = 0) { const s = tr.scale, n = s.length, o = Math.floor(d / n); return tr.root + s[((d % n) + n) % n] + 12 * (o + oct); }
  walk() { const r = Math.random(); this.mel += r < 0.3 ? -1 : r < 0.6 ? 1 : r < 0.75 ? -2 : r < 0.9 ? 2 : 0; this.mel = Math.max(0, Math.min(10, this.mel)); return this.mel; }

  // Один «удар» (восьмая): решаем, звучит ли что-то. Много тишины — это часть музыки.
  beat(t, tr) {
    const st = this.step, bar = Math.floor(st / 8), pos = st % 8, r = Math.random(), spb = 60 / tr.bpm;
    const bars = (n) => spb * 4 * n;
    if (tr.kind === 'song') { this.songBeat(t, tr); this.step++; return; }
    switch (tr.kind) {
      case 'harbor':
        if (pos === 0 && bar % 2 === 0) this.pad(t, [this.deg(tr, 0, -1), this.deg(tr, 3, -1)], bars(2.2), { vel: 0.03, cutoff: 650 });
        if ((pos === 0 || pos === 3 || pos === 5) && r < 0.42 && bar % 4 !== 3) this.pluck(t, this.deg(tr, this.walk()), { vel: 0.16 + Math.random() * 0.06, bright: 0.35, slide: Math.random() < 0.15 ? 1 : 0, pan: Math.random() * 0.6 - 0.3 });
        if (bar % 8 === 6 && pos === 2) for (let k = 0; k < 5; k++) this.pluck(t + k * 0.11, this.deg(tr, 3 + k), { vel: 0.07 + k * 0.012, bright: 0.3, dur: 3.5, pan: 0.3 - k * 0.12 });
        break;
      case 'silk':
        if (pos === 0 && bar % 2 === 0) this.pad(t, [this.deg(tr, 0, 0), this.deg(tr, 3, 0)], bars(2.3), { vel: 0.028, cutoff: 480 });
        if ((pos === 0 || pos === 4) && r < 0.5) this.pluck(t, this.deg(tr, this.walk(), 0), { vel: 0.22, bright: 0.12, dur: 6, slide: Math.random() < 0.45 ? 2 : 0, cutoff: 1500, pan: -0.15 });
        if (pos === 6 && Math.random() < 0.2) this.bell(t, this.deg(tr, 5 + Math.floor(Math.random() * 4), 1), { vel: 0.022, dur: 5 });
        break;
      case 'tea':
        if (pos === 0 && bar % 2 === 0) this.pad(t, [this.deg(tr, 0, -1), this.deg(tr, 2, -1), this.deg(tr, 4, -1)], bars(2.2), { vel: 0.026, cutoff: 760 });
        if (pos === 0 && bar % 4 !== 3 && r < 0.75) this.flute(t, this.deg(tr, this.walk(), 0), spb * (2 + Math.floor(Math.random() * 3)) * 2, 0.04);
        if (pos === 6 && Math.random() < 0.3) this.pluck(t, this.deg(tr, Math.floor(Math.random() * 6), 0), { vel: 0.1, bright: 0.3, pan: 0.35 });
        break;
      case 'port': {
        const prog = [[0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 8]], ch = prog[bar % 4];
        if (pos === 0) this.pad(t, ch.map((d) => this.deg(tr, d, -1)), bars(1.35), { vel: 0.032, cutoff: 820 });
        if (pos === 4 && Math.random() < 0.35) this.bell(t, this.deg(tr, ch[Math.floor(Math.random() * 3)] + 5, 0), { vel: 0.024, dur: 5 });
        break;
      }
      case 'clouds':
        if (pos === 0 && bar % 2 === 0) this.pad(t, [this.deg(tr, 0, -1), this.deg(tr, 4, -1), this.deg(tr, 6, -1)], bars(2.4), { vel: 0.03, cutoff: 1100, breathe: 0.35 });
        if ((pos === 2 || pos === 6) && Math.random() < 0.18) this.bell(t, this.deg(tr, 5 + Math.floor(Math.random() * 5), 1), { vel: 0.016, dur: 6 });
        break;
      case 'dawn': {
        const prog = [[0, 2, 4], [3, 5, 7], [2, 4, 6], [4, 6, 8]], ch = prog[bar % 4];
        if (pos === 0) this.pad(t, ch.map((d) => this.deg(tr, d, -1)), bars(1.3), { vel: 0.026, cutoff: 760 });
        if (pos % 2 === 0 && Math.random() < 0.55) this.pluck(t, this.deg(tr, ch[(pos / 2) % 3] + (pos >= 4 ? 5 : 0), 0), { vel: 0.08, bright: 0.25, dur: 3.5, pan: pos % 4 ? 0.3 : -0.3 });
        break;
      }
    }
    this.step++;
  }

  start(tr) {
    this.init();
    this.track = tr; this.step = 0; this.mel = 4;
    this.bus.gain.value = tr.gain || 1; // выравнивание громкости между композициями
    this.delay.delayTime.value = (60 / tr.bpm) * 0.75;
    this.next = this.ctx.currentTime + 0.15;
    clearInterval(this.timer);
    const spb = 60 / tr.bpm / 2;
    this.timer = setInterval(() => {
      while (this.next < this.ctx.currentTime + 0.5) { this.beat(this.next, this.track); this.next += spb; }
    }, 120);
  }
  stop() { clearInterval(this.timer); this.timer = 0; }
  fade(to, sec) {
    if (!this.ctx) return;
    const g = this.master.gain, n = this.ctx.currentTime;
    g.cancelScheduledValues(n); g.setValueAtTime(g.value, n);
    if (to > 0) g.linearRampToValueAtTime(to, n + sec); else g.setTargetAtTime(0, n, sec / 4);
  }
}

/* ───────── Плеер ───────── */
export function initMusic({ toast, toastBusy = () => false }) {
  const panel = document.getElementById('musicPanel');
  const btns = [document.getElementById('musicBtnTop'), document.getElementById('musicBtnBottom')];
  const playBtn = document.getElementById('musicPlay');
  const vol = document.getElementById('musicVol');
  const trackEl = document.getElementById('musicTrack');
  const creditEl = document.getElementById('musicCredit');
  const modeBtns = [...panel.querySelectorAll('[data-mode]')];
  panel.querySelector('[data-mode="traditional"] small').textContent = 'гучжэн · гуцинь · сяо';
  panel.querySelector('[data-mode="modern"] b').textContent = 'Ambient';
  panel.querySelector('[data-mode="modern"] small').textContent = 'спокойный · воздушный';
  const eng = new Engine();
  let audio = null, audioFade = 0;
  const m = store.music();
  let mode = m.mode === 'modern' ? 'modern' : 'traditional';
  let idx = m.idx || 0;
  let volume = typeof m.vol === 'number' ? Math.min(m.vol, 0.8) : 0.35;
  let on = false;
  const listeners = new Set();

  const list = () => (CONFIG.music?.[mode]?.length ? CONFIG.music[mode].map((t) => ({ ...t, file: true })) : TRACKS[mode]);
  const cur = () => { const l = list(); idx = ((idx % l.length) + l.length) % l.length; return l[idx]; };
  const level = () => volume * 0.75;

  const ui = () => {
    const t = cur();
    trackEl.textContent = t.title;
    creditEl.textContent = t.file ? (t.credit || 'Трек автора курса') : `${t.sub} · оригинальная музыка`;
    modeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
    panel.classList.toggle('on', on);
    playBtn.setAttribute('aria-label', on ? 'Пауза' : 'Включить музыку');
    btns.forEach((b) => b && b.classList.toggle('playing', on));
    vol.value = Math.round(volume * 100);
    listeners.forEach((fn) => fn({ on, disabled: !!store.music().disabled }));
  };

  const fadeAudio = (to, sec, done) => {
    cancelAnimationFrame(audioFade);
    if (!audio) return done?.();
    const from = audio.volume, t0 = performance.now();
    const step = (n) => { const k = Math.min(1, (n - t0) / (sec * 1000)); audio.volume = from + (to - from) * k; if (k < 1) audioFade = requestAnimationFrame(step); else done?.(); };
    audioFade = requestAnimationFrame(step);
  };

  let startTrackHook = () => {};
  const startTrack = async () => {
    startTrackHook();
    const t = cur();
    if (t.file) {
      eng.stop(); eng.fade(0, 0.5);
      if (!audio) { audio = new Audio(); audio.preload = 'none'; audio.addEventListener('ended', () => { if (on) switchTo(() => idx++); }); }
      if (!audio.src.endsWith(t.src)) audio.src = t.src;
      audio.volume = 0;
      await audio.play();
      fadeAudio(level(), FADE_IN);
    } else {
      if (audio) fadeAudio(0, 1, () => audio.pause());
      eng.init();
      if (eng.ctx.state === 'suspended') await eng.ctx.resume();
      eng.start(t);
      eng.fade(level(), FADE_IN);
    }
  };

  const play = async () => {
    try {
      store.setMusic({ disabled: false });
      on = true; ui();
      await startTrack();
      store.setMusic({ on: true, mode, idx, vol: volume });
    } catch { on = false; ui(); toast('Не удалось воспроизвести музыку. Проверьте путь к треку в content/config.js.'); }
  };
  const pause = (persist = true) => {
    on = false;
    eng.fade(0, FADE_OUT); setTimeout(() => { if (!on) eng.stop(); }, FADE_OUT * 1000 + 300);
    if (audio) fadeAudio(0, FADE_OUT, () => audio.pause());
    if (persist) store.setMusic({ on: false });
    ui();
  };
  // Плавная смена композиции
  const switchTo = (fn) => {
    fn(); store.setMusic({ mode, idx });
    if (!on) return ui();
    eng.fade(0, 1.4); if (audio) fadeAudio(0, 1.2);
    ui();
    setTimeout(() => { if (on) { eng.stop(); startTrack(); } }, 1500);
  };
  const toggle = () => (on ? pause() : play());

  // Плейлист: каждая композиция звучит около 3 минут, затем плавно сменяется следующей
  const TRACK_SEC = 190;
  let trackStarted = 0;
  startTrackHook = () => { trackStarted = Date.now(); };
  setInterval(() => {
    if (!on || document.hidden || cur().file) return;
    if (trackStarted && Date.now() - trackStarted > TRACK_SEC * 1000) { trackStarted = Date.now(); switchTo(() => idx++); }
  }, 4000);

  const open = () => { panel.hidden = false; ui(); playBtn.focus({ preventScroll: true }); };
  const close = () => { panel.hidden = true; };
  btns.forEach((b) => b && b.addEventListener('click', () => (panel.hidden ? open() : close())));
  document.getElementById('musicClose').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !btns.some((b) => b && b.contains(e.target)) && !e.target.closest('#openMusic')) close(); });
  playBtn.addEventListener('click', toggle);
  document.getElementById('musicNext').addEventListener('click', () => switchTo(() => idx++));
  document.getElementById('musicPrev').addEventListener('click', () => switchTo(() => idx--));
  modeBtns.forEach((b) => b.addEventListener('click', () => { if (mode !== b.dataset.mode) switchTo(() => { mode = b.dataset.mode; idx = 0; }); }));
  vol.addEventListener('input', () => {
    volume = vol.value / 100;
    if (on) { if (audio && cur().file) audio.volume = level(); else eng.fade(level(), 0.2); }
    store.setMusic({ vol: volume });
  });
  document.addEventListener('visibilitychange', () => { if (!eng.ctx || !on) return; if (document.hidden) eng.ctx.suspend?.(); else eng.ctx.resume?.(); });
  ui();

  // Без автозапуска: одно предложение при первом визите; если музыка отключена — молчим.
  let tries = 0;
  const ask = () => {
    const ms = store.music();
    if (ms.disabled) return;
    if (toastBusy() && tries++ < 8) { setTimeout(ask, 4000); return; }
    if (!store.prompted()) {
      toast('<b>Включить фоновую музыку?</b> Тихие китайские мелодии и ambient для спокойной атмосферы обучения.', [
        { label: 'Включить', primary: true, fn: () => play() },
        { label: 'Не сейчас', fn: () => {} },
      ], 'music');
      store.setPrompted();
    } else if (ms.on) {
      toast('Продолжить фоновую музыку?', [{ label: 'Продолжить', primary: true, fn: () => play() }, { label: 'Нет', fn: () => store.setMusic({ on: false }) }], 'music', 9000);
    }
  };
  setTimeout(ask, 2200);

  return {
    open, play, pause,
    onChange: (fn) => { listeners.add(fn); fn({ on, disabled: !!store.music().disabled }); },
    disable: () => { pause(); store.setMusic({ disabled: true, on: false }); ui(); },
  };
}
