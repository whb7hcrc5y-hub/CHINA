// Курсы валют — официальные курсы Национального банка Республики Беларусь (api.nbrb.by).
// Запрашиваются на сервере, кешируются в базе на 6 часов. Если источник недоступен,
// используется последний полученный официальный курс не старше 4 суток; иначе — ошибка
// (случайные или «примерные» значения никогда не подставляются).
import { getDb } from './store.mjs';
import { getEnv } from './tokens.mjs';

const URL_NBRB = 'https://api.nbrb.by/exrates/rates?periodicity=0';
const CACHE_KEY = 'rates/nbrb';
const FRESH_MS = 6 * 3600 * 1000;
const MAX_AGE_MS = 4 * 24 * 3600 * 1000;
const NEED = ['USD', 'CNY', 'RUB'];

export class RatesError extends Error {}

async function fetchNbrb() {
  // Для автотестов и локальной разработки можно подставить fetch (globalThis.__CN_FETCH__)
  const f = globalThis.__CN_FETCH__ || fetch;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : 0;
  try {
    const res = await f(URL_NBRB, { headers: { accept: 'application/json' }, signal: ctrl?.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const arr = await res.json();
    const out = { BYN: 1 };
    let date = '';
    for (const r of Array.isArray(arr) ? arr : []) {
      if (NEED.includes(r.Cur_Abbreviation) && r.Cur_OfficialRate > 0 && r.Cur_Scale > 0) {
        out[r.Cur_Abbreviation] = r.Cur_OfficialRate / r.Cur_Scale; // BYN за 1 единицу валюты
        date = date || String(r.Date || '').slice(0, 10);
      }
    }
    if (!NEED.every((c) => out[c] > 0)) throw new Error('incomplete');
    return { byn: out, date, fetchedAt: Date.now(), source: 'НБ РБ' };
  } finally { clearTimeout(timer); }
}

export async function getRates() {
  if (getEnv('CN_DEV_RATES') === '1') {
    // Только локальная разработка: явно помеченные тестовые курсы
    return { byn: { BYN: 1, USD: 2.9, CNY: 0.4, RUB: 0.036 }, date: 'ТЕСТОВЫЕ КУРСЫ (локальная разработка)', fetchedAt: Date.now(), source: 'test', stale: false };
  }
  const db = await getDb();
  const cached = await db.get(CACHE_KEY);
  if (cached && Date.now() - cached.fetchedAt < FRESH_MS) return { ...cached, stale: false };
  try {
    const fresh = await fetchNbrb();
    await db.set(CACHE_KEY, fresh);
    return { ...fresh, stale: false };
  } catch (e) {
    if (cached && Date.now() - cached.fetchedAt < MAX_AGE_MS) return { ...cached, stale: true };
    throw new RatesError('Курсы валют временно недоступны. Попробуйте позже — без актуального курса расчёт не выполняется.');
  }
}
