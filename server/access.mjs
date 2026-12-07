// Бизнес-логика доступа: коды, аккаунты, сессии, администрирование.
// Выполняется ТОЛЬКО на сервере (Netlify Functions). Браузер видит лишь ответы API.
//
// Структура базы (Netlify Blobs, хранилище "cn-course"):
//   codes/<КОД>          — код доступа: статус, срок, покупатель, к кому привязан
//   users/<id>           — аккаунт: email, имя, хеш пароля (PBKDF2), срок доступа, статус
//   emails/<email>       — индекс email → id (уникальность)
//   sessions/<sha256>    — сессии входа (в cookie хранится случайный токен, в базе — его хеш)
//   rl/<...>             — счётчики ограничения попыток
import { getDb } from './store.mjs';
import { hashPassword, verifyPassword, randomCode, randomToken, sha256hex, normCode, safeEqual, PBKDF2_ITER } from './crypto.mjs';
import { SESSION_TTL } from './tokens.mjs';

const DAY = 86400000;
export const now = () => Date.now();
export class ApiError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
const fail = (status, code, message) => { throw new ApiError(status, code, message); };

const normEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160;
const clean = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

/* ───────── Статусы ───────── */
export function userState(u, t = now()) {
  if (!u) return 'none';
  if (u.status === 'revoked') return 'revoked';
  if (u.status === 'blocked') return 'blocked';
  if (u.accessUntil && u.accessUntil <= t) return 'expired';
  return 'active';
}
/** Статус кода для админ-панели: new | unused_expired | active | expired | blocked | revoked */
export function codeState(c, u, t = now()) {
  if (c.status === 'revoked') return 'revoked';
  if (c.status === 'new') return c.activateBy && c.activateBy <= t ? 'unused_expired' : 'new';
  const s = userState(u, t);
  return s === 'none' ? 'active' : s;
}

/* ───────── Ограничение попыток ───────── */
async function rlKey(scope, id, windowSec) {
  const w = Math.floor(now() / (windowSec * 1000));
  return { key: `rl/${scope}/${(await sha256hex(String(id))).slice(0, 24)}/${w}`, exp: (w + 1) * windowSec * 1000 };
}
/** Проверка лимита (без учёта попытки). */
export async function rateCheck(scope, id, max, windowSec) {
  const db = await getDb();
  const { key } = await rlKey(scope, id, windowSec);
  if (((await db.get(key))?.n || 0) >= max) fail(429, 'rate_limited', 'Слишком много попыток. Подождите несколько минут и попробуйте снова.');
}
/** Учесть попытку. */
export async function rateHit(scope, id, windowSec) {
  const db = await getDb();
  const { key, exp } = await rlKey(scope, id, windowSec);
  const cur = (await db.get(key)) || { n: 0 };
  await db.set(key, { n: cur.n + 1, exp });
}
/** Проверить и сразу учесть. */
export async function rateLimit(scope, id, max, windowSec) {
  await rateCheck(scope, id, max, windowSec);
  await rateHit(scope, id, windowSec);
}

/* ───────── Сессии ───────── */
export async function createSession(user, ua = '') {
  const db = await getDb();
  const token = randomToken(32);
  await db.set(`sessions/${await sha256hex(token)}`, { u: user.id, sv: user.sv || 0, createdAt: now(), exp: now() + SESSION_TTL * 1000, ua: clean(ua, 160) });
  return token;
}
/** По cookie сессии → пользователь (проверка в базе). */
export async function sessionUser(token) {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const db = await getDb();
  const key = `sessions/${await sha256hex(token)}`;
  const s = await db.get(key);
  if (!s || s.exp <= now()) { if (s) await db.del(key); return null; }
  const u = await db.get(`users/${s.u}`);
  if (!u || (u.sv || 0) !== s.sv) { await db.del(key); return null; }
  if (s.exp - now() < (SESSION_TTL * 1000) / 2) { s.exp = now() + SESSION_TTL * 1000; await db.set(key, s); } // скользящий срок
  return u;
}
export async function destroySession(token) {
  if (!token) return;
  const db = await getDb();
  await db.del(`sessions/${await sha256hex(token)}`);
}
/** Выход на всех устройствах: меняем версию сессий пользователя. */
async function bumpSessions(u) { u.sv = (u.sv || 0) + 1; }

export function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, state: userState(u), accessUntil: u.accessUntil || 0, createdAt: u.createdAt, codes: (u.codes || []).map((c) => maskCode(c)), flags: u.flags || {} };
}
const maskCode = (c) => c.replace(/^(\w{4}-)\w{4}-/, '$1••••-');

/** Личные пометки интерфейса ученика (например, пройдена ли вводная экскурсия).
    Не влияет на доступ, коды и прогресс обучения. Хранится в аккаунте, переживает обновления сайта. */
const FLAG_KEYS = new Set(['tour']);
export async function setFlag(u, key, value) {
  if (!FLAG_KEYS.has(String(key))) fail(400, 'bad_flag', 'Неизвестная настройка.');
  const db = await getDb();
  const fresh = (await db.get(`users/${u.id}`)) || u;
  fresh.flags = { ...(fresh.flags || {}), [key]: String(value ?? '').slice(0, 40) };
  await db.set(`users/${u.id}`, fresh);
  return fresh.flags;
}

/* ───────── Коды ───────── */
async function loadCode(raw) {
  const code = normCode(raw);
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) fail(400, 'bad_code', 'Неверный формат кода. Пример: ABCD-EFGH-JKLM.');
  const db = await getDb();
  const r = await db.getMeta(`codes/${code}`);
  if (!r) fail(404, 'code_not_found', 'Код не найден. Проверьте, что он введён без ошибок.');
  return { code, rec: r.data, etag: r.etag };
}
function assertUsable(rec) {
  if (rec.status === 'revoked') fail(410, 'code_revoked', 'Этот код отозван. Обратитесь к администратору курса.');
  if (rec.status === 'used') fail(409, 'code_used', 'Этот код уже активирован. Повторная активация невозможна. Если это ваш код — войдите в аккаунт по email и паролю.');
  if (rec.activateBy && rec.activateBy <= now()) fail(410, 'code_expired', 'Срок активации этого кода истёк. Обратитесь к администратору курса.');
}
/** Атомарно помечаем код использованным: при одновременных попытках выиграет только одна. */
async function claimCode(code, rec, etag, userId) {
  const db = await getDb();
  const next = { ...rec, status: 'used', userId, usedAt: now() };
  if (!(await db.set(`codes/${code}`, next, { onlyIfMatch: etag }))) fail(409, 'code_used', 'Этот код только что был активирован. Повторная активация невозможна.');
  return next;
}
const applyDays = (u, days) => {
  if (!days) { u.accessUntil = 0; return; }                      // бессрочно
  if (u.accessUntil === 0 && u.codes?.length) return;              // уже бессрочный доступ
  const base = Math.max(now(), u.accessUntil || 0);
  u.accessUntil = base + days * DAY;
};

/* ───────── Пользовательские сценарии ───────── */
export async function register({ code, name, email, password }, ua) {
  email = normEmail(email); name = clean(name, 80);
  if (!name) fail(400, 'bad_name', 'Укажите имя.');
  if (!validEmail(email)) fail(400, 'bad_email', 'Укажите корректный email.');
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) fail(400, 'bad_password', 'Пароль должен быть не короче 8 символов.');
  const { code: c, rec, etag } = await loadCode(code);
  assertUsable(rec);
  if (rec.forUserId) fail(409, 'code_for_existing', 'Этот код предназначен для продления существующего аккаунта. Войдите и активируйте его в личном кабинете.');
  const db = await getDb();
  const id = randomToken(12);
  if (!(await db.set(`emails/${email}`, { id }, { onlyIfNew: true }))) fail(409, 'email_taken', 'Аккаунт с этим email уже существует. Войдите в него и активируйте код в личном кабинете.');
  try {
    await claimCode(c, rec, etag, id);
  } catch (e) { await db.del(`emails/${email}`); throw e; }
  const pw = await hashPassword(password);
  const u = { id, email, name, pw, createdAt: now(), accessUntil: 0, status: 'active', sv: 0, codes: [c], lastLoginAt: now(), buyer: rec.buyer || '', contact: rec.contact || '' };
  u.accessUntil = rec.days ? now() + rec.days * DAY : 0;
  await db.set(`users/${id}`, u);
  return { user: u, session: await createSession(u, ua) };
}

export async function login({ email, password }, ua) {
  email = normEmail(email);
  const db = await getDb();
  const idx = validEmail(email) ? await db.get(`emails/${email}`) : null;
  const u = idx ? await db.get(`users/${idx.id}`) : null;
  // проверяем пароль даже для несуществующего email — одинаковое время ответа
  const ok = await verifyPassword(String(password || ''), u?.pw || { hash: 'x'.repeat(43), salt: 'x', iterations: PBKDF2_ITER });
  if (!u || !ok) fail(401, 'invalid', 'Неверный email или пароль.');
  const st = userState(u);
  if (st === 'blocked') fail(403, 'blocked', 'Доступ к аккаунту заблокирован администратором. Обратитесь к куратору курса.');
  if (st === 'revoked') fail(403, 'revoked', 'Доступ к курсу отозван. Обратитесь к администратору курса.');
  u.lastLoginAt = now();
  await db.set(`users/${u.id}`, u);
  return { user: u, session: await createSession(u, ua) };
}

export async function redeem(u, raw) {
  const st = userState(u);
  if (st === 'blocked' || st === 'revoked') fail(403, st, 'Аккаунт заблокирован. Обратитесь к администратору.');
  const { code, rec, etag } = await loadCode(raw);
  assertUsable(rec);
  if (rec.forUserId && rec.forUserId !== u.id) fail(403, 'code_other_user', 'Этот код выдан для другого аккаунта.');
  await claimCode(code, rec, etag, u.id);
  const db = await getDb();
  const fresh = await db.get(`users/${u.id}`);
  applyDays(fresh, rec.days);
  fresh.codes = [...(fresh.codes || []), code];
  await db.set(`users/${u.id}`, fresh);
  return fresh;
}

export async function changePassword(u, current, next) {
  if (!(await verifyPassword(String(current || ''), u.pw))) fail(401, 'invalid', 'Текущий пароль введён неверно.');
  if (typeof next !== 'string' || next.length < 8 || next.length > 200) fail(400, 'bad_password', 'Новый пароль должен быть не короче 8 символов.');
  const db = await getDb();
  u.pw = await hashPassword(next);
  await bumpSessions(u);
  await db.set(`users/${u.id}`, u);
  return u;
}

/** Восстановление: email + одноразовый код восстановления от администратора + новый пароль. */
export async function recover({ email, code, password }, ua) {
  email = normEmail(email);
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) fail(400, 'bad_password', 'Новый пароль должен быть не короче 8 символов.');
  const db = await getDb();
  const idx = validEmail(email) ? await db.get(`emails/${email}`) : null;
  const u = idx ? await db.get(`users/${idx.id}`) : null;
  const given = await sha256hex('rec|' + normCode(code));
  if (!u || !u.recovery || u.recovery.exp <= now() || !safeEqual(given, u.recovery.hash)) fail(401, 'invalid_recovery', 'Неверный или просроченный код восстановления.');
  const st = userState(u);
  if (st === 'blocked' || st === 'revoked') fail(403, st, 'Доступ к аккаунту закрыт администратором.');
  u.pw = await hashPassword(password);
  u.recovery = null;
  await bumpSessions(u);
  await db.set(`users/${u.id}`, u);
  return { user: u, session: await createSession(u, ua) };
}

/* ───────── Администрирование ───────── */
export async function adminData() {
  const db = await getDb();
  const [ck, uk] = await Promise.all([db.list('codes/'), db.list('users/')]);
  const users = (await Promise.all(uk.map((k) => db.get(k)))).filter(Boolean);
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  const codes = (await Promise.all(ck.map((k) => db.get(k)))).filter(Boolean).map((c) => {
    const u = c.userId ? byId[c.userId] : null;
    return { ...c, state: codeState(c, u), user: u ? { id: u.id, name: u.name, email: u.email } : null, forUser: c.forUserId && byId[c.forUserId] ? { id: c.forUserId, name: byId[c.forUserId].name, email: byId[c.forUserId].email } : null };
  }).sort((a, b) => b.createdAt - a.createdAt);
  const usersOut = users.map((u) => ({ id: u.id, name: u.name, email: u.email, state: userState(u), status: u.status, accessUntil: u.accessUntil || 0, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || 0, codes: u.codes || [], buyer: u.buyer || '', contact: u.contact || '', note: u.note || '', recoveryPending: !!(u.recovery && u.recovery.exp > now()) }))
    .sort((a, b) => b.createdAt - a.createdAt);
  return { codes, users: usersOut, now: now() };
}

export async function createCodes({ count = 1, days = 365, activateDays = 0, buyer = '', contact = '', note = '', forUserId = '' }) {
  count = Math.min(50, Math.max(1, parseInt(count, 10) || 1));
  days = Math.max(0, Math.min(3650, parseInt(days, 10) || 0));
  activateDays = Math.max(0, Math.min(3650, parseInt(activateDays, 10) || 0));
  const db = await getDb();
  if (forUserId && !(await db.get(`users/${forUserId}`))) fail(404, 'no_user', 'Пользователь не найден.');
  const out = [];
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomCode();
      const rec = { code, status: 'new', days, activateBy: activateDays ? now() + activateDays * DAY : 0, buyer: clean(buyer), contact: clean(contact), note: clean(note, 300), forUserId: forUserId || '', createdAt: now(), userId: '', usedAt: 0 };
      if (await db.set(`codes/${code}`, rec, { onlyIfNew: true })) { out.push(rec); break; }
    }
  }
  return out;
}

export async function adminAction(a) {
  const db = await getDb();
  if (a.action === 'revoke-code') {
    const r = await db.getMeta(`codes/${normCode(a.code)}`);
    if (!r) fail(404, 'no_code', 'Код не найден.');
    if (r.data.status !== 'new') fail(409, 'code_used', 'Код уже активирован — управляйте доступом пользователя.');
    r.data.status = 'revoked'; r.data.revokedAt = now();
    if (!(await db.set(`codes/${r.data.code}`, r.data, { onlyIfMatch: r.etag }))) fail(409, 'conflict', 'Код только что изменился. Обновите список.');
    return { ok: true };
  }
  if (a.action === 'delete-code') {
    const c = await db.get(`codes/${normCode(a.code)}`);
    if (!c) fail(404, 'no_code', 'Код не найден.');
    if (c.status === 'used') fail(409, 'code_used', 'Активированный код удалить нельзя — он привязан к аккаунту.');
    await db.del(`codes/${c.code}`);
    return { ok: true };
  }
  const u = await db.get(`users/${a.userId}`);
  if (!u) fail(404, 'no_user', 'Пользователь не найден.');
  let extra = {};
  switch (a.action) {
    case 'extend': {
      const d = parseInt(a.days, 10);
      if (!(d > 0 && d <= 3650)) fail(400, 'bad_days', 'Укажите количество дней.');
      if (u.accessUntil === 0) fail(409, 'unlimited', 'У пользователя бессрочный доступ.');
      u.accessUntil = Math.max(now(), u.accessUntil) + d * DAY;
      break;
    }
    case 'set-until': {
      if (a.until === 0 || a.until === '0' || a.until === 'unlimited') u.accessUntil = 0;
      else { const t = Date.parse(a.until); if (!Number.isFinite(t)) fail(400, 'bad_date', 'Неверная дата.'); u.accessUntil = t; }
      break;
    }
    case 'block': u.status = 'blocked'; await bumpSessions(u); break;
    case 'unblock': if (u.status === 'blocked') u.status = 'active'; break;
    case 'revoke': u.status = 'revoked'; u.revokedAt = now(); await bumpSessions(u); break;
    case 'restore': u.status = 'active'; break;
    case 'logout-all': await bumpSessions(u); break;
    case 'note': u.note = clean(a.note, 300); break;
    case 'recovery': {
      const code = randomCode(2, 4);
      u.recovery = { hash: await sha256hex('rec|' + code), exp: now() + DAY };
      extra = { recoveryCode: code, expires: u.recovery.exp };
      break;
    }
    default: fail(400, 'bad_action', 'Неизвестное действие.');
  }
  await db.set(`users/${u.id}`, u);
  return { ok: true, ...extra };
}

/** Проверка пароля администратора (из переменной окружения, без хранения в коде). */
export async function checkAdminPassword(given, expected) {
  if (!expected || typeof given !== 'string' || !given) return false;
  const [a, b] = await Promise.all([sha256hex('adm|' + given), sha256hex('adm|' + expected)]);
  return safeEqual(a, b);
}
