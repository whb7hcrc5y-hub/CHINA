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

const TRACKS = {
  traditional: [
    { title: 'Тихая гавань', sub: 'гучжэн и мягкий бурдон', kind: 'harbor', gain: 1.15, root: 62, scale: [0, 2, 4, 7, 9], bpm: 52 },
    { title: 'Шёлковый путь', sub: 'гуцинь, флажолеты', kind: 'silk', gain: 1.3, root: 50, scale: [0, 3, 5, 7, 10], bpm: 44 },
    { title: 'Чайный дом', sub: 'флейта сяо и пэд', kind: 'tea', root: 64, scale: [0, 2, 4, 7, 9], bpm: 48 },
  ],
  modern: [
    { title: 'Ночной порт', sub: 'ambient · медленные аккорды', kind: 'port', gain: 1.7, root: 57, scale: [0, 2, 3, 7, 10], bpm: 46 },
    { title: 'Над облаками', sub: 'ambient · воздух и свет', kind: 'clouds', gain: 1.4, root: 64, scale: [0, 2, 4, 7, 11], bpm: 40 },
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

  deg(tr, d, oct = 0) { const s = tr.scale, n = s.length, o = Math.floor(d / n); return tr.root + s[((d % n) + n) % n] + 12 * (o + oct); }
  walk() { const r = Math.random(); this.mel += r < 0.3 ? -1 : r < 0.6 ? 1 : r < 0.75 ? -2 : r < 0.9 ? 2 : 0; this.mel = Math.max(0, Math.min(10, this.mel)); return this.mel; }

  // Один «удар» (восьмая): решаем, звучит ли что-то. Много тишины — это часть музыки.
  beat(t, tr) {
    const st = this.step, bar = Math.floor(st / 8), pos = st % 8, r = Math.random(), spb = 60 / tr.bpm;
    const bars = (n) => spb * 4 * n;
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

  const startTrack = async () => {
    const t = cur();
    if (t.file) {
      eng.stop(); eng.fade(0, 0.5);
      if (!audio) { audio = new Audio(); audio.loop = true; audio.preload = 'none'; }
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
