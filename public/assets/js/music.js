// Фоновая музыка. Встроенные треки — ОРИГИНАЛЬНЫЕ композиции, которые
// генерируются в реальном времени через Web Audio API (щипковый синтез
// Карплуса–Стронга для гучжэна/гуциня, пэды, мягкий ритм). Никаких файлов
// и сторонних лицензий. Автор может заменить их своими mp3 в content/config.js.
import { store } from './store.js';
import { CONFIG } from '../../content/config.js';

const NOTE = (m) => 440 * 2 ** ((m - 69) / 12);

/* ───────── Генеративные треки ───────── */
const TRACKS = {
  traditional: [
    { title: 'Горный ручей', sub: 'гучжэн · пентатоника ре', kind: 'zheng', root: 62, scale: [0, 2, 4, 7, 9], bpm: 76 },
    { title: 'Лунная терраса', sub: 'гуцинь · медленная медитация', kind: 'qin', root: 57, scale: [0, 3, 5, 7, 10], bpm: 54 },
    { title: 'Чайный сад', sub: 'гучжэн и флейта', kind: 'garden', root: 60, scale: [0, 2, 4, 7, 9], bpm: 66 },
  ],
  modern: [
    { title: 'Ночной порт', sub: 'эмбиент · пэды и арпеджио', kind: 'port', root: 57, scale: [0, 3, 5, 7, 10], bpm: 84 },
    { title: 'Шанхай, 2 часа ночи', sub: 'lo‑fi · клавиши и ритм', kind: 'lofi', root: 60, scale: [0, 2, 4, 7, 9], bpm: 74 },
  ],
};

class Engine {
  constructor() { this.ctx = null; this.timer = 0; this.track = null; this.step = 0; this.next = 0; this.cache = new Map(); this.rnd = Math.random; }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -18; this.comp.ratio.value = 3;
    this.master.connect(this.comp).connect(c.destination);
    this.dry = c.createGain(); this.dry.gain.value = 0.8; this.dry.connect(this.master);
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(3.4); this.wet = c.createGain(); this.wet.gain.value = 0.42;
    this.verb.connect(this.wet).connect(this.master);
    this.delay = c.createDelay(1.5); this.fb = c.createGain(); this.fb.gain.value = 0.32; this.dl = c.createGain(); this.dl.gain.value = 0;
    this.delay.connect(this.fb).connect(this.delay); this.delay.connect(this.dl).connect(this.master);
    this.bus = c.createGain(); this.bus.connect(this.dry); this.bus.connect(this.verb); this.bus.connect(this.delay);
  }
  impulse(sec) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
    return b;
  }
  // Карплус–Стронг: буфер щипковой струны (кешируется по высоте и тембру)
  pluck(freq, bright = 0.5, dur = 3.2) {
    const key = `${freq.toFixed(2)}|${bright}|${dur}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * dur), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const p = Math.max(2, Math.round(sr / freq)), line = new Float32Array(p);
    for (let i = 0; i < p; i++) line[i] = (Math.random() * 2 - 1) * (i < p * (0.3 + bright * 0.5) ? 1 : 0.4);
    const damp = 0.4985 + bright * 0.0013;
    let idx = 0, prev = 0;
    for (let i = 0; i < n; i++) {
      const cur = line[idx], nx = line[(idx + 1) % p];
      const v = damp * (cur + nx);
      d[i] = cur; line[idx] = v * 0.9995 + prev * 0.0005; prev = v; idx = (idx + 1) % p;
    }
    // мягкая атака
    for (let i = 0; i < 64; i++) d[i] *= i / 64;
    this.cache.set(key, buf);
    if (this.cache.size > 160) this.cache.delete(this.cache.keys().next().value);
    return buf;
  }
  playPluck(t, midi, { vel = 0.5, bright = 0.5, bend = 0, vib = 0, dur = 3.2, pan = 0 } = {}) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), pn = c.createStereoPanner ? c.createStereoPanner() : null;
    src.buffer = this.pluck(NOTE(midi), bright, dur);
    if (bend) { src.playbackRate.setValueAtTime(2 ** (-bend / 12), t); src.playbackRate.linearRampToValueAtTime(1, t + 0.18); }
    if (vib) { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.2; lg.gain.value = vib; lfo.connect(lg).connect(src.playbackRate); lfo.start(t + 0.25); lfo.stop(t + dur); }
    g.gain.value = vel;
    src.connect(g); if (pn) { pn.pan.value = pan; g.connect(pn).connect(this.bus); } else g.connect(this.bus);
    src.start(t); src.stop(t + dur);
  }
  tone(t, midi, { type = 'sine', vel = 0.2, a = 0.01, d = 1.2, cutoff = 0, detune = 0, dest } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = NOTE(midi); o.detune.value = detune;
    let node = o;
    if (cutoff) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f); node = f; }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
    node.connect(g).connect(dest || this.bus); o.start(t); o.stop(t + a + d + 0.05);
  }
  pad(t, notes, len, vel = 0.05, cutoff = 900) {
    for (const m of notes) for (const dt of [-7, 7]) {
      const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = NOTE(m); o.detune.value = dt; f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.4;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + len * 0.35); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(f).connect(g).connect(this.bus); o.start(t); o.stop(t + len + 0.1);
    }
  }
  noise(t, { vel = 0.05, hp = 7000, d = 0.05 } = {}) {
    const c = this.ctx;
    if (!this.nb) { const n = c.sampleRate * 0.3; this.nb = c.createBuffer(1, n, c.sampleRate); const dd = this.nb.getChannelData(0); for (let i = 0; i < n; i++) dd[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    s.connect(f).connect(g).connect(this.dry); s.start(t); s.stop(t + d + 0.02);
  }
  kick(t, vel = 0.35) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g).connect(this.dry); o.start(t); o.stop(t + 0.34);
  }

  deg(tr, d, oct = 0) { const s = tr.scale, n = s.length; const o = Math.floor(d / n); return tr.root + s[((d % n) + n) % n] + 12 * (o + oct); }

  // Одна «восьмая» такта: генерация нот по характеру трека
  beat(t, tr) {
    const r = this.rnd, st = this.step, bar = Math.floor(st / 8), pos = st % 8;
    if (!this.mel) this.mel = 3;
    const walk = () => { this.mel += [-2, -1, -1, 1, 1, 2, 0][Math.floor(r() * 7)]; this.mel = Math.max(0, Math.min(11, this.mel)); return this.mel; };
    switch (tr.kind) {
      case 'zheng': {
        if (pos === 0 && bar % 2 === 0) { this.playPluck(t, this.deg(tr, 0, -2), { vel: 0.5, bright: 0.2, dur: 5, pan: -0.3 }); this.playPluck(t + 0.02, this.deg(tr, 3, -2), { vel: 0.3, bright: 0.2, dur: 5, pan: -0.2 }); }
        const phrase = bar % 4 !== 3;
        if (phrase && r() < (pos % 2 === 0 ? 0.7 : 0.3)) this.playPluck(t, this.deg(tr, walk(), 0), { vel: 0.38 + r() * 0.2, bright: 0.6, bend: r() < 0.18 ? 2 : 0, vib: r() < 0.25 ? 0.004 : 0, pan: 0.15 });
        if (bar % 8 === 7 && pos === 4) for (let k = 0; k < 7; k++) this.playPluck(t + k * 0.055, this.deg(tr, 2 + k, 0), { vel: 0.22 + k * 0.03, bright: 0.7, dur: 2.4, pan: 0.3 - k * 0.08 });
        break;
      }
      case 'qin': {
        if (pos === 0 && bar % 2 === 0) this.playPluck(t, this.deg(tr, 0, -2), { vel: 0.55, bright: 0.05, dur: 6, bend: 1, pan: -0.2 });
        if ((pos === 0 || pos === 3 || pos === 6) && r() < 0.55) this.playPluck(t, this.deg(tr, walk(), -1), { vel: 0.45, bright: 0.15, dur: 5, bend: r() < 0.5 ? 2 : 0, vib: 0.006, pan: 0.1 });
        if (pos === 5 && r() < 0.22) this.tone(t, this.deg(tr, Math.floor(r() * 5), 1), { vel: 0.06, a: 0.005, d: 2.2 }); // флажолет
        break;
      }
      case 'garden': {
        if (pos === 0) this.pad(t, [this.deg(tr, 0, -1), this.deg(tr, 2, -1), this.deg(tr, 4, -1)], (60 / tr.bpm) * 4, 0.012, 600);
        if (r() < (pos % 2 === 0 ? 0.55 : 0.2)) this.playPluck(t, this.deg(tr, walk(), 0), { vel: 0.32, bright: 0.55, pan: -0.15 });
        if (bar % 4 >= 2 && pos === 0) this.tone(t, this.deg(tr, 4 + Math.floor(r() * 3), 1), { type: 'triangle', vel: 0.05, a: 0.25, d: 2.4, cutoff: 2400 });
        break;
      }
      case 'port': {
        const prog = [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]];
        const ch = prog[bar % 4];
        if (pos === 0) this.pad(t, ch.map((d) => this.deg(tr, d, -1)), (60 / tr.bpm) * 4.2, 0.022, 850);
        if (pos === 0) this.tone(t, this.deg(tr, ch[0], -2), { vel: 0.16, a: 0.02, d: 1.6, cutoff: 300 });
        if (pos % 2 === 0) this.playPluck(t, this.deg(tr, ch[(pos / 2) % 3] + (pos >= 4 ? 5 : 0), 0), { vel: 0.18, bright: 0.8, dur: 1.8, pan: pos % 4 ? 0.35 : -0.35 });
        if (pos === 0 || pos === 4) this.kick(t, 0.18);
        if (pos % 2 === 1) this.noise(t, { vel: 0.025 });
        break;
      }
      case 'lofi': {
        const prog = [[0, 2, 4, 6], [3, 5, 7, 9], [1, 3, 5, 7], [4, 6, 8, 10]];
        const ch = prog[bar % 4];
        const sw = pos % 2 ? 0.06 : 0;
        if (pos === 0 || pos === 5) ch.forEach((d, k) => this.tone(t + k * 0.012, this.deg(tr, d, 0), { type: 'triangle', vel: 0.05, a: 0.01, d: 1.6, cutoff: 1500 }));
        if (pos === 0 || pos === 3) this.tone(t, this.deg(tr, ch[0], -2), { vel: 0.2, a: 0.01, d: 0.6, cutoff: 260 });
        if (pos === 0 || pos === 5) this.kick(t + sw, 0.3);
        if (pos === 4) this.noise(t, { vel: 0.08, hp: 1800, d: 0.14 });
        this.noise(t + sw, { vel: 0.02 + (pos % 2 ? 0 : 0.012) });
        if (bar % 2 === 1 && r() < 0.35) this.playPluck(t + sw, this.deg(tr, walk(), 1), { vel: 0.16, bright: 0.7, dur: 1.6, pan: 0.25 });
        break;
      }
    }
    this.step++;
  }

  start(tr) {
    this.init();
    this.track = tr; this.step = 0; this.mel = 3;
    this.dl.gain.value = tr.kind === 'port' ? 0.35 : tr.kind === 'lofi' ? 0.1 : 0.18;
    this.delay.delayTime.value = (60 / tr.bpm) * 0.75;
    this.next = this.ctx.currentTime + 0.1;
    clearInterval(this.timer);
    const spb = 60 / tr.bpm / 2;
    this.timer = setInterval(() => {
      while (this.next < this.ctx.currentTime + 0.35) { this.beat(this.next, this.track); this.next += spb; }
    }, 90);
  }
  stop() { clearInterval(this.timer); this.timer = 0; }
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
  const eng = new Engine();
  let audio = null; // для файлов автора
  const m = store.music();
  let mode = m.mode === 'modern' ? 'modern' : 'traditional';
  let idx = m.idx || 0;
  let volume = typeof m.vol === 'number' ? m.vol : 0.45;
  let on = false;

  const list = () => (CONFIG.music?.[mode]?.length ? CONFIG.music[mode].map((t) => ({ ...t, file: true })) : TRACKS[mode]);
  const cur = () => { const l = list(); idx = ((idx % l.length) + l.length) % l.length; return l[idx]; };

  const ui = () => {
    const t = cur();
    trackEl.textContent = t.title;
    creditEl.textContent = t.file ? (t.credit || 'Трек автора курса') : `${t.sub} · оригинальная музыка, синтез в браузере`;
    modeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
    panel.classList.toggle('on', on);
    playBtn.setAttribute('aria-label', on ? 'Пауза' : 'Включить музыку');
    btns.forEach((b) => b && b.classList.toggle('playing', on));
    vol.value = Math.round(volume * 100);
  };

  const fade = (to, time = 1.2) => {
    if (!eng.ctx) return;
    const g = eng.master.gain, now = eng.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + time);
  };

  const play = async () => {
    const t = cur();
    if (t.file) {
      eng.stop(); fade(0, 0.2);
      if (!audio) { audio = new Audio(); audio.loop = true; audio.preload = 'none'; }
      if (!audio.src.endsWith(t.src)) audio.src = t.src;
      audio.volume = volume;
      try { await audio.play(); } catch { on = false; ui(); toast('Не удалось воспроизвести файл. Проверьте путь к треку в content/config.js.'); return; }
    } else {
      audio?.pause();
      eng.init();
      if (eng.ctx.state === 'suspended') await eng.ctx.resume();
      eng.start(t);
      fade(volume * 0.9);
    }
    on = true; store.setMusic({ on: true, mode, idx, vol: volume }); ui();
  };
  const pause = () => {
    on = false; audio?.pause();
    fade(0, 0.6); setTimeout(() => { if (!on) eng.stop(); }, 650);
    store.setMusic({ on: false }); ui();
  };
  const toggle = () => (on ? pause() : play());

  const open = () => { panel.hidden = false; ui(); playBtn.focus({ preventScroll: true }); };
  const close = () => { panel.hidden = true; };
  btns.forEach((b) => b && b.addEventListener('click', () => (panel.hidden ? open() : close())));
  document.getElementById('musicClose').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !btns.some((b) => b && b.contains(e.target))) close(); });
  playBtn.addEventListener('click', toggle);
  document.getElementById('musicNext').addEventListener('click', () => { idx++; store.setMusic({ idx }); on ? play() : ui(); });
  document.getElementById('musicPrev').addEventListener('click', () => { idx--; store.setMusic({ idx }); on ? play() : ui(); });
  modeBtns.forEach((b) => b.addEventListener('click', () => { if (mode === b.dataset.mode) return; mode = b.dataset.mode; idx = 0; store.setMusic({ mode, idx }); on ? play() : ui(); }));
  vol.addEventListener('input', () => {
    volume = vol.value / 100;
    if (audio) audio.volume = volume;
    if (on && eng.ctx) fade(volume * 0.9, 0.15);
    store.setMusic({ vol: volume });
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && on && eng.ctx) eng.ctx.suspend?.(); else if (!document.hidden && on && eng.ctx) eng.ctx.resume?.(); });
  ui();

  // Без автозапуска: предлагаем включить музыку (один раз; или продолжить, если раньше слушали)
  let tries = 0;
  const ask = () => {
    if (toastBusy() && tries++ < 8) { setTimeout(ask, 4000); return; }
    if (!store.prompted()) {
      toast('<b>Включить фоновую музыку?</b> Спокойные китайские мелодии для атмосферы обучения.', [
        { label: 'Включить', primary: true, fn: () => { play(); } },
        { label: 'Не сейчас', fn: () => {} },
      ], 'music');
      store.setPrompted();
    } else if (m.on) {
      toast('Продолжить музыку с прошлого раза?', [{ label: 'Продолжить', primary: true, fn: () => play() }, { label: 'Нет', fn: () => {} }], 'music', 9000);
    }
  };
  setTimeout(ask, 2200);

  return { open, play, pause };
}
