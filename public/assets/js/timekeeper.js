// Часы устройства + счётчик времени на сайте.
// • Часы: локальное время устройства пользователя (у каждого — своё местное время).
// • Счётчик: время текущего посещения и суммарное время за все посещения.
//   Суммарное хранится локально в браузере (localStorage 'cn-time') и переживает перезагрузку.
//   Это локальная статистика браузера/устройства, а НЕ аналитика аккаунта.
// • Один общий счётчик на страницу (singleton). При бездействии > 5 минут время не засчитывается.
const KEY = 'cn-time';
const IDLE_MS = 5 * 60 * 1000;   // пауза при простое
const FLUSH_EVERY = 10;          // сохранять суммарное время раз в N секунд

const readTotal = () => { try { return Math.max(0, parseInt(localStorage.getItem(KEY) || '0', 10) || 0); } catch { return 0; } };
const writeTotal = (v) => { try { localStorage.setItem(KEY, String(Math.round(v))); } catch {} };

export function fmtHMS(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(h)}:${p(m)}:${p(s)}`;
}
export function fmtClock(d = new Date(), withSec = true) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}${withSec ? ':' + p(d.getSeconds()) : ''}`;
}

let started = false;
let session = 0, base = 0, unflushed = 0, lastActive = Date.now();
const subs = new Set();

function emit() {
  const state = { clock: new Date(), session, total: base + unflushed, idle: Date.now() - lastActive > IDLE_MS };
  subs.forEach((fn) => { try { fn(state); } catch {} });
}
function flush() { const stored = readTotal(); base = stored; writeTotal(base + unflushed); base = base + unflushed; unflushed = 0; }

function tick() {
  const active = !document.hidden && Date.now() - lastActive <= IDLE_MS;
  if (active) { session++; unflushed++; if (unflushed % FLUSH_EVERY === 0) flush(); }
  emit();
}

function markActive() { lastActive = Date.now(); }

export function startTimekeeper() {
  if (started) return api;   // не запускаем несколько счётчиков
  started = true;
  base = readTotal();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((e) => addEventListener(e, markActive, { passive: true }));
  let moveT = 0;
  addEventListener('pointermove', () => { const n = Date.now(); if (n - moveT > 1000) { moveT = n; markActive(); } }, { passive: true });
  addEventListener('scroll', () => markActive(), { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) markActive(); else flush(); });
  addEventListener('pagehide', flush);
  addEventListener('storage', (e) => { if (e.key === KEY) base = readTotal(); });
  setInterval(tick, 1000);
  emit();
  return api;
}

const api = {
  subscribe(fn) { subs.add(fn); if (started) fn({ clock: new Date(), session, total: base + unflushed, idle: false }); return () => subs.delete(fn); },
  state: () => ({ clock: new Date(), session, total: base + unflushed }),
};
export const timekeeper = api;
