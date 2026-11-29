// Хранение прогресса в браузере ученика (localStorage). Любые ошибки доступа
// (приватный режим, запрет cookies) не ломают сайт — данные просто не сохраняются.
const KEY = 'cn-course-v1';
const blank = () => ({ done: {}, visited: {}, checks: {}, last: null, music: {}, prompted: false });
let state = blank();
try {
  const raw = localStorage.getItem(KEY);
  if (raw) state = Object.assign(blank(), JSON.parse(raw));
} catch { /* недоступно */ }

let t = 0;
const flush = () => { clearTimeout(t); t = 0; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
function save(now) { clearTimeout(t); if (now) flush(); else t = setTimeout(flush, 120); }
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(state));

export const store = {
  get: () => state,
  on: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
  isDone: (n) => !!state.done[n],
  setDone(n, v = true) { if (v) state.done[n] = Date.now(); else delete state.done[n]; save(true); emit(); },
  visit(n) { if (!state.visited[n]) { state.visited[n] = Date.now(); save(); emit(); } },
  doneCount: () => Object.keys(state.done).length,
  checks: (id) => state.checks[id] || [],
  setCheck(id, i, v) { const a = (state.checks[id] ||= []); a[i] = v; save(true); },
  setLast(last) { state.last = { ...last, at: Date.now() }; save(); },
  music: () => state.music,
  setMusic(patch) { state.music = { ...state.music, ...patch }; save(); },
  prompted: () => state.prompted,
  setPrompted() { state.prompted = true; save(); },
  reset() { state = blank(); save(true); emit(); },
};
